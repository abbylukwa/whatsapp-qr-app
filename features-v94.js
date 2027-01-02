'use strict';
/* ═══════════════════════════════════════════════════════════════════════
 *  features-v94.js — the boss's v94 feature bundle
 *
 *  1. ADULT-ONLY CATEGORY ROSTERS (ethnicity / orientation / type)
 *  2. GLOBAL MEDIA DEDUP (never send the same picture/gif twice)
 *  3. WHATSAPP-DECODABLE GIF CONVERSION (GIF/WebP → H.264 MP4)
 *  4. SIZE-BASED AUTOSEND SCHEDULE (10 members → 1 album + 1 video/day;
 *     grows with the group, never floods; manual asks stay unlimited)
 *  5. PROFESSIONAL INVITE LINK FORMATTING (blank line between group name
 *     and link so WhatsApp renders the group icon/preview)
 *
 *  All content is adults-only (18+). Minor-coded words are rewritten to
 *  adult terms before any query leaves this module.
 * ═══════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');

/* ── 1. CATEGORIES — adult-only, distinct per kind ──────────────────── */
const CATEGORIES = {
  ebony:    { label: 'Ebony / African',        image: ['ebony adult', 'african adult', 'black adult', 'south african adult'],
              gif: ['ebony adult', 'african adult', 'black adult'], video: ['ebony adult', 'african adult', 'black adult'] },
  asian:    { label: 'Asian',                  image: ['asian adult', 'oriental adult'],
              gif: ['asian adult', 'oriental adult'], video: ['asian adult', 'oriental adult'] },
  latina:   { label: 'Latina',                 image: ['latina adult', 'hispanic adult', 'brazilian adult'],
              gif: ['latina adult', 'hispanic adult'], video: ['latina adult', 'hispanic adult'] },
  ethnic:   { label: 'Ethnicity / mixed',      image: ['interracial adult', 'ebony adult', 'asian adult', 'latina adult', 'mixed race adult'],
              gif: ['interracial adult', 'ebony adult', 'latina adult'], video: ['interracial adult', 'ebony adult', 'latina adult'] },
  lesbian:  { label: 'Lesbian',                image: ['lesbian adult', 'girl on girl adult', 'lesbians'],
              gif: ['lesbian adult', 'girl on girl adult'], video: ['lesbian adult', 'girl on girl adult'] },
  straight: { label: 'Straight couples',       image: ['straight couple adult', 'heterosexual adult', 'couples adult'],
              gif: ['straight couple adult', 'couples adult'], video: ['straight couple adult', 'couples adult'] },
  bi:       { label: 'Bisexual',               image: ['bisexual adult', 'bi couple adult', 'bisexual couple'],
              gif: ['bisexual adult', 'bi couple adult'], video: ['bisexual adult', 'bi couple adult'] },
  amateur:  { label: 'Amateur',                image: ['amateur adult', 'homemade adult'],
              gif: ['amateur adult', 'homemade adult'], video: ['amateur adult', 'homemade adult'] },
  milf:     { label: 'Mature women',           image: ['milf adult', 'mature adult'],
              gif: ['milf adult', 'mature adult'], video: ['milf adult', 'mature adult'] },
  bbw:      { label: 'Curvy / BBW',            image: ['bbw adult', 'curvy adult'],
              gif: ['bbw adult', 'curvy adult'], video: ['bbw adult', 'curvy adult'] },
  general:  { label: 'Adult mix',              image: ['adult women', 'adult', 'amateur adult', 'couples adult'],
              gif: ['adult women', 'adult', 'amateur adult'], video: ['adult', 'amateur adult', 'couples adult'] }
};
/* Adult actions the boss asked for (shaking, twerking, sucking, teasing…).
 * v101 — the boss: "search for the most searched query in nsfw videos
 * and nsfw gifs." The video/gif action pools now carry the world's
 * most-searched adult terms ( Pornhub/XNXX/XVideos annual-top lists):
 * the IMAGES pool stays untouched ("the images are perfect"). */
