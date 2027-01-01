'use strict';
/* ═══════════════════════════════════════════════════════════════════════
 *  v93.0 MUSIC-DROPS — the boss: "music only drops on new song releases
 *  only randomly and rarely like 3x a day, unless asked by the users from
 *  that specific group."
 *
 *  · THREE random hours a day (picked fresh every day, persisted) —
 *    never a fixed timetable, so drops look human.
 *  · At each drop hour it pulls the Audius trending/new-release feed
 *    (music.newReleases) and sends ONE track the bot has NEVER sent
 *    before (release gate: track id store, data/music-drops.json).
 *    Nothing new → silent skip, no filler message.
 *  · On-request music is untouched (.play keeps working for everyone).
 *  · Sends ride sendMediaUrl → sendBuffer, so activation/blacklist
 *    gates hold. One-by-one: a drop never runs while a wave runs.
 * ═══════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');
const { writeJSONAtomic } = require('./core/atomic');

const TZ_OFFSET_HOURS = parseInt(process.env.TZ_OFFSET_HOURS || '2', 10);
const DROPS_PER_DAY   = Math.max(1, Math.min(6, parseInt(process.env.MUSIC_DROPS_PER_DAY || '3', 10)));
const STATE_FILE      = path.join(__dirname, 'data', 'music-drops.json');
const SENT_IDS_MAX    = 800;

const state = {
    /* v93.4.1 BOSS ORDER: "remove autodownload music — just download stuff
     * you can get from the links currently there." Auto music drops now
     * DEFAULT OFF; the sites-only posting engines (infinity + rotator) are
     * the content pipeline. On-demand .play music is untouched. Re-enable
     * manually if ever wanted: MUSIC_DROPS_ENABLED=1 or the panel button. */
    enabled: (process.env.MUSIC_DROPS_ENABLED || '0') !== '0',
    dayKey: '',
    dropHours: [],
    doneHours: [],
    sentIds: [],           /* track ids already dropped (the "new releases only" gate) */
    lastDrop: null,
    totalDrops: 0,
    skippedNoNew: 0
};
let deps = null;
let timer = null;

function localHour(){
    return (new Date().getUTCHours() + TZ_OFFSET_HOURS) % 24;
}
function dayKey(){
    const d = new Date(Date.now() + TZ_OFFSET_HOURS * 3600 * 1000);
    return d.toISOString().slice(0, 10);
}
/* three random hours spread over the day — sorted, at least 3h apart */
function pickDropHours(){
    const hours = [];
    let guard = 0;
    while (hours.length < DROPS_PER_DAY && guard++ < 200){
        const h = Math.floor(Math.random() * 24);
        if (hours.every(x => Math.abs(x - h) >= 3)) hours.push(h);
    }
    if (!hours.length) hours.push(Math.floor(Math.random() * 24));
    return hours.sort((a, b) => a - b);
}
function loadState(){
    try {
        const saved = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')) || {};
        Object.assign(state, saved);
        /* v93.4.1: enabled is env/toggle-owned — a stale saved state NEVER
         * re-enables auto music after the boss's removal order (same rule
         * infinity-loop has used since v93.2). Default: OFF. */
        state.enabled = (process.env.MUSIC_DROPS_ENABLED || '0') !== '0';
        if (!Array.isArray(state.sentIds)) state.sentIds = [];
    } catch (e) { /* first boot */ }
}
function saveState(){
    try {
        if (state.sentIds.length > SENT_IDS_MAX) state.sentIds = state.sentIds.slice(-Math.round(SENT_IDS_MAX * 0.6));
        writeJSONAtomic(STATE_FILE, state);
    } catch (e) { if (deps) deps.log('warn', 'musicdrops', 'save: ' + e.message); }
}
function rollDay(){
    const today = dayKey();
    if (state.dayKey === today) return false;
    state.dayKey = today;
    state.dropHours = pickDropHours();
    state.doneHours = [];
    saveState();
    if (deps) deps.log('info', 'musicdrops', 'new day — drop hours (local): ' + state.dropHours.map(h => String(h).padStart(2, '0') + ':00').join(', '));
    return true;
}

