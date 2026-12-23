#!/usr/bin/env node
/* ═══════════════════════════════════════════════════════════════════════
 *  test-infinity.js — the boss: "make an infinity query which autosends"
 *
 *  Boots the REAL server (LOADTEST + live scraper) with the infinity loop
 *  on a fast first drop, then proves:
 *    I1  the first cycle AUTOSENDS media into MY group (pics album)
 *    I2  every infinity send goes to MY group ONLY (never elsewhere)
 *    I3  !infinity off (admin, in-group) stops the loop — the OFF reply
 *        lands and no new drop fires after it
 * Run: node test-infinity.js
 * ═══════════════════════════════════════════════════════════════════════ */
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const http = require('http');
const path = require('path');

const ROOT = __dirname;
const PORT = 4095 + Math.floor(Math.random() * 20);
const ADMIN = '263777627210';
const ADMIN_JID = ADMIN + '@s.whatsapp.net';
const GRP_MAIN = '120000000000001@g.us';

let pass = 0, fail = 0;
function ok(name, cond, detail){
  if (cond){ pass++; console.log('  ✅ ' + name); }
  else { fail++; console.log('  ❌ ' + name + (detail ? ' — ' + String(detail).slice(0, 200) : '')); }
}
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
function get(url){
  return new Promise((resolve, reject) => {
    http.get(url, res => { let b = ''; res.on('data', d => b += d); res.on('end', () => { try { resolve(JSON.parse(b)); } catch (e) { resolve(b); } }); }).on('error', reject);
  });
}
function post(url, body){
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(body || {});
    const req = http.request(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } }, res => {
      let b = ''; res.on('data', d => b += d); res.on('end', () => { try { resolve(JSON.parse(b)); } catch (e) { resolve(b); } });
    });
    req.on('error', reject); req.write(data); req.end();
  });
}

