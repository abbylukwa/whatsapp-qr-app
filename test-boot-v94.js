#!/usr/bin/env node
'use strict';
/* Boot smoke test for v94 — stub scraper on 3991 + real server in LOADTEST. */
const http = require('http');
const { spawn } = require('child_process');
const PORT = 4097;

const stub = http.createServer((req, res) => {
  let body = '';
  req.on('data', d => body += d);
  req.on('end', () => {
    res.setHeader('Content-Type', 'application/json');
    if (req.url.startsWith('/status') || req.url.startsWith('/health') || req.url.startsWith('/ping')) return res.end(JSON.stringify({ ok:true, status:'ready' }));
    if (req.url.startsWith('/search')) return res.end(JSON.stringify({ ok:true, images:['https://cdn.example.com/1.jpg','https://cdn.example.com/2.jpg','https://cdn.example.com/3.jpg'] }));
    if (req.url.startsWith('/gif')) return res.end(JSON.stringify({ ok:true, gifs:['https://cdn.example.com/a.gif'] }));
    if (req.url.startsWith('/video') || req.url.startsWith('/video-ranked')) return res.end(JSON.stringify({ ok:true, mediaUrl:'https://cdn.example.com/v.mp4', title:'test', videoId:'t1' }));
    if (req.url.startsWith('/sites') || req.url.endsWith('-sites')) return res.end(JSON.stringify({ ok:true, sites:[] }));
    res.end(JSON.stringify({ ok:true }));
  });
});

function get(p){ return new Promise((resolve) => {
  http.get({ host:'127.0.0.1', port:PORT, path:p }, r => { let b=''; r.on('data',d=>b+=d); r.on('end',()=>{ try{resolve(JSON.parse(b));}catch(e){resolve(b);} }); }).on('error', e=>resolve({error:e.message}));
}); }

stub.listen(3991, '127.0.0.1', () => {
  const child = spawn(process.execPath, ['server.js'], {
    cwd: __dirname,
    env: Object.assign({}, process.env, {
      LOADTEST:'1', PORT:String(PORT), LOADTEST_PORT_JITTER:'0',
      SCRAPER_URL:'http://127.0.0.1:3991', ADMIN_PHONE:'263777627210',
      INFINITY_ENABLED:'0', TUTORIAL_ON_BOOT:'0', AUTO_TRANSLATE:'false'
    }),
    stdio:['ignore','pipe','pipe']
  });
  let out = '';
  child.stdout.on('data', d => out += d);
  child.stderr.on('data', d => out += d);
  const stop = () => { try{child.kill();}catch(e){} stub.close(); };
  const t = setTimeout(() => { console.error('BOOT TIMEOUT'); console.error(out.slice(-3000)); stop(); process.exit(1); }, 25000);
  (async () => {
    for (let i=0;i<50;i++){
      const p = await get('/ping');
      if (p && p.ok) break;
      await new Promise(r=>setTimeout(r,200));
    }
    const h = await get('/health');
    const g = await get('/admin/group-links');
    const inv = await get('/api/status');
    console.log('ping ok:', !!(await get('/ping')).ok);
    console.log('health:', h.ok, 'status:', h.status);
    console.log('group-links:', Array.isArray(g.links), g.links && g.links.length);
    console.log('v94 endpoint present:', typeof inv.join === 'object');
    console.log('boot errors:', (out.match(/Cannot access|ReferenceError|SyntaxError|TypeError/g) || []).length);
    if ((out.match(/Cannot access|ReferenceError|SyntaxError|TypeError/g) || []).length) console.error(out.slice(-3000));
    clearTimeout(t); stop();
    process.exit(h.ok ? 0 : 1);
  })();
});
