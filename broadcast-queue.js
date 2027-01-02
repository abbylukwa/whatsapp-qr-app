'use strict';
/* ═══════════════════════════════════════════════════════════════════════
 *  v96 BROADCAST QUEUE — the boss: "if i cant advertise then make it
 *  possible to broadcast messages images videos to all my groups make
 *  sure the broadcast can take days or weeks depending on the tasks the
 *  broadcasts is like 2 minutes appart or per task in that 2 minutes"
 *
 *  What it replaces: the old one-shot pacedBroadcast (batch-capped,
 *  reply-rate-gated, dies on every Render redeploy). The boss wants a
 *  real QUEUE: tasks line up, each task = one media wave plan, delivery
 *  takes as long as it takes (targets × items × 2min), survives
 *  restarts (persisted cursor), and never asks him to pick sites.
 *
 *  Task shape (data/broadcast-tasks.json):
 *    { id, kind: 'text'|'pic'|'gif'|'video'|'album',
 *      text,            # for kind=text
 *      query, count,    # for media kinds
 *      items: [urls],   # hunted ONCE at enqueue (pages for video,
 *                       #  direct urls for pic/gif/album)
 *      targets: [jids], # joined groups minus the hard blacklist
 *      status: 'running'|'paused'|'done',
 *      wave: 0,         # current item index (item-major delivery)
 *      pos: 0,          # current target index inside the wave
 *      sent: 0, failed: 0, by: adminJid, created: ts, lastAt: ts }
 *
 *  Pacing (the boss's "2 minutes apart, per task"):
 *    · ONE global ticker, 2 min per beat (BCAST_GAP_MS, ±15s jitter).
 *    · Each beat sends ONE item from the NEXT running task
 *      (round-robin) — one task = a send every beat; N tasks = each
 *      task still gets its turn inside the same 2-minute window.
 *    · Item-MAJOR waves: item 1 goes to every group before item 2
 *      starts, so one group never gets two drops inside an hour.
 *    · Video items are PAGE urls — resolved at send time (fresh temp
 *      link every time); a dead resolve skips forward, never crashes.
 *    · The engine NEVER touches the policy layer: sends ride
 *      taskType 'broadcast' + adminTrigger (the boss's own trigger —
 *      no 24h cooldown, no warm-chat gate) + broadcastAll (the focus
 *      lock exemption below). The hard blacklist is filtered OUT of
 *      the target list at ENQUEUE time so the blockhole kill switch
 *      can never fire from a broadcast.
 * ═══════════════════════════════════════════════════════════════════════ */
const fs   = require('fs');
const path = require('path');

const STATE_FILE = path.join(__dirname, 'data', 'broadcast-tasks.json');
const GAP_MS     = Math.max(30000, parseInt(process.env.BCAST_GAP_MS || '120000', 10));
const GAP_JITTER = Math.max(0, parseInt(process.env.BCAST_GAP_JITTER_MS || '15000', 10));

let deps = null;                 /* { log, sendText, sendPic, sendGif, sendVideo, targets, broadcastTargets } */
let tasks = [];                  /* the queue, running-first order preserved */
let timer = null;
let activeTargetSet = new Set(); /* focus-lock exemption: jids with a live broadcast task */
let saveScheduled = false;

function log(level, msg){ try { (deps && deps.log ? deps.log : console.log)(level, 'bcast', msg); } catch (e) {} }

/* ── persistence (atomic-ish, debounced) ─────────────────────────── */
function save(){
  if (saveScheduled) return;
  saveScheduled = true;
  setTimeout(() => {
    saveScheduled = false;
    try {
      fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true });
      fs.writeFileSync(STATE_FILE + '.tmp', JSON.stringify({ v: 1, tasks }, null, 1));
      fs.renameSync(STATE_FILE + '.tmp', STATE_FILE);
    } catch (e) { log('warn', 'save: ' + e.message); }
  }, 250);
}
function load(){
  try {
    const raw = fs.readFileSync(STATE_FILE, 'utf8');
    const d = JSON.parse(raw);
    tasks = Array.isArray(d.tasks) ? d.tasks : [];
    /* v105.3: done tasks accumulate forever (memory + disk, rewritten in
     * full on every save) — a weeks-lived box slowly walks into OOM/ENOSPC.
     * Keep the last 20 done tasks as history, drop the rest at LOAD time. */
    const done = tasks.filter(t => t.status === 'done');
    if (done.length > 20){
      tasks = tasks.filter(t => t.status !== 'done').concat(done.slice(-20));
      save();
    }
  } catch (e) { tasks = []; }
  rebuildTargetSet();
}
function rebuildTargetSet(){
  activeTargetSet = new Set();
  for (const t of tasks){
    if (t.status === 'running'){
      for (const j of (t.targets || [])) activeTargetSet.add(j);
    }
  }
}

