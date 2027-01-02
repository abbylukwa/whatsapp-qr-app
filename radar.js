'use strict';
/* ═══════════════════════════════════════════════════════════════════════
 *  v93.4.0 RADAR — the boss: "make use of that [the mass-receiving
 *  account's firehose] for my group members to benefit — search group
 *  links or search anything … the bot is supposed to have group name,
 *  link and sender's phonenumber in searches."
 *
 *  WHAT IT IS
 *  · A searchable INDEX built from everything the number receives:
 *      data/radar/links.json     — 783 invite links (from boss chat exports)
 *      data/radar/ads.json       — ~600 ads WITH advertiser numbers, by category
 *      data/radar/contacts.json  — 54 business vCards
 *      data/radar/channels.json  — 105 WhatsApp channels + 15 wa.me links
 *      data/radar/live.json     — LIVE harvest (grows forever)
 *  · LIVE HARVEST: every DM the blackout drops, and every post in an
 *    allowed group, feeds the index — links, channels, wa.me and
 *    ad-shaped messages (keyword + a contact number). The spam firehose
 *    becomes the group's search engine.
 *  · MEMBER SEARCH: .search <anything> — works in any activated group.
 *    Shona↔English trade dictionary (imba→house, magetsi→electricity,
 *    mabhero→bales, basa→job, mari→money/loan …) so members can ask in
 *    either language. Deterministic — no AI bytes, ban-safe, instant.
 *  · ADMIN: !radar status|on|off|mask on/off|search <q> · panel /api/radar.
 *  · PRIVACY: mask on → member results show +263 71 *** ***, the boss
 *    always sees full numbers.
 * ═══════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');

const RADAR_DIR       = path.join(__dirname, 'data', 'radar');
const LIVE_FILE       = path.join(RADAR_DIR, 'live.json');
const STATE_FILE      = path.join(RADAR_DIR, 'state.json');
const LIVE_MAX        = 5000;                 /* rolling cap on harvested entries */
const RESULT_MAX      = 5;

/* ═══ Shona ↔ English trade dictionary — the boss's members ask in both ═══ */
const DICT = {
  imba: ['house', 'housing', 'rent', 'stand', 'tolet', 'cottage'],
  dzimba: ['houses', 'housing', 'stands'],
  mabhero: ['bales', 'clothing', 'wholesale', 'fashion'],
  magetsi: ['electricity', 'prepaid', 'units', 'zesa'],
  basa: ['job', 'jobs', 'work', 'hiring', 'vacancy', 'employment'],
  mabasa: ['jobs', 'vacancies'],
  mari: ['money', 'loan', 'cash', 'forex'],
  motokari: ['car', 'vehicle', 'cars'],
  zvirimwa: ['farming', 'produce', 'vegetables'],
  'n?anga': ['healer', 'spiritual', 'herbs'],
  house: ['imba', 'dzimba', 'rent'],
  electricity: ['magetsi', 'zesa'],
  bales: ['mabhero'],
  jobs: ['basa', 'mabasa'],
  loan: ['mari'],
  car: ['motokari'],
  housing: ['imba', 'dzimba'],
};

/* ad-shaped detectors: message needs one of these PLUS a contact number */
const AD_PATTERNS = {
  housing: /(for\s?rent|for\s?sale|to\s?let|house\s?(for|available)|stand[s]?\s?(for|in)|cottage|rooms?\s?to)/i,
  cars: /(car\s?(for|wanted)|vehicles?\s?|toyota|mazda|isuzu|honda\s?fit|ex-?japan)/i,
  jobs: /(job[s]?\s?(available|wanted)|vacanc|hiring|recruit|looking\s?for\s?(a\s?)?(driver|maid|helper|waiter|gardener|teacher)|workers?\s?(wanted|needed))/i,
  loans_money: /(loan[s]?\s?(available|offered)|cash\s?loan|quick\s?loan|mari\s?inowedzerwa|collateral)/i,
  market_deals: /(bales?|mabhero|wholesale|brand\s?new|for\s?sale|selling\b|price|promo|discount)/i,
  services: /(roofing|builder|painter|plumb\w*|electrician|weld\w*|carpenter|drilling|borehole|tilling|paving|transport\s?(available|offered)|haulage)/i,
  farming: /(maize|mealie|mombe|goats?\s?(for|to)|chickens?\s?(for|available)|road\s?runners?|vegetables|tomatoes|potatoes|manure)/i,
  betting_tips: /(betting|odds|soccer\s?tips?|sure\s?win|jackpot|aviator|hollywoodbets|betway)/i,
  traditional_spiritual: /(sekuru|n.?anga|spiritual|mudzimu|ancestral|herbs|mafuta|traditional\s?healer|sangoma)/i,
  forex_crypto: /(forex|usd\b|rtgs|crypto|bitcoin|btc|usdt|luno|bybit|binance|trading\s?(account|investment))/i,
  data_airtime: /(data\s?bundles?|airtime|cheap\s?data|monthly\s?data)/i,
  travel_visas: /(visa|passport|dubai\s?jobs?|uk\s?jobs?|job\s?abroad|travel\s?agent)/i,
};
const CONTACT_RE = /\+\d[\d\s]{8,16}\d|\b07[178]\d{7}\b|\b263\d{9}\b/;
const INVITE_RE  = /chat\.whatsapp\.com\/([A-Za-z0-9_-]{15,30})/g;
const CHANNEL_RE = /whatsapp\.com\/channel\/([A-Za-z0-9]{15,})/g;
const WAME_RE    = /wa\.me\/([A-Za-z0-9+]{6,})/g;

