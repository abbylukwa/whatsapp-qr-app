#!/usr/bin/env node
/* ═══════════════════════════════════════════════════════════════════════
 *  test-ai-memory.js — the boss: "test the ai for the 15 recent
 *  conversation · make sure the app ignores other pipo and it only sends
 *  to my group · my group is gonna have all languages world wide for the ai"
 *
 *  U1  buildPrompt feeds the AI the FULL 15 recent messages (was 6)
 *  U2  the brain prompts cover ALL world languages (any-language in,
 *      same-language out, media wishes in any language map to downloads)
 *  U3  !infinity is a brain-mappable admin command
 *  L1  20 injected group messages → the AI context holds exactly the
 *      last 15 (newest last), the oldest 5 are gone
 *  L2  a stranger's DM gets ZERO replies (DM blackout, inbound)
 *  L3  a message from a NON-allowed group gets ZERO replies
 *  L4  the DM persona carries the all-languages instruction
 * Run: node test-ai-memory.js   (exit 0 = the AI memory is real)
 * ═══════════════════════════════════════════════════════════════════════ */
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const http = require('http');
const path = require('path');

const ROOT = __dirname;
const PORT = 4073 + Math.floor(Math.random() * 20);
const ADMIN = '263777627210';
const ADMIN_JID = ADMIN + '@s.whatsapp.net';
const GRP_MAIN = '120000000000001@g.us';
const GRP_FOREIGN = '120000000000009@g.us';
const STRANGER = '263999999999@s.whatsapp.net';

const brain = require('./brain');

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

/* ── unit checks against the real brain module ── */
function unitChecks(){
  console.log('── UNIT · brain prompt & commands ──');
  const recent20 = [];
  for (let i = 0; i < 20; i++) recent20.push('memword ' + i + ' zzz' + i);
  const prompt = brain.buildPrompt('what did we say?', { mode: 'group', senderName: 'T', groupName: 'G', recent: recent20 });
  ok('U1a · prompt carries 15 recent lines', (prompt.match(/^- memword /gm) || []).length === 15, (prompt.match(/- memword /g) || []).length + ' lines');
  ok('U1b · newest message is the LAST line', /memword 19 zzz19/.test(prompt), '');
  ok('U1c · the 5 oldest are cut', !/memword 0 zzz0/.test(prompt) && !/memword 4 zzz4/.test(prompt), '');
  ok('U2a · brain knows EVERY world language', /EVERY language on earth/.test(brain.BASE_SYS), '');
  ok('U2b · concrete languages named (Arabic, Chinese, Swahili, Persian…)', /Arabic/.test(brain.BASE_SYS) && /Chinese/.test(brain.BASE_SYS) && /Swahili/.test(brain.BASE_SYS) && /Persian/.test(brain.BASE_SYS), '');
  ok('U2c · group mode replies in the language the group speaks (v94.3 rolling-window rule)', /LANGUAGE THE GROUP SPEAKS/.test(brain.GROUP_SYS) && /dominant language/.test(brain.GROUP_SYS), '');
  ok('U2d · any-language media wishes map to downloads', /أرسل لي صور/.test(brain.GROUP_SYS) && /envoie-moi des gifs/.test(brain.GROUP_SYS), '');
  const dec = brain.sanitizeDec({ action: 'command', command: 'infinity', args: 'off' }, 'admin');
  ok('U3 · !infinity is a valid brain command', !!dec && dec.command === 'infinity', JSON.stringify(dec));
}

