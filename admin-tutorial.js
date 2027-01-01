'use strict';
/* ═══════════════════════════════════════════════════════════════════════
 *  v93.1 ADMIN TUTORIAL — the boss: "the bot is supposed to tell the admin
 *  how everything works and test it."
 *
 *  · buildTutorial() — the full how-it-works card: every member trigger,
 *    every admin trigger, every automatic behaviour, the safety rails.
 *  · runFunctionTest(deps) — AFTER the tutorial is sent, the bot tests its
 *    own functions ONE BY ONE (scraper, pics search, gif search, video
 *    search — each with a DIFFERENT kind-appropriate query — music feed,
 *    conversation memory, media queue, disk guard, site health) and
 *    returns a ✅/❌ card that goes straight to the admin.
 *  · Wiring (server.js): auto-sent after connect when TUTORIAL_ON_BOOT=1
 *    (default), and on demand via the admin command !tutorial.
 * ═══════════════════════════════════════════════════════════════════════ */

function buildTutorial(stats) {
  const st = stats || {};
  const line = '━━━━━━━━━━━━━━━━━━━━';
  return [
    '🤖 *BREADBOT — HOW EVERYTHING WORKS*',
    line,
    '*WHO I AM:* your WhatsApp searcher bot. I live ONLY in the searcher group you gave me — every DM is ignored, no matter who sends it (even yours). Commands work inside that group.',
    '',
    '*🔍 MEMBER TRIGGERS (dot commands, in the group):*',
    '• .search <words> — search everything THIS group ever posted (houses, links, anything). Example: .search houses',
    '• .links — every group invite link I have seen (I store them automatically)',
    '• .play <artist - song> mp3 — music (mp4 = video). Songs drop by themselves only on NEW releases, 3 random times a day',
    '• .nsfw.play <query> / .nsfw.see <query> / .nsfw.gif <query> — video / pics / gifs, straight to the best site (no menus — the bot picks PornPics for pics, XNXX for videos, PornHub GIFs for gifs; NSFW window 21:00-08:00 unless you activated the group)',
    '• next — continue the last search',
    '• help — this card in short form',
    '',
    '*👑 ADMIN TRIGGERS (bang commands, in the group):*',
    '• !broadcast <text> — text to ALL groups via the queue (2min apart, survives redeploys)',
    '• !broadcast pic|album|gif|video <query> [n] — media waves to ALL groups (sites auto-picked, task can take days)',
    '• !bc <caption> — send me ANY image/video with this caption: the EXACT same media goes to ALL groups · !bcat 18:30 <caption> = same but at that time',
    '• !broadcast status · pause · resume · cancel — control the queue',
    '• !where — the posting map: my members, DMs, which groups I post in / stay silent in / never touch',
    '• !queries — every auto-post query pool listed, so you verify the prompts',
    '• !join on — join the queued groups, 15-30s per link until ALL done (SILENT: no invites, no cards, no activation — !grouplist to activate, !promote to share links)',
    '• !all <text> or !bcdm <text> — same pacing to whitelisted DMs',
    '• !infinity on|off|status — THE ENDLESS AUTOSEND: pics album → gifs → video → … forever, into your group only',
    '• !tutorial — resend this card + rerun the function test',
    '• !status · !stats · !sitehealth — health dashboards',
    '• !sites / !site <name> — list / pin sources · !sched on|off|test|run|status — the video scheduler',
    '• !grouplist — silently pick which groups I activate · !nsfwgroup on|off',
    '• !observe on|off — silent listening window · !pause / !resume',
    '',
    '*🌍 LANGUAGES — all languages world wide:*',
    '• The AI understands and replies in ANY language your members use — Shona, Ndebele, Swahili, Arabic, French, Portuguese, Chinese, Hindi, Persian, Turkish, Spanish, Russian, Japanese… slang and mixed text too',
    '• Every answer comes back in the language of the person who asked; a download wish in any language maps to the same easy commands (send me a video / فيديو / 视频 / vidéo → the same hunt)',
    '',
    '*📡 WHAT RUNS BY ITSELF (everyday forever):*',
    '• INFINITY-LOOP — the endless autosend: a pics album, then gifs, then a video, then it starts over — forever, into your group only, one drop every ~10 min (each cycle uses the NEXT query of that kind, wrapping infinitely). Toggle: !infinity off',
    '• SITE-ROTATOR — your site roster splits into two halves; each hour ONE half drops (image sites: an album of up to 12 photos seconds apart · gif sites: up to 5 gifs · video sites: 1-2 videos), the other half RESTS, then they swap. Toggle: ROTATION_ENABLED=0',
    '• MUSIC-DROPS — 3 random hours a day I check the new-release feed; if there is a song I have NEVER sent, one drops. Nothing new = silence',
    '• SITE-HEALTH — every site is probed on its own kind of test (pics with a pics query, gifs with a gif query, videos with a video query). Dead sites are skipped automatically and revived when they come back',
    '• DEPLOY SELF-TEST — after every deploy I verify the links and report',
    '',
    '*🛡 SAFETY RAILS:*',
    '• ALL downloads run ONE BY ONE — never parallel',
    '• WhatsApp cap: 40MB per file (smaller for pics/gifs — WhatsApp recompresses anyway)',
    '• Free-disk is checked BEFORE every download (cache swept first if low); cache is cleared after every send',
    '• Every send passes the focus lock: admin + searcher group only',
    '',
    '*📊 CURRENT NUMBERS:*' ,
    '• Registry: ' + (st.registry || 0) + ' sites (alive: ' + (st.alive == null ? '?' : st.alive) + ')' +
      (st.registrySwaps != null ? ' · substituted so far: ' + st.registrySwaps : ''),
    '• Scraper: ' + (st.scraper || '?') + ' slots · memory: rolling 15 messages per group',
    line,
    'Now testing my own functions — results in the next message… ⏳'
  ].join('\n');
}

