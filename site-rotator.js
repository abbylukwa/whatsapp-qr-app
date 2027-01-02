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
const v94 = require('./features-v94');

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
    lastWaveAt: 0,              /* v94.2: size-based wait between auto drops */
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
        const size = (typeof deps.groupSize === 'function') ? await deps.groupSize(group) : 100;
        const sched = v94.scheduleForSize(size);
        if (!sched.active) return { ok: false, error: 'group under 10 members — autosend waits' };
        /* v94.2: NEVER the same prompt twice. Every wave rotates a distinct
         * 18+ adult category/action query; no minor-coded words ever. */
        const waveQ = v94.infinityQuery('image', state.waves);
        summary.query = waveQ;
        /* 10-19 members → 1 album + 1 video per day (small, calm waves);
         * bigger groups unlock more items per wave. */
        const maxKinds = size < 20 ? 1 : size < 50 ? 2 : 3;
        let budget = size < 20 ? Math.min(2, WAVE_MAX_ITEMS) : WAVE_MAX_ITEMS;
        let kindsUsed = 0;
        for (const site of active){
            if (budget <= 0 || kindsUsed >= maxKinds) break;
            try {
                const kind = site.type;
                const q = v94.infinityQuery(kind, state.waves + active.indexOf(site));
                if (kind === 'image'){
                    /* v94.2: ONE ordered WhatsApp photo album, deduped —
                     * never a jumbled one-by-one 8-15s stream. */
                    const r = await deps.searchImage(q, site.url);
                    const imgs = v94.filterFreshMedia((r && r.images) || [], Math.min(ALBUM_MAX, budget));
                    if (!imgs.length) continue;
                    summary.sites++; kindsUsed++;
                    let sent;
                    if (typeof deps.sendAlbum === 'function'){
                        sent = await deps.sendAlbum(group, imgs, '🖼 ' + (site.name || '') + ' · ' + q, { max: imgs.length });
                    } else {
                        sent = 0;
                        for (const url of imgs){ try { await deps.sendImage(group, url, '🖼 ' + (site.name || '') + ' drop'); sent++; } catch(e){} }
                    }
                    summary.sent += sent; budget -= sent; state.sent += sent;
                    summary.items.push({ site: site.name, kind, query: q, count: sent });
                } else if (kind === 'gif'){
                    const r = await deps.searchGif(q, site.url);
                    const gifs = v94.filterFreshMedia((r && r.gifs) || [], Math.min(GIF_PER_SITE, budget));
                    summary.sites++; kindsUsed++;
                    for (const url of gifs){
                        try {
                            await deps.sendGif(group, url, '🎞 ' + (site.name || '') + ' · ' + q);
                            summary.sent++; budget--; state.sent++;
                            summary.items.push({ site: site.name, kind, query: q, url: String(url).slice(0, 90) });
                        } catch (e) { summary.failed++; state.failed++; }
                        if (budget > 0) await sleep(jitterGap());
                        if (budget <= 0) break;
                    }
                } else {                                   /* video */
                    /* v105.3: auto videos ride the 9pm–1am window only
                     * (boss rule) — a video site outside the window is
                     * SKIPPED (its turn passes; image/gif sites carry the
                     * wave). Asked-for member videos are never gated. */
                    if (typeof deps.nightVideoWindow === 'function' && !deps.nightVideoWindow()){
                        summary.skippedNight = (summary.skippedNight || 0) + 1;
                        continue;
                    }
                    summary.sites++; kindsUsed++;
                    const perSite = size < 20 ? 1 : VIDEO_PER_SITE;
                    for (let i = 0; i < perSite && budget > 0; i++){
                        try {
                            const vid = await deps.searchVideo(v94.infinityQuery('video', state.waves + i), site.url);
                            if (vid && vid.ok && vid.mediaUrl){
                                await deps.sendVideo(group, vid, '🎬 ' + (vid.title || site.name || '') + ' · ' + q);
                                summary.sent++; budget--; state.sent++;
                                summary.items.push({ site: site.name, kind, title: String(vid.title || '').slice(0, 90) });
                            } else { summary.failed++; state.failed++; }
                        } catch (e) { summary.failed++; state.failed++; }
                        if (budget > 0 && i < perSite - 1) await sleep(jitterGap() * 2);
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
        state.lastWaveAt = Date.now();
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
    if (state.lastHourKey === hk) return;      /* one check per hour */
    state.lastHourKey = hk;
    saveState();
    /* v94.2: size-based wait — never outpace the boss's 10-19 → 1 album +
     * 1 video/day schedule, 20-49 → 6h, 50-99 → 3h, 100+ → 2h. */
    const size = (typeof deps.groupSize === 'function') ? await deps.groupSize(deps.targetGroup()) : 100;
    const sched = v94.scheduleForSize(size);
    if (!sched.active) return;
    const waitMs = sched.gapMinutes * 60 * 1000;
    if (state.lastWaveAt && Date.now() - state.lastWaveAt < waitMs) {
        const leftMin = Math.ceil((waitMs - (Date.now() - state.lastWaveAt)) / 60000);
        if (deps) deps.log('info', 'rotator', 'waiting ' + leftMin + 'min (group ' + size + ' → ' + sched.gapMinutes + 'min gap)');
        return;
    }
    if (deps.mediaGateOpen && !deps.mediaGateOpen()) return;
    if (deps) deps.log('info', 'rotator', 'wave starting (' + hk + ', group ' + size + ' → ' + sched.gapMinutes + 'min gap)');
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
