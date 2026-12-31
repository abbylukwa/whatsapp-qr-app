#!/usr/bin/env node
/* ═══════════════════════════════════════════════════════════════════════
 *  test-v93.js — THE BOSS'S NEW RULES, PROVEN ON THE REAL SERVER
 *
 *  Boots the REAL server.js in LOADTEST stub mode (zero WhatsApp, zero
 *  Chrome) and drives the exact December spec through it:
 *    T1  DM BLACKOUT   — every DM (stranger AND admin) gets ZERO bytes
 *    T2  CONVO MEMORY  — user msg + bot reply land in the rolling
 *                        15-entry memory (data/convo-memory.json)
 *    T3  ARCHIVE       — a posted invite link is captured and returned
 *                        by .links; .search finds posted words
 *    T4  TRIGGERS      — config/triggers.json is complete/valid
 *    T5  QUEUE         — strictly one-by-one (max 1 in flight) and the
 *                        user-priority lane jumps the scheduled queue
 *    T6  ROTATOR       — site halves alternate every hour (send/rest/send)
 *    T7  MUSIC DROPS   — 3 random hours/day, release-gate state shape
 * Run: node test-v93.js   (exit 0 = every rule holds)
 * ═══════════════════════════════════════════════════════════════════════ */
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

const ROOT = __dirname;
const PORT = 3977 + Math.floor(Math.random() * 40);
const ADMIN = '263777627210';
const ADMIN_JID = ADMIN + '@s.whatsapp.net';
const CHAT_A = '263777123456@s.whatsapp.net';       /* a stranger DM  */
const MEMBER = '263777654321@s.whatsapp.net';       /* a group member */
const GRP_MAIN = '120000000000001@g.us';            /* the searcher group */

/* ── state sandbox: everything the boot + tests touch is backed up ── */
const SANDBOX = [
  'config/allowed-numbers.txt', 'config/blocked-numbers.txt',
  'config/allowed-groups.txt', 'config/blocked-groups.txt',
  'data/access-state.json', 'data/convo-memory.json', 'data/link-archive.json',
  'data/music-drops.json', 'data/site-rotator.json', 'data/focus_group.json',
  'data/learning_data.json', 'group_registry.json', 'joined_groups.json',
  'data/moderation.json'   /* bans/strikes persist — a stale sim-member ban silently eats every member message */
];
const backups = {};
function backup(){
  for (const f of SANDBOX){
    const p = path.join(ROOT, f);
    backups[f] = fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null;
  }
}
function restore(){
  for (const f of SANDBOX){
    const p = path.join(ROOT, f);
    try {
      if (backups[f] === null){ if (fs.existsSync(p)) fs.rmSync(p); }
      else fs.writeFileSync(p, backups[f]);
    } catch (e) {}
  }
}
function w(f, content){
  const p = path.join(ROOT, f);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, content);
}

let pass = 0, fail = 0;
function ok(name, cond, detail){
  if (cond){ pass++; console.log('  ✅ ' + name); }
  else { fail++; console.log('  ❌ ' + name + (detail ? ' — ' + String(detail).slice(0, 200) : '')); }
}
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
function get(url){
  return new Promise((resolve, reject) => {
    http.get(url, res => { let b = ''; res.on('data', d => b += d); res.on('end', () => resolve({ status: res.statusCode, body: b })); })
      .on('error', reject);
  });
}
function post(url, body){
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(body);
    const req = http.request(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } },
      res => { let b = ''; res.on('data', d => b += d); res.on('end', () => resolve({ status: res.statusCode, body: b })); });
    req.on('error', reject); req.write(data); req.end();
  });
}
const getJson = async (u) => { const r = await get(u); try { return JSON.parse(r.body); } catch (e) { return { _status: r.status }; } };
const postJson = async (u, b) => { const r = await post(u, b); try { return JSON.parse(r.body); } catch (e) { return { _status: r.status }; } };

/* the /health endpoint can answer BEFORE the LOADTEST stub connects —
 * an early inject gets a 409 'bot stub not connected' and never runs.
 * Wait for the stub (state.groupsStatus === 'connected') before injecting. */