const ACTIONS = {
  image: ['adult teasing', 'twerking adult', 'shaking adult', 'sucking adult', 'posing adult', 'adult dancer'],
  gif:   ['twerking adult gif', 'shaking adult gif', 'teasing adult gif', 'sucking adult gif', 'adult dancer gif',
          'big booty gif', 'bouncing gif', 'riding gif', 'doggy style gif', 'cowgirl gif', 'reverse cowgirl gif',
          'threesome gif', 'stepmom gif', 'big ass gif', 'compilation gif', 'creampie gif', 'mom gif', 'amateur gif'],
  video: ['stepmom video', 'milf video', 'big ass video', 'ebony video', 'mature video', 'amateur video',
          'big tits video', 'latina video', 'lesbian video', 'compilation video', 'big booty video',
          'threesome video', 'creampie video', 'interracial video', 'asian video', 'anal video', 'bbw video',
          'hd video', 'full video', 'mom video', 'stepsister video', 'big cock video', 'pov video', 'squirt video',
          'orgasm video', 'massage video', 'cheating video', 'teacher video', 'nurse video', 'fitness video']
};
const ALIASES = {
  les: 'lesbian', lesbi: 'lesbian', lesbo: 'lesbian', 'girl on girl': 'lesbian',
  hetero: 'straight', 'straight sex': 'straight', couple: 'straight', couples: 'straight',
  bisex: 'bi', bisexual: 'bi', 'biosexual': 'bi',
  black: 'ebony', african: 'ebony', 'south african': 'ebony', ebony: 'ebony',
  mixed: 'ethnic', interracial: 'ethnic', race: 'ethnic', ethnicity: 'ethnic',
  asian: 'asian', oriental: 'asian', latina: 'latina', latin: 'latina', hispanic: 'latina',
  amateurs: 'amateur', homemade: 'amateur',
  milfs: 'milf', mature: 'milf', bbws: 'bbw', curvy: 'bbw',
  all: 'general', mix: 'general', random: 'general', default: 'general'
};
/* Hard adult-safety scrub: no minor-coded terms ever enter a search query */
const UNDERAGE_RE = /\b(teen|teens|teenage|underage|minor|minors|schoolgirl|school girls?|young girl|young girls?|kids?|child|children|preteen|lolita|jailbait|under 18|18-?|age check)\b/gi;
function adultSafe(q){
  return String(q || '').replace(UNDERAGE_RE, 'adult').replace(/\s+/g, ' ').trim();
}
function resolveCategory(input){
  const raw = String(input || '').toLowerCase().replace(/[._-]+/g, ' ').trim();
  if (!raw) return { key: 'general', label: CATEGORIES.general.label, queries: null };
  if (CATEGORIES[raw]) return { key: raw, label: CATEGORIES[raw].label, queries: null };
  for (const [alias, key] of Object.entries(ALIASES)){
    if (raw === alias || raw.includes(alias)) return { key, label: CATEGORIES[key].label, queries: null };
  }
  return { key: null, label: null, queries: [adultSafe(raw)] };
}
function categoryQuery(kind, key, cursor){
  const cat = CATEGORIES[key] || CATEGORIES.general;
  const list = cat[kind] || cat.image;
  return adultSafe(list[Math.abs(cursor || 0) % list.length]);
}
function infinityQuery(kind, step){
  /* Alternate adult ethnicity/orientation categories and action terms,
   * forever, with no adjacent repeats. Distinct per media kind. */
  const keys = Object.keys(CATEGORIES).filter(k => k !== 'general');
  const acts = ACTIONS[kind] || ACTIONS.image;
  const s = Math.abs(step || 0);
  const idx = Math.floor(s / 2);
  if (s % 2 === 1) return adultSafe(acts[idx % acts.length]);
  return categoryQuery(kind, keys[idx % keys.length], Math.floor(idx / keys.length));
}
/* Map a short member request ("les", "bi pics", "ebony gifs", "twerking",
 * "shaking", "teasing", "sucking") onto an adult-only search query that
 * actually matches what the boss wants. Arbitrary longer queries are kept
 * verbatim after the underage scrub. */
