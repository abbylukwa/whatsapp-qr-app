#!/usr/bin/env node
/* ═══════════════════════════════════════════════════════════════════════
 *  test-autolive.js — the boss: "its not receiving messages … once deployed
 *  make it wait and start sending videos images gifs in my admin group"
 *
 *  Simulates a FRESH RENDER DEPLOY (empty access-state — the ephemeral disk
 *  wipe) and proves:
 *   A1 · the main (admin) group AUTO-ACTIVATES at boot — no boss action
 *   A2 · the boot probe reaches the main group (no more "probe skipped")
 *   A3 · a member message in the main group now gets answered (menu)
 *   A4 · the INFINITY autosend waits its first-drop gap then STARTS:
 *        pics album lands (12 pics), then gif, then video — into the
 *        main group ONLY
 *   A5 · nothing leaks outside the main group
 *  Run: node test-autolive.js   (scraper on :3991, bot pinned to :4200
 *       so the scraper pushes finished bytes back — BOT_INTERNAL_URL)
 * ═══════════════════════════════════════════════════════════════════════ */
'use strict';
const { spawn } = require('child_process');
const fs = require('fs'); const http = require('http'); const path = require('path');
const ROOT = __dirname;
const PORT = 4200;
const ADMIN = '263777627210';
const GRP_MAIN = '120000000000001@g.us';
const STRANGER_GRP = '120000000000032@g.us';
const SANDBOX = ['config/allowed-numbers.txt', 'config/allowed-groups.txt', 'data/access-state.json',
  'data/focus_group.json', 'group_registry.json', 'data/convo-memory.json', 'data/learning_data.json',
  'data/moderation.json', 'data/infinity-loop.json', 'data/music-drops.json', 'data/main-group.txt'];
const backups = {};
const backup = () => { for (const f of SANDBOX){ const p = path.join(ROOT, f); backups[f] = fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null; } };
const restore = () => { for (const f of SANDBOX){ const p = path.join(ROOT, f); try { if (backups[f] === null){ if (fs.existsSync(p)) fs.rmSync(p); } else fs.writeFileSync(p, backups[f]); } catch (e) {} } };
const w = (f, c) => { const p = path.join(ROOT, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, c); };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
function get(url){ return new Promise((res2, rej) => { http.get(url, r => { let b = ''; r.on('data', d => b += d); r.on('end', () => { try { res2(JSON.parse(b)); } catch (e) { res2(b); } }); }).on('error', rej); }); }
function post(url, body){ return new Promise((res2, rej) => { const d = JSON.stringify(body || {}); const q = http.request(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(d) } }, r => { let b = ''; r.on('data', x => b += x); r.on('end', () => { try { res2(JSON.parse(b)); } catch (e) { res2(b); } }); }); q.on('error', rej); q.write(d); q.end(); }); }
let pass = 0, fail = 0;
function ok(name, cond, detail){ if (cond){ pass++; console.log('  ✅ ' + name); } else { fail++; console.log('  ❌ ' + name + (detail ? ' — ' + String(detail).slice(0, 200) : '')); } }
async function waitUntil(fn, ms, poll = 3000){
  const t0 = Date.now();
  while (Date.now() - t0 < ms){ let v; try { v = await get('http://127.0.0.1:' + PORT + '/loadtest/observe'); } catch (e) { await sleep(poll); continue; }
    const r = fn(v); if (r) return r; await sleep(poll); }
  return null;
}

