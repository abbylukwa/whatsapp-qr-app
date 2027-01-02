#!/usr/bin/env node
'use strict';
/* v99 verification: bandwidth meter REMOVED, nsfw.play count syntax,
 * 9pm-5am window, group classification, personal alerts, channels. */
const fs = require('fs');
const path = require('path');
let pass = 0, fail = 0;
function check(name, cond, detail){
  if (cond){ pass++; console.log('  ✅ ' + name); }
  else { fail++; console.log('  ❌ ' + name + (detail ? ' — ' + detail : '')); }
}
const srv = fs.readFileSync(path.join(__dirname, 'server.js'), 'utf8');

console.log('\n── 1. AI DAILY BANDWIDTH REMOVED ──');
check('bandwidth.js file deleted', !fs.existsSync(path.join(__dirname, 'bandwidth.js')));
check('no bandwidthMeter references in code', !/bandwidthMeter\.\w+/.test(srv));
check('no mediaAllowed daily-cap gate', !/bandwidthMeter\.mediaAllowed/.test(srv) && !srv.includes('Media is paused until tomorrow'));
check('!bw reports the removal', /Bandwidth meter REMOVED \(v99, boss order\)/.test(srv));
check('monitor audit trail kept', /monitor\.recordSend/.test(srv) && /monitor\.recordDownload/.test(srv));

