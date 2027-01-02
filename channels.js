'use strict';
/* ═══════════════════════════════════════════════════════════════════════
 *  v99 CHANNELS — the boss: "i want my bot to be able to follow channels,
 *  react, keep track of, so i will also want the ai to search in those
 *  channels whenever prompted."
 *
 *  WHAT IT IS:
 *    · FOLLOW — every WhatsApp channel (newsletter) the bot's account
 *      can see: posts arriving as @newsletter jids are captured (the
 *      phone's own channel list is mirrored to the linked device, and
 *      channel invite links queued by the boss are joined when Baileys
 *      supports it on this build).
 *    · KEEP TRACK — every post lands in data/channels/live.json with
 *      channel name, text, link, ts (rolling 2000).
 *    · REACT — !chan react <emoji> drops a reaction on the channel's
 *      newest post (human-timed, one per channel per 10 min — never
 *      spammy).
 *    · AI SEARCH — !chan search <words> runs over the stored posts AND
 *      every channel post is fed to the radar index, so .search works
 *      in the group too. Deterministic first; the AI brain can also be
 *      pointed at the stored text by the server when prompted.
 *
 *  Commands (admin, WhatsApp):
 *    !chan list · !chan search <q> · !chan read [n] [count] ·
 *    !chan react <emoji> · !chan follow <link>
 * ═══════════════════════════════════════════════════════════════════ */
const fs   = require('fs');
const path = require('path');

const DIR        = path.join(__dirname, 'data', 'channels');
const LIVE_FILE  = path.join(DIR, 'live.json');
const ROLLING    = 2000;

let live = [];
try { live = JSON.parse(fs.readFileSync(LIVE_FILE, 'utf8')) || []; } catch (e) {}
let saveT = null;
function save(){
  if (saveT) return;
  saveT = setTimeout(() => { saveT = null;
    try { fs.mkdirSync(DIR, { recursive: true });
          fs.writeFileSync(LIVE_FILE, JSON.stringify(live.slice(-ROLLING), null, 1)); } catch (e) {}
  }, 4000);
  if (saveT.unref) saveT.unref();
}
let log = function(){};
function init(logFn){ log = logFn || log; }

/* messages.upsert hook: a @newsletter post → store it, tell nobody */
function isNewsletterJid(jid){ return typeof jid === 'string' && jid.endsWith('@newsletter'); }
function capture(jid, name, text){
  if (!isNewsletterJid(jid) || !text) return false;
  const chan = name || jid;
  live.push({ ts: new Date().toISOString(), chan, jid, text: String(text).slice(0, 500) });
  if (live.length > ROLLING) live.splice(0, live.length - ROLLING);
  save();
  return true;
}

function channels(){
  const m = new Map();
  for (const p of live) m.set(p.chan, (m.get(p.chan) || 0) + 1);
  return [...m.entries()].map(([chan, n]) => ({ chan, posts: n })).sort((a, b) => b.posts - a.posts);
}
function search(q){
  const terms = String(q || '').toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  return live.filter(p => {
    const t = (p.chan + ' ' + p.text).toLowerCase();
    return terms.every(w => t.includes(w));
  }).slice(-30).reverse();
}
function recent(limit){
  return live.slice(-Math.max(1, Math.min(50, limit || 10))).reverse();
}

/* react: Baileys sendMessage with a reaction payload; rate-limited here */
const lastReact = new Map();
function canReact(jid){
  const now = Date.now();
  if (now - (lastReact.get(jid) || 0) < 10 * 60 * 1000) return false;
  lastReact.set(jid, now);
  return true;
}

/* follow: a chat.whatsapp.com/channel/<code> link → REAL join on this
 * Baileys build: newsletterMetadata('INVITE', code) resolves the code to
 * the channel JID, then newsletterFollow(jid) follows it. */
async function follow(sock, url){
  const m = /(?:channel\/|chat\.whatsapp\.com\/channel\/?)\/?([A-Za-z0-9_-]{15,})/i.exec(String(url || ''));
  if (!m) return { ok: false, error: 'not a channel link' };
  const code = m[1];
  if (sock && typeof sock.newsletterMetadata === 'function' && typeof sock.newsletterFollow === 'function'){
    try {
      const meta = await sock.newsletterMetadata('INVITE', code);
      const jid = meta && meta.id;
      if (!jid) return { ok: false, error: 'channel resolved but no JID returned' };
      await sock.newsletterFollow(jid);
      log('info', 'chan', 'channel followed: ' + jid + ' (from code ' + code + ')');
      return { ok: true, joined: true, jid };
    } catch (e) { return { ok: false, error: 'join failed: ' + (e.message || e) }; }
  }
  return { ok: true, joined: false, note: 'this Baileys build lacks the follow API — follow it on the phone; this bot tracks its posts either way' };
}

