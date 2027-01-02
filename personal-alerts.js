'use strict';
/* ═══════════════════════════════════════════════════════════════════════
 *  v99 PERSONAL ALERTS — the boss's own watcher. His order (2027-01-02):
 *   "i'm looking for houses in Bindura in Shashiview 1 room to rent, so
 *    i will also need the bot to update me with a room in Chiredzi again,
 *    and jobs either in Chiredzi, Bindura or Harare — no matter the agent
 *    fee — with age, all the 20 years involved. i have 9 O levels, i have
 *    an A level, so any job. i want the admin to be kept posted."
 *
 *  WHAT IT DOES: scans every message the bot sees (whitelisted groups,
 *  archived links, DMs the blackout drops) for
 *    · HOUSING: a room/house/cottage/stand TO RENT mentioning Bindura
 *      (esp. Shashiview) or Chiredzi
 *    · JOBS: a vacancy/hiring/recruitment post in Chiredzi, Bindura or
 *      Harare (any job — the boss holds 9 O-levels + an A-level)
 *  A hit → ONE card to the boss's DM: what was posted, where, who posted
 *  it (name + number when known), which group, the agent fee if stated.
 *
 *  Cadence: quiet in the group (nothing is posted there), rate-limited
 *  (≤6 alerts/hour to the boss, dedup per post text) so a busy market
 *  day never spams him. Admin commands: !alerts on|off|status|test.
 * ═════════════════════════════════════════════════════════════════════ */
const fs   = require('fs');
const path = require('path');

const STATE_FILE = path.join(__dirname, 'data', 'alerts-state.json');
let state = { enabled: true, seen: {}, sentHour: 0, hourCount: 0, total: 0 };
try { state = Object.assign(state, JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')) || {}); } catch (e) {}
let saveT = null;
function save(){
  if (saveT) return;
  saveT = setTimeout(() => { saveT = null;
    try { fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true });
          fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 1)); } catch (e) {}
  }, 4000);
  if (saveT.unref) saveT.unref();
}

/* ═══ the boss's standing want-list (edit here or !alerts add) ═══ */
const PLACES   = /(bindura|shashi\s?vie?w|chiredzi|harare|chiredzi|triangle|masvingo)/i;
const HOUSING  = /(1\s?room|one\s?room|rooms?\s?(to|for)\s?(rent|let)|for\s?rent|to\s?let|house\s?(for|to)|cottage|stand[s]?\s?(for|to)|rental|imba|kukunimba|musha|to\ rent)/i;
const JOBS     = /(vacanc|job[s]?|basa|mabasa|recruit|hiring|employment|wanted|anzwe|kushanda|shop\s?assistant|general\s?hand|teller|cashier|driver| maid|cleaner|reception|packing|dispatch|sales\s?(lady|man|rep)|promotions?)/i;
const FEES     = /(\$\s?\d[\d,.]*|agent|fee|commission|deposit|USD|RTGS)/i;

function hash(s){
  const t = String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
  let h = 5381;
  for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0;
  return String(Math.abs(h));
}

/* scan one message → {kind:'housing'|'jobs', place, text} | null */
function scan(text){
  const t = String(text || '');
  if (!t || t.length < 12) return null;
  const place = t.match(PLACES);
  const pl = place ? place[0].replace(/\s+/g, ' ').trim() : '';
  const hasPlace = PLACES.test(t);
  const house = HOUSING.test(t);
  const job = JOBS.test(t);
  if (!hasPlace) return null;
  if (house) return { kind: 'housing', place: pl, text: t.slice(0, 400) };
  if (job)   return { kind: 'jobs',    place: pl, text: t.slice(0, 400) };
  return null;
}

/* the engine: a hit is BUFFERED for the digest (v100 — the boss: "minimize
 * the messages sent to the admin… send reports at once"). The server's
 * digest timer delivers every buffered lead in ONE card; feed() returns
 * null to the caller (no instant send anywhere). */
const digest = [];                      /* buffered leads */
function feed(chatJid, senderName, senderPhone, text){
  if (!state.enabled) return null;
  const hit = scan(text);
  if (!hit) return null;
  const h = hash(hit.text);
  if (state.seen[h]) return null;                    /* already recorded */
  state.seen[h] = Date.now();
  for (const k in state.seen) if (Date.now() - state.seen[k] > 7 * 24 * 3600 * 1000) delete state.seen[k];
  state.total++;
  const hour = Math.floor(Date.now() / 3600000);
  if (hour !== state.sentHour){ state.sentHour = hour; state.hourCount = 0; }
  if (state.hourCount >= 6){
    /* v105.3 FIX: seen was marked + the lead dropped BEFORE the cap check —
     * hit #7 in a busy hour could NEVER alert again (silent data loss of
     * exactly the housing/job leads the boss ordered alerts for). Capped
     * leads now stay UN-seen: the next quiet hour picks them up. */
    delete state.seen[h];
    save();
    return null;
  }
  state.hourCount++;
  save();
  const where = String(chatJid || '');
  const group = where.endsWith('@g.us') ? 'group ' + (where.slice(0, 20)) : (where ? 'a DM' : 'the feed');
  digest.push((hit.kind === 'housing' ? '🏠 ' : '💼 ') +
    (hit.kind === 'housing' ? 'ROOM/HOUSE' : 'JOB') + ' — ' + (hit.place || 'your area') +
    ' · from ' + (senderName || 'someone') + (senderPhone ? ' (+' + String(senderPhone).replace(/\D/g, '') + ')' : '') +
    ' · in ' + group +
    (FEES.test(hit.text) ? ' · fee mentioned' : ' · fee not stated') +
    '\n"' + hit.text.slice(0, 220) + '"');
  return null;                                        /* the digest delivers it */
}
/* drain the buffer → ONE card with every lead collected so far */
function drainDigest(){
  if (!digest.length) return null;
  const leads = digest.splice(0, digest.length);
  return '🔎 LEADS FOR YOU — ' + leads.length + ' new (' + new Date().toISOString().slice(5, 16).replace('T', ' ') + ' UTC)\n\n' +
    leads.map((l, i) => (i + 1) + '. ' + l).join('\n\n') +
    '\n\n(!alerts off stops these · total so far ' + state.total + ')';
}
function digestSize(){ return digest.length; }

function status(){
  return { enabled: state.enabled, total: state.total, hourCount: state.hourCount,
           watching: 'rooms/houses in Bindura (Shashiview) + Chiredzi · jobs in Chiredzi/Bindura/Harare (any — 9 O-levels + A-level)' };
}
function setEnabled(v){ state.enabled = !!v; save(); return state.enabled; }
function test(text){ return scan(text); }

module.exports = { feed, scan, status, setEnabled, test, drainDigest, digestSize };
