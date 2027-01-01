'use strict';
/* ═══════════════════════════════════════════════════════════════════════
 *  v93.0 SITE-ROTATOR — the everyday-forever drop schedule (the boss):
 *  "they alternate per site — either image, video or gif — they are sent
 *  in that hour, then rest the next hour, and send again … if it's an
 *  album in the images with 12 photos those photos are sent in that time
 *  period with a seconds difference."
 *
 *  HOW IT WORKS
 *  · The site roster comes from the scraper's /my-links (hot config),
 *    optionally narrowed by ROTATION_SITES (comma-separated name pieces).
 *  · Every hour, the roster splits into two alternating halves:
 *      hourIndex even → half A sends, half B rests
 *      hourIndex odd  → half B sends, half A rests
 *    so EVERY site sends in one hour, rests the next, sends again —
 *    exactly the boss's alternation, forever.
 *  · An ACTIVE site sends its type: image sites send an ALBUM (up to
 *    ROTATION_ALBUM_MAX photos, seconds apart — ROTATION_ITEM_GAP_MS
 *    ± jitter), gif sites up to 5 gifs, video sites 1-2 videos.
 *  · STRICTLY SEQUENTIAL: one item at a time, site by site — the same
 *    one-by-one rule the download queues follow. All sends pass through
 *    sendBuffer (activation + blacklist gates hold for scheduled drops).
 *  · State survives restarts in data/site-rotator.json.
 *
 *  ADMIN: !rotator on|off|status · ROTATION_ENABLED=0 env kills it.
 * ═══════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');
const { writeJSONAtomic } = require('./core/atomic');

const TZ_OFFSET_HOURS  = parseInt(process.env.TZ_OFFSET_HOURS || '2', 10);
const ITEM_GAP_MIN_MS  = Math.max(2000, parseInt(process.env.ROTATION_ITEM_GAP_MS || '8000', 10));
const ITEM_GAP_MAX_MS  = Math.max(ITEM_GAP_MIN_MS, parseInt(process.env.ROTATION_ITEM_GAP_MAX_MS || '15000', 10));
const ALBUM_MAX        = Math.max(1, parseInt(process.env.ROTATION_ALBUM_MAX || '12', 10));
const WAVE_MAX_ITEMS   = Math.max(1, parseInt(process.env.ROTATION_WAVE_MAX || '24', 10));
const VIDEO_PER_SITE   = Math.max(1, parseInt(process.env.ROTATION_VIDEOS_PER_SITE || '2', 10));
const GIF_PER_SITE     = Math.max(1, parseInt(process.env.ROTATION_GIFS_PER_SITE || '5', 10));
const STATE_FILE       = path.join(__dirname, 'data', 'site-rotator.json');

const state = {
    enabled: (process.env.ROTATION_ENABLED || '1') !== '0',
    lastHourKey: '',
    waves: 0,
    sent: 0,
    failed: 0,
    lastWave: null,
    rosterCache: null,          /* { at, sites: [...] } */
    rosterFilter: (process.env.ROTATION_SITES || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean)
};
let deps = null;
let timer = null;
let waveRunning = false;

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const jitterGap = () => ITEM_GAP_MIN_MS + Math.floor(Math.random() * (ITEM_GAP_MAX_MS - ITEM_GAP_MIN_MS));

function hourKey(){
    const d = new Date(Date.now() + TZ_OFFSET_HOURS * 3600 * 1000);
    return d.toISOString().slice(0, 13);
}
function hourIndex(){
    const d = new Date(Date.now() + TZ_OFFSET_HOURS * 3600 * 1000);
    return Math.floor(d.getTime() / 3600000);
}
function loadState(){
    try {
        const saved = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')) || {};
        Object.assign(state, saved);
        state.rosterCache = saved.rosterCache || null;
    } catch (e) { /* first boot */ }
}
function saveState(){
    try { writeJSONAtomic(STATE_FILE, state); } catch (e) { if (deps) deps.log('warn', 'rotator', 'save: ' + e.message); }
}

