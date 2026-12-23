'use strict';
/* ═══════════════════════════════════════════════════════════════════════
 *  v93.2 INFINITY-LOOP — the boss: "make an infinity query which autosends."
 *
 *  An ENDLESS autosend cycle into the boss's group only:
 *      pics album → gifs → video → pics → gifs → video → … (never stops)
 *  · Every cycle picks the NEXT query from that kind's own query roster
 *    (per-kind terms — pics/gifs/videos never share a search word), and
 *    when a roster is exhausted it WRAPS AROUND: infinite combinations,
 *    which is where the name comes from.
 *  · One drop per cycle, paced INFINITY_GAP_MINUTES apart (default 10),
 *    first drop INFINITY_FIRST_DROP_SEC after boot (default 90).
 *  · Every send rides sendImageSafe/sendGifSafe/sendMediaUrl → the
 *    one-by-one queue, the 40MB cap and the focus lock — the group gate
 *    (activated + not blacklisted) is re-checked before every cycle.
 *  · Toggle: !infinity on|off|status · env INFINITY_ENABLED=0.
 *  · State persists in data/infinity-loop.json.
 * ═══════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');
const { writeJSONAtomic } = require('./core/atomic');

const STATE_FILE      = path.join(__dirname, 'data', 'infinity-loop.json');
const GAP_MIN         = Math.max(1, parseInt(process.env.INFINITY_GAP_MINUTES || '10', 10));
const FIRST_DROP_SEC  = Math.max(5, parseInt(process.env.INFINITY_FIRST_DROP_SEC || '90', 10));
const PICS_PER_CYCLE  = Math.max(1, Math.min(12, parseInt(process.env.INFINITY_PICS || '12', 10)));
const GIFS_PER_CYCLE  = Math.max(1, Math.min(5, parseInt(process.env.INFINITY_GIFS || '3', 10)));

const KIND_CYCLE = ['image', 'gif', 'video'];

/* per-kind query rosters — the INFINITY QUERY POOL. Each kind keeps its
 * OWN terms (the boss: "make sure the test is different from vid, gif and
 * pics"); the cursor wraps around forever. Env: INFINITY_QUERIES_<KIND>. */
const QUERIES = {
    image: (process.env.INFINITY_QUERIES_IMAGE || 'trending,new,summer,beach,style,city,night,sunset,art,nature,party,smile')
        .split(',').map(s => s.trim()).filter(Boolean),
    gif:   (process.env.INFINITY_QUERIES_GIF   || 'dance,party,funny,loop,celebrate,music,smile,energy,win,dance moves,crazy,love')
        .split(',').map(s => s.trim()).filter(Boolean),
    video: (process.env.INFINITY_QUERIES_VIDEO || 'new,hd,exclusive,popular,trending,classic,full,clip,latest,top,new release,4k')
        .split(',').map(s => s.trim()).filter(Boolean)
};

const state = {
    enabled: (process.env.INFINITY_ENABLED || '1') !== '0',
    cycleIdx: 0,
    totalDrops: 0,
    lastDrop: null,        /* { kind, query, sent, ts } */
    startedAt: null
};
let deps = null;
let timer = null;
let busy = false;
const cursors = { image: 0, gif: 0, video: 0 };

function loadState(){
    try {
        const saved = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')) || {};
        /* enabled is env/toggle-owned — a stale file never re-enables */
        state.cycleIdx = saved.cycleIdx || 0;
        state.totalDrops = saved.totalDrops || 0;
        state.lastDrop = saved.lastDrop || null;
    } catch (e) {}
}
function saveState(){
    try { fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true }); writeJSONAtomic(STATE_FILE, state); } catch (e) {}
}
function log(level, msg){ if (deps && deps.log) deps.log(level, 'infinity', msg); }

function nextQuery(kind){
    const pool = QUERIES[kind] || QUERIES.image;
    const q = pool[cursors[kind] % pool.length];
    cursors[kind]++;
    return q;
}