/* ═══ state ═══ */
const state = {
  enabled: true,
  mask: false,            /* member results mask advertiser numbers */
  seeds: { links: 0, ads: 0, contacts: 0, channels: 0 },
  harvested: { total: 0, today: 0, dayKey: '' },
  searches: 0,
};
let seeds = { links: [], ads: {}, contacts: [], channels: [] };
let live = [];
let deps = null;

function todayKey(){ const d = new Date(); return d.toISOString().slice(0, 10); }
function loadJson(file, fb){
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return fb; }
}
function saveLive(){
  try {
    if (live.length > LIVE_MAX) live = live.slice(-Math.round(LIVE_MAX * 0.8));
    fs.writeFileSync(LIVE_FILE, JSON.stringify(live));
  } catch (e) { if (deps) deps.log('warn', 'radar', 'save: ' + e.message); }
}
function saveState(){
  try { fs.writeFileSync(STATE_FILE, JSON.stringify(state)); } catch (e) {}
}
function loadAll(){
  seeds.links    = loadJson(path.join(RADAR_DIR, 'links.json'), []);
  seeds.ads      = loadJson(path.join(RADAR_DIR, 'ads.json'), {});
  seeds.contacts = loadJson(path.join(RADAR_DIR, 'contacts.json'), []);
  seeds.channels = loadJson(path.join(RADAR_DIR, 'channels.json'), []);
  live           = loadJson(LIVE_FILE, []);
  const saved    = loadJson(STATE_FILE, {});
  if (typeof saved.enabled === 'boolean') state.enabled = saved.enabled;
  if (typeof saved.mask === 'boolean') state.mask = saved.mask;
  state.seeds = { links: seeds.links.length,
    ads: Object.values(seeds.ads).reduce((a, b) => a + (Array.isArray(b) ? b.length : 0), 0),
    contacts: seeds.contacts.length, channels: seeds.channels.length };
  state.harvested.total = live.length;
}

