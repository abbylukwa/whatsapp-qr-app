'use strict';
/* ═══════════════════════════════════════════════════════════════════════
 *  v99 GROUP CLASSIFICATION — the boss: "i want the bot to know which
 *  group sends what like group classification so that it doesn't
 *  misunderstand everything."
 *
 *  Every group the bot knows gets a TYPE from its name + recent content:
 *    housing · jobs · market · skin/beauty · adult · news · social ·
 *    community · church · school · other
 *  The type rides along EVERYWHERE the bot thinks about the group:
 *    · the AI brain prompt (group name + " (type: jobs)") — the AI stops
 *      reading a job post as chatter or an ad as a request
 *    · !groups listing (type per group)
 *    · alert routing (housing/jobs groups are watched for the boss)
 *  Deterministic wordlists — no AI bytes, instant, ban-safe. The first
 *  classification runs off the NAME; content seen later can upgrade it
 *  (a "Market place" group whose feed is all vacancies → jobs).
 * ═══════════════════════════════════════════════════════════════════ */
const fs   = require('fs');
const path = require('path');

const STATE_FILE = path.join(__dirname, 'data', 'group-types.json');
let types = {};                                     /* jid -> {type, why, at} */
try { types = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')) || {}; } catch (e) {}

let saveT = null;
function save(){
  if (saveT) return;
  saveT = setTimeout(() => { saveT = null;
    try { fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true });
          fs.writeFileSync(STATE_FILE, JSON.stringify(types, null, 1)); } catch (e) {}
  }, 4000);
  if (saveT.unref) saveT.unref();
}

/* deterministic name/content signals, strongest first */
const SIGNALS = [
  /* housing needs the RENT intent, not just a place name — "Chiredzi
   * Vacancies" is jobs, not housing (classification bug the boss's own
   * group list caught). */
  ['housing',   /(shashi\s?vie?w|rooms?\s?(to|for)|to\s?let|to\s?rent|for\s?rent|cottage|stand[s]?\s?(for|to\s?let)|rental|imba|dzimba|musha|house\s?(for|to\s?(let|rent)))/i],
  ['jobs',      /(vacanc|vacancy|job[s]?|basa|mabasa|recruit|hiring|employment|careers?|anzwe|kushanda|work\s?(wanted|available)|CVs?\b)/i],
  ['market',    /(market|shop|store|sales?|sell|buy|vending|bales|mabhero|wholesale|tuckshop|boutique|spaza)/i],
  ['skin-beauty',/(skin|body\s?goals|nyash|beauty|makeup|cosmetic|glow|spa|nails|hair|slay)/i],
  ['adult',     /(cum|nsfw|18\+|xxx|porn|sex|nudes?|leak[s]?|hook\s?up|sugar|mummy|daddy)/i],
  ['news',      /(news|updates?|zvipo|nyaya|headline|sunday\s?news|herald|chronicle|daily)/i],
  ['community', /(community|residents?|neighbour|dzorowese|musha\s|village|home\s?cell)/i],
  ['church',    /(church|parish|praise|worship|ministry|fellowship|Christian|Catholic|apostolic|mmasowe|sda\b)/i],
  ['school',    /(school|study|students?|form\s?[1-6]|o\s?level|a\s?level|university|college|class\s?of)/i],
];
const TYPES = SIGNALS.map(s => s[0]).concat(['social', 'other']);

function classifyName(name){
  for (const [type, re] of SIGNALS){
    if (re.test(String(name || ''))) return type;
  }
  return null;
}
/* content vote: 2+ signals of one type in recent texts upgrade the type */
function classifyTexts(texts){
  const votes = {};
  for (const t of (texts || [])){
    for (const [type, re] of SIGNALS){
      if (re.test(String(t || ''))) votes[type] = (votes[type] || 0) + 1;
    }
  }
  let best = null, bestN = 0;
  for (const k in votes){ if (votes[k] > bestN){ best = k; bestN = votes[k]; } }
  return bestN >= 2 ? best : null;
}

function get(chatJid, name, recentTexts){
  const j = String(chatJid || '');
  const cur = types[j];
  if (cur && Date.now() - cur.at < 24 * 3600 * 1000) return cur.type;
  let type = classifyName(name) || classifyTexts(recentTexts) ||
    (recentTexts && recentTexts.length ? 'social' : 'other');
  if (cur && cur.type !== 'other' && (type === 'other' || type === 'social')){
    type = cur.type;                                /* a known type never downgrades to vague */
  }
  types[j] = { type, why: classifyName(name) ? 'name' : (classifyTexts(recentTexts) ? 'content' : 'default'), at: Date.now() };
  save();
  return type;
}
function label(chatJid, name, recentTexts){
  const t = get(chatJid, name, recentTexts);
  return (name || 'group') + ' (type: ' + t + ')';
}
function list(){ return Object.entries(types).map(([jid, v]) => ({ jid, type: v.type, why: v.why })); }

module.exports = { get, label, list, TYPES };