async function tryDrop(forceHour){
    if (!deps || !state.enabled) return { ok: false, error: 'disabled' };
    const group = deps.targetGroup();
    if (!group || !deps.isActiveGroup(group)) return { ok: false, error: 'no active searcher group' };
    /* the "new releases only" gate: candidates the bot has never sent */
    let candidates = [];
    try { candidates = await deps.newReleases(15); }
    catch (e) { if (deps) deps.log('warn', 'musicdrops', 'feed: ' + e.message); return { ok: false, error: 'feed failed' }; }
    const fresh = candidates.filter(t => t && t.id && !state.sentIds.includes(t.id));
    if (!fresh.length){
        state.skippedNoNew++;
        saveState();
        if (deps) deps.log('info', 'musicdrops', 'no NEW release in the feed — silent skip (no filler message)');
        return { ok: false, skipped: 'no-new' };
    }
    const track = fresh[0];
    try {
        const r = await deps.getMusic(track.title, 'audio');
        if (r && r.ok && r.mediaUrl){
            await deps.sendAudio(group, r.mediaUrl, r.mimetype || 'audio/mpeg', '🎵 New drop: ' + (r.title || track.title).slice(0, 80));
            state.sentIds.push(track.id);
            state.totalDrops++;
            state.lastDrop = { at: new Date().toISOString(), title: track.title, id: track.id };
            saveState();
            if (deps) deps.log('success', 'musicdrops', 'dropped: ' + track.title.slice(0, 60));
            return { ok: true, title: track.title };
        }
        throw new Error(r && r.error ? String(r.error).slice(0, 60) : 'no result');
    } catch (e) {
        /* the fetch failed — do NOT mark the id as sent, next drop retries it */
        if (deps) deps.log('warn', 'musicdrops', 'drop failed: ' + e.message);
        return { ok: false, error: e.message };
    }
}

async function tick(){
    if (!state.enabled) return;
    rollDay();
    const h = localHour();
    if (!state.dropHours.includes(h) || state.doneHours.includes(h)) return;
    state.doneHours.push(h);
    saveState();
    if (deps) deps.log('info', 'musicdrops', 'drop hour ' + String(h).padStart(2, '0') + ':00 — checking for new releases');
    await tryDrop(h);
}

function init(d){
    deps = d;
    loadState();
    rollDay();                       /* restore/pick today's hours at boot */
    if (deps.log) deps.log('info', 'musicdrops', 'ready — ' + (state.enabled ? 'ON' : 'OFF (v93.4.1 boss order: no auto music — .play on demand still works)') + ' · ' + DROPS_PER_DAY +
        ' random drop(s)/day · today: ' + state.dropHours.map(x => String(x).padStart(2, '0') + ':00').join(', ') +
        ' · ' + state.sentIds.length + ' track(s) already sent');
    timer = setInterval(() => { tick().catch(e => deps.log('error', 'musicdrops', 'tick: ' + e.message)); }, 10 * 60 * 1000);
    const api = {
        setEnabled(v){ state.enabled = !!v; saveState(); return state.enabled; },
        isEnabled(){ return !!state.enabled; },
        status(){
            return {
                enabled: state.enabled, dayKey: state.dayKey,
                dropHours: state.dropHours, doneHours: state.doneHours,
                totalDrops: state.totalDrops, skippedNoNew: state.skippedNoNew,
                sentIds: state.sentIds.length, lastDrop: state.lastDrop
            };
        },
        tryDrop,
        _stop(){ if (timer) clearInterval(timer); timer = null; }
    };
    Object.assign(module.exports, api);
    return api;
}

module.exports = { init, tryDrop, pickDropHours };