/* ═══ helpers ═══ */
function maskPhone(p, forceFull){
  if (!p) return '';
  /* v93.4.4: accept raw JIDs — '263…@s.whatsapp.net' / '…@lid' — strip the
   * host BEFORE masking, so a live-harvested JID can never leak whole. */
  const hadHost = /@/.test(String(p));
  const d = String(p).split('@')[0].split(':')[0].replace(/\s+/g, '');
  if (state.mask && !forceFull) return d.length > 5 ? d.slice(0, -3).replace(/\d(?=\d{3})/g, (c, i) => (i < 6 ? c : '*')) + '***' : '***';
  return hadHost ? ('+' + d) : String(p);
}
function firstSender(entry){
  if (Array.isArray(entry.senders) && entry.senders.length){
    const s = entry.senders[0];
    return typeof s === 'string' ? s : (s.phone || '');
  }
  return entry.sender || '';
}
function allAdEntries(){
  const out = [];
  for (const [cat, arr] of Object.entries(seeds.ads)) if (Array.isArray(arr)) for (const a of arr) out.push(Object.assign({ cat }, a));
  for (const e of live) if (e.kind === 'ad') out.push({ cat: e.cat || 'ads', text: e.text, sender: e.sender, date: e.date || '', chat: e.chat || '' });
  /* v93.4.4: plain member messages are searchable too (kind 'msg') —
   * houses for rent, stand sales, bales, whatever the firehose saw. */
  for (const e of live) if (e.kind === 'msg') out.push({ cat: 'message', text: e.text, sender: e.sender, date: e.date || '', chat: e.chat || '' });
  return out;
}
function allLinkEntries(){
  const out = seeds.links.map(l => ({ code: l.invite_code || (l.link || '').split('/').pop(), link: l.link || ('https://chat.whatsapp.com/' + (l.invite_code || '')),
    sender: firstSender(l), chat: (l.shared_in_chats && l.shared_in_chats[0]) || '', text: l.example_text || '', n: l.times_shared || 1, date: l.first_seen || '' }));
  for (const e of live){
    if (e.kind === 'link') out.push({ code: e.code, link: 'https://chat.whatsapp.com/' + e.code, sender: e.sender, chat: e.chat, text: e.text, n: 1, date: e.date });
    if (e.kind === 'channel' || e.kind === 'wa.me') out.push({ code: null, link: e.link, sender: e.sender, chat: e.chat, text: e.text, n: 1, date: e.date, chType: e.kind });
  }
  for (const c of seeds.channels) out.push({ code: null, link: c.link, sender: firstSender(c), chat: (c.chats && c.chats[0]) || '', text: c.example_text || '', n: c.times_shared || 1, date: c.first_seen || '', chType: c.type });
  return out;
}
function expandTokens(q){
  const toks = String(q || '').toLowerCase().split(/[^a-z0-9']+/).filter(t => t.length > 1);
  const set = new Set(toks);
  for (const t of toks){
    if (DICT[t]) for (const x of DICT[t]) set.add(x);
    for (const [k, vs] of Object.entries(DICT)){
      if (vs.includes(t)) set.add(k);
    }
  }
  return [...set];
}
function dateOf(s){ /* dd/mm/yyyy · yyyy-mm-dd · epoch-ms → sortable yyyymmdd (0 if unknown)
  * v93.4.4 FIX: live-harvest entries use todayKey() = 'yyyy-mm-dd' ISO;
  * the old parser only read dd/mm/yyyy, so EVERY live link sorted as 0
  * and the Fresh section never showed a link a member just shared. */
  const t = String(s || '');
  const dmy = /(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(t);
  if (dmy) return dmy[3] + dmy[2].padStart(2, '0') + dmy[1].padStart(2, '0');
  const iso = /(\d{4})-(\d{2})-(\d{2})/.exec(t);
  if (iso) return iso[1] + iso[2] + iso[3];
  const n = Number(t);
  return (Number.isFinite(n) && n > 1e11) ? new Date(n).toISOString().slice(0, 10).replace(/-/g, '') : 0;
}
function scoreText(textL, tokens, catName){
  let hits = 0;
  for (const t of tokens) if (textL.includes(t)) hits++;
  if (catName && tokens.some(t => catName.includes(t))) hits += 2;
  return hits;
}

/* ═══ SEARCH — .search <anything> ═══ */
function search(query, opts){
  opts = opts || {};
  const q = String(query || '').trim().slice(0, 120);
  if (!q) return { n: 0, text: '🔍 Usage: .search <word(s)>\nExamples: .search houses · .search magetsi · .search bales · .links' };
  const tokens = expandTokens(q);
  const wantLinks = /link|group|join|invite|channel/i.test(q) || tokens.some(t => ['link', 'group', 'join', 'invite', 'channel', 'groups'].includes(t));

  /* ads + live ads */
  const adHits = [];
  for (const a of allAdEntries()){
    const h = scoreText(String(a.text || '').toLowerCase(), tokens, a.cat);
    if (h > 0) adHits.push({ h: h + 1, a });      /* ads beat links on same hits — member value first */
  }
  adHits.sort((x, y) => (y.h - x.h) || (dateOf(y.a.date) - dateOf(x.a.date)));
  /* links + channels */
  let linkHits = [];
  if (wantLinks || adHits.length < RESULT_MAX){
    for (const l of allLinkEntries()){
      const h = scoreText(String(l.text || '').toLowerCase(), tokens, '') || (l.n > 2 && wantLinks ? 1 : 0);
      if (h > 0) linkHits.push({ h, l });
    }
    linkHits.sort((x, y) => (y.h - x.h) || ((y.l.n || 1) - (x.l.n || 1)));
  }
  /* contacts */
  const contactHits = [];
  for (const c of seeds.contacts){
    const h = scoreText((String(c.name || '') + ' ' + String(c.phone || '')).toLowerCase(), tokens, '');
    if (h > 0) contactHits.push({ h, c });
  }

  const nTotal = adHits.length + linkHits.length + contactHits.length;
  if (!nTotal) return { n: 0, text: '📡 RADAR — nothing for "' + q + '" yet.\nThe index holds houses, jobs, bales (mabhero), electricity (magetsi), cars, loans (mari), forex, channels + ' + state.seeds.links + ' group links — try one of those.' };

  const full = !!opts.admin;   /* the boss always sees full numbers */
  const lines = ['📡 *RADAR* — "' + q + '" (' + nTotal + ' hit' + (nTotal === 1 ? '' : 's') + ', top ' + Math.min(RESULT_MAX, nTotal) + ')', ''];
  let shown = 0;
  const seen = new Set();      /* same ad reposted on other days shows once */
  const _seen = (k) => { if (seen.has(k)) return false; seen.add(k); return true; };
  for (const { a } of adHits){
    if (shown >= RESULT_MAX) break;
    if (!_seen(String(a.text || '').slice(0, 60) + '|' + (a.sender || ''))) continue;
    shown++;
    lines.push(shown + '. ' + emojiFor(a.cat) + ' ' + String(a.text || '').slice(0, 110));
    lines.push('   📞 ' + maskPhone(a.sender, full) + (a.date ? ' · ' + a.date : '') + (a.chat ? ' · in ' + String(a.chat).slice(0, 26) : ''));
  }
  for (const { l } of linkHits){
    if (shown >= RESULT_MAX) break;
    if (!_seen(l.link || l.code)) continue;
    shown++;
    lines.push(shown + '. ' + (l.chType === 'channel' ? '📢' : l.chType === 'wa.me' ? '🟢' : '🔗') + ' ' + l.link + (l.n > 1 ? ' (shared ' + l.n + '×)' : ''));
    if (l.text && !/^follow/i.test(l.text)) lines.push('   ' + String(l.text).slice(0, 90));
    lines.push('   📞 ' + maskPhone(l.sender, full) + (l.date ? ' · ' + l.date : '') + (l.chat ? ' · in ' + String(l.chat).slice(0, 26) : ''));
  }
  for (const { c } of contactHits.slice(0, Math.max(0, RESULT_MAX - shown))){
    shown++;
    lines.push(shown + '. 👤 ' + String(c.name || 'contact') + ' — ' + maskPhone(c.phone, full));
  }
  if (nTotal > RESULT_MAX) lines.push('', '…add a word to narrow it (e.g. "' + q + ' harare") — ' + (nTotal - RESULT_MAX) + ' more in the index.');
  state.searches++; saveState();
  return { n: nTotal, text: lines.join('\n') };
}
function emojiFor(cat){
  const M = { housing: '🏠', cars: '🚗', jobs: '💼', loans_money: '💵', market_deals: '🛍️', services: '🛠️',
    farming: '🌾', betting_tips: '🎲', traditional_spiritual: '🌿', forex_crypto: '📈', data_airtime: '📱',
    travel_visas: '✈️', church_faith: '⛪', music_media: '🎵', adult_dating: '💔', ads: '📌' };
  return M[cat] || '📌';
}

/* ═══ .links — every invite link the index holds ═══ */
/* v93.4.4: linksSummary(filter) — optional word filter AND a FRESH
 * section. Before, only the top-10 most-shared showed, so a link a
 * member shared seconds ago (n=1) never surfaced and tests/real users
 * saw nothing new. Now: 5 most-shared + 5 freshest, newest first. */
function linksSummary(filter){
  const f = String(filter || '').trim().toLowerCase();
  const all = allLinkEntries().filter(l => !l.chType);
  const matching = f ? all.filter(l => ((l.text || '') + ' ' + (l.link || '')).toLowerCase().includes(f)) : all;
  if (!matching.length) return '📡 No group links' + (f ? ' matching "' + f + '"' : '') + ' in the index yet.';
  const fmt = (l) => l.link + (l.n > 1 ? ' (' + l.n + '×)' : '') +
    (l.sender ? '\n   📞 ' + maskPhone(l.sender) : '') +
    (l.text ? ' — "' + String(l.text).slice(0, 60) + '"' : '');
  const top = matching.slice().sort((a, b) => (b.n || 1) - (a.n || 1)).slice(0, 5);
  const recent = matching.slice().sort((a, b) => dateOf(b.date) - dateOf(a.date)).slice(0, 5)
    .filter(l => !top.includes(l)).slice(0, 5);
  const secs = [];
  if (top.length) secs.push('*Most shared:*\n' + top.map((l, i) => (i + 1) + '. ' + fmt(l)).join('\n'));
  if (recent.length) secs.push('*Fresh (newest first):*\n' + recent.map((l, i) => (i + 1) + '. ' + fmt(l)).join('\n'));
  return '📡 *RADAR links*' + (f ? ' — "' + f + '"' : '') + ' — ' + matching.length + ' in the index\n\n' +
    secs.join('\n\n') + '\n\nSearch: .search <word> · filtered: .links <word> · full list on the panel.';
}
/* v93.4.4: debounced live-index persistence — every group message now
 * feeds the index, so saveLive() must not write the whole file per
 * message. 20s debounce; state counters still save immediately. */
let saveLiveTimer = null;
function saveLiveSoon(){
  if (saveLiveTimer) return;
  saveLiveTimer = setTimeout(function(){ saveLiveTimer = null; try { saveLive(); } catch (e) {} }, 20000);
  if (saveLiveTimer.unref) saveLiveTimer.unref();
}

/* ═══ LIVE HARVEST — the firehose feeds the index ═══ */
function harvest(chatJid, senderJid, text, meta){
  if (!state.enabled) return 0;
  const t = String(text || '');
  if (!t || t.length < 8 || t.length > 4000) return 0;
  meta = meta || {};
  let added = 0;
  const day = todayKey();
  if (state.harvested.dayKey !== day){ state.harvested.dayKey = day; state.harvested.today = 0; }
  const hasContact = CONTACT_RE.test(t);
  const push = (entry) => {
    if (live.some(e => e.kind === entry.kind && e.key === entry.key)) return false;
    entry.ts = Date.now(); live.push(entry); added++; state.harvested.today++; state.harvested.total = live.length;
    return true;
  };
  let m;
  INVITE_RE.lastIndex = 0;
  while ((m = INVITE_RE.exec(t))) push({ kind: 'link', key: 'L' + m[1], code: m[1], text: t.slice(0, 200), sender: senderJid || '', chat: meta.group || chatJid || '', date: day });
  CHANNEL_RE.lastIndex = 0;
  while ((m = CHANNEL_RE.exec(t))) push({ kind: 'channel', key: 'C' + m[1], link: 'https://whatsapp.com/channel/' + m[1], text: t.slice(0, 200), sender: senderJid || '', chat: meta.group || chatJid || '', date: day });
  WAME_RE.lastIndex = 0;
  while ((m = WAME_RE.exec(t))) push({ kind: 'wa.me', key: 'W' + m[1], link: 'https://wa.me/' + m[1], text: t.slice(0, 200), sender: senderJid || '', chat: meta.group || chatJid || '', date: day });
  if (hasContact){
    for (const [cat, re] of Object.entries(AD_PATTERNS)){
      if (re.test(t)){ push({ kind: 'ad', key: 'A' + cat + '|' + String(t).slice(0, 60), text: t.slice(0, 250), cat, sender: senderJid || '', chat: meta.group || chatJid || '', date: day }); break; }
    }
  }
  /* v93.4.4 MESSAGE TEXT INDEX — the boss: members search "anything …
   * things advertised in a group like houses". Plain posted text (no
   * contact needed) becomes searchable: the firehose's own words.
   * Commands and one-word grunts are not worth indexing. */
  if (!/^[.!!]/.test(t)){
    const _words = t.split(/\s+/).filter(Boolean);
    if (_words.length >= 3){
      push({ kind: 'msg', key: 'M' + String(t).slice(0, 80), text: String(t).slice(0, 250), cat: 'message', sender: senderJid || '', chat: meta.group || chatJid || '', date: day });
    }
  }
  if (added){
    saveLiveSoon(); saveState();
    if (deps) deps.log('info', 'radar', 'harvested ' + added + ' entr' + (added === 1 ? 'y' : 'ies') + ' from ' + (meta.group || chatJid || 'dm') + (meta.source ? ' (' + meta.source + ')' : '') + ' — index +' + live.length + ' live');
  }
  return added;
}

/* ═══ status ═══ */
function status(){
  return {
    enabled: state.enabled, mask: state.mask,
    seeds: state.seeds,
    live: live.length,
    harvested: state.harvested,
    searches: state.searches,
  };
}
function card(){
  const s = status();
  return ['📡 *RADAR* — firehose search engine',
    'Index: ' + s.seeds.links + ' group links · ' + s.seeds.channels + ' channels/wa.me · ' + s.seeds.ads + ' ads · ' + s.seeds.contacts + ' contacts',
    'Live harvest: ' + (s.enabled ? 'ON' : 'OFF') + ' — ' + s.live + ' live entries (+' + s.harvested.today + ' today)',
    'Member search: ' + (s.enabled ? '.search <anything> — works in activated groups' : 'OFF'),
    'Number masking: ' + (s.mask ? 'ON (members see +263 71 *** ***)' : 'OFF — members see full advertiser numbers'),
    'Try: !radar search houses · .search magetsi (members)'].join('\n');
}

/* ═══ v104 CHANNEL SEARCH — the boss: "search in channels". Matches the
 * channel index (name + example text) and live-harvested channels. */
function channelSearch(query, limit){
  const q = String(query || '').toLowerCase().trim();
  const out = [];
  if (!q) return out;
  const match = (t) => String(t || '').toLowerCase().includes(q);
  for (const c of seeds.channels){
    if (match(c.example_text) || match(c.link)) out.push({ link: c.link, text: (c.example_text || '').slice(0, 80), n: c.times_shared || 1 });
    if (out.length >= (limit || 5)) break;
  }
  for (const e of live){
    if ((e.kind === 'channel' || e.kind === 'wa.me') && (match(e.text) || match(e.link))) out.push({ link: e.link, text: (e.text || '').slice(0, 80), n: 1 });
    if (out.length >= (limit || 5)) break;
  }
  return out;
}
/* ═══ v104 LINK BEHAVIOR — the boss: "the ai should know which groups or
 * channels it's following; which ones send or share grouplinks — like
 * 'this channel was shared 4 different grouplinks from different
 * roles' — this is a good way to share my link." Per-chat link-sharing
 * stats: chats that share many links = good places to share ours. */
function linkStats(){
  const per = {};
  const add = (chat, kind) => {
    const k = String(chat || '').slice(0, 40) || '?';
    per[k] = per[k] || { chat: k, links: 0, channels: 0 };
    if (kind === 'channel') per[k].channels++; else per[k].links++;
  };
  for (const l of seeds.links) for (const c of (l.shared_in_chats || []).slice(0, 5)) add(c, 'link');
  for (const c of seeds.channels) for (const k of (c.chats || []).slice(0, 3)) add(k, 'channel');
  for (const e of live) add(e.chat, e.kind === 'channel' || e.kind === 'wa.me' ? 'channel' : 'link');
  return Object.values(per).sort((a, b) => (b.links + b.channels) - (a.links + a.channels));
}

function init(d){
  deps = d || {};
  try { loadAll(); } catch (e) { if (deps.log) deps.log('warn', 'radar', 'seed load: ' + e.message); }
  if (deps.log) deps.log('success', 'radar',
    'ready — ' + (state.enabled ? 'ON' : 'OFF') + ' · index: ' + state.seeds.links + ' links · ' + state.seeds.channels + ' channels · ' + state.seeds.ads + ' ads · ' + state.seeds.contacts + ' contacts · ' + live.length + ' live · members: .search <anything> (Shona + English)');
  const api = {
    search, harvest, linksSummary, status, card, flushLive: function(){ if (saveLiveTimer){ clearTimeout(saveLiveTimer); saveLiveTimer = null; try { saveLive(); } catch (e) {} } },
    setEnabled(v){ state.enabled = !!v; saveState(); return state.enabled; },
    setMask(v){ state.mask = !!v; saveState(); return state.mask; },
    isEnabled(){ return !!state.enabled; },
  };
  Object.assign(module.exports, api);
  return api;
}
/* v100: the channel links the auto-follow queue feeds on (deduped) */
function channelLinks(){
  const out = [];
  const seen = new Set();
  for (const c of (seeds.channels || []).concat(live || [])){
    const link = c && (c.link || c.url);
    if (link && /^https:\/\/whatsapp\.com\/channel\//i.test(String(link)) && !seen.has(String(link))){
      seen.add(String(link));
      out.push(String(link));
    }
  }
  return out;
}
module.exports = { init, search, harvest, linksSummary, status, card, channelLinks, channelSearch, linkStats };