/* ── roster: scraper /my-links → [{slot,name,type,url}] every 6h ── */
async function getRoster(){
    const fresh = state.rosterCache && (Date.now() - state.rosterCache.at < 6 * 3600 * 1000);
    if (fresh) return state.rosterCache.sites;
    let sites = [];
    try {
        const axios = require('axios');
        const r = await axios.get(deps.scraperUrl() + '/my-links', { timeout: 30000 });
        const links = (r.data && (r.data.links || r.data)) || [];
        sites = (Array.isArray(links) ? links : [])
            .filter(l => l && l.enabled !== false && ['image', 'gif', 'video'].includes(String(l.type || 'image')))
            .map(l => ({ slot: l.slot, name: l.name || ('slot ' + l.slot), type: String(l.type || 'image'), url: l.url }));
    } catch (e) {
        if (deps) deps.log('warn', 'rotator', 'roster fetch failed: ' + e.message);
    }
    if (state.rosterFilter.length){
        sites = sites.filter(s => state.rosterFilter.some(f => String(s.name || '').toLowerCase().includes(f) || String(s.url || '').toLowerCase().includes(f)));
    }
    if (sites.length){
        state.rosterCache = { at: Date.now(), sites };
        saveState();
    }
    return sites;
}

/* the boss's alternation: hourIndex even → even indexes active, odd → odd */
function activeSites(sites, hIdx){
    return sites.filter((s, i) => (i + hIdx) % 2 === 0);
}

/* ── one wave: every ACTIVE site sends its share, strictly one item at a time ── */
async function runWave(){
    if (!deps || !state.enabled || waveRunning) return { ok: false, error: 'disabled/running' };
    const group = deps.targetGroup();
    if (!group || !deps.isActiveGroup(group)) return { ok: false, error: 'no active searcher group' };
    waveRunning = true;
    const summary = { at: new Date().toISOString(), sites: 0, sent: 0, failed: 0, items: [] };
    try {
        const sites = await getRoster();
        if (!sites.length) return { ok: false, error: 'no sites in roster' };
        const hIdx = hourIndex();
        const active = activeSites(sites, hIdx);
        /* v93.4.1 SETTLED QUERIES — the boss: "all the queries are settled,
         * the search queries are unpredictable." The wave query is now
         * DETERMINISTIC by hour: hourIndex % roster length — never random,
         * always predictable from the log, but varied enough that each wave
         * hunts different content. */
        const waveQ = ROTATION_QUERIES[hIdx % ROTATION_QUERIES.length] || 'trending';
        summary.query = waveQ;
        if (deps) deps.log('info', 'rotator', 'wave using settled query "' + waveQ + '" (' + active.length + ' active site(s), ' + (sites.length - active.length) + ' resting)');
        let budget = WAVE_MAX_ITEMS;
        for (const site of active){
            if (budget <= 0) break;
            try {
                const kind = site.type;
                const q = waveQ;   /* settled per-wave query — deterministic */
                if (kind === 'image'){
                    const r = await deps.searchImage(q, site.url);
                    const imgs = (r && r.images || []).slice(0, Math.min(ALBUM_MAX, budget));
                    summary.sites++;
                    for (const url of imgs){            /* the album — seconds apart */
                        try {
                            await deps.sendImage(group, url, '🖼 ' + (site.name || '') + ' drop');
                            summary.sent++; budget--; state.sent++;
                            summary.items.push({ site: site.name, kind, url: String(url).slice(0, 90) });
                        } catch (e) { summary.failed++; state.failed++; }
                        if (budget > 0) await sleep(jitterGap());
                        if (budget <= 0) break;
                    }
                } else if (kind === 'gif'){
                    const r = await deps.searchGif(q, site.url);
                    const gifs = (r && r.gifs || []).slice(0, Math.min(GIF_PER_SITE, budget));
                    summary.sites++;
                    for (const url of gifs){
                        try {
                            await deps.sendGif(group, url, '🎞 ' + (site.name || '') + ' drop');
                            summary.sent++; budget--; state.sent++;
                            summary.items.push({ site: site.name, kind, url: String(url).slice(0, 90) });
                        } catch (e) { summary.failed++; state.failed++; }
                        if (budget > 0) await sleep(jitterGap());
                        if (budget <= 0) break;
                    }
                } else {                                   /* video */
                    summary.sites++;
                    for (let i = 0; i < VIDEO_PER_SITE && budget > 0; i++){
                        try {
                            const vid = await deps.searchVideo(q + (i ? ' part ' + (i + 1) : ''), site.url);
                            if (vid && vid.ok && vid.mediaUrl){
                                await deps.sendVideo(group, vid, '🎬 ' + (vid.title || site.name || '') + ' drop');
                                summary.sent++; budget--; state.sent++;
                                summary.items.push({ site: site.name, kind, title: String(vid.title || '').slice(0, 90) });
                            } else { summary.failed++; state.failed++; }
                        } catch (e) { summary.failed++; state.failed++; }
                        if (budget > 0 && i < VIDEO_PER_SITE - 1) await sleep(jitterGap() * 2);
                    }
                }
            } catch (e) {
                summary.failed++;
                if (deps) deps.log('warn', 'rotator', site.name + ': ' + e.message);
            }
            await sleep(jitterGap());                     /* breathe between sites */
        }
        state.waves++;
        state.lastWave = summary;
        saveState();
        if (deps) deps.log('info', 'rotator', 'wave done — ' + summary.sent + ' sent / ' + summary.failed + ' failed across ' + summary.sites + ' site(s)');
        return { ok: true, ...summary };
    } finally {
        waveRunning = false;
    }
}