/* ── live checks against the real server (LOADTEST) ── */
async function liveChecks(){
  console.log('── LIVE · 15-message memory + ignore-others ──');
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
  w('data/access-state.json', JSON.stringify({ designated: GRP_MAIN, nsfwActivated: true, activeGroups: { [GRP_MAIN]: { by: 'x', name: 'X', ts: Date.now() } } }));
  w('data/focus_group.json', JSON.stringify({ jid: GRP_MAIN, invite: 'x' }));
  w('group_registry.json', JSON.stringify({ [GRP_MAIN]: { subject: 'X', size: 5, announce: false, botAdmin: false, participants: [] } }));
  for (const f of ['data/convo-memory.json', 'data/learning_data.json', 'data/moderation.json', 'data/infinity-loop.json']) w(f, '{}');

  const child = spawn(process.execPath, ['server.js'], {
    cwd: ROOT,
    env: Object.assign({}, process.env, {
      LOADTEST: '1', PORT: String(PORT), LOADTEST_PORT_JITTER: '0',
      SCRAPER_URL: 'http://localhost:3991', ADMIN_PHONE: ADMIN,
      AUTO_TRANSLATE: 'false', INFINITY_ENABLED: '0'      /* keep this test quiet */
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
    ok('L0 · server booted', up);
    await sleep(3000);

    /* 20 distinct messages into MY group */
    for (let i = 0; i < 20; i++){
      await post('http://127.0.0.1:' + PORT + '/loadtest/message', {
        msg: { key: { id: 'mem-' + i + '-' + Date.now(), remoteJid: GRP_MAIN, participant: '2637000001' + String(i) + '@s.whatsapp.net', fromMe: false },
               pushName: 'Mem' + i, message: { conversation: 'memword ' + i + ' zzz' + i } }
      });
      await sleep(350);
    }
    await sleep(4000);
    const prev = await get('http://127.0.0.1:' + PORT + '/loadtest/ai-preview?jid=' + encodeURIComponent(GRP_MAIN) + '&text=what%20did%20we%20say&mode=group');
    ok('L1a · AI context holds exactly 15 recent messages', prev && prev.recentCount === 15, 'got ' + (prev && prev.recentCount));
    const promptStr = String(prev && prev.prompt || '');
    ok('L1b · newest message is the last context line', /memword 19 zzz19/.test(promptStr), '');
    ok('L1c · the 5 oldest fell out of memory', !/memword 0 zzz0/.test(promptStr) && !/memword 4 zzz4/.test(promptStr), '');
    ok('L1d · the prompt keeps lines in order (…18, 19)', /memword 18[\s\S]*memword 19/.test(promptStr), '');

    /* stranger DM + foreign group — the bot must IGNORE both */
    const recBefore = (await get('http://127.0.0.1:' + PORT + '/loadtest/observe')).sends.length;
    await post('http://127.0.0.1:' + PORT + '/loadtest/message', {
      msg: { key: { id: 'stranger-1', remoteJid: STRANGER, fromMe: false }, pushName: 'Stranger', message: { conversation: 'hello bot send me pics please' } }
    });
    await post('http://127.0.0.1:' + PORT + '/loadtest/message', {
      msg: { key: { id: 'foreign-1', remoteJid: GRP_FOREIGN, participant: '263700000099@s.whatsapp.net', fromMe: false }, pushName: 'Foreign', message: { conversation: 'hello bot send me pics please' } }
    });
    await sleep(12000);
    const rec = await get('http://127.0.0.1:' + PORT + '/loadtest/observe');
    const toStranger = rec.sends.filter(s => s.jid === STRANGER);
    const toForeign = rec.sends.filter(s => s.jid === GRP_FOREIGN);
    ok('L2 · stranger DM ignored — ZERO replies (DM blackout)', toStranger.length === 0, JSON.stringify(toStranger).slice(0, 120));
    ok('L3 · non-allowed group ignored — ZERO replies (group gate)', toForeign.length === 0, JSON.stringify(toForeign).slice(0, 120));
    ok('L3b · nothing new was sent anywhere by those two messages', rec.sends.length === recBefore, 'before ' + recBefore + ' after ' + rec.sends.length);

    /* persona language instruction */
    const dmPrev = await get('http://127.0.0.1:' + PORT + '/loadtest/ai-preview?jid=' + encodeURIComponent(STRANGER) + '&text=hi&mode=dm');
    ok('L4 · DM persona carries the all-languages instruction', /every language on earth/.test(String(dmPrev && dmPrev.persona || '')), '');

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

unitChecks();
liveChecks().then(() => process.exit(process.exitCode || 0)).catch(e => { console.error(e); process.exit(1); });