/* ── focus-lock exemption — called from sendBuffer ─────────────────
 * A send with opts.broadcastAll === true to a jid that has a LIVE
 * broadcast task passes the focus lock. Everything else unchanged:
 * blocked groups never enter target lists, the blockhole check still
 * runs after this, observe mode still silences everything.          */
function allowSend(jid, opts){
  return !!(opts && opts.broadcastAll === true && activeTargetSet.has(String(jid || '')));
}

/* ── enqueue ─────────────────────────────────────────────────────── */
function nextId(){
  return 'bc' + Date.now().toString(36) + Math.floor(Math.random() * 90 + 10);
}
function enqueue(spec){
  const t = {
    id: nextId(),
    kind: spec.kind, text: spec.text || '',
    query: spec.query || '', count: spec.count || 0,
    items: spec.items || [],
    targets: spec.targets || [],
    atTs: spec.atTs || 0,                                 /* v96.2 !bcat HH:MM — 0 = start now */
    status: 'running',
    wave: 0, pos: 0, sent: 0, failed: 0,
    by: spec.by || '', created: Date.now(), lastAt: 0,
    note: spec.note || ''
  };
  tasks.push(t);
  rebuildTargetSet();
  save();
  log('info', 'task ' + t.id + ' queued — ' + t.kind + (t.kind === 'text' ? '' : ' "' + t.query + '" x' + t.count)
      + ' → ' + t.targets.length + ' groups, ' + t.items.length + ' item(s)');
  ensureTimer();
  return t;
}

/* ── controls ────────────────────────────────────────────────────── */
function pauseAll(){ for (const t of tasks) if (t.status === 'running') t.status = 'paused'; rebuildTargetSet(); save(); return true; }
function resumeAll(){ let n = 0; for (const t of tasks) if (t.status === 'paused'){ t.status = 'running'; n++; } rebuildTargetSet(); save(); ensureTimer(); return n; }
function cancel(idOrAll){
  if (!idOrAll || idOrAll === 'all'){
    const n = tasks.filter(t => t.status !== 'done').length;
    tasks = tasks.filter(t => t.status === 'done');
    rebuildTargetSet(); save();
    return n;
  }
  const t = tasks.find(x => x.id === idOrAll);
  if (!t) return 0;
  t.status = 'done'; t.note = 'cancelled by boss';
  rebuildTargetSet(); save();
  return 1;
}
function status(){
  const running = tasks.filter(t => t.status === 'running');
  const paused  = tasks.filter(t => t.status === 'paused');
  const estMs = (t) => {
    const remaining = Math.max(0, (t.items.length - t.wave) * t.targets.length - t.pos);
    return remaining * GAP_MS;
  };
  return {
    running: running.map(t => ({ id: t.id, kind: t.kind, query: t.query, text: (t.text||'').slice(0,40),
      targets: t.targets.length, items: t.items.length, wave: t.wave, pos: t.pos,
      sent: t.sent, failed: t.failed, etaHours: +(estMs(t) / 3600000).toFixed(1),
      firesAt: t.atTs ? new Date(t.atTs + 2 * 3600000).toISOString().slice(11, 16) + ' Harare' : 'now' })),
    paused: paused.map(t => ({ id: t.id, kind: t.kind, query: t.query, wave: t.wave, sent: t.sent })),
    done: tasks.filter(t => t.status === 'done').slice(-5).map(t => ({ id: t.id, kind: t.kind, sent: t.sent, failed: t.failed })),
    gapMin: Math.round(GAP_MS / 60000)
  };
}