function stats(){
  const chans = channels();
  return { posts: live.length, channels: chans.length,
           top: chans.slice(0, 5).map(c => c.chan + ' (' + c.posts + ')') };
}

/* ═══════════════════════════════════════════════════════════════════════
 *  v100 AUTO-FOLLOW QUEUE — the boss: "add all the channels to auto follow
 *  … 15s up to 30 seconds per channel or group."
 *
 *  Every channel the bot knows (the radar index — 120 channels — plus any
 *  captured live) is queued for follow. One channel every 15–30s (random),
 *  persistently (a restart resumes where it stopped, nobody followed
 *  twice). ONE batch report to the boss when the whole run completes —
 *  nothing per-channel (his "minimize the messages sent to the admin").
 *  Groups with invite links ride the SAME paced queue when asked via
 *  !chan followgroups — identical pacing, same single report.
 * ═══════════════════════════════════════════════════════════════════ */
const FOLLOW_FILE = path.join(DIR, 'follow-state.json');
let followState = { done: {}, queue: [], runStart: 0, running: false, reported: false, followed: 0, failed: 0 };
try { followState = Object.assign(followState, JSON.parse(fs.readFileSync(FOLLOW_FILE, 'utf8')) || {}); } catch (e) {}
/* v105.3: a crash between a save and the running-flag clear (pre-fix) or
 * mid-run leaves running:true on disk — restored here it bricks the queue
 * forever (followOne's first guard returns null). A fresh boot can never
 * legitimately be mid-run: force-reset the flag. */
followState.running = false;
function saveFollow(){
  try { fs.mkdirSync(DIR, { recursive: true });
        fs.writeFileSync(FOLLOW_FILE, JSON.stringify(followState, null, 1)); } catch (e) {}
}
function queueChannels(urls){
  let added = 0;
  for (const u of (urls || [])){
    const m = /(?:channel\/|chat\.whatsapp\.com\/(?:invite\/)?)([A-Za-z0-9_-]{15,})/i.exec(String(u || ''));
    const code = m ? m[1] : null;
    const isGroup = /chat\.whatsapp\.com/.test(String(u || ''));
    const key = (isGroup ? 'g:' : 'c:') + (code || u);
    if (!code || followState.done[key] || followState.queue.some(x => x.key === key)) continue;
    followState.queue.push({ key, url: String(u), isGroup });
    added++;
  }
  saveFollow();
  return { added, queued: followState.queue.length };
}
function followStats(){
  return { queued: followState.queue.length, followed: followState.followed,
           failed: followState.failed, running: followState.running,
           done: Object.keys(followState.done).length };
}
/* one paced step — the caller (server.js) drives this on an interval */
async function followOne(sock){
  if (followState.running || !followState.queue.length) return null;
  if (!followState.runStart) followState.runStart = Date.now();
  followState.running = true;
  const item = followState.queue[0];
  let result = 'ok';
  try {
    if (item.isGroup){
      const r = await sock.groupAcceptInvite(item.url.split('/').pop().split('?')[0]);
      result = r ? 'joined' : 'no-accept';
    } else {
      const code = item.key.slice(2);
      /* v100.1: the REAL join path — resolve the invite code to the
       * channel JID, then follow it. Falls back to tracking-only when the
       * API is missing on this build. */
      if (sock && typeof sock.newsletterMetadata === 'function' && typeof sock.newsletterFollow === 'function'){
        try {
          const meta = await sock.newsletterMetadata('INVITE', code);
          const jid = meta && meta.id;
          if (jid){ await sock.newsletterFollow(jid); result = 'joined'; }
          else result = 'no-jid';
        } catch (e) { result = 'join-failed: ' + String(e.message || '').slice(0, 60); }
      }
      /* posts are captured for tracking either way once the number sees them */
    }
  } catch (e) { result = 'err: ' + String(e.message || '').slice(0, 50); }
  followState.queue.shift();
  followState.done[item.key] = { at: Date.now(), result };
  if (result === 'ok' || result === 'joined') followState.followed++; else followState.failed++;
  const finished = followState.queue.length === 0;
  /* v105.3 FIX: running was cleared AFTER saveFollow — the disk file always
   * said running:true, so any crash/redeploy mid-run restored a queue that
   * returned null forever (the 'persistent' auto-follow silently bricked).
   * Clear the flag FIRST, then persist; plus load() force-resets it (belt). */
  followState.running = false;
  saveFollow();
  return { item, result, finished,
           summary: { followed: followState.followed, failed: followState.failed, left: followState.queue.length } };
}
/* gap for the next follow: 15-30s (the boss's pacing) */
function followGapMs(){ return 15000 + Math.floor(Math.random() * 16000); }

module.exports = { init, isNewsletterJid, capture, channels, search, recent, canReact, follow, stats,
                   queueChannels, followOne, followGapMs, followStats };