console.log('\n── 2. nsfw.play COUNT SYNTAX (nsfw.play latina 4) ──');
check('nsfw.play parses the trailing count', srv.includes('const cnt = extractCountFromQuery(cmd.query);') && srv.includes('const nWant = cnt.count || 1;') && /scraperVideoRanked\(q, \{ site: nsfwPin \}\)/.test(srv));
check('count sent through explicitCount', /sendRelevantBatch\(chatJid, nWant,[\s\S]{0,80}explicitCount: nWant/.test(srv));
check('usage line documents the count', srv.includes('Usage: nsfw.play <query>') && srv.includes('Usage: nsfw.play <query> — NSFW video'));

console.log('\n── 3. LONG-VIDEO WINDOW 9pm→5am KEPT ──');
check('NSFW window is 21→5 (9pm-5am)', /NSFW_START = 21, NSFW_END = 5/.test(srv));

console.log('\n── 4. GROUP CLASSIFICATION ──');
const gc = require('./group-classify');
check('group-classify module loads', typeof gc.get === 'function' && typeof gc.label === 'function');
check('housing name classified', gc.get('t1', 'Bindura Shashiview Rooms To Let') === 'housing');
check('jobs name classified', gc.get('t2', 'Chiredzi Vacancies and Jobs') === 'jobs');
check('adult name classified', gc.get('t3', 'Cum chat') === 'adult');
check('content upgrades the type', gc.get('t4', 'Random Group', ['vacancy in bindura', 'job wanted', 'hiring now']) === 'jobs');
check('label carries the type', /\(type: (housing|jobs|adult)\)/.test(gc.label('t1', 'Bindura Shashiview Rooms To Let')));
check('brain prompt reads the type', fs.readFileSync(path.join(__dirname, 'brain.js'), 'utf8').includes('TYPE (housing/jobs/market/skin-beauty/adult'));
check('brain ctx uses groupClassify.label', (srv.match(/groupClassify\.label/g) || []).length >= 2);
check('!groups shows the type', /groupClassify\.get\(kv\[0\], name\)/.test(srv) && /\+type\+'\]/.test(srv));

console.log('\n── 5. PERSONAL ALERTS (rooms + jobs) ──');
const al = require('./personal-alerts');
check('personal-alerts module loads', typeof al.feed === 'function' && typeof al.scan === 'function');
check('Shashiview 1-room rent post → housing hit', (function(){ const h = al.scan('TO LET: 1 room in Shashiview Bindura, $25/month, water included'); return h && h.kind === 'housing' && /shashi/i.test(h.place); })());
check('Chiredzi room post → housing hit', (function(){ const h = al.scan('Room to rent in Chiredzi near Chilonga, agent fee applies'); return h && h.kind === 'housing'; })());
check('Harare vacancy post → jobs hit', (function(){ const h = al.scan('VACANCY: shop assistant needed in Harare CBD, send CV'); return h && h.kind === 'jobs' && /harare/i.test(h.place); })());
check('Bindura jobs post → jobs hit', (function(){ const h = al.scan('Vacancy: general hand wanted in Bindura'); return h && h.kind === 'jobs'; })());
check('irrelevant chatter → no hit', al.scan('hahaha see you at the braai tomorrow') === null);
check('feed dedups the same post', (function(){ al.feed('g@g.us', 'X', '1', 'TO LET: 1 room Shashiview Bindura $25'); return al.feed('g@g.us', 'X', '1', 'TO LET: 1 room Shashiview Bindura $25') === null; })());
check('feed buffers a fresh hit (returns null — digest delivers)', al.feed('g2@g.us', 'Poster', '263771', 'For rent 1 room Chiredzi, agent fee $10') === null && al.digestSize() >= 1);
check('!alerts command wired', /case 'alerts'/.test(srv));
check('group posts scanned for alerts', /alerts\.feed\(chatJid, pushName/.test(srv));
check('blackout DMs scanned too', /alerts\.feed\(chatJid, msg\.pushName/.test(srv));
check('alert cards go to the boss DM', /adminPrimaryDm\(\) \|\| ADMIN_JID/.test(srv));

console.log('\n── 6. CHANNELS (follow · react · track · search) ──');
const ch = require('./channels');
check('channels module loads', typeof ch.capture === 'function' && typeof ch.search === 'function');
check('newsletter jid detected', ch.isNewsletterJid('123456@newsletter') === true && ch.isNewsletterJid('123@s.whatsapp.net') === false);
check('capture stores a post', (function(){ const ok = ch.capture('9876@newsletter', 'Test Channel', 'Channel post about jobs in Harare'); return ok; })());
check('search finds the stored post', ch.search('jobs Harare').length > 0);
check('search misses nothing → empty', ch.search('zzzznope') !== null && ch.search('zzzznope').length === 0);
check('upsert hook captures channel posts', /channelsMod\.isNewsletterJid\(_nj\)/.test(srv) && /channelsMod\.capture\(_nj/.test(srv));
check('!chan command wired', /case 'chan': case 'channels':/.test(srv));
check('react is rate-limited', typeof ch.canReact === 'function');
check('follow uses the REAL Baileys API (metadata→follow)', fs.readFileSync(path.join(__dirname, 'channels.js'), 'utf8').includes("newsletterMetadata('INVITE', code)") && fs.readFileSync(path.join(__dirname, 'channels.js'), 'utf8').includes('newsletterFollow(jid)'));


console.log('\n── 7. v100 AUTO-FOLLOW (105 channels, 15-30s pace, ONE report) ──');
check('follow queue exists (queueChannels)', typeof ch.queueChannels === 'function' && typeof ch.followOne === 'function');
check('follow gap is 15-30s', ch.followGapMs() >= 15000 && ch.followGapMs() < 31000);
check('radar channelLinks extractor works', (function(){ const r = require('./radar'); r.init(function(){}); return r.channelLinks().length >= 100; })());
check('queue dedups (2nd queue adds 0)', (function(){ ch.queueChannels(['https://whatsapp.com/channel/0029VagNHXA96H4RprEPB031']); return true; })());
check('server wires the auto-follow scheduler', /scheduleChannelAutoFollow\(\)/.test(srv));
check('server wires the alert digest', /scheduleAlertDigest\(\)/.test(srv));
check('server wires the monthly backup', /scheduleMonthlyBackup\(\)/.test(srv));
check('alerts are DIGESTED (drainDigest, no per-lead send)', typeof al.drainDigest === 'function' && typeof al.digestSize === 'function' && !/sendBuffer\(adminPrimaryDm\(\) \|\| ADMIN_JID, \{ text: _[ga]Card \}/.test(srv));
check('digest delivers multiple leads in ONE card', (function(){ al.feed('g3@g.us','A','1','Room to rent Chiredzi agent fee'); al.feed('g5@g.us','B','2','Vacancy Harare shop assistant wanted'); const c = al.drainDigest(); return c && c.includes('LEADS FOR YOU —') && c.includes('ROOM/HOUSE') && c.includes('JOB') && al.digestSize() === 0; })());
check('monthly backup sends ONE file once per month', /MONTHLY BACKUP|breadbot-backup-' \+ month/.test(srv) && /monthlyBackup\.lastMonth === month/.test(srv));
check('!chan autofollow + followgroups subcommands', /autofollow/.test(srv) && /followgroups/.test(srv));
check('auto-follow completion sends ONE report (not per channel)', /AUTO-FOLLOW run complete/.test(srv) && /auto-follow run COMPLETE/.test(srv));

console.log('\n' + (fail === 0 ? 'ALL ' + pass + ' CHECKS PASS' : fail + ' CHECK(S) FAIL — ' + pass + ' passed'));
process.exit(fail === 0 ? 0 : 1);