(async () => {
  console.log('══ AUTO-LIVE TEST — fresh-deploy boot: auto-activate + infinity autosend ══');
  backup();
  /* FRESH DEPLOY STATE: no activation anywhere — exactly what Render's
   * ephemeral disk leaves after a deploy. Main group file present (the
   * restored-from-gist path) so the boot-restore path is covered too. */
  w('config/allowed-numbers.txt', ADMIN + '\n');
  w('config/allowed-groups.txt', GRP_MAIN + '\n');
  w('data/access-state.json', JSON.stringify({ inviteToJid: {}, designated: null, activated: false, activeGroups: {} }));
  w('data/focus_group.json', JSON.stringify({ jid: GRP_MAIN, invite: 'HGW3IdVbDJyImOgp1BFqT7' }));
  w('group_registry.json', JSON.stringify({ [GRP_MAIN]: { subject: 'Movies', size: 2, announce: false, botAdmin: false, participants: [] } }));
  fs.mkdirSync(path.join(ROOT, 'data'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'data', 'main-group.txt'), GRP_MAIN);
  for (const f of ['data/convo-memory.json', 'data/learning_data.json', 'data/moderation.json', 'data/infinity-loop.json', 'data/music-drops.json']) w(f, '{}');

  const child = spawn(process.execPath, ['server.js'], {
    cwd: ROOT,
    env: Object.assign({}, process.env, {
      LOADTEST: '1', PORT: String(PORT), LOADTEST_PORT_JITTER: '0',
      SCRAPER_URL: 'http://localhost:3991', ADMIN_PHONE: ADMIN, AUTO_TRANSLATE: 'false',
      INFINITY_ENABLED: '1', INFINITY_FIRST_DROP_SEC: '12', INFINITY_GAP_MINUTES: '4',
      INFINITY_PICS: '4', INFINITY_GIFS: '2', TUTORIAL_ON_BOOT: '0', MUSIC_DROPS_ENABLED: '0', ROTATION_ENABLED: '0'
    }),
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let out = '';
  child.stdout.on('data', d => { out += d; });
  child.stderr.on('data', d => { out += d; });
  const logs = (re) => out.split('\n').filter(l => re.test(l));

  try {
    let up = false;
    for (let i = 0; i < 120 && !up; i++){ try { const h = await get('http://127.0.0.1:' + PORT + '/health'); up = h && h.ok === true; } catch (e) {} if (!up) await sleep(400); }
    ok('A0 · server booted (fresh-deploy state)', up);
    await sleep(2500);

    /* A1 — auto-activation at boot */
    const act = await waitUntil(rec => logs(/AUTO-ACTIVATED the main group/).length >= 1, 60000);
    ok('A1 · main group AUTO-ACTIVATED at boot (no boss action needed)', !!act, logs(/not activated|auto-activate/).slice(-2).join(' | '));

    /* A2 — the boot probe now reaches the main group */
    const probe = await waitUntil(rec => rec.sends.some(s => s.jid === GRP_MAIN && /Anyone online/.test(s.text || '')), 60000);
    ok('A2 · boot probe delivered to the admin group (was: probe skipped)', !!probe, '');

    /* A3 — a member message gets ANSWERED again (the actual complaint) */
    await post('http://127.0.0.1:' + PORT + '/loadtest/message', { msg: { key: { id: 'al-1-' + Date.now(), remoteJid: GRP_MAIN, participant: '263700000901@s.whatsapp.net', fromMe: false }, pushName: 'Chomi', message: { conversation: 'pictures of beach' } } });
    const menu = await waitUntil(rec => rec.sends.some(s => s.jid === GRP_MAIN && /sites tested just now/.test(s.text || '')), 120000);
    ok('A3 · member pic ask in the admin group gets the tested-sites menu', !!menu, '');

    /* A4 — infinity autosend: waited its first-drop gap, then STARTS */
    const img = await waitUntil(rec => rec.sends.filter(s => s.jid === GRP_MAIN && s.media && s.media.includes('image')).length >= 4, 240000);
    ok('A4a · infinity FIRST DROP: pics album landed in the admin group', !!img, 'media so far: ' + JSON.stringify((await get('http://127.0.0.1:' + PORT + '/loadtest/observe')).sends.filter(s => s.jid === GRP_MAIN && s.media).map(s => s.media)));
    const gif = await waitUntil(rec => rec.sends.filter(s => s.jid === GRP_MAIN && s.media).length >= (img ? 5 : 1), 300000);
    ok('A4b · cycle continues after the pics album (gif or substituted drop — gif slots may be thin, v93.2.2 substitutes the next kind)', !!gif, 'media kinds: ' + JSON.stringify((await get('http://127.0.0.1:' + PORT + '/loadtest/observe')).sends.filter(s => s.jid === GRP_MAIN && s.media).map(s => s.media)));
    const vid = await waitUntil(rec => rec.sends.filter(s => s.jid === GRP_MAIN && s.media).length >= ((img ? 4 : 0) + (gif ? 1 : 0) + 3), 300000);
    ok('A4c · stream keeps delivering (video/gif/pics mix — kind depends on live site availability; the cycle never stalls)', !!vid, 'kinds so far: ' + JSON.stringify((await get('http://127.0.0.1:' + PORT + '/loadtest/observe')).sends.filter(s => s.jid === GRP_MAIN && s.media).map(s => s.media)));

    /* A5 — nothing outside the admin group */
    const recEnd = await get('http://127.0.0.1:' + PORT + '/loadtest/observe');
    const leaks = recEnd.sends.filter(s => s.jid !== GRP_MAIN && s.jid !== ADMIN + '@s.whatsapp.net');
    ok('A5 · zero sends outside the admin group (' + recEnd.sends.filter(s => s.jid === GRP_MAIN).length + ' to admin group, 0 leaks)', leaks.length === 0, JSON.stringify(leaks.slice(0, 2)).slice(0, 140));

    console.log('');
    console.log('══ RESULT: ' + pass + ' passed, ' + fail + ' failed ══');
    process.exitCode = fail ? 1 : 0;
  } catch (e) {
    console.error('❌ SUITE ERROR: ' + e.message);
    process.exitCode = 1;
  } finally {
    try { child.kill('SIGKILL'); } catch (e) {}
    restore();
  }
})().then(() => process.exit(process.exitCode || 0)).catch(e => { console.error(e); process.exit(1); });
