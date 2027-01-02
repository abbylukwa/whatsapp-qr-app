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

/* follow: a chat.whatsapp.com/channel/<code> link → join if supported */
async function follow(sock, url){
  const m = /(?:channel|chat\.whatsapp\.com\/channel)\/?([A-Za-z0-9_-]{15,})/i.exec(String(url || ''));
  if (!m) return { ok: false, error: 'not a channel link' };
  if (sock && typeof sock.newsletterSubscribe === 'function'){
    try {
      const r = await sock.newsletterSubscribe('https://www.whatsapp.com/channel/' + m[1]);
      return { ok: true, joined: true };
    } catch (e) { return { ok: false, error: 'join failed: ' + e.message }; }
  }
  /* this Baileys build can't join channels — the boss's phone follows it
   * and the linked device mirrors the feed here automatically */
  return { ok: true, joined: false, note: 'follow it on the phone — this bot mirrors every channel the number follows and tracks its posts' };
}

function stats(){
  const chans = channels();
  return { posts: live.length, channels: chans.length,
           top: chans.slice(0, 5).map(c => c.chan + ' (' + c.posts + ')') };
}

module.exports = { init, isNewsletterJid, capture, channels, search, recent, canReact, follow, stats };