async function tick(){
    if (!state.enabled || waveRunning) return;
    const hk = hourKey();
    if (state.lastHourKey === hk) return;      /* one wave per hour */
    state.lastHourKey = hk;
    saveState();
    if (deps) deps.log('info', 'rotator', 'hourly wave starting (' + hk + ')');
    try { await runWave(); } catch (e) { if (deps) deps.log('error', 'rotator', 'wave: ' + e.message); }
}

/* ── generic query the scheduler uses for drops ──
 * v93.4.3 REAL QUERIES (the boss): statistically most-searched terms on
 * the slot sites, length words first so video waves resolve BIG files
 * (>5MB rule). Rides on top of each site's own niche URL. */
const ROTATION_QUERIES = (process.env.ROTATION_QUERIES || 'hd,full,amateur,compilation,top')
    .split(',').map(s => s.trim()).filter(Boolean);

function init(d){
    deps = d;
    deps.queries = deps.queries || (() => ({ image: ROTATION_QUERIES[0] || 'trending' }));
    loadState();
    if (state.groupJidDeprecated) delete state.groupJidDeprecated;
    if (deps.log) deps.log('info', 'rotator', 'site-rotator ready — ' + (state.enabled ? 'ON' : 'off') +
        ' · halves alternate hourly · album ' + ALBUM_MAX + ' photos ' + Math.round(ITEM_GAP_MIN_MS / 1000) + '-' + Math.round(ITEM_GAP_MAX_MS / 1000) + 's apart');
    timer = setInterval(() => { tick().catch(e => deps.log('error', 'rotator', 'tick: ' + e.message)); }, 60 * 1000);
    const api = {
        setEnabled(v){ state.enabled = !!v; saveState(); return state.enabled; },
        isEnabled(){ return !!state.enabled; },
        isRunning(){ return waveRunning; },
        status(){
            return {
                enabled: state.enabled, lastHourKey: state.lastHourKey, waves: state.waves,
                sent: state.sent, failed: state.failed, running: waveRunning,
                albumMax: ALBUM_MAX, gapSec: Math.round(ITEM_GAP_MIN_MS / 1000) + '-' + Math.round(ITEM_GAP_MAX_MS / 1000),
                waveMax: WAVE_MAX_ITEMS, roster: state.rosterCache ? state.rosterCache.sites.length : 0,
                filter: state.rosterFilter, lastWave: state.lastWave
            };
        },
        runWave,
        activeSites,
        _stop(){ if (timer) clearInterval(timer); timer = null; }
    };
    Object.assign(module.exports, api);
    return api;
}

module.exports = { init, activeSites, ROTATION_QUERIES };