async function main(){
  console.log('══ INFINITY TEST — booting the real server (LOADTEST + live scraper) ══');
  const SANDBOX = ['config/allowed-numbers.txt', 'config/allowed-groups.txt', 'data/access-state.json',
    'data/focus_group.json', 'group_registry.json', 'data/convo-memory.json', 'data/learning_data.json',
    'data/moderation.json', 'data/infinity-loop.json'];
  const backups = {};
  const backup = () => { for (const f of SANDBOX){ const p = path.join(ROOT, f); backups[f] = fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null; } };
  const restore = () => { for (const f of SANDBOX){ const p = path.join(ROOT, f); try { if (backups[f] === null){ if (fs.existsSync(p)) fs.rmSync(p); } else fs.writeFileSync(p, backups[f]); } catch (e) {} } };
  const w = (f, c) => { const p = path.join(ROOT, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, c); };

  backup();
  w('config/allowed-numbers.txt', ADMIN + '\n');
  w('config/allowed-groups.txt', GRP_MAIN + '\n');
  w('data/access-state.json', JSON.stringify({ designated: GRP_MAIN, nsfwActivated: true, activeGroups: { [GRP_MAIN]: { by: 'i', name: 'I', ts: Date.now() } } }));
  w('data/focus_group.json', JSON.stringify({ jid: GRP_MAIN, invite: 'i' }));
  w('group_registry.json', JSON.stringify({ [GRP_MAIN]: { subject: 'I', size: 5, announce: false, botAdmin: false, participants: [] } }));
  for (const f of ['data/convo-memory.json', 'data/learning_data.json', 'data/moderation.json', 'data/infinity-loop.json']) w(f, '{}');

  const t0 = Date.now();
  const child = spawn(process.execPath, ['server.js'], {
    cwd: ROOT,
    env: Object.assign({}, process.env, {
      LOADTEST: '1', PORT: String(PORT), LOADTEST_PORT_JITTER: '0',
      SCRAPER_URL: 'http://localhost:3991', ADMIN_PHONE: ADMIN, AUTO_TRANSLATE: 'false',
      INFINITY_ENABLED: '1', INFINITY_PICS: '4', INFINITY_GIFS: '2', INFINITY_GAP_MINUTES: '6', INFINITY_FIRST_DROP_SEC: '10', INFINITY_GAP_MINUTES: '1',
      TUTORIAL_ON_BOOT: '0'                       /* keep the tutorial out of this test's window */
    }),
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let out = '';
  child.stdout.on('data', d => { out += d; });
  child.stderr.on('data', d => { out += d; });

  try {
    let up = false;
    for (let i = 0; i < 100 && !up; i++){
      try { const h = await get('http://127.0.0.1:' + PORT + '/health'); up = h && h.ok === true; } catch (e) {}
      if (!up) await sleep(400);
    }
    ok('I0 · server booted (infinity ON, first drop +10s)', up);
    await sleep(2000);

    /* I1: wait up to 360s for the first pics album to land — the drop rides
     * the real scraper (my-links search budget ~40s) + the ONE-BY-ONE queue
     * (12 sequential downloads with push-back), so minutes are normal pacing */
    let firstDropAt = null;
    const deadline = Date.now() + 360000;
    while (Date.now() < deadline && !firstDropAt){
      await sleep(3000);
      const rec = await get('http://127.0.0.1:' + PORT + '/loadtest/observe');
      const media = rec.sends.filter(s => s.jid === GRP_MAIN && s.media && Date.now() - s.ts < 200000);
      if (media.length){ firstDropAt = media[0].ts; }
    }
    ok('I1 · infinity cycle AUTOSENT media into my group', !!firstDropAt,
       out.split('\n').filter(l => /infinity/i.test(l)).slice(-3).join(' | '));
    await sleep(4000);

    /* I2: every media send went to MY group only */
    const rec2 = await get('http://127.0.0.1:' + PORT + '/loadtest/observe');
    const mediaAll = rec2.sends.filter(s => s.media);
    const mediaOther = mediaAll.filter(s => s.jid !== GRP_MAIN);
    ok('I2 · infinity sends went to MY group ONLY (' + mediaAll.length + ' media, ' + mediaOther.length + ' elsewhere)',
       mediaAll.length > 0 && mediaOther.length === 0, JSON.stringify(mediaOther).slice(0, 120));

    /* I3: admin turns it off from inside the group */
    const offAt = Date.now();
    await post('http://127.0.0.1:' + PORT + '/loadtest/message', {
      msg: { key: { id: 'adm-off-' + offAt, remoteJid: GRP_MAIN, participant: ADMIN_JID, fromMe: false },
             pushName: 'Boss', message: { conversation: '!infinity off' } }
    });
    let offReply = false;
    for (let i = 0; i < 12 && !offReply; i++){
      await sleep(2500);
      const rec3 = await get('http://127.0.0.1:' + PORT + '/loadtest/observe');
      offReply = rec3.sends.some(s => s.jid === GRP_MAIN && /Infinity autosend OFF/.test(s.text || ''));
    }
    ok('I3a · !infinity off acknowledged in the group', offReply,
       out.split('\n').filter(l => /infinity/i.test(l)).slice(-2).join(' | '));

    /* no new drop for 80s — but DRAIN the in-flight drop first: an album
     * already delivering when !infinity off lands lands member-by-member
     * over minutes; wait until the count is stable (3 quiet checks), then
     * start the off-window. */
    const countNow = async () => (await get('http://127.0.0.1:' + PORT + '/loadtest/observe')).sends
      .filter(s => s.media && s.jid === GRP_MAIN).length;
    let quiet = 0, last = -1;
    for (let i = 0; i < 20 && quiet < 3; i++){
      await sleep(15000);
      const n = await countNow();
      if (n === last) quiet++; else { quiet = 0; last = n; }
    }
    const mediaBefore = await countNow();
    await sleep(80000);
    const mediaAfter = await countNow();
    ok('I3b · loop STOPPED — no new drop after !infinity off (' + mediaBefore + ' → ' + mediaAfter + ')',
       mediaAfter === mediaBefore, 'delta ' + (mediaAfter - mediaBefore));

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
}

main().then(() => process.exit(process.exitCode || 0)).catch(e => { console.error(e); process.exit(1); });