async function waitStubReady(port){
  const r = await waitFor(async () => {
    try { const rec = await observe(port); return (rec && rec.state && rec.state.groupsStatus === 'connected') ? true : null; }
    catch (e) { return null; }
  }, 60000, 500, 'stub connect');
  if (!r) throw new Error('LOADTEST stub never connected');
}
async function inject(port, msg){
  const r = await postJson('http://127.0.0.1:' + port + '/loadtest/message', { account: 'groups', msg });
  if (!r || r.ok !== true) throw new Error('inject refused: ' + JSON.stringify(r).slice(0, 120));
  return r;
}
let msgSeq = 0;
function dmMsg(fromJid, text){
  return { key: { remoteJid: fromJid, fromMe: false, id: 'v93' + (++msgSeq) + '-' + Math.random().toString(36).slice(2, 8) },
           pushName: 'V93Sim', message: { conversation: text }, messageTimestamp: Math.floor(Date.now() / 1000) };
}
function groupMsg(senderJid, text){
  const m = dmMsg(GRP_MAIN, text);
  m.key.participant = senderJid;
  return m;
}
async function waitFor(fn, timeoutMs, everyMs, label){
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs){
    try { const v = await fn(); if (v) return v; } catch (e) {}
    await sleep(everyMs || 800);
  }
  return null;
}

async function observe(port){
  return getJson('http://127.0.0.1:' + port + '/loadtest/observe');
}
/* observe shape = livesim's: flat sends[]/reads[]/typings[] entries with .jid */
function activity(rec, jid){
  const sends = ((rec && rec.sends) || []).filter(s => s.jid === jid);
  const reads = ((rec && rec.reads) || []).filter(s => s.jid === jid);
  const typings = ((rec && rec.typings) || []).filter(s => s.jid === jid);
  return sends.length + reads.length + typings.length;
}
function sendsTo(rec, jid){
  return ((rec && rec.sends) || []).filter(s => s.jid === jid);
}

function bootServer(port, envExtra){
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['server.js'], {
      cwd: ROOT,
      env: Object.assign({}, process.env, envExtra, {
        LOADTEST: '1', PORT: String(port), LOADTEST_PORT_JITTER: '0',
        SCRAPER_URL: 'http://127.0.0.1:59999',          /* dead on purpose — no media tests here */
        ADMIN_PHONE: ADMIN, AUTO_TRANSLATE: 'false',
        FOCUS_STATE_FILE: path.join(ROOT, 'data', 'focus_group.json')
      }),
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let out = '';
    child.stdout.on('data', d => { out += d; });
    child.stderr.on('data', d => { out += d; });
    const timer = setTimeout(() => reject(new Error('boot timeout\n' + out.slice(-1500))), 90000);
    (async function poll(){
      while (true){
        try { const h = await getJson('http://127.0.0.1:' + port + '/health');
              if (h && h.ok === true){ clearTimeout(timer); return resolve({ child, out: () => out }); } } catch (e) {}
        await sleep(400);
      }
    })();
    child.on('exit', (code) => { clearTimeout(timer); reject(new Error('server exited early code ' + code + '\n' + out.slice(-1500))); });
  });
}