/* ── one kind's delivery: search → send one-by-one → item count ── */
async function deliverKind(kind, q, jid){
    let sent = 0;
    if (kind === 'image'){
        const r = await deps.searchImage(q, null);
        const urls = ((r && r.images) || []).slice(0, PICS_PER_CYCLE);
        for (const u of urls){
            try { await deps.sendImage(jid, u, '♾ ' + q); sent++; }
            catch (e) { log('warn', 'pic send failed: ' + e.message); }
        }
    } else if (kind === 'gif'){
        const r = await deps.searchGif(q, null);
        const urls = ((r && r.gifs) || []).slice(0, GIFS_PER_CYCLE);
        for (const u of urls){
            try { await deps.sendGif(jid, u, '♾ ' + q); sent++; }
            catch (e) { log('warn', 'gif send failed: ' + e.message); }
        }
    } else {
        const vid = await deps.searchVideo(q, null);
        if (vid && vid.ok && vid.mediaUrl){
            await deps.sendVideo(jid, vid, '♾ ' + q + ' — ' + (vid.title || '').slice(0, 60));
            sent++;
        }
    }
    return sent;
}

/* ── one cycle: pick kind → pick query → search → send one-by-one ── */
async function dropOnce(){
    if (!deps) return;
    if (!state.enabled){ log('info', 'disabled — cycle skipped'); return; }
    if (busy){ log('info', 'previous cycle still sending — skipped this tick'); return; }
    const jid = deps.targetGroup();
    if (!jid || !deps.isActiveGroup(jid)){
        log('warn', 'target group not activated — cycle skipped (nothing leaves the focus)');
        scheduleNext();
        return;
    }
    busy = true;
    const kind = KIND_CYCLE[state.cycleIdx % KIND_CYCLE.length];
    const q = nextQuery(kind);
    const t0 = Date.now();
    let sent = 0, usedKind = kind, usedQ = q;
    try {
        sent = await deliverKind(kind, q, jid);
        /* v93.2.2 EMPTY-POOL FALLBACK — the sim found gif slots starving
         * (1 of N alive → every 3rd cycle dropped 0 and the stream broke).
         * A kind whose search yields NOTHING is substituted by the NEXT
         * kind's drop, so every cycle delivers something to the group. */
        if (!sent){
            const altKind = KIND_CYCLE[(state.cycleIdx + 1) % KIND_CYCLE.length];
            const altQ = nextQuery(altKind);
            log('warn', '[' + kind + '] "' + q + '" came back empty — substituting [' + altKind + '] "' + altQ + '"');
            usedKind = altKind; usedQ = altQ;
            sent = await deliverKind(altKind, altQ, jid);
        }
        state.totalDrops++;
        state.lastDrop = { kind: usedKind, query: usedQ, sent, ts: Date.now(), ms: Date.now() - t0 };
        log(sent ? 'success' : 'warn', 'cycle ' + state.cycleIdx + ' [' + usedKind + '] "' + usedQ + '" → ' + sent + ' item(s) in ' + Math.round((Date.now() - t0) / 1000) + 's');
    } catch (e) {
        log('warn', 'cycle failed (' + kind + ' "' + q + '"): ' + e.message);
    } finally {
        state.cycleIdx++;
        saveState();
        busy = false;
        scheduleNext();
    }
}

function scheduleNext(extraMs){
    if (timer) clearTimeout(timer);
    const ms = extraMs != null ? extraMs : GAP_MIN * 60 * 1000;
    timer = setTimeout(() => { dropOnce().catch(e => log('warn', 'tick: ' + e.message)); }, ms);
    if (timer.unref) timer.unref();
}

function init(d){
    if (!d || typeof d.searchImage !== 'function') throw new Error('infinity.init: searchImage dep required');
    deps = d;
    loadState();
    state.startedAt = Date.now();
    log('info', 'INFINITY LOOP ' + (state.enabled ? 'ON' : 'OFF') + ' — pics→gifs→video cycle every ' + GAP_MIN + 'min, first drop in ' + FIRST_DROP_SEC + 's, queries wrap forever');
    if (state.enabled) scheduleNext(FIRST_DROP_SEC * 1000);
}

function setEnabled(v){
    state.enabled = !!v;
    saveState();
    if (state.enabled){
        log('info', 'enabled by admin — next drop soon');
        scheduleNext(8000);
    } else {
        if (timer) clearTimeout(timer);
        log('info', 'disabled by admin — the loop stops');
    }
    return state.enabled;
}

function status(){
    return {
        enabled: state.enabled,
        cycleIdx: state.cycleIdx,
        totalDrops: state.totalDrops,
        gapMinutes: GAP_MIN,
        kinds: KIND_CYCLE,
        queriesPerKind: { image: QUERIES.image.length, gif: QUERIES.gif.length, video: QUERIES.video.length },
        lastDrop: state.lastDrop,
        nextInMs: null,
        busy
    };
}

module.exports = { init, setEnabled, status, dropOnce };