/* ── the ticker: one beat = one item to one group, round-robin tasks ── */
function ensureTimer(){
  if (timer || !deps) return;
  timer = setInterval(() => { beat().catch(e => log('error', 'beat: ' + e.message)); }, 10 * 1000);
  timer.unref();   /* tests/simulations can exit; the server holds the process anyway */
  log('info', 'engine armed — beat every 10s, one send per ' + Math.round(GAP_MS / 1000) + 's per task');
}
async function beat(){
  const running = tasks.filter(t => t.status === 'running');
  if (!running.length) return;
  if (deps && deps.ready && !deps.ready()) return;   /* WhatsApp not connected yet — never burn a cell */
  const now = Date.now();
  /* v96.2 SCHEDULED TASKS (!bcat HH:MM): hold until the boss's time */
  const due = running.filter(t => !t.atTs || now >= t.atTs);
  if (!due.length) return;
  for (const t of due){
    if (t.lastAt && now - t.lastAt < GAP_MS) continue;   /* this task's 2-min window not up */
    await deliverNext(t);                                 /* one item for THIS task */
    return;                                               /* one send per beat globally */
  }
}
async function deliverNext(t){
  t.lastAt = Date.now();
  /* advance to the next live (target,item) cell */
  while (t.wave < t.items.length){
    while (t.pos < t.targets.length){
      const jid = t.targets[t.pos];
      t.pos++;
      if (t.status !== 'running'){ save(); return; }      /* paused mid-flight */
      try {
        if (t.kind === 'text'){
          await deps.sendText(jid, t.text);
        } else if (t.kind === 'media'){
          /* v96.2 CAPTION BROADCAST — the EXACT media the boss sent
           * (file saved at enqueue), with his caption, to every group */
          await deps.sendMedia(jid, t.items[t.wave], t.text);
        } else if (t.kind === 'album'){
          await deps.sendAlbum(jid, t.items[t.wave], t.query);   /* items[wave] = the whole album array */
        } else {
          const url = t.items[t.wave];
          if (t.kind === 'video')  await deps.sendVideo(jid, url, t.query);
          else if (t.kind === 'gif') await deps.sendGif(jid, url, t.query);
          else                      await deps.sendPic(jid, url, t.query);
        }
        t.sent++;
        log('success', t.id + ' → ' + (jid.split('@')[0] || jid) + ' (wave ' + (t.wave + 1) + '/' + t.items.length + ', sent ' + t.sent + ')');
      } catch (e) {
        t.failed++;
        log('warn', t.id + ' → ' + (jid || '?') + ' failed: ' + String(e.message || e).slice(0, 90));
      }
      save();
      return;                                             /* ONE send — the 2-min window starts now */
    }
    t.wave++; t.pos = 0;                                  /* next item, all groups again */
  }
  if (t.wave >= t.items.length){
    t.status = 'done';
    t.note = 'completed ' + new Date().toISOString().slice(0, 16);
    log('success', 'task ' + t.id + ' DONE — ' + t.sent + ' sent, ' + t.failed + ' failed');
    /* v105.3: free the heavy payload — items/targets kept a full wave plan
     * in memory forever after completion; counters stay for !broadcast status. */
    t.items = [];
    t.targets = [];
    const done = tasks.filter(x => x.status === 'done');
    if (done.length > 20) tasks = tasks.filter(x => x.status !== 'done').concat(done.slice(-20));
    try { deps && deps.onDone && deps.onDone(t); } catch (e) {}
  }
  rebuildTargetSet();
  save();
}

/* ── boot ────────────────────────────────────────────────────────── */
function init(d){
  deps = d;
  load();
  const live = tasks.filter(t => t.status !== 'done').length;
  if (live) log('info', 'resumed ' + live + ' broadcast task(s) from disk (cursor kept — redeploys cost nothing)');
  ensureTimer();
  return { gapMs: GAP_MS, tasks: tasks.length };
}

module.exports = { init, enqueue, pauseAll, resumeAll, cancel, status, allowSend, GAP_MS,
  _beat: beat, _state: () => ({ tasks, activeTargetSet }) };   /* test hooks (same convention as focus.js) */