const ACTION_WORDS = [
  ['twerk', 'twerking adult'],
  ['shak', 'shaking adult'],
  ['teas', 'teasing adult'],
  ['suck', 'sucking adult'],
  ['danc', 'adult dancer']
];
const COMMAND_VERBS_RE = /^(?:please\s+)?(?:download|give\s+me|send\s+me|show\s+me|get\s+me|find\s+me|fetch|play|watch)\s+/i;
function cleanPrompt(input){
  return adultSafe(String(input || '').replace(COMMAND_VERBS_RE, '').replace(/["'*_`]+/g, ' ')).replace(/\s+/g, ' ').trim();
}
function expandQuery(kind, input){
  const raw = cleanPrompt(input);
  if (!raw) return categoryQuery(kind || 'image', 'general', 0);
  const low = raw.toLowerCase();
  const res = resolveCategory(raw);
  let base = res.key ? categoryQuery(kind || 'image', res.key, 0) : raw;
  if (res.key) return base;
  /* Bare action word → exact adult action term for this kind */
  if (low.length <= 24){
    for (const [needle, phrase] of ACTION_WORDS){
      if (low.includes(needle)){
        const acts = ACTIONS[kind] || ACTIONS.image;
        return adultSafe(acts.find(a => a.includes(needle)) || phrase);
      }
    }
  }
  /* Short ethnic/orientation fragments inside a phrase */
  for (const [alias, key] of Object.entries(ALIASES)){
    if (new RegExp('\\b' + alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b').test(low)){
      const catQ = categoryQuery(kind || 'image', key, 0);
      return low.length <= 40 ? catQ : adultSafe(raw.replace(new RegExp('\\b' + alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b'), catQ));
    }
  }
  return base;
}
/* ── VARIED RESPONSES (no identical reply/video for the same prompt) ──
 * The boss: "videos same prompt like download <adult category> downloads
 * different responds not the same one". The same prompt asked twice must
 * hunt a DIFFERENT adult query, return a different result (global dedup
 * already blocks repeat URLs) and use different wording. All terms 18+. */
const VIDEO_ACKS = [
  '🎬 On it — pulling a fresh one for "{q}"…',
  '🎬 Searching now for "{q}", give me a second…',
  '🎬 Downloading a new "{q}" clip…',
  '🎬 Got you — finding "{q}"…',
  '🎬 Fresh pick coming up for "{q}"…'
];
const VIDEO_CAPTIONS = [
  '🎬 {q} — {title}',
  '🔥 {title} · {q}',
  '▶️ {q} — {title}',
  '✨ Fresh clip: {title}'
];
function responseVariant(kind, turn, vars){
  const arr = vars || VIDEO_ACKS;
  return arr[Math.abs(turn || 0) % arr.length];
}
function varyVideoQuery(input, turn){
  const base = expandQuery('video', input);
  const t = Math.abs(turn || 0);
  if (!t) return base;
  const acts = ACTIONS.video;
  const extras = [...acts, ...Object.keys(CATEGORIES).filter(k => k !== 'general').map(k => categoryQuery('video', k, t))];
  const extra = adultSafe(extras[t % extras.length]);
  if (base.toLowerCase().includes(extra.toLowerCase())) return base;
  return adultSafe(base + ' ' + extra);
}
function categoryListText(){
  return '🎯 *Adult categories* (18+ only — pick by name or `.cat <name>`):\n' +
    Object.entries(CATEGORIES).map(([k, v]) => '• ' + k + ' — ' + v.label).join('\n') +
    '\n\nExample: `.cat lesbian` · `.cat ebony` · `.cat bi` · `.cat off` (rotation)';
}

/* ── 2. GLOBAL MEDIA DEDUP — persisted across chats and restarts ─────── */
const SENT_MEDIA_FILE = path.join(__dirname, 'data', 'sent-media.json');
const DEDUP_CAP = 4000;
let seenUrls = new Set();
let lastSentUrl = null;
let dedupTimer = null;
try {
  const j = JSON.parse(fs.readFileSync(SENT_MEDIA_FILE, 'utf8'));
  if (j && Array.isArray(j.hashes)) seenUrls = new Set(j.hashes);
} catch (e) {}
function fingerprint(url){
  const s = String(url || '').trim().toLowerCase();
  if (!s) return '';
  try {
    const u = new URL(s);
    return crypto.createHash('sha1').update(u.host.replace(/^www\./, '') + u.pathname.replace(/\/$/, '')).digest('hex').slice(0, 16);
  } catch (e) {
    return crypto.createHash('sha1').update(s.split('?')[0].split('#')[0]).digest('hex').slice(0, 16);
  }
}
function saveDedup(){
  if (dedupTimer) return;
  dedupTimer = setTimeout(() => {
    dedupTimer = null;
    try {
      fs.mkdirSync(path.dirname(SENT_MEDIA_FILE), { recursive: true });
      fs.writeFileSync(SENT_MEDIA_FILE, JSON.stringify({ hashes: [...seenUrls].slice(-DEDUP_CAP), updatedAt: Date.now() }));
    } catch (e) {}
  }, 4000);
  if (dedupTimer.unref) dedupTimer.unref();
}
function isMediaSeen(url){ return seenUrls.has(fingerprint(url)); }
function markMediaSeen(url){
  const h = fingerprint(url);
  if (!h) return;
  seenUrls.add(h); lastSentUrl = h;
  if (seenUrls.size > DEDUP_CAP) seenUrls.delete(seenUrls.values().next().value);
  saveDedup();
}
/* Return the freshest candidates. Never returns an empty list when input
 * is non-empty: if EVERY candidate was already seen, rotates to the least
 * recently used ones (avoiding the immediately previous item when a
 * choice exists) — a member ask always gets something. */
function filterFreshMedia(list, max){
  const arr = Array.isArray(list) ? list.filter(u => typeof u === 'string' && u) : [];
  if (!arr.length) return [];
  const fresh = [];
  const used = [];
  for (const u of arr){
    if (isMediaSeen(u)) used.push(u);
    else fresh.push(u);
  }
  if (fresh.length) return fresh.slice(0, max || fresh.length);
  const rotated = used.filter(u => fingerprint(u) !== lastSentUrl);
  const out = (rotated.length ? rotated : used);
  return out.slice(0, max || out.length);
}
function dedupStats(){ return { seen: seenUrls.size, cap: DEDUP_CAP }; }

/* ── 3. WHATSAPP-DECODABLE GIF (GIF/WebP → H.264 MP4) ───────────────── */
function sniff(buf){
  if (!buf || buf.length < 12) return 'unknown';
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38) return 'gif';
  if (buf[4] === 0x66 && buf[5] === 0x74 && buf[6] === 0x79 && buf[7] === 0x70) return 'mp4';
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  if (buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF) return 'jpeg';
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47) return 'png';
  return 'unknown';
}
/* WhatsApp plays animated GIFs ONLY as MP4/H.264 with gifPlayback=true.
 * Sending GIF89a bytes with mimetype video/mp4 makes them undecodable —
 * the exact bug reported. Transcode on demand, keep RAM/disk tiny. */
async function gifToWhatsappMp4(buf, tmpDir){
  const kind = sniff(buf);
  if (kind === 'mp4') return buf;
  if (kind !== 'gif' && kind !== 'webp') throw new Error('GIF is not a decodable image/video (' + kind + ')');
  const dir = tmpDir || path.join(__dirname, 'data', 'media');
  fs.mkdirSync(dir, { recursive: true });
  const stamp = Date.now() + '-' + Math.random().toString(36).slice(2, 8);
  const ext = kind === 'gif' ? 'gif' : 'webp';
  const inFile  = path.join(dir, 'gifin-' + stamp + '.' + ext);
  const outFile = path.join(dir, 'gifout-' + stamp + '.mp4');
  try {
    fs.writeFileSync(inFile, buf);
    await new Promise((resolve, reject) => {
      execFile('ffmpeg', ['-y', '-i', inFile,
        '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2',
        '-t', '15', '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '26',
        '-pix_fmt', 'yuv420p', '-movflags', '+faststart', outFile],
        { timeout: 60000, maxBuffer: 2 * 1024 * 1024 },
        (err) => err ? reject(new Error('ffmpeg gif→mp4: ' + String(err.message).slice(0, 100))) : resolve());
    });
    const mp4 = fs.readFileSync(outFile);
    if (mp4.length < 100 || sniff(mp4) !== 'mp4') throw new Error('gif→mp4 produced invalid output');
    return mp4;
  } finally {
    try { fs.unlinkSync(inFile); } catch (e) {}
    try { fs.unlinkSync(outFile); } catch (e) {}
  }
}

/* ── 4. SIZE-BASED AUTOSEND SCHEDULE ────────────────────────────────── */
/* The boss: "after 10 people are in the group it starts low like 10
 * people 1 album + 1 video per day automatic but unlimited self request
 * as the group goes more and more only the timing changes like now it
 * will be mostly at after a couple of hours not to flood the group". */
function scheduleForSize(n){
  const size = Math.max(0, parseInt(n, 10) || 0);
  if (size < 10) return { active: false, minMembers: 10, gapMinutes: 720, kindSequence: ['image', 'video'], note: 'waiting for 10 members' };
  if (size < 20) return { active: true, minMembers: 10, gapMinutes: 720, kindSequence: ['image', 'video'], note: '1 album + 1 video per day' };
  if (size < 50) return { active: true, minMembers: 20, gapMinutes: 360, kindSequence: ['image', 'gif', 'video'], note: 'every ~6h' };
  if (size < 100) return { active: true, minMembers: 50, gapMinutes: 180, kindSequence: ['image', 'gif', 'video'], note: 'every ~3h' };
  return { active: true, minMembers: 100, gapMinutes: 120, kindSequence: ['image', 'gif', 'video'], note: 'every ~2h' };
}

/* ── 5. PROFESSIONAL INVITE FORMATTING ──────────────────────────────── */
/* Blank line between the group name and the link: WhatsApp treats the URL
 * as a standalone token and renders the group icon + preview card. */
function inviteLine(name, link){
  const n = String(name || 'Our WhatsApp Group').replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
  const l = String(link || '').trim();
  return l ? n + '\n\n' + l : n;
}
function inviteCard(name, link, intro){
  const head = intro ? String(intro).trim() + '\n\n' : '';
  return head + '✨ *' + String(name || 'Our WhatsApp Group').replace(/[\r\n]+/g, ' ').trim() + '* ✨\n\n' +
    String(link || '').trim() + '\n\n' +
    '👋 Tap the link above to join — see you inside!';
}

module.exports = {
  CATEGORIES, ACTIONS, ALIASES, adultSafe, cleanPrompt, resolveCategory, expandQuery, categoryQuery, infinityQuery, categoryListText,
  VIDEO_ACKS, VIDEO_CAPTIONS, responseVariant, varyVideoQuery,
  fingerprint, isMediaSeen, markMediaSeen, filterFreshMedia, dedupStats,
  sniff, gifToWhatsappMp4, scheduleForSize, inviteLine, inviteCard
};