/* ── the after-tutorial function test — every function, one by one ── */
async function runFunctionTest(deps) {
  const d = deps;
  const results = [];
  async function check(name, fn) {
    const t0 = Date.now();
    try {
      const detail = await fn();
      results.push({ name, ok: true, detail: String(detail || '').slice(0, 90), ms: Date.now() - t0 });
    } catch (e) {
      results.push({ name, ok: false, detail: String(e.message || e).slice(0, 90), ms: Date.now() - t0 });
    }
  }

  await check('scraper reachable', async () => {
    const axios = require('axios');
    const r = await axios.get(d.scraperUrl() + '/ping', { timeout: 10000 });
    if (!r.data || r.data.ok !== true) throw new Error('bad ping response');
    return 'ping ok';
  });
  await check('PICS search (pics query)', async () => {
    const r = await d.searchImage('sunset beach', null);
    const n = (r && r.images ? r.images.length : 0);
    if (n < 1) throw new Error('0 results');
    return n + ' pics (query: sunset beach)';
  });
  await check('GIF search (gif query — different term)', async () => {
    const r = await d.searchGif('dance party', null);
    const n = (r && r.gifs ? r.gifs.length : 0);
    if (n < 1) throw new Error('0 results');
    return n + ' gifs (query: dance party)';
  });
  await check('VIDEO search (video query — different term)', async () => {
    /* v93.1a: unpinned roster queries first ('official trailer', 'new');
     * on vantage-blocked IPs (403 walls) fall back to a SLOT-PINNED video
     * search — the same function members use with !site pins. A scraper
     * "No results" 404 is reported honestly, never swallowed. */
    let lastErr = '';
    for (const q of ['official trailer', 'new']) {
      try {
        const r = await d.searchVideo(q, null);
        if (r && r.ok && r.mediaUrl) return (r.title || 'video').slice(0, 60) + ' (query: ' + q + ')';
        if (r && r.error) lastErr = String(r.error).slice(0, 80);
      } catch (e) {
        const body = e.response && e.response.data ? (e.response.data.error || e.response.data.message || '') : '';
        lastErr = (body ? 'scraper: ' + body : e.message).slice(0, 80);
      }
    }
    try {
      const r = await d.searchVideo('official trailer', 'NaijaXxx');
      if (r && r.ok && r.mediaUrl) return (r.title || 'video').slice(0, 60) + ' (query: official trailer · pinned slot)';
      lastErr = (r && r.error) ? String(r.error).slice(0, 80) : lastErr;
    } catch (e) {
      const body = e.response && e.response.data ? (e.response.data.error || e.response.data.message || '') : '';
      lastErr = (body ? 'scraper: ' + body : e.message).slice(0, 80);
    }
    throw new Error('no slot delivered a video from this vantage — ' + lastErr);
  });
  await check('music new-releases feed', async () => {
    const list = await d.newReleases(3);
    if (!list || !list.length) throw new Error('feed empty');
    return list.length + ' candidates, e.g. ' + String(list[0].title || '').slice(0, 40);
  });
  await check('conversation memory (rolling 15)', async () => {
    const lines = d.convoLines(d.mainGroup());
    if (!Array.isArray(lines)) throw new Error('memory not readable');
    return lines.length + ' message(s) stored';
  });
  await check('media queue (one-by-one)', async () => {
    const s = d.queueStats();
    if (!s || typeof s.maxActive !== 'number') throw new Error('stats missing');
    if (s.maxActive !== 1) throw new Error('concurrency ' + s.maxActive + ' — must be 1');
    return 'maxActive 1 ✓ · pending ' + (s.pending || 0);
  });
  await check('disk guard (free space)', async () => {
    const mb = d.diskFreeMB();
    if (mb == null) throw new Error('statfs unsupported');
    if (mb < 300) throw new Error('only ' + Math.round(mb) + 'MB free');
    return Math.round(mb) + 'MB free';
  });
  await check('site health (per-kind probes)', async () => {
    const s = d.siteHealth();
    if (!s) throw new Error('no status');
    return (s.alive == null ? 'sweep pending' : s.alive + ' alive') + ' / ' + s.total + ' sites';
  });
  await check('message send path (this card)', async () => {
    if (!d.sentOk) throw new Error('tutorial send failed');
    return 'tutorial delivered to admin';
  });

  const pass = results.filter(r => r.ok).length;
  const card = [
    '🧪 *FUNCTION TEST — ' + pass + '/' + results.length + ' OK*',
    '━━━━━━━━━━━━━━━━━━━━',
    ...results.map(r => (r.ok ? '✅' : '❌') + ' ' + r.name + ' — ' + r.detail + ' (' + r.ms + 'ms)'),
    '━━━━━━━━━━━━━━━━━━━━',
    pass === results.length ? 'All functions verified — I am fully operational.' :
      (results.filter(r => !r.ok).map(r => r.name).join(', ') + ' need attention — see the logs or !status.')
  ].join('\n');
  return { pass, total: results.length, card, results };
}

module.exports = { buildTutorial, runFunctionTest };