async function main(){
  console.log('══ v93.0 RULES SUITE — booting the real server (LOADTEST) ══');
  backup();
  /* sim config: the searcher group is allowed + ACTIVE (the boss activated it);
   * the focus state file points at the same group so its messages pass the lock */
  w('config/allowed-numbers.txt', ADMIN + '\n');
  w('config/blocked-numbers.txt', '# sim\n');
  w('config/allowed-groups.txt', GRP_MAIN + '\n');
  w('config/blocked-groups.txt', '# sim\n');
  w('data/access-state.json', JSON.stringify({
    designated: GRP_MAIN,
    nsfwActivated: true,
    activeGroups: { [GRP_MAIN]: { by: 'sim', name: 'Searcher Group', ts: Date.now() } }
  }));
  w('data/focus_group.json', JSON.stringify({ jid: GRP_MAIN, invite: 'sim' }));
  w('group_registry.json', JSON.stringify({ [GRP_MAIN]: { subject: 'Searcher Group', size: 10, announce: false, botAdmin: false, participants: [] } }));
  for (const f of ['data/convo-memory.json', 'data/link-archive.json', 'data/learning_data.json', 'data/moderation.json']) w(f, '{}');

  let srv = null;
  try {
    srv = await bootServer(PORT);
    ok('real server booted in LOADTEST stub mode', true);
    await waitStubReady(PORT);                            /* /health lies — the stub connects later */
    ok('LOADTEST stub connected — injections will land', true);
    await sleep(3000);                                    /* let boot flows settle */

    /* ═══ T1 — DM BLACKOUT: "all dms are ignored no matter what" ═══ */
    console.log('── T1 · DM blackout ──');
    await sleep(1500);
    const baseRec = await observe(PORT);
    const aBase = activity(baseRec, CHAT_A), adminBase = activity(baseRec, ADMIN_JID);
    await inject(PORT, dmMsg(CHAT_A, 'hello bot please send pics'));
    await sleep(2500);
    let rec = await observe(PORT);
    ok('stranger DM received ZERO bytes (no reply, no read, no typing)', activity(rec, CHAT_A) === aBase,
       'delta ' + (activity(rec, CHAT_A) - aBase));
    await inject(PORT, dmMsg(ADMIN_JID, '!status'));
    await sleep(2500);
    rec = await observe(PORT);
    /* v93.3.0 UPDATED for the v93.2.4 DEAF-NO-MORE receipt: an admin DM
     * still gets NO command execution, NO AI — but ONE visibility receipt
     * per hour ("I hear you — DMs stay blackout-quiet"). The old check
     * demanded absolute silence and predated that feature, so it failed
     * on the receipt. Correct expectation now: at most the receipt,
     * never a command result (no status text, no read receipt burst). */
    const adminDelta = activity(rec, ADMIN_JID) - adminBase;
    const receiptOnly = rec.sends.filter(s => s.jid === ADMIN_JID && /blackout-quiet/.test(s.text || ''));
    ok('even the ADMIN DM gets zero command service (only the hourly blackout receipt)',
       adminDelta <= 1 && receiptOnly.length <= 1,
       'delta ' + adminDelta + ', receipts ' + receiptOnly.length);

    /* ═══ T2 — CONVO MEMORY: user msg stored, bot reply stored ═══ */
    console.log('── T2 · 15-message rolling conversation memory ──');
    await inject(PORT, groupMsg(MEMBER, 'hi there everyone'));
    await sleep(4500);                                    /* 3s flush debounce + slack */
    const convoFile = path.join(ROOT, 'data', 'convo-memory.json');
    let convo = {};
    try { convo = JSON.parse(fs.readFileSync(convoFile, 'utf8')) || {}; } catch (e) {}
    const entries = convo[GRP_MAIN] || [];
    ok('user message "hi there everyone" entered the group memory',
       entries.some(e => e.who === 'user' && /hi there everyone/.test(e.text)),
       'entries: ' + JSON.stringify(entries).slice(0, 150));
    /* the bot's own text reply (help) must land in the memory too */
    await inject(PORT, groupMsg(ADMIN_JID, '!help'));
    await sleep(5000);
    try { convo = JSON.parse(fs.readFileSync(convoFile, 'utf8')) || {}; } catch (e) {}
    const entries2 = convo[GRP_MAIN] || [];
    ok('the bot\'s own text reply entered the same memory (user + bot pairs)',
       entries2.some(e => e.who === 'bot' && String(e.text).length > 10),
       'entries: ' + entries2.map(e => e.who + ':' + String(e.text).slice(0, 24)).join(' | ').slice(0, 200));
    ok('memory is capped at 15 and rolling (oldest refreshes out)',
       entries2.length <= 15, 'count ' + entries2.length);

    /* ═══ T3 — ARCHIVE: link capture + .links + .search ═══
     * (replies ride the human-paced slow lane — poll like livesim does) */
    console.log('── T3 · group archive search + invite-link store ──');
    await inject(PORT, groupMsg(MEMBER, 'join https://chat.whatsapp.com/V93TestInviteCode22x houses for rent in harare'));
    await sleep(1500);
    await inject(PORT, groupMsg(MEMBER, '.links'));
    const linksReply = await waitFor(async () => {
      const r = await observe(PORT);
      const t = sendsTo(r, GRP_MAIN).map(s => s.text || '').join('\n');
      return /V93TestInviteCode22x/.test(t) ? t : null;
    }, 180000, 1500, '.links reply');
    ok('".links" returns the captured invite link', !!linksReply, (linksReply || '').slice(-200));
    await inject(PORT, groupMsg(MEMBER, '.search houses'));
    const searchReply = await waitFor(async () => {
      const r = await observe(PORT);
      const t = sendsTo(r, GRP_MAIN).map(s => s.text || '').join('\n');
      return /Best matches for "houses"|houses for rent in harare|No match for "houses"/.test(t) ? t : null;
    }, 180000, 1500, '.search reply');
    ok('".search houses" finds the posted houses message', !!searchReply && /houses for rent in harare/.test(searchReply),
       (searchReply || '').slice(-200));

    /* ═══ T4 — TRIGGERS config ═══ */
    console.log('── T4 · trigger words config ──');
    const triggers = JSON.parse(fs.readFileSync(path.join(ROOT, 'config', 'triggers.json'), 'utf8'));
    ok('member triggers cover search/links/play/next/help',
       triggers.member && triggers.member.search && triggers.member.links && triggers.member.play &&
       triggers.member.next && triggers.member.help, JSON.stringify(Object.keys(triggers.member || {})));
    ok('admin triggers cover broadcast + bcdm',
       triggers.admin && triggers.admin.broadcast && triggers.admin.bcdm, '');
    ok('broadcast pacing documented (2s/word + random gap)', /2s per word/.test(triggers.admin.broadcast.desc), '');

    /* ═══ T5 — QUEUE: one-by-one + user priority ═══ */
    console.log('── T5 · sequential queue + priority lane ──');
    process.env.MEDIA_QUEUE_CONCURRENCY = '1';
    delete require.cache[require.resolve('./media-queue')];
    const mq = require('./media-queue');
    mq.init(() => {});
    const order = [];
    let maxActiveSeen = 0, activeNow = 0;
    function job(name, ms, pr){
      return mq.run('test@g.us', name, name, async () => {
        activeNow++; maxActiveSeen = Math.max(maxActiveSeen, activeNow);
        await sleep(ms);
        activeNow--; order.push(name);
        return { ok: true };
      }, pr ? { priority: true } : undefined);
    }
    const p1 = job('A-slow-first', 150);
    await sleep(20);                       /* A is already running */
    job('B-queued', 120);                  /* queued, no priority   */
    await sleep(20);
    job('C-user-priority', 40, true);      /* queued WITH priority  */
    await p1;
    await sleep(400);
    ok('strictly ONE download at a time (max active 1)', maxActiveSeen === 1, 'saw ' + maxActiveSeen);
    ok('user-priority request jumped the queued scheduled job', order[1] === 'C-user-priority' && order[2] === 'B-queued',
       'order ' + order.join(','));

    /* ═══ T6 — ROTATOR: hourly alternation ═══ */
    console.log('── T6 · site-rotator hourly alternation ──');
    const rot = require('./site-rotator');
    const sites = [{ name: 's1' }, { name: 's2' }, { name: 's3' }, { name: 's4' }];
    const even = rot.activeSites(sites, 100), odd = rot.activeSites(sites, 101);
    ok('hour even → half A sends', even.map(s => s.name).join(',') === 's1,s3', even.map(s => s.name).join(','));
    ok('next hour → half B sends, half A RESTS', odd.map(s => s.name).join(',') === 's2,s4', odd.map(s => s.name).join(','));
    ok('every site sends every 2 hours (send → rest → send again)',
       rot.activeSites(sites, 102).map(s => s.name).join(',') === 's1,s3', '');
    ok('rotator query pool configured', Array.isArray(rot.ROTATION_QUERIES) && rot.ROTATION_QUERIES.length > 0, '');

    /* ═══ T7 — MUSIC DROPS: 3 random hours + release gate ═══ */
    console.log('── T7 · music-drops 3x/day new releases only ──');
    const md = require('./music-drops');
    const hours = md.pickDropHours();
    ok('exactly ' + 3 + ' random drop hours picked', hours.length === 3, JSON.stringify(hours));
    ok('drop hours are sorted + spread out (≥3h apart)',
       hours.every((h, i) => i === 0 || h - hours[i - 1] >= 3), JSON.stringify(hours));
    ok('two rolls differ (random, not a fixed timetable)',
       JSON.stringify(md.pickDropHours()) !== JSON.stringify(hours) || md.pickDropHours().join() !== hours.join(), '');

    console.log('');
    console.log('══ RESULT: ' + pass + ' passed, ' + fail + ' failed ══');
    process.exitCode = fail ? 1 : 0;
  } catch (e) {
    console.error('❌ SUITE ERROR: ' + e.message);
    process.exitCode = 1;
  } finally {
    if (srv && srv.child){ try { srv.child.kill('SIGKILL'); } catch (e) {} }
    restore();
  }
}

main().then(() => process.exit(process.exitCode || 0)).catch(e => { console.error(e); process.exit(1); });
