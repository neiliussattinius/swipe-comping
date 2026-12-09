// Swipe Comping: DOM wiring. Connects to LUNA, follows the open session, draws one track's takes
// stacked with the comp above them, and turns swipes into comp edits through logic.js.
// Every listener returned by onChange is kept so it can be released when things change.

const $ = (id) => document.getElementById(id);
const L = AddOnLogic;
const GUTTER = 150, MARKS_H = 18, BAR_H = 22, SIL_H = 26, CLIP_HEAD = 15;
let COMP_H = 72;                    // the comp row; its own height, set by dragging its lower edge
const RULER_H = MARKS_H + BAR_H;    // LUNA's markers, then the bar numbers
let SIL_TOP = RULER_H + COMP_H;     // the Silence strip, pinned under the comp row

// The working build can be installed in LUNA beside the release, under an id of its own containing
// "testing" (LUNA serves an Add On's page from a host named after its id): it says so on the page.
if (/testing/i.test(location.host)) {
  document.title = 'TestingSwipeComp';
  const tag = document.createElement('div');
  tag.textContent = window.TEST_BUILD ? `TEST BUILD ${window.TEST_BUILD}` : 'TEST BUILD';
  tag.style.cssText = 'position:fixed;right:10px;bottom:8px;z-index:50;padding:2px 8px;border-radius:3px;background:#b8860b;color:#111;font:700 11px system-ui,-apple-system,sans-serif;letter-spacing:.06em;pointer-events:none';
  document.body.append(tag);
}

// After an update installs while this page is open (the Update button is on this page), the page
// still runs the code it loaded with. Leaving it for LUNA's Timeline and coming back loads the new
// one (LUNA unloads a full page whenever it is left, unlike a side panel, which it keeps loaded
// while closed). So the page looks at the installed version every 15 s and, once it has changed,
// offers "Reload for <version>" where the Update button was.
function watchInstalled(id, mine, value) {
  const up = $('update');
  const check = async () => {
    const now = value(await luna.raw.get(`/gui/add_ons/${id}/version`).catch(() => undefined));
    if (typeof now !== 'string' || !now || now === mine) return;
    clearInterval(timer);
    up.textContent = `Reload for ${now}`;
    up.title = `Swipe Comping ${now} is installed; this page is still ${mine}. Reload it to use ${now} (or go to the Timeline and back).`;
    up.hidden = false;
    up.disabled = false;
    up.onclick = () => { if (!busy) location.reload(); };
  };
  const timer = setInterval(() => void check(), 15000);
  window.checkInstalled = check;   // for a test
}

// The installed version at the right of the header, so people can tell whether they have the
// latest, and an Update button when LUNA's Add On showcase lists a newer release of this Add On
// (LUNA reads the repo's latest release; its install_add_on downloads that and asks the user to
// replace this one). A test build says so instead, and skips the check.
// What's new in this release (L.WHATS_NEW): shown once, the first time this version opens on this
// computer, and any time from the version at the top right. Which version's list was last seen is
// kept in LUNA's preferences (it belongs to this computer, and an update empties the page's own
// browser storage), with the browser storage as a fallback.
const SEEN = 'whatsNewSeen', PREFS_CONTEXT = 'com.neilsattin.swipe_comp';
function showWhatsNew(onClose) {
  const w = L.WHATS_NEW;
  $('wnTitle').textContent = `What's new in Swipe Comping ${w.version}`;
  $('wnList').replaceChildren(...w.items.map(([head, text]) => {
    const li = document.createElement('li'), b = document.createElement('b');
    b.textContent = `${head}. `;
    li.append(b, keyNames(text));
    return li;
  }));
  $('whatsNew').hidden = false;
  $('wnClose').onclick = () => { $('whatsNew').hidden = true; onClose?.(); };
}
$('version').onclick = () => showWhatsNew();
$('version').title = "What's new in this version";
async function whatsNewOnce(mine) {
  if (L.WHATS_NEW.version !== mine) return;   // a list written for another release is never shown on its own
  const prefs = luna.preferences?.context?.(PREFS_CONTEXT);
  let seen;
  try { seen = prefs ? await prefs.get(SEEN) : undefined; } catch { seen = undefined; }
  if (seen === undefined || seen === null) { try { seen = localStorage.getItem(PREFS_CONTEXT + '.' + SEEN) ?? undefined; } catch { seen = undefined; } }
  if (seen === mine) return;
  showWhatsNew(() => {
    prefs?.set(SEEN, mine).catch(() => {});
    try { localStorage.setItem(PREFS_CONTEXT + '.' + SEEN, mine); } catch { /* LUNA's preferences hold it */ }
  });
}

async function showVersion() {
  const el = $('version'), up = $('update');
  if (/testing/i.test(location.host)) {
    el.textContent = `Swipe Comping test build${window.TEST_BUILD ? ` (${window.TEST_BUILD})` : ''}`;
    return;
  }
  const value = (r) => (r && typeof r === 'object' ? r.value : r);
  try {
    const id = (await luna.gui.thisInstance().catch(() => undefined))?.addOnId ?? L.STORE;
    const mine = value(await luna.raw.get(`/gui/add_ons/${id}/version`).catch(() => undefined));
    const latest = value(await luna.raw.get(`/gui/showcase/add_ons/${id}/version`).catch(() => undefined));
    if (typeof mine === 'string' && mine) {
      // Named in full, so anyone asked "which version are you on?" can read it off the page.
      el.textContent = `Swipe Comping ${mine}`;
      el.title = `This is Swipe Comping ${mine} (mention it when reporting a problem). Click to see what's new.`;
      watchInstalled(id, mine, value);
      void whatsNewOnce(mine);
    }
    if (!L.isNewerVersion(latest, mine)) return;
    up.textContent = `Update to ${latest}`;
    up.title = `Swipe Comping ${latest} is out (this is ${mine}). LUNA downloads it and asks to replace this one.`;
    up.hidden = false;
    up.onclick = async () => {
      up.disabled = true;
      try {
        await luna.raw.post('/gui/install_add_on', { id });
        setStatus(`LUNA is fetching Swipe Comping ${latest}: choose Replace when it asks.`);
      } catch (e) {
        setStatus(`Could not start the update (${e.message ?? e}): get it from LUNA's Add Ons showcase instead.`, 'error');
      } finally {
        up.disabled = false;
      }
    };
  } catch (e) {
    trace('version:', e.message ?? e);
  }
}

// Key names the way this computer says them: Cmd and Option on a Mac, Ctrl and Alt on Windows.
// (The keys themselves already work on both: the handlers take metaKey or ctrlKey, and altKey.)
const MAC = /Mac|iPhone|iPad/i.test(navigator.userAgentData?.platform || navigator.platform || navigator.userAgent || '');
const keyNames = (s) => (MAC ? s : s.replace(/\bCmd\b/g, 'Ctrl').replace(/\bOption\b/g, 'Alt'));
if (!MAC) {
  for (const el of document.querySelectorAll('[title]')) el.title = keyNames(el.title);
  const foot = document.querySelector('footer');
  if (foot) foot.textContent = keyNames(foot.textContent);
}

let luna, session, track, compLane;
let takes = [];
let segments = [];      // the saved comp list
let pending;            // a list being built, shown until LUNA has it
let preview;            // { list, rect? } while dragging: the comp as it would be, and a swipe's outline
let held;               // { next, count, opts }: a change waiting because the comp holds clips the page did not place
let stale = [];         // sections of the comp behind their take, warped again since they were copied (see checkStale)
let drag;
let view = { start: 0, end: 1 };
let scene;              // waveform columns gathered for the current view
let busy = false, rebindLater = false;
let sessionOffs = [], trackOffs = [], clipOffs = [];
const cache = new Luna.Waveforms();
let gatherTicket = 0, gatherFrame = 0, paintFrame = 0, headFrame = 0;

const release = (list) => { for (const u of list.splice(0)) { try { u(); } catch { /* already gone */ } } };

// A short log of what the page did and where a change stopped, to find out what went wrong:
// `swipeLog` in the page (the last 300 lines), read from a test script or the web inspector.
const swipeLog = [];
window.swipeLog = swipeLog;
function trace(...parts) {
  swipeLog.push(`${new Date().toISOString().slice(11, 23)} ${parts.join(' ')}`);
  if (swipeLog.length > 300) swipeLog.shift();
}

function setStatus(text, kind = '') {
  const el = $('status');
  if (el.textContent !== text) el.textContent = text;
  el.className = kind;
}

function summary() {
  if (!session) return 'No session open';
  if (!track) return session.name.value ?? '';
  const n = segments.length;
  const base = `${session.name.value} · ${track.name.value}: ${takes.length} take${takes.length === 1 ? '' : 's'} · comp ${n ? `${n} section${n === 1 ? '' : 's'}` : 'empty'}`;
  const off = unevenNote();
  if (off) return `${base} · ${off}`;
  if (!groupActive()) return base;
  const gaps = groupGaps();
  return `${base} · with ${mates.length} grouped track${mates.length === 1 ? '' : 's'}${gaps.length ? ` (${gaps.join('; ')})` : ''}`;
}

/** Why the group can't comp together, with every track's take count. */
function unevenNote() {
  if (!uneven.length) return '';
  const counts = [`this track ${leadTakeCount}`, ...uneven.map((m) => `${m.track.name.value} ${m.count}`)];
  return groupMode === 'edit'
    ? `can't comp: ${groupName()} has Edit on, and its tracks' takes don't match (${counts.join(', ')})`
    : `comping this track alone: grouped tracks comp together only when each has the same number of takes (${counts.join(', ')})`;
}

// ── comping a group ─────────────────────────────────────────────────────────────────────
// The rules: when LUNA links edits across the track's group (switched on, Edit
// ticked), its tracks comp only together, as Logic does with a group's Editing on: the same
// sections on every track, each from its own matching take. When the track is in a group that
// doesn't link edits (switched off, or no Edit), the page asks whether to comp the group
// together or this track alone. Either way the tracks comp together only when each has the same
// number of takes (Logic's rule); in a linked group that doesn't, the page comps nothing and
// says how to fix it. `mates` are the group's other comp-able tracks.
let mates = [];          // [{ track, lane, map }]: map = this track's take id -> the mate's take id
let uneven = [];         // [{ track, count }]: every grouped track, when their take counts don't all agree
let leadTakeCount = 0;
let groupOffs = [];
let groupMode = 'none';  // 'edit' (LUNA links edits: comp only together), 'ask' (the user chooses), 'none'
let groupNamesShown = [];
let groupInfo = [];      // this track's LUNA groups, from groupsOf: which link Mix (and so solo)
const groupName = () => (groupNamesShown.length ? groupNamesShown.join(' + ') : 'the group');

// The view settings (lane height, comp row height, waveform height) and a group's "comp together?"
// answer live in the session, in the page's session storage, outside the undo history: per track,
// and per LUNA group when comping one (L.viewRecord), so a single vocal and a drum group each keep
// their own. Never set: the defaults. They outlast updates of the Add On, which start each install
// with fresh, empty browser storage.
let LANE_H = L.LANE_DEFAULT;   // every take lane (and grouped track's comp row): drag the lower edge of any, in the name column
let groupRecord = '';           // this track's group's record (L.viewRecord), when it is in one
let viewShown = '';             // the record the view settings were last taken from
const storeValue = (record, field) => (session && record ? L.store(session).value(record, field).value : undefined);
const together = () => storeValue(groupRecord, 'together');
function chooseGroup(on) {
  if (!session || !groupRecord) return;
  L.keepInSession(session, groupRecord, 'together', on).catch((e) => setStatus(e.message ?? String(e), 'error')).finally(afterGroupChange);
}
/** The record whose view settings apply now: the group's while comping it together, else the track's. */
const viewRecordNow = () => (groupActive() && groupRecord ? groupRecord : track?.id ?? '');
/** Take the view settings from the record that applies now, when that changed (or `force`). */
function applyView(force = false) {
  const rec = viewRecordNow();
  if (!session || !rec || (!force && rec === viewShown)) return;
  viewShown = rec;
  const v = L.readView(storeValue(rec, 'view'));
  LANE_H = v.laneHeight;
  COMP_H = v.compHeight;
  SIL_TOP = RULER_H + COMP_H;
  waveZoom = v.waveHeight;
  scheduleGather();
  schedulePaint();
}
/** Save the view settings to the record that applies now, a moment after the last change, and
 *  never in the middle of a comp change. */
let viewSaveTimer;
function saveViewSoon() {
  clearTimeout(viewSaveTimer);
  viewSaveTimer = setTimeout(() => {
    if (busy) { saveViewSoon(); return; }
    const rec = viewRecordNow();
    if (!session || !rec) return;
    L.keepInSession(session, rec, 'view', { laneHeight: LANE_H, compHeight: COMP_H, waveHeight: waveZoom ?? null })
      .catch((e) => trace('view settings:', e.message ?? e));
  }, 400);
}
const groupActive = () => mates.length > 0 && (groupMode === 'edit' || together() === true);
/** A linked group whose takes don't match: the page comps nothing until that's fixed. */
const groupBlocked = () => groupMode === 'edit' && uneven.length > 0;

// The group view, as in Logic: comping a group, the takes area shows this track's takes, then
// each grouped track as a header row with its comp, followed by its takes when opened (click the
// header to open or close it). A swipe on any track's take comps the whole group: the comp list
// is kept in this track's take ids, and a grouped track's take stands for the take it matches.
// A dark band above each grouped track's header row marks where the previous track's takes end.
const GROUP_GAP = 14;
let opened = new Set();   // grouped tracks shown open (track ids); closed by default
let leadClosed = false;   // comping a group: this track's takes hidden under its header
const HEAD_H = 44;        // that header's height
/**
 * The rows of the takes area, each with its `top` and `h`: { kind: 'take', track, take, lead },
 * { kind: 'mate', mate, gap }, or, comping a group, { kind: 'leadHead' } first: this track's own
 * header, which opens and closes its takes and has its own small Solo, like the grouped tracks'.
 */
function rowsOf() {
  const group = groupActive();
  const rows = group ? [{ kind: 'leadHead', h: HEAD_H }] : [];
  if (!group || !leadClosed) rows.push(...takes.map((take) => ({ kind: 'take', track, take, lead: take })));
  if (group) {
    for (const m of mates) {
      rows.push({ kind: 'mate', mate: m, gap: GROUP_GAP });
      if (!opened.has(m.track.id)) continue;
      for (const lead of takes) {
        const take = session.playlists.byId(m.map.get(lead.id));
        if (take) rows.push({ kind: 'take', track: m.track, take, lead, mate: m });
      }
    }
  }
  let y = 0;
  for (const r of rows) { y += r.gap ?? 0; r.top = y; r.h ??= LANE_H; y += r.h; }
  return rows;
}
const rowsHeight = (rows) => (rows.length ? rows[rows.length - 1].top + rows[rows.length - 1].h : 0);
function rowAt(e) {
  const y = localY(e, takesCanvas);
  return rowsOf().find((r) => y >= r.top && y < r.top + r.h);   // undefined in a band between tracks
}

/** Mates with no matching take for a take the comp uses, as "BGV 2: no match for T5". */
function groupGaps() {
  const used = [...new Set(segments.map((s) => s.take))];
  return mates.flatMap((m) => {
    const missing = used.filter((id) => !m.map.has(id)).map((id) => nameOf(id));
    return missing.length ? [`${m.track.name.value}: no take matching ${missing.join(', ')}`] : [];
  });
}

async function refreshGroup() {
  const forTrack = track;
  if (!session || !forTrack) { mates = []; uneven = []; groupMode = 'none'; groupInfo = []; afterGroupChange(); return; }
  const [linked, groups] = await Promise.all([L.groupMates(session, forTrack), L.groupsOf(session, forTrack)]);
  const plan = L.groupPlan(groups, linked.map((t) => t.id));
  // Audio groups only for now: a MIDI track comps alone (group comping of MIDI not built or measured).
  const found = L.isMidiTrack(forTrack) ? [] : plan.trackIds.map((id) => session.tracks.byId(id)).filter((t) => t && t.trackType.value === 'audio');
  for (const t of found) await Promise.all(L.playlistsOf(session, t).map((p) => p.clips.load()));
  if (forTrack !== track) return;   // the track changed while LUNA answered
  const check = L.groupTakeCheck(session, forTrack, found);
  groupMode = found.length ? plan.mode : 'none';
  groupRecord = found.length ? L.viewRecord(forTrack.id, { groupUids: plan.uids, memberIds: found.map((t) => t.id) }) : '';
  groupNamesShown = plan.names;
  groupInfo = groups;
  leadTakeCount = check.lead;
  uneven = check.same ? [] : check.counts;
  mates = check.same ? found.map((t) => ({ track: t, lane: L.compLaneOf(session, t), map: L.matchTakes(session, forTrack, t) })) : [];
  release(groupOffs);
  for (const m of mates) groupOffs.push(m.track.playlistUid.onChange(scheduleNotice));
  // A grouped track's take getting (or losing) its recording changes the counts the rule checks.
  for (const t of found) for (const p of L.takesOf(session, t)) groupOffs.push(p.clips.onChange(scheduleGroup));
  afterGroupChange();
}
/** Repaint everything the group's state shows, and fetch grouped tracks' waveforms when they're newly shown. */
function afterGroupChange() {
  applyView();   // the group's settings while comping it together, else the track's
  paintGroup();
  paintBlock();
  if (!busy) setStatus(summary());
  paintNotice();
  scheduleGather();   // the grouped tracks' rows need their takes' waveforms
  schedulePaint();
  // Ask for missing waveforms when the grouped tracks shown change (not on every refresh: each check asks LUNA per take).
  const sig = groupActive() ? `${track?.id}:${mates.map((m) => m.track.id).join(',')}` : '';
  if (sig && sig !== matesSeen && session && !session.transport.playing.value) { matesSeen = sig; void drawMissingWaveforms(); }
}
let matesSeen = '';
let groupTimer;
function scheduleGroup() {
  clearTimeout(groupTimer);
  groupTimer = setTimeout(() => void refreshGroup(), 250);
}
const countsOf = () => [[track, leadTakeCount], ...uneven.map((m) => [m.track, m.count])];
const takesWord = (c) => `${c} take${c === 1 ? '' : 's'}`;
function paintGroup() {
  const box = $('groupBox'), label = $('groupLabel'), on = $('groupOn');
  box.hidden = groupMode === 'none';
  const name = groupName(), off = uneven.length > 0, n = mates.length + 1;
  box.classList.toggle('off', off);
  on.hidden = groupMode === 'edit';      // a linked group has nothing to choose
  on.disabled = off;
  on.checked = groupActive();
  const counts = countsOf().map(([t, c]) => `${t?.name.value}: ${takesWord(c)}`).join('\n');
  if (groupMode === 'edit' && off) {
    label.textContent = `Can't comp ${name}: takes don't match`;
    box.title = `See below for how to fix it.\n\n${counts}`;
  } else if (groupMode === 'edit') {
    label.textContent = `Comping the group (${name}: ${n} tracks)`;
    box.title = `${name} has Edit on in LUNA, so its tracks comp only together: the same sections on ${[track, ...mates.map((m) => m.track)].map((t) => t?.name.value).join(', ')}, each from its own matching take, as one undo step.\n\nTo comp one track on its own, turn off Edit for the group in LUNA, or switch the group off.`;
  } else if (off) {
    label.textContent = `Group comp off (${name}): takes don't match`;
    box.title = `Grouped tracks comp together only when each has the same number of takes, as in Logic, so take 1 goes with take 1 on every track.\n\n${counts}\n\nSwipes here comp ${track?.name.value} alone. To comp the group, delete the takes in LUNA that weren't recorded on every track (a new take can't stand in for a pass that already happened).`;
  } else {
    label.textContent = `Comp the group (${name}: ${n} tracks)`;
    box.title = `Edit is off for ${name} in LUNA, so this is your choice. Ticked: comp ${[track, ...mates.map((m) => m.track)].map((t) => t?.name.value).join(', ')} together, the same sections on each, from each track's matching take, as one undo step. Unticked: comp ${track?.name.value} alone.`;
  }
}
$('groupOn').onchange = () => { if (groupMode === 'ask') chooseGroup($('groupOn').checked); };

// A linked group whose takes don't match: the whole page says what to do instead of showing takes.
const COMP_CONTROLS = ['base', 'fade', 'clear', 'tidy'];
function paintBlock() {
  const blocked = !!(session && track && groupBlocked());
  $('groupBlock').hidden = !blocked;
  $('top').style.display = $('scroller').style.display = blocked ? 'none' : '';
  for (const id of COMP_CONTROLS) $(id).disabled = blocked;
  if (!blocked) return;
  $('blockTitle').textContent = `${track.name.value} can't be comped yet`;
  $('blockWhy').textContent = `It's in ${groupName()}, a group with Edit on in LUNA, so its tracks can only be comped together. Grouped tracks comp together only when each has the same number of takes, so that take 1 goes with take 1 on every track. Right now they don't match:`;
  const table = $('blockCounts');
  table.replaceChildren(...countsOf().map(([t, c], i) => {
    const tr = document.createElement('tr');
    for (const text of [`${t?.name.value ?? ''}${i === 0 ? ' (this track)' : ''}`, takesWord(c)]) {
      const td = document.createElement('td');
      td.textContent = text;
      tr.append(td);
    }
    return tr;
  }));
  $('blockGroup').textContent = groupName();
}

/** Play `lane` on this track and, comping a group, the matching take (or comp) on each mate. */
async function playEverywhere(lane) {
  const pairs = [{ track, lane }];
  if (groupActive()) {
    for (const m of mates) {
      const other = lane === compLane ? m.lane : session.playlists.byId(m.map.get(lane.id));
      if (other) pairs.push({ track: m.track, lane: other });
    }
  }
  const todo = pairs.filter((p) => session.playlistFor(p.track) !== p.lane);
  if (todo.length <= 1) { for (const p of todo) await L.showPlaylist(session, p.track.id, p.lane.version.value); return; }
  await session.transaction(lane === compLane ? 'Hear the comp' : 'Hear a take', async () => {
    for (const p of todo) await L.showPlaylist(session, p.track.id, p.lane.version.value);
  });
}

// ── geometry ───────────────────────────────────────────────────────────────────────────

const widthCss = () => $('top').clientWidth;
function x(tick) {
  return GUTTER + ((tick - view.start) / (view.end - view.start)) * Math.max(1, widthCss() - GUTTER);
}
function tickAt(px) {
  return view.start + ((px - GUTTER) / Math.max(1, widthCss() - GUTTER)) * (view.end - view.start);
}

function sizeCanvas(canvas, cssH) {
  const dpr = window.devicePixelRatio || 1, cssW = canvas.parentElement.clientWidth;
  canvas.style.height = `${cssH}px`;
  const w = Math.max(1, Math.round(cssW * dpr)), h = Math.max(1, Math.round(cssH * dpr));
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}

// A take's colour follows the take (its place in recording order), not its row, so colours
// stay put when a new take is recorded and lands at the top.
let colorIndex = new Map();
function hue(takeId, alpha = 1) {
  const i = colorIndex.get(takeId) ?? -1;
  if (i < 0) return `hsla(0, 0%, 60%, ${alpha})`;
  return `hsla(${(i * 137.508) % 360}, 62%, 62%, ${alpha})`;
}
const nameOf = (takeId) => session?.playlists.byId(takeId)?.name.value ?? '?';

// Snap uses LUNA's own Grid setting and switch (the edit context's `grid`, its modifier and
// `grid_enable`), so the page snaps where LUNA's Timeline would.
function lunaGrid() {
  const c = session?.context;
  if (!c) return { on: false, label: '' };
  const grid = c.grid.value, mod = c.property('grid_modifier').value, adaptive = c.property('grid_adaptive').value === true;
  return { on: c.gridEnable.value === true, grid, mod, adaptive, label: adaptive ? 'adaptive' : L.gridLabel(grid, mod) };
}
const pxPerTick = () => Math.max(1, widthCss() - GUTTER) / Math.max(1, view.end - view.start);
/** Ticks between grid lines in a bar of `barTicks`; an adaptive grid follows the zoom, as LUNA's does. */
function gridStepAt(g, barTicks) {
  if (!g.adaptive) return L.gridStep(g.grid, g.mod, barTicks);
  for (const div of [32, 16, 8, 4]) if ((Luna.WHOLE_NOTE / div) * pxPerTick() >= 12) return Luna.WHOLE_NOTE / div;
  return barTicks;
}
function snapTick(tick) {
  const g = lunaGrid();
  if (!g.on || !session.musical.timeline.tempoLoaded) return Math.round(tick);
  const t = session.musical.timeline, bar = t.barBeat(Math.max(0, tick)).bar, a = t.tickAt({ bar }), b = t.tickAt({ bar: bar + 1 });
  return L.snapInBar(tick, a, b, gridStepAt(g, b - a));
}
function paintSnap() {
  const g = lunaGrid(), btn = $('snap'), text = g.label ? `Snap ${g.label}` : 'Snap';
  if (btn.textContent !== text) btn.textContent = text;
  btn.classList.toggle('on', !!g.on);
  const title = `Snap to LUNA's grid (${g.label || 'its Grid setting'}; change it in LUNA's Timeline). This is LUNA's own Grid switch, so it turns snapping on or off there too.`;
  if (btn.title !== title) btn.title = title;
}
$('snap').onclick = () => { if (session) void session.context.gridEnable.set(session.context.gridEnable.value !== true); };

let fadeShownFor;   // the track whose saved crossfade length the box was last set to
function fadeMs() {
  const v = Number($('fade').value);
  return Number.isFinite(v) ? Math.min(250, Math.max(0, v)) : 10;
}

// ── view ───────────────────────────────────────────────────────────────────────────────

function fit() {
  const e = L.extent(takes);
  view = e ? { start: Math.max(0, e.start - Luna.QUARTER_NOTE), end: e.stop + Luna.QUARTER_NOTE } : { start: 0, end: Luna.WHOLE_NOTE * 8 };
  scheduleGather();
  schedulePaint();
}

// The waveform height on this page, set with Option-Cmd-] and [ or Option+scroll: LUNA's own waveform zoom
// until it is set here, then the page's own, kept on this computer (L.openWaveZoom). LUNA's own
// zoom reaches the page only when LUNA saves its settings, so the page doesn't follow it after that.
let waveZoom;
function stepWave(up) {
  waveZoom = L.stepWaveZoom(waveZoom ?? session.context.waveformZoom.value ?? 1, up);
  saveViewSoon();
  const f = waveZoom >= 1 ? `×${waveZoom}` : `×1/${Math.round(1 / waveZoom)}`;
  setStatus(keyNames(`Waveform height ${f} (Option-Cmd-] taller, Option-Cmd-[ shorter, or Option+scroll)`));
  scheduleGather();
}

// Open where LUNA's Timeline was working (AddOnLogic.openView): LUNA's zoom, around the selection,
// the loop or the playhead. Fits the takes when that says nothing useful.
function lunaView() {
  const c = session.context, num = (v) => (typeof v === 'number' ? v : undefined);
  const sa = num(c.selectionStart?.value), sb = num(c.selectionStop?.value);
  const v = L.openView({
    pxPerTick: num(c.pixelsPerTick?.value),
    widthPx: widthCss() - GUTTER,
    selection: sa !== undefined && sb !== undefined ? { start: sa, stop: sb } : undefined,
    loop: L.isLooping(session) ? L.loopRange(session) : undefined,
    playhead: num(session.transport.playStart.value),
    extent: L.extent(takes),
  });
  if (!v) { fit(); return; }
  view = v;
  scheduleGather();
  schedulePaint();
}

function zoom(factor, around) {
  const c = around ?? (view.start + view.end) / 2, span0 = view.end - view.start;
  const span = Math.max(Luna.QUARTER_NOTE, span0 * factor), f = (c - view.start) / span0;
  const start = Math.max(0, c - f * span);
  view = { start, end: start + span };
  scheduleGather();
  schedulePaint();
}

function pan(ticks) {
  const span = view.end - view.start, start = Math.max(0, view.start + ticks);
  view = { start, end: start + span };
  scheduleGather();
  schedulePaint();
}

// ── gathering waveforms (async) and painting (sync) ───────────────────────────────────

function scheduleGather() {
  if (gatherFrame) return;
  gatherFrame = requestAnimationFrame(() => { gatherFrame = 0; void gather(); });
}

async function gather() {
  const ticket = ++gatherTicket;
  if (!session || !track) { scene = undefined; schedulePaint(); return; }
  const t = session.musical.timeline;
  if (!t.tempoLoaded) return;
  const w = Math.max(1, widthCss() - GUTTER);
  const kind = Luna.kindForScale(((t.seconds(view.end) - t.seconds(view.start)) * 1e9) / w);
  const zoomGain = waveZoom ?? session.context.waveformZoom.value ?? 1;
  const lanes = new Map();
  // Comping a group, the grouped tracks' takes too: their header rows draw their comps from them.
  const mateTakes = groupActive() ? mates.flatMap((m) => L.takesOf(session, m.track)) : [];
  for (const lane of [...(compLane ? [compLane] : []), ...takes, ...mateTakes]) {
    const out = [];
    for (const piece of L.piecesOf(lane)) {
      if (piece.stop <= view.start || piece.start >= view.end) continue;
      const clip = piece.clip, a = Math.max(piece.start, view.start), b = Math.min(piece.stop, view.end);
      if (clip.clipType.value === 'midi') {
        // Notes instead of a waveform: those the clip plays (note-on inside it), cut to what shows,
        // scaled to the pitch range of the clip's whole table so every piece of a take agrees.
        await clip.midi.ready();
        if (ticket !== gatherTicket) return;
        const base = clip.start.value, end = clip.stop.value, all = clip.midi.notes.items;
        let lo = 127, hi = 0;
        for (const n of all) { lo = Math.min(lo, n.pitch); hi = Math.max(hi, n.pitch); }
        const notes = [];
        for (const n of all) {
          const on = base + n.startTick, off = base + (n.stopTick ?? end - base);
          if (on < base || on >= end || on >= b || off <= a) continue;
          notes.push({ a: Math.max(a, on), z: Math.min(b, off, end), pitch: n.pitch, on });
        }
        out.push({ start: a, stop: b, notes, lo, hi });
        continue;
      }
      // A warped clip is drawn from its recording through its warp markers (see drawAudio).
      const markers = await L.warpMarkers(session, clip);   // read once per clip (a plain clip has none, or none moved)
      if (ticket !== gatherTicket) return;
      const audio = L.drawAudio(session, clip, markers);
      if (!audio) { out.push({ start: a, stop: b, outline: true }); continue; }
      const px0 = Math.floor(x(a)), px1 = Math.ceil(x(b));
      const na = audio.nsAt(a), nb = audio.nsAt(b);
      const from = Math.max(audio.startNs, Math.min(na, nb) - Luna.OVERVIEW_PAIR_NS);
      const to = Math.min(audio.stopNs, Math.max(na, nb) + Luna.OVERVIEW_PAIR_NS);
      let range;
      try { range = await cache.range(audio.source, from, Math.max(from, to), kind); } catch { range = undefined; }
      if (ticket !== gatherTicket) return;
      if (!range?.count) { out.push({ start: a, stop: b, outline: true }); continue; }
      const cols = Luna.waveformColumns(range, Math.max(0, px1 - px0),
        (i) => audio.nsAt(tickAt(px0 + i + 0.5)),
        { gain: zoomGain * 10 ** ((clip.gain.value ?? 0) / 20) });
      out.push({ start: a, stop: b, px0, cols });
    }
    lanes.set(lane.id, out);
  }
  if (ticket !== gatherTicket) return;
  scene = { lanes };
  paint();
}

function schedulePaint() {
  if (paintFrame) return;
  paintFrame = requestAnimationFrame(() => { paintFrame = 0; paint(); });
}

function shownSegments() {
  return preview?.list ?? pending ?? segments;
}

function barLines() {
  const t = session.musical.timeline, out = [];
  if (!t.tempoLoaded) return out;
  const first = t.barBeat(Math.max(0, view.start)).bar, last = t.barBeat(view.end).bar + 1;
  for (let bar = first; bar <= last; bar++) {
    const bx = x(t.tickAt({ bar }));
    if (bx >= GUTTER && bx <= widthCss()) out.push({ bar, x: bx });
  }
  return out;
}

function drawPiece(ctx, p, top, h, color) {
  if (p.notes) {
    const span = p.hi - p.lo, rowH = Math.max(1.5, Math.min(4, h / Math.max(1, span + 1)));
    ctx.fillStyle = color;
    for (const n of p.notes) {
      const xa = Math.max(GUTTER, x(n.a)), xb = Math.min(widthCss(), x(n.z));
      if (xb - xa < 0.5) continue;
      const y = top + (h - rowH) * (span > 0 ? 1 - (n.pitch - p.lo) / span : 0.5);
      ctx.fillRect(xa, y, Math.max(1, xb - xa - 0.5), rowH);
    }
    return;
  }
  if (p.outline) {
    const a = Math.max(GUTTER, x(p.start)), b = Math.min(widthCss(), x(p.stop));
    ctx.strokeStyle = color;
    ctx.strokeRect(a + 0.5, top + 0.5, Math.max(1, b - a - 1), h - 1);
    return;
  }
  const lanes = Luna.waveformLanes(p.cols.channels.length, top, h, 0);
  ctx.fillStyle = color;
  ctx.beginPath();
  p.cols.channels.forEach((ch, c) => Luna.traceWaveform(ctx, ch, lanes[c], p.px0));
  ctx.fill();
}

/** `text` cut to fit `max` pixels, with an ellipsis. */
function fitText(ctx, text, max) {
  if (ctx.measureText(text).width <= max) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > max) s = s.slice(0, -1);
  return `${s}…`;
}

// ── LUNA's look ─────────────────────────────────────────────────────────────────────────
// Drawn to sit beside LUNA's own Timeline: dark lanes, clips as light blocks with a name strip
// and a dark waveform, grid lines over everything. A take's clips are a light shade of the
// take's own colour. Audio the comp doesn't use is greyed, as LUNA greys a muted clip, so it
// can still be swiped.
const UI = {
  lane: '#272727', sep: '#121212', head: '#383838', headOn: '#4a4a4a', headLine: '#232323',
  name: '#c9c9c9', nameOn: '#ffffff', ruler: '#1e1e1e',
  grid: ['rgba(150, 150, 150, 0.42)', 'rgba(150, 150, 150, 0.22)', 'rgba(150, 150, 150, 0.12)'],   // bar, beat, finer
};
const GHOST = { body: '#3a3d41', head: '#42464b', edge: '#2b2e32', wave: '#737a82', text: '#a7adb3' };
function clipColors(takeId) {
  const i = colorIndex.get(takeId) ?? -1;
  if (i < 0) return { body: '#b8b8b8', head: '#c8c8c8', edge: '#6e6e6e', wave: '#1a1a1a', text: '#141414' };
  const h = (i * 137.508) % 360;
  return { body: `hsl(${h}, 46%, 70%)`, head: `hsl(${h}, 50%, 78%)`, edge: `hsl(${h}, 28%, 36%)`, wave: `hsl(${h}, 40%, 14%)`, text: `hsl(${h}, 45%, 13%)` };
}

/** A clip as LUNA draws one, from tick a to b: a name strip, the waveform below it, a darker edge. */
function drawClip(ctx, a, b, top, h, c, name, pieces) {
  const xa = x(a), xb = x(b), l = Math.max(GUTTER, xa), r = Math.min(widthCss(), xb);
  if (r - l < 0.5) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(l, top, r - l, h);
  ctx.clip();
  ctx.fillStyle = c.body;
  ctx.fillRect(l, top, r - l, h);
  ctx.fillStyle = c.head;
  ctx.fillRect(l, top, r - l, CLIP_HEAD);
  for (const p of pieces) drawPiece(ctx, p, top + CLIP_HEAD + 2, h - CLIP_HEAD - 4, c.wave);
  if (name && r - l > 16) {
    ctx.font = '600 11px system-ui, -apple-system, "Segoe UI", Helvetica, Arial, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = c.text;
    ctx.fillText(fitText(ctx, name, r - l - 8), l + 4, top + CLIP_HEAD / 2 + 0.5);
  }
  ctx.strokeStyle = c.edge;
  ctx.lineWidth = 1;
  ctx.strokeRect(Math.round(xa) + 0.5, top + 0.5, Math.max(1, Math.round(xb) - Math.round(xa) - 1), h - 1);
  ctx.restore();
}

/**
 * Grid lines in view: { x, level } with level 0 for bars, 1 for beats, 2 for LUNA's grid
 * where it is finer than a beat. Lines too close together to read are left out, as LUNA does.
 */
function gridLines() {
  const t = session.musical.timeline, out = [], W = widthCss(), ppt = pxPerTick(), g = lunaGrid();
  if (!t.tempoLoaded) return out;
  const first = t.barBeat(Math.max(0, view.start)).bar, last = t.barBeat(view.end).bar;
  if (last - first > 2000) return out;
  for (let bar = first; bar <= last; bar++) {
    const a = t.tickAt({ bar }), b = t.tickAt({ bar: bar + 1 });
    out.push({ x: x(a), level: 0 });
    const beats = [];
    for (let beat = 2; beat <= 32; beat++) {
      const bt = t.tickAt({ bar, beat });
      if (bt >= b - 1) break;
      beats.push(bt);
    }
    if (beats.length && (beats[0] - a) * ppt >= 6) for (const bt of beats) out.push({ x: x(bt), level: 1 });
    const step = gridStepAt(g, b - a);
    if (step && step * ppt >= 7) {
      for (let k = 1; a + k * step < b - 1; k++) {
        const tk = a + k * step;
        if (!beats.some((bt) => Math.abs(bt - tk) < 1)) out.push({ x: x(tk), level: 2 });
      }
    }
  }
  return out.filter((l) => l.x >= GUTTER && l.x <= W);
}
function drawGrid(ctx, lines, top, h) {
  for (const l of lines) { ctx.fillStyle = UI.grid[l.level]; ctx.fillRect(Math.round(l.x), top, 1, h); }
}

/**
 * A row's header, as LUNA's track headers: its colour down the left edge, an audio icon (or the
 * open/close arrow of a grouped track's header row), the name, and an optional line under it
 * (the track's name, when several tracks' takes are showing).
 */
function label(ctx, text, top, h, playing, color, { sub = '', subW = GUTTER - 40, arrow, bg } = {}) {
  ctx.fillStyle = playing ? UI.headOn : bg ?? UI.head;
  ctx.fillRect(0, top, GUTTER, h);
  ctx.fillStyle = color;
  ctx.fillRect(0, top, 6, h);
  ctx.fillStyle = playing ? '#e6e6e6' : '#9a9a9a';
  if (arrow) {
    ctx.font = '600 15px system-ui, -apple-system, "Segoe UI", Helvetica, Arial, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#e0e0e0';
    ctx.fillText(arrow === 'open' ? '▾' : '▸', 13, top + 12.5);
  } else {
    [3, 7, 11, 6, 3].forEach((bh, i) => ctx.fillRect(13 + i * 3, top + 12 - bh / 2, 2, bh));
  }
  ctx.font = '600 12px system-ui, -apple-system, "Segoe UI", Helvetica, Arial, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = playing ? UI.nameOn : UI.name;
  ctx.fillText(fitText(ctx, `${playing ? '▶ ' : ''}${text}`, GUTTER - 40), 32, top + 12.5);
  if (sub) {
    ctx.font = '11px system-ui, -apple-system, "Segoe UI", Helvetica, Arial, sans-serif';
    ctx.fillStyle = '#8f8f8f';
    ctx.fillText(fitText(ctx, sub, subW), 32, top + 28.5);
  }
  ctx.fillStyle = UI.headLine;
  ctx.fillRect(GUTTER - 1, top, 1, h);
  ctx.fillRect(0, top + h - 1, GUTTER, 1);
}

function paint() {
  paintUndo();   // also follows `busy`: no undo in the middle of building the comp
  paintBase();
  paintTidy();
  paintSnap();
  const grid = session && track ? gridLines() : [];
  paintTop(grid);
  paintTakes(grid);
  placePlayhead();
}

function paintTop(grid) {
  const H = RULER_H + COMP_H + SIL_H, ctx = sizeCanvas($('topCanvas'), H), W = widthCss();
  ctx.clearRect(0, 0, W, H);
  if (!session || !track) return;
  const bars = barLines(), step = Math.max(1, Math.ceil(bars.length / Math.max(1, (W - GUTTER) / 56)));
  // Rulers: LUNA's markers on top, then the bars.
  ctx.fillStyle = UI.ruler;
  ctx.fillRect(0, 0, W, RULER_H);
  ctx.fillStyle = UI.sep;
  ctx.fillRect(0, MARKS_H, W, 1);
  paintLoopBand(ctx, W);
  ctx.fillStyle = '#3c3c3c';
  for (const l of grid) if (l.level === 1) ctx.fillRect(Math.round(l.x), RULER_H - 5, 1, 5);
  ctx.font = '11px system-ui, -apple-system, "Segoe UI", Helvetica, Arial, sans-serif';
  ctx.textBaseline = 'middle';
  for (const { bar, x: bx } of bars) {
    const named = bar % step === 0;
    ctx.fillStyle = named ? '#777' : '#444';
    ctx.fillRect(Math.round(bx), MARKS_H + (named ? 4 : 12), 1, BAR_H - (named ? 4 : 12));
    if (named) { ctx.fillStyle = '#b5b5b5'; ctx.fillText(String(bar), bx + 4, MARKS_H + BAR_H / 2 + 0.5); }
  }
  paintMarkerTags(ctx, W);
  paintLoopOffTag(ctx, W);
  ctx.font = '11px system-ui, -apple-system, "Segoe UI", Helvetica, Arial, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#9a9a9a';
  ctx.fillText(fitText(ctx, 'Swipe to set loops', GUTTER - 16), 10, MARKS_H + BAR_H / 2 + 0.5);
  const raiseTop = `${RULER_H + Math.max(18, COMP_H - 30)}px`;   // "Move to top" sits low in the comp row's name
  if ($('raise').style.top !== raiseTop) $('raise').style.top = raiseTop;
  // Comp row: each section a clip from its take, as LUNA will draw the SwipeComp playlist.
  const top = RULER_H, h = COMP_H, list = shownSegments();
  ctx.fillStyle = UI.lane;
  ctx.fillRect(GUTTER, top, W - GUTTER, h);
  const midi = L.isMidiTrack(track);
  for (const s of list) {
    // A MIDI section plays only the notes that start inside it, so the comp row shows only those.
    const pieces = (scene?.lanes.get(s.take) ?? []).map((p) => (p.notes ? { ...p, notes: p.notes.filter((n) => n.on >= s.start && n.on < s.stop) } : p));
    drawClip(ctx, s.start, s.stop, top + 1, h - 2, clipColors(s.take), nameOf(s.take), pieces);
  }
  drawGrid(ctx, grid, top, h);
  // A crossfade at each seam, drawn as LUNA draws one: an X across the join (audio only: LUNA
  // fades no MIDI clip).
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.5)';
  for (const [i, s] of (midi ? [] : list).entries()) {
    const next = list[i + 1];
    if (!next || next.start !== s.stop) continue;
    const sx = Math.round(x(s.stop)) + 0.5;
    if (sx < GUTTER || sx > W) continue;
    ctx.beginPath();
    ctx.moveTo(sx - 4, top + CLIP_HEAD + 3); ctx.lineTo(sx + 4, top + h - 4);
    ctx.moveTo(sx + 4, top + CLIP_HEAD + 3); ctx.lineTo(sx - 4, top + h - 4);
    ctx.stroke();
  }
  if (!list.length) {
    ctx.fillStyle = '#8a8a8a';
    ctx.font = '12px system-ui, -apple-system, "Segoe UI", Helvetica, Arial, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(takes.length === 1
      ? 'Drag across the parts of the take you want to keep. Or choose it in "Start from" to begin with all of it, then erase with the Silence strip.'
      : 'Drag across a take below to start the comp.', GUTTER + 12, top + h / 2);
  }
  label(ctx, compLane?.name.value ?? L.COMP_NAME, top, h, !!compLane && session.playlistFor(track) === compLane, '#F7C449',
    { sub: groupActive() ? track.name.value ?? '' : '' });
  paintSilence(ctx, list, W);
  drawLoopTint(ctx, RULER_H, COMP_H + SIL_H, W);
  drawMarkerLines(ctx, MARKS_H, BAR_H + COMP_H + SIL_H);
}

// The loop: LUNA's loop range as a band on the bar numbers (green while looping, grey when looping
// is off), and a faint wash with edge lines down through the comp and the takes while looping.
// Drag across the bar numbers to set one; drag its ends to change it, or its middle to move it.
const LOOP = { on: 'rgba(86, 176, 132, 0.55)', off: 'rgba(150, 150, 150, 0.28)', offHover: 'rgba(170, 170, 170, 0.45)', edge: '#62c494', edgeOff: '#8a8a8a', wash: 'rgba(98, 196, 148, 0.07)', line: 'rgba(98, 196, 148, 0.55)' };
let loopPreview;   // { start, stop } while a loop drag is under way
let loopHover = false;   // the pointer is over a loop range while looping is off: it brightens
function loopShown() {
  if (!session) return undefined;
  if (loopPreview) return { ...loopPreview, on: true };
  const r = L.loopRange(session);
  return r && { ...r, on: session.transport.looping.value === true };
}
function paintLoopBand(ctx, W) {
  const r = loopShown();
  if (!r) return;
  const a = Math.max(GUTTER, x(r.start)), b = Math.min(W, x(r.stop));
  if (b <= a) return;
  ctx.fillStyle = r.on ? LOOP.on : loopHover ? LOOP.offHover : LOOP.off;
  ctx.fillRect(a, MARKS_H + 1, b - a, BAR_H - 1);
  ctx.fillStyle = r.on ? LOOP.edge : LOOP.edgeOff;
  if (x(r.start) >= GUTTER) ctx.fillRect(Math.round(x(r.start)), MARKS_H + 1, 2, BAR_H - 1);
  if (x(r.stop) <= W) ctx.fillRect(Math.round(x(r.stop)) - 2, MARKS_H + 1, 2, BAR_H - 1);
}
// Looping off, the range is still LUNA's play range (playback stops at its end): a tag in it says
// a click clears it, as a click on LUNA's own ruler does. Drawn over the bar numbers.
function paintLoopOffTag(ctx, W) {
  const r = loopShown();
  if (!r || r.on) return;
  const a = Math.max(GUTTER, x(r.start)), b = Math.min(W, x(r.stop));
  ctx.font = '600 10.5px system-ui, -apple-system, "Segoe UI", Helvetica, Arial, sans-serif';
  ctx.textBaseline = 'middle';
  const text = 'Loop off · click to clear', w = ctx.measureText(text).width;
  if (b - a < w + 20) return;
  const tx = Math.round(a + 6), top = MARKS_H + 3, h = BAR_H - 6;
  ctx.fillStyle = loopHover ? 'rgba(20, 20, 20, 0.92)' : 'rgba(28, 28, 28, 0.85)';
  ctx.fillRect(tx, top, w + 12, h);
  ctx.fillStyle = loopHover ? '#ffffff' : '#d6d6d6';
  ctx.fillText(text, tx + 6, MARKS_H + BAR_H / 2 + 0.5);
}
function drawLoopTint(ctx, top, h, W) {
  const r = loopShown();
  if (!r?.on) return;
  const a = Math.max(GUTTER, x(r.start)), b = Math.min(W, x(r.stop));
  if (b <= a) return;
  ctx.fillStyle = LOOP.wash;
  ctx.fillRect(a, top, b - a, h);
  ctx.fillStyle = LOOP.line;
  if (x(r.start) >= GUTTER) ctx.fillRect(Math.round(x(r.start)), top, 1, h);
  if (x(r.stop) <= W) ctx.fillRect(Math.round(x(r.stop)), top, 1, h);
}
const inBars = (py) => py >= MARKS_H && py < RULER_H;
/** What a press at `px` on the bar numbers takes hold of: an end of the loop, its middle, or nothing. */
function loopHit(px) {
  const r = loopShown();
  if (!r) return undefined;
  const a = x(r.start), b = x(r.stop), da = Math.abs(px - a), db = Math.abs(px - b);
  if (Math.min(da, db) <= 5) return da <= db ? 'start' : 'stop';
  return px > a && px < b ? 'move' : undefined;
}
const LOOP_TIP = 'Click to move the playhead. Drag across the bar numbers to set a loop; drag its ends to change it, or its middle to move it.';
const LOOP_OFF_TIP = 'Looping is off, but this range is still set (LUNA stops playback at its end). Click to clear it (the playhead moves here, as on LUNA\'s ruler). Drag its ends or middle to change it; Loop turns looping back on.';

// LUNA's markers: a tag in each marker's own colour on the ruler, named as in LUNA's Timeline,
// and a thin line in that colour down through the comp and the takes. A click on a tag moves
// the playhead to the marker; hovering one shows where it is and its comments.
const MARKER_DEFAULT = 0xff8a7fc4;
let markerTags = [];   // as last drawn, for clicks and hover
const markerColor = (m) => (((m.color.value ?? 0) >>> 24) ? m.color.value : MARKER_DEFAULT);
function markersInView() {
  if (!session || !track) return [];
  const W = widthCss();
  return session.markers.items
    .filter((m) => typeof m.location.value === 'number')
    .map((m) => ({ m, x: x(m.location.value) }))
    .filter((k) => k.x >= GUTTER && k.x <= W);
}
function paintMarkerTags(ctx, W) {
  ctx.font = '600 10.5px system-ui, -apple-system, "Segoe UI", Helvetica, Arial, sans-serif';
  ctx.textBaseline = 'middle';
  const marks = markersInView().map((k) => ({ ...k, want: ctx.measureText(k.m.name.value ?? '').width + 10 }));
  markerTags = L.layoutTags(marks, W);
  const top = 2, h = MARKS_H - 4;
  for (const t of markerTags) {
    const color = markerColor(t.m), xa = Math.round(t.x);
    ctx.fillStyle = L.argbCss(color);
    ctx.fillRect(xa, top, t.w, h);
    ctx.fillStyle = L.argbCss(color, 1, 0.5);
    ctx.fillRect(xa, top, 1, MARKS_H - top);   // the marker's exact spot is the tag's left edge
    if (t.w > 14) {
      ctx.fillStyle = L.textOn(color);
      ctx.fillText(fitText(ctx, t.m.name.value ?? '', t.w - 8), xa + 4, top + h / 2 + 0.5);
    }
  }
  ctx.font = '11px system-ui, -apple-system, "Segoe UI", Helvetica, Arial, sans-serif';
  ctx.fillStyle = '#7a7a7a';
  ctx.fillText('Markers', 10, MARKS_H / 2 + 0.5);
}
function drawMarkerLines(ctx, top, h) {
  for (const { m, x: mx } of markersInView()) {
    ctx.fillStyle = L.argbCss(markerColor(m), 0.95, 0.3);
    ctx.fillRect(Math.round(mx), top, 1, h);
  }
}
const tagAt = (px, py) => (py < MARKS_H ? markerTags.findLast((t) => px >= t.x - 2 && px <= t.x + t.w) : undefined);
function markerTip(m) {
  const where = m.barBeat.value ? ` at ${Luna.formatBarBeat(m.barBeat.value)}` : '', note = m.comments.value;
  return `${m.name.value ?? 'Marker'}${where}${note ? `: ${note}` : ''}. Click to move the playhead here.`;
}

// The Silence strip: swipe across it, like a take, to make that stretch of the comp silent.
// Silent stretches between comp sections show on it, as a take's chosen sections show on its row.
function paintSilence(ctx, list, W) {
  const top = SIL_TOP, h = SIL_H;
  ctx.fillStyle = '#1f1f1f';
  ctx.fillRect(GUTTER, top, W - GUTTER, h);
  ctx.save();
  ctx.beginPath();
  ctx.rect(GUTTER, top, W - GUTTER, h);
  ctx.clip();
  ctx.strokeStyle = '#292929';
  for (let px = GUTTER - h; px < W; px += 8) { ctx.beginPath(); ctx.moveTo(px, top + h); ctx.lineTo(px + h, top); ctx.stroke(); }
  const sorted = [...list].sort((a, b) => a.start - b.start);
  ctx.fillStyle = 'rgba(255,255,255,0.09)';
  for (let i = 1; i < sorted.length; i++) {
    const a = Math.max(GUTTER, x(sorted[i - 1].stop)), b = Math.min(W, x(sorted[i].start));
    if (b > a) ctx.fillRect(a, top + 3, b - a, h - 6);
  }
  ctx.restore();
  paintTidyMarks(ctx, W);
  const rect = preview?.rect;
  if (rect?.silence) {
    const a = Math.max(GUTTER, x(rect.a)), b = Math.min(W, x(rect.b));
    ctx.strokeStyle = '#ff7a7a';
    ctx.strokeRect(a + 0.5, top + 1.5, Math.max(1, b - a - 1), h - 3);
  }
  ctx.fillStyle = '#2f2f2f';
  ctx.fillRect(0, top, GUTTER, h);
  ctx.font = '11px system-ui, -apple-system, "Segoe UI", Helvetica, Arial, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#9a9a9a';
  ctx.fillText(fitText(ctx, 'Silence: swipe to erase', GUTTER - 16), 10, top + h / 2);
  ctx.fillStyle = UI.headLine;
  ctx.fillRect(GUTTER - 1, top, 1, h);
  ctx.fillStyle = UI.sep;
  ctx.fillRect(0, top, W, 1);
}

// Tiny gaps and scraps Tidy lists (all but those left alone): an amber marker under the comp
// row, pointing up at each, with its length where there is room. A click on one opens Tidy.
const MARK_H = 11;
function tidyMarks() {
  if (!session || !track) return [];
  const alone = L.leftAlone(session, track), W = widthCss();
  return tidyBits.filter((b) => !alone.has(b.key)).map((b) => ({ bit: b, x: x((b.start + b.stop) / 2) })).filter((m) => m.x >= GUTTER && m.x <= W);
}
function paintTidyMarks(ctx, W) {
  const marks = tidyMarks(), top = SIL_TOP + 1;
  ctx.font = '600 10px system-ui, -apple-system, "Segoe UI", Helvetica, Arial, sans-serif';
  ctx.textBaseline = 'middle';
  marks.forEach((m, i) => {
    const cx = Math.round(m.x) + 0.5;
    ctx.beginPath();
    ctx.moveTo(cx, top);
    ctx.lineTo(cx - 6, top + MARK_H);
    ctx.lineTo(cx + 6, top + MARK_H);
    ctx.closePath();
    ctx.fillStyle = '#ffb347';
    ctx.fill();
    ctx.strokeStyle = '#3a2405';
    ctx.stroke();
    const text = msText(m.bit.ms), room = (marks[i + 1]?.x ?? W) - cx - 10;
    if (room > ctx.measureText(text).width + 4) { ctx.fillStyle = '#ffc56b'; ctx.fillText(text, cx + 9, top + MARK_H / 2 + 1); }
  });
}
const markAt = (px, py) => (py >= SIL_TOP && py < SIL_TOP + MARK_H + 4 ? tidyMarks().find((m) => Math.abs(m.x - px) <= 8) : undefined);

/** A grouped track's header row in the takes area: its comp, drawn from its own matching takes. */
function paintMateRow(ctx, m, top, grid, list, W) {
  ctx.fillStyle = '#202020';
  ctx.fillRect(GUTTER, top, W - GUTTER, LANE_H);
  for (const s of list) {
    const id = m.map.get(s.take);
    if (id) drawClip(ctx, s.start, s.stop, top + 1, LANE_H - 3, clipColors(s.take), nameOf(id), scene?.lanes.get(id) ?? []);
  }
  drawGrid(ctx, grid, top, LANE_H - 1);
  if (!list.length) {
    ctx.font = '12px system-ui, -apple-system, "Segoe UI", Helvetica, Arial, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#6f6f6f';
    ctx.fillText(`${m.track.name.value}'s comp, which follows this one`, GUTTER + 12, top + LANE_H / 2);
  }
  ctx.fillStyle = UI.sep;
  ctx.fillRect(GUTTER, top + LANE_H - 1, W - GUTTER, 1);
  const n = L.recordedTakes(session, m.track).length, open = opened.has(m.track.id);
  const tc = m.track.color?.value, color = tc && (tc >>> 24) ? L.argbCss(tc) : '#8a8a8a';
  label(ctx, m.track.name.value ?? 'Track', top, LANE_H, !!m.lane && session.playlistFor(m.track) === m.lane, color,
    { sub: `${m.lane ? m.lane.name.value ?? L.COMP_NAME : 'no comp yet'} · ${n} take${n === 1 ? '' : 's'}`, arrow: open ? 'open' : 'closed', bg: '#2e2e2e' });
  paintSoloChip(ctx, soloChip(top), m.track.solo?.on === true, !L.soloLinked(groupInfo, m.track.id));
}

// Each grouped track's own small Solo, in its header: it lights with LUNA's
// solo for that track, so the big Solo at the top shows whether the group follows it. Where LUNA
// links the group's solo (Mix on for the group) it only shows; where it doesn't, a click adds
// that track to the solo, or takes it out.
function soloChip(top) {
  return { x: GUTTER - 34, y: top + 37, w: 24, h: 17 };
}
function paintSoloChip(ctx, r, on, clickable) {
  ctx.fillStyle = on ? '#e8a93b' : clickable ? '#3a3a3a' : '#2a2a2a';
  ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.strokeStyle = on ? '#f0b54a' : clickable ? '#6a6a6a' : '#3e3e3e';
  ctx.lineWidth = 1;
  ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
  ctx.font = '700 11px system-ui, -apple-system, "Segoe UI", Helvetica, Arial, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillStyle = on ? '#2a1c05' : clickable ? '#d6d6d6' : '#6a6a6a';
  ctx.fillText('S', r.x + r.w / 2, r.y + r.h / 2 + 0.5);
  ctx.textAlign = 'left';
}
/** The track whose small Solo is under the pointer (a grouped track, or this one on its header), or undefined. */
function soloChipAt(e) {
  const row = rowAt(e);
  if (row?.kind !== 'mate' && row?.kind !== 'leadHead') return undefined;
  const r = row.kind === 'mate' ? soloChip(row.top) : leadChip(row.top), px = localX(e, takesCanvas), py = localY(e, takesCanvas);
  if (!(px >= r.x - 3 && px <= r.x + r.w + 3 && py >= r.y - 3 && py <= r.y + r.h + 3)) return undefined;
  return row.kind === 'mate' ? row.mate.track : track;
}

// Comping a group, this track's own header, above its takes: its name ruled in its colour, an
// arrow that hides or shows its takes, and its small Solo (the same as Solo at the top).
function leadChip(top) {
  return { x: GUTTER - 34, y: top + HEAD_H - 22, w: 24, h: 17 };
}
function paintLeadHead(ctx, top, h, W) {
  const tc = track.color?.value, color = tc && (tc >>> 24) ? L.argbCss(tc) : '#8a8a8a', n = takes.length;
  ctx.fillStyle = '#202020';
  ctx.fillRect(GUTTER, top, W - GUTTER, h);
  ctx.font = '12px system-ui, -apple-system, "Segoe UI", Helvetica, Arial, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#6f6f6f';
  ctx.fillText(leadClosed ? `${n} take${n === 1 ? '' : 's'} hidden: click the name to show them`
    : `The track you're on: its comp is the row at the top`, GUTTER + 12, top + h / 2);
  ctx.fillStyle = UI.sep;
  ctx.fillRect(GUTTER, top + h - 1, W - GUTTER, 1);
  label(ctx, track.name.value ?? 'Track', top, h, !!compLane && session.playlistFor(track) === compLane, color,
    { sub: `${n} take${n === 1 ? '' : 's'}`, subW: GUTTER - 80, arrow: leadClosed ? 'closed' : 'open', bg: '#2e2e2e' });
  ctx.fillStyle = color;
  ctx.fillRect(0, top, W, 3);
  paintSoloChip(ctx, leadChip(top), track.solo?.on === true, true);
}

function paintTakes(grid) {
  const rows = session && track ? rowsOf() : [];
  const H = Math.max(1, rowsHeight(rows)), ctx = sizeCanvas($('takesCanvas'), H), W = widthCss();
  ctx.clearRect(0, 0, W, H);
  if (!session || !track) return;
  const list = shownSegments(), group = groupActive();
  rows.forEach((row) => {
    const top = row.top;
    if (row.kind === 'leadHead') { paintLeadHead(ctx, top, row.h, W); return; }
    if (row.kind === 'mate') {
      // The band between the previous track's takes and this track: dark, ruled in the track's colour.
      const tc = row.mate.track.color?.value, color = tc && (tc >>> 24) ? L.argbCss(tc) : '#8a8a8a';
      ctx.fillStyle = '#0c0c0c';
      ctx.fillRect(0, top - row.gap, W, row.gap);
      ctx.fillStyle = color;
      ctx.fillRect(0, top - 3, W, 3);
      paintMateRow(ctx, row.mate, top, grid, list, W);
      return;
    }
    const { take, lead } = row, pieces = scene?.lanes.get(take.id) ?? [], name = take.name.value ?? `Take ${take.version.value}`;
    ctx.fillStyle = UI.lane;
    ctx.fillRect(GUTTER, top, W - GUTTER, LANE_H);
    // The take's audio, greyed; the stretches the comp uses from it drawn as LUNA clips. A grouped
    // track's take is lit where the comp uses the take it matches, in that take's colour.
    for (const p of pieces) drawClip(ctx, p.start, p.stop, top + 1, LANE_H - 3, GHOST, '', [p]);
    const c = clipColors(lead.id);
    for (const s of list) if (s.take === lead.id) drawClip(ctx, s.start, s.stop, top + 1, LANE_H - 3, c, name, pieces);
    drawGrid(ctx, grid, top, LANE_H - 1);
    const rect = preview?.rect;
    if (rect?.take === lead.id && (rect.track ?? track.id) === row.track.id) {
      const a = Math.max(GUTTER, x(rect.a)), b = Math.min(W, x(rect.b));
      ctx.fillStyle = rect.erase ? 'rgba(255, 90, 90, 0.18)' : 'rgba(255, 255, 255, 0.16)';
      ctx.fillRect(a, top + 1, Math.max(1, b - a), LANE_H - 3);
      ctx.strokeStyle = rect.erase ? '#ff7a7a' : '#fff';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(a + 0.75, top + 1.75, Math.max(1, b - a - 1.5), LANE_H - 4.5);
      ctx.lineWidth = 1;
    }
    ctx.fillStyle = UI.sep;
    ctx.fillRect(GUTTER, top + LANE_H - 1, W - GUTTER, 1);
    label(ctx, name, top, LANE_H, session.playlistFor(row.track) === take, hue(lead.id),
      { sub: group ? row.track.name.value ?? '' : '', bg: row.mate ? '#333333' : undefined });
  });
  drawLoopTint(ctx, 0, H, W);
  drawMarkerLines(ctx, 0, H);
}

function schedulePlayhead() {
  if (headFrame) return;
  headFrame = requestAnimationFrame(() => { headFrame = 0; placePlayhead(); });
}

function placePlayhead() {
  const tick = session?.transport.location.value?.tick;
  // While playing, page the view along so the playhead stays on screen.
  if (track && tick !== undefined && session.transport.playing.value && !drag && (tick < view.start || tick > view.end)) {
    const span = view.end - view.start, start = Math.max(0, tick - span * 0.1);
    view = { start, end: start + span };
    scheduleGather();
    schedulePaint();
  }
  const shown = !!track && tick !== undefined && tick >= view.start && tick <= view.end;
  for (const id of ['ph1', 'ph2']) {
    const el = $(id);
    el.hidden = !shown;
    if (shown) el.style.transform = `translateX(${x(tick)}px)`;
  }
}

// ── edits ──────────────────────────────────────────────────────────────────────────────

const current = () => pending ?? segments;
const sameList = (a, b) => JSON.stringify(L.merge(a)) === JSON.stringify(L.merge(b));

/** The tracks a change comps: this one, and its group when it comps together. `[{ track, lane, list }]`. */
function compMembers(next) {
  return [{ track, lane: compLane, list: next }, ...(groupActive() ? mates.map((m) => ({ track: m.track, lane: m.lane, list: L.mapSegments(next, m.map) })) : [])];
}

/** Read LUNA with `busy` set, so a second gesture waits meanwhile. */
async function whileBusy(fn) {
  busy = true;
  try { return await fn(); } finally { busy = false; }
}

/**
 * Make a comp change. Before it, in turn: the warp heads-up on a track with warped takes not yet
 * comped with it (once per track), the question about clips the page did not put on the comp
 * (the yellow line), and the warning the first time a swipe would replace warps made on the comp
 * itself (once per track). `opts`: `refresh`, the span a swipe or click covers
 * (`[[a, b]]`), or true for "Update them all": sections there that are behind their take (warped
 * again since they were copied) are copied afresh, and nowhere else (a swipe changes only the
 * places it covers); `force` builds even an unchanged list; `replaceForeign` and
 * `replaceWarps` skip those questions, already answered.
 */
async function commit(next, opts = {}) {
  const { force = false, replaceForeign = false, replaceWarps = false, refresh } = opts;
  trace('commit:', next.length, 'sections', force ? 'force' : '', replaceForeign ? 'replace' : '', '| busy', busy, 'analyzing', analyzing);
  if (blocked()) { trace('commit: blocked'); return; }
  await quietPass();                    // the waveform pass gives way (it would swallow these commands)
  if (busy || groupBlocked()) { trace('commit: stopped, busy', busy, 'groupBlocked', groupBlocked()); return; }   // a linked group whose takes don't match comps nothing
  const forTrack = track, members = compMembers(next);
  // Stop before building: a refresh LUNA asked for during the reads below happens now.
  const stop = (why) => { trace(why); schedulePaint(); if (rebindLater && !busy) void bindTrack(track?.id, false); };
  if (!force && sameList(next, current())) {
    // The same sections again: nothing to do, unless the swipe covers a section whose take was
    // warped again after it was copied, when it brings the new warps in.
    let behind = [];
    if (refresh) {
      try { behind = (await whileBusy(() => Promise.all(members.map((m) => L.staleSections(session, m.track, m.lane, m.list))))).flat(); } catch { behind = []; }
      behind = behind.filter((p) => (refresh === true ? !p.left : L.refreshes(p, refresh)));
    }
    if (!behind.length) return stop('commit: nothing changes');
    trace('commit: same sections,', behind.length, 'behind their takes\' warps');
  }
  // The heads-up, the first time a track with warped takes is comped (or once it has them).
  let unread = [];
  try { unread = await whileBusy(async () => { const out = []; for (const m of members) if (!L.flag(session, m.track, 'warpAck') && await L.hasWarpedTakes(session, m.track)) out.push(m.track); return out; }); } catch { unread = []; }
  if (unread.length) {
    trace('commit: warp heads-up for', unread.length, 'track(s)');
    if (!(await warpHeadsUp(unread)) || track !== forTrack) return stop('commit: not now');
  }
  // Clips on the comp that the page did not put there (a recording, an edit made in LUNA) would
  // be replaced by this rebuild: hold the change and ask first.
  const foreign = replaceForeign ? [] : members.flatMap((m) => (m.lane ? L.foreignClips(session, m.lane, m.track) : []));
  trace('commit: foreign', foreign.length);
  if (foreign.length) {
    held = { next, count: foreign.length, opts };
    paintNotice();
    return stop('commit: held for clips the page did not place');
  }
  // Warps made on the comp itself that this change would replace: a warning the first time on a
  // track, saying it won't ask again there; after that, none.
  if (!replaceWarps) {
    const asking = members.filter((m) => m.lane && !L.flag(session, m.track, 'compWarpsOk'));
    let warped = [];
    try {
      warped = (await whileBusy(() => Promise.all(asking.map((m) => L.warpedClipsReplaced(session, m.track, m.lane, m.list, { fadeMs: fadeMs(), refresh }))))).flat();
    } catch { warped = []; }
    trace('commit: comp warps replaced', warped.length);
    if (warped.length) {
      if (!(await compWarpWarning(warped, members.map((m) => m.track))) || track !== forTrack) return stop('commit: cancelled');
    }
  }
  held = undefined;
  const before = segments;   // the saved comp, to tell after a failure whether LUNA made the change
  busy = true;
  pending = next;
  $('scroller').classList.add('busy');
  const step = (text) => { setStatus(text, 'busy'); workStep(text); };
  startWork({ clearing: !next.length, tracks: members.length });   // covers the page until LUNA has answered (see workBox)
  step(next.length ? 'Building the comp...' : 'Clearing the comp...');
  const progress = { onStep: step, onPlan: planWork, onOp: workOp };
  schedulePaint();
  try {
    if (!compLane && !next.length) {
      await L.clearSaved(session, track);   // starting over: no playlist needed
    } else if (groupActive()) {
      // The same sections on every grouped track, each from its matching take: one undo step.
      if (!compLane) compLane = await L.ensureCompLane(session, track);
      const lanes = await L.buildGroupComp(session, track, compLane, mates, next, { fadeMs: fadeMs(), refresh, ...progress });
      mates.forEach((m, i) => { m.lane = lanes[i + 1]; });
      for (const t of [track, ...mates.map((m) => m.track)]) await L.setFadeMs(session, t, fadeMs());
    } else {
      if (!compLane) compLane = await L.ensureCompLane(session, track);
      await L.buildComp(session, track, compLane, next, { fadeMs: fadeMs(), refresh, ...progress });
      await L.setFadeMs(session, track, fadeMs());   // so the next visit keeps these seams' length
    }
    segments = L.savedSegments(session, track);
    trace('commit: built,', segments.length, 'sections saved');
    setStatus(summary());
  } catch (e) {
    trace('commit: failed:', e.message ?? e);
    const outcome = await afterFailure(forTrack, next, before);
    trace('commit: after the failure, LUNA holds', outcome);
    const said = e.message ?? String(e);
    if (outcome === 'made') {
      // LUNA finished the change after the page stopped waiting for its answer.
      if (track === forTrack) segments = L.prune(L.savedSegments(session, track), takes.map((p) => p.id));
      setStatus(`${summary()}. LUNA was slow to confirm the change, but it is made.`);
    } else if (outcome === 'as it was') {
      // LUNA rolled the change back (a SwipeComp playlist made for it stays, empty, for next time).
      setStatus(`Could not build the comp, so it is as it was. LUNA said: ${said}`, 'error');
    } else {
      setStatus(`Could not tell whether LUNA made the change: check the comp in LUNA (Cmd+Z takes back one that was made). LUNA said: ${said}`, 'error');
    }
  } finally {
    stopWork();
    pending = undefined;
    busy = false;
    $('scroller').classList.remove('busy');
    if (rebindLater) await bindTrack(track?.id, false);
    scheduleGather();
    schedulePaint();
    scheduleNotice();
    scheduleStale();
  }
}

/**
 * After a comp change failed: what LUNA holds now, read afresh from LUNA rather than assumed.
 * 'made' (the saved comp is the new one), 'as it was', or 'unknown'. A change can be made after
 * the page has stopped waiting for its answer: on 11/25, before AddOnLogic.indexStore, the page's
 * own copy of the session took so long to catch up that it gave up on a Clear comp, its cancel
 * found nothing to cancel, and it said the comp was as it was when it had been cleared. LUNA
 * answers in order, so this read comes back after the change and any cancel are both done.
 */
async function afterFailure(forTrack, next, before) {
  if (!session || !forTrack) return 'unknown';
  if (!(await connectedAgain())) return 'unknown';   // the failure may be LUNA cutting the connection
  try {
    await L.store(session).load();
  } catch {
    return 'unknown';
  }
  const ids = L.takesOf(session, forTrack).map((p) => p.id);
  const saved = L.prune(L.savedSegments(session, forTrack), ids);
  if (sameList(saved, L.prune(next, ids))) return 'made';
  if (sameList(saved, before)) return 'as it was';
  return 'unknown';
}

/** A comp built before clips were named gets its clips named after their takes (one undo step). */
// Only for a comp from before the page named clips (it has no record of the clips it placed,
// which came later). Otherwise names that disagree come from an undo or a rename made in LUNA,
// and naming them here would make a new undo step under the user's feet and end their redo:
// the yellow line offers it instead, and the next swipe names every clip anyway.
async function nameClipsIfNeeded() {
  if (!track || !compLane || busy || Array.isArray(L.store(session).value(track.id, 'placed').value)) return;
  if (!L.misnamedCompClips(session, compLane, segments).length) return;
  busy = true;
  try {
    await L.nameCompClips(session, compLane, segments);
  } catch (e) {
    setStatus(`Could not name the comp clips: ${e.message ?? e}`, 'error');
  } finally {
    busy = false;
  }
}

// The waveform pass: LUNA draws a take only once it has been shown, so the page shows each take
// with no waveform for a moment and comes back (see analyzeTakes). It runs when a track is opened
// (or its group is newly shown), the first time takes are seen. Swiping is no use without the
// waveforms, so while it runs a box in the middle of the page says what LUNA is doing, with its
// progress, and covers the page: clicks, Space and Cmd+Z wait until it is done.
// It cannot hang: a take LUNA never draws is given up after a few seconds, the pass after 90.
// `busy` is set meanwhile, so nothing else writes to LUNA; `blocked()` is busy with something else.
let analyzing = false, analyzeAgain = false, stopPass = false, passWanted = false, passDone = Promise.resolve();
const triedSources = new Set();   // asked for once this visit: never again (some takes LUNA never draws)
const blocked = () => busy && !analyzing;
/** Stop a waveform pass in progress and wait until it has put every playlist back. */
async function quietPass() {
  if (analyzing) trace('quietPass: stopping the waveform pass');
  while (analyzing) { stopPass = true; await passDone; }
}

// The box shown while the pass runs.
const passBox = document.createElement('div');
passBox.style.cssText = 'position:fixed;inset:0;z-index:40;display:none;align-items:center;justify-content:center;background:rgba(0,0,0,0.55);cursor:wait';
passBox.innerHTML = `
  <div style="width:min(460px,calc(100vw - 32px));background:#262626;border:1px solid #444;border-radius:8px;padding:20px 22px;color:#ddd;font:13px/1.45 system-ui,-apple-system,'Segoe UI',Helvetica,Arial,sans-serif;box-shadow:0 10px 40px rgba(0,0,0,0.5)">
    <div style="font-size:15px;font-weight:600;color:#fff;margin-bottom:6px">Drawing waveforms</div>
    <div style="color:#bbb;margin-bottom:12px">LUNA draws a take's waveform the first time it's shown, so Swipe Comping is showing each take in LUNA for a moment. This happens once per take.</div>
    <div data-what style="margin-bottom:8px;color:#eee;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"></div>
    <div style="height:6px;background:#3a3a3a;border-radius:3px;overflow:hidden"><div data-bar style="height:100%;width:0;background:#ffb347;transition:width .2s"></div></div>
    <div style="color:#888;font-size:12px;margin-top:10px">A take LUNA can't draw (a warped take, say) is skipped after a few seconds.</div>
  </div>`;
document.body.append(passBox);
function showPass(n, of, lane) {
  const where = lane.trackUid.value !== track?.id ? ` on ${session.tracks.byId(lane.trackUid.value)?.name.value ?? 'a grouped track'}` : '';
  passBox.querySelector('[data-what]').textContent = `Take ${n} of ${of}: ${lane.name.value ?? 'take'}${where}`;
  passBox.querySelector('[data-bar]').style.width = `${Math.round(((n - 1) / of) * 100)}%`;
  passBox.style.display = 'flex';
}
// The box shown while a comp change is made. It covers the page from the moment the change starts
// until LUNA has answered, so a click or a swipe made meanwhile does nothing (one that seemed to
// take would be lost, and a click on the comp row would move the playhead behind the change).
// The box itself shows only for a change taking a while (most finish in well under a second): a
// swipe, even across a group, gets the cover but no box. Its bar counts the clips while the page
// removes and places them, then goes by the time LUNA is expected to take to end the change, which
// it answers only when all of it is done (see AddOnLogic.changeEstimate and changeProgress).
const workBox = document.createElement('div');
workBox.style.cssText = 'position:fixed;inset:0;z-index:41;display:none;align-items:center;justify-content:center;background:transparent;cursor:wait';
workBox.innerHTML = `
  <div data-card style="visibility:hidden;width:min(460px,calc(100vw - 32px));background:#262626;border:1px solid #444;border-radius:8px;padding:20px 22px;color:#ddd;font:13px/1.45 system-ui,-apple-system,'Segoe UI',Helvetica,Arial,sans-serif;box-shadow:0 10px 40px rgba(0,0,0,0.5)">
    <div data-title style="font-size:15px;font-weight:600;color:#fff;margin-bottom:10px"></div>
    <div data-what style="margin-bottom:8px;color:#eee;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"></div>
    <div style="height:6px;background:#3a3a3a;border-radius:3px;overflow:hidden"><div data-bar style="height:100%;width:0;background:#ffb347;transition:width .25s linear"></div></div>
    <div data-left style="color:#bbb;margin-top:8px;min-height:1.45em"></div>
    <div style="color:#888;font-size:12px;margin-top:10px">Clicks, swipes and keys won't do anything until LUNA is done.</div>
  </div>`;
document.body.append(workBox);
// With no estimate (an undo, or before the change's clips are counted) the bar sweeps instead.
document.head.append(Object.assign(document.createElement('style'), { textContent: '@keyframes swipeSweep { from { margin-left: -30%; } to { margin-left: 100%; } }' }));
let work;   // the change in progress: { title, clearing, t0, est, out, in, saving, bodyS, savingT0, shown, line, timer }

/**
 * Cover the page for a change in LUNA: a comp change (`clearing`, the comp emptied, or building,
 * on `tracks` tracks), or with `title` an undo or redo, which has no estimate.
 */
function startWork({ clearing = false, tracks = 1, title, line = '' } = {}) {
  work = { clearing, t0: Date.now(), out: 0, in: 0, saving: false, shown: 0, line, timer: undefined };
  work.title = title ?? `${clearing ? 'Clearing the comp' : 'Building the comp'}${tracks > 1 ? ` on ${tracks} tracks` : ''}`;
  workBox.querySelector('[data-title]').textContent = work.title;
  workBox.querySelector('[data-bar]').style.width = '0';
  workBox.querySelector('[data-card]').style.visibility = 'hidden';
  workBox.style.background = 'transparent';
  workBox.style.display = 'flex';
  work.timer = setInterval(paintWork, 250);
  paintWork();
}

/** What the change will do: `counts`, one `{ out, in }` per track (from AddOnLogic.compCounts). */
function planWork(counts) {
  if (!work) return;
  work.est = L.changeEstimate(counts);
  trace('work: plan', JSON.stringify(counts), 'estimate', JSON.stringify(work.est));
  paintWork();
}

/** A clip taken off (`kind` 'out') or put on ('in'). */
function workOp(kind) {
  if (work) work[kind === 'out' ? 'out' : 'in']++;
}

/** A step of the change, in words (the same as the status line); L.SAVING marks LUNA ending it. */
function workStep(text) {
  if (!work) return;
  if (text === L.SAVING && !work.saving) {
    work.saving = true;
    work.savingT0 = Date.now();
    work.bodyS = (work.savingT0 - work.t0) / 1000;
  }
  work.line = text;
  paintWork();
}

function stopWork() {
  if (!work) return;
  clearInterval(work.timer);
  trace('work: done in', ((Date.now() - work.t0) / 1000).toFixed(1), 's', work.est ? `(estimated ${(work.est.body + work.est.save).toFixed(1)} s)` : '');
  work = undefined;
  workBox.style.display = 'none';
  coverDown();
}

/** "1 min 20 s", "40 seconds". */
function duration(s) {
  const m = Math.floor(s / 60), sec = Math.round(s % 60);
  return m ? `${m} min${sec ? ` ${sec} s` : ''}` : `${sec} seconds`;
}

/** "About 40 seconds left", rounded up to five seconds. */
function timeLeft(s) {
  return s < 8 ? 'A few seconds left' : `About ${duration(Math.ceil(s / 5) * 5)} left`;
}

function paintWork() {
  if (!work) return;
  const elapsed = (Date.now() - work.t0) / 1000;
  const est = work.est;
  // The box itself, only for a change that is taking a while: a Clear comp after 1.5 s, a swipe,
  // an edit, an undo or a redo after 10 s (AddOnLogic.workBoxDue). Most finish well before.
  const cardShown = workBox.querySelector('[data-card]').style.visibility !== 'hidden';
  if (!cardShown && L.workBoxDue(elapsed, { clearing: work.clearing })) {
    workBox.querySelector('[data-card]').style.visibility = 'visible';
    workBox.style.background = 'rgba(0,0,0,0.55)';
  }
  let what = work.line, left = '';
  if (est) {
    const p = L.changeProgress(est, { out: work.out, in: work.in, saving: work.saving, bodyS: work.bodyS, savingS: work.saving ? (Date.now() - work.savingT0) / 1000 : 0 });
    work.shown = Math.max(work.shown, p.share);
    if (!work.saving && est.ops) {
      const n = Math.min(work.out + work.in, est.ops);
      what = work.clearing ? `Taking clips off the comp: ${n} of ${est.ops}` : `Changing the comp's clips: ${n} of ${est.ops}`;
    } else if (work.saving) {
      what = 'LUNA is saving the change';
    }
    left = p.left === undefined
      ? 'Longer than expected. Swipe Comping waits up to 3 minutes for LUNA.'
      : timeLeft(p.left);
  } else if (elapsed >= 3) {
    left = `${duration(Math.floor(elapsed))} so far`;
  }
  workBox.querySelector('[data-what]').textContent = what;
  workBox.querySelector('[data-left]').textContent = left;
  const bar = workBox.querySelector('[data-bar]');
  if (est) {
    bar.style.animation = '';
    bar.style.marginLeft = '0';
    bar.style.width = `${(work.shown * 100).toFixed(1)}%`;
  } else if (!bar.style.animation) {
    bar.style.width = '30%';
    bar.style.animation = 'swipeSweep 1.6s linear infinite';
  }
}

/**
 * Once LUNA is reachable again: LUNA cuts a connection that goes about 25 seconds without activity
 * (seen 11/27 during a 103 s undo, before AddOnLogic.indexStore, when the page's own copy of the
 * session kept it too busy to answer), and the page reconnects by itself. True when connected,
 * false after `ms` without.
 */
function connectedAgain(ms = 180000) {
  if (!luna || luna.status.value === 'connected') return Promise.resolve(!!luna);
  return new Promise((resolve) => {
    let off;
    const timer = setTimeout(() => { off?.(); resolve(false); }, ms);
    off = luna.status.onChange(() => {
      if (luna.status.value !== 'connected') return;
      clearTimeout(timer);
      off?.();
      resolve(true);
    });
  });
}

// While a box is up, keys do nothing either (Space would start playback mid-pass; Cmd+Z would undo).
const boxUp = () => passBox.style.display !== 'none' || workBox.style.display !== 'none';
window.addEventListener('keydown', (e) => { if (boxUp()) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);

// Clicks and keys made under a box but handed over after it: while the page is busy, what is
// clicked or typed meanwhile can reach it all at once when it is done, just after the box has come
// down (11/27, before AddOnLogic.indexStore: a swipe made during a 28 s clear landed half a second
// after it). So each click or key made before the box came down is dropped, by the time it
// carries (see AddOnLogic.madeWhileCovered), with the rest of its click: a press made under the box
// and let go after it does nothing either.
let coverDownAt = -Infinity, lateClick = false, lateNoted = false;
function coverDown() { coverDownAt = performance.now(); lateClick = false; lateNoted = false; }
function dropIfLate(e) {
  if (boxUp()) return;   // the box takes it
  const now = performance.now();
  let late = L.madeWhileCovered(e.timeStamp, { downAt: coverDownAt, now, origin: performance.timeOrigin });
  const press = e.type === 'pointerdown' || e.type === 'mousedown';
  if (press) lateClick = late;
  else if (!e.type.startsWith('key')) late ||= lateClick;
  if (e.type === 'click' || e.type === 'dblclick') lateClick = false;
  if ((e.type === 'pointerdown' || e.type === 'keydown') && now - coverDownAt < 5000) {
    trace('input after a box:', e.type, 'made', (now - e.timeStamp).toFixed(0), 'ms ago,', (now - coverDownAt).toFixed(0), 'ms after the box came down', late ? '(dropped)' : '');
  }
  if (!late) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  const note = 'ignored what was clicked or typed while LUNA was busy', el = $('status');
  if (!lateNoted && (e.type === 'pointerdown' || e.type === 'keydown') && !el.textContent.includes(note)) {
    lateNoted = true;
    setStatus(`${el.textContent} · ${note}`, el.className);
  }
}
for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click', 'dblclick', 'contextmenu', 'keydown', 'keyup']) {
  window.addEventListener(type, dropIfLate, true);
}

// ── warps: the heads-up, the warning, a comp behind its takes ─────────────────────────────
// Say up front, once per track, what happens to warps when a track with
// warped takes is comped, and let the user proceed or not; warn once per track, front and center, the
// first time a swipe would replace warps made on the comp itself, and then never again there.

// A box mid-page that asks, with two buttons; it covers the page until answered. Escape is "no".
const askBox = document.createElement('div');
askBox.style.cssText = 'position:fixed;inset:0;z-index:45;display:none;align-items:center;justify-content:center;background:rgba(0,0,0,0.55)';
askBox.innerHTML = `
  <div style="width:min(520px,calc(100vw - 32px));max-height:calc(100vh - 32px);overflow:auto;background:#262626;border:1px solid #444;border-radius:8px;padding:20px 22px;color:#ddd;font:13px/1.5 system-ui,-apple-system,'Segoe UI',Helvetica,Arial,sans-serif;box-shadow:0 10px 40px rgba(0,0,0,0.5)">
    <div data-title style="font-size:15px;font-weight:600;color:#fff;margin-bottom:10px"></div>
    <div data-body></div>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px">
      <button data-no style="font:inherit;background:transparent;color:#ddd;border:1px solid #555;border-radius:6px;padding:5px 12px;cursor:pointer"></button>
      <button data-yes style="font:inherit;font-weight:600;background:#F7C449;color:#000;border:0;border-radius:6px;padding:5px 14px;cursor:pointer"></button>
    </div>
  </div>`;
document.body.append(askBox);
let askDone;   // answers the box showing, if any
/** Ask in the box. Resolves true for `yes`, false for `no` (or when the track changes meanwhile). */
function ask({ title, paras, yes, no }) {
  askDone?.(false);
  askBox.querySelector('[data-title]').textContent = title;
  askBox.querySelector('[data-body]').replaceChildren(...paras.map((text) => {
    const p = document.createElement('p');
    p.style.margin = '0 0 9px';
    p.textContent = keyNames(text);
    return p;
  }));
  askBox.querySelector('[data-yes]').textContent = yes;
  askBox.querySelector('[data-no]').textContent = no;
  askBox.style.display = 'flex';
  return new Promise((resolve) => { askDone = (v) => { askDone = undefined; askBox.style.display = 'none'; resolve(v); }; });
}
for (const [sel, v] of [['[data-yes]', true], ['[data-no]', false]]) {
  askBox.querySelector(sel).addEventListener('mousedown', (e) => e.preventDefault());
  askBox.querySelector(sel).onclick = () => askDone?.(v);
}
window.addEventListener('keydown', (e) => {
  if (askBox.style.display === 'none') return;
  e.preventDefault();
  e.stopImmediatePropagation();
  if (e.key === 'Escape') askDone?.(false);
}, true);

/**
 * The heads-up before comping tracks with warped takes: what happens to warps and what could be
 * changed, then Proceed or Not now. Proceed is remembered per track (in the session); Not now
 * leaves it to ask again at the next swipe. Resolves whether to proceed.
 */
async function warpHeadsUp(tracks) {
  const yes = await ask({
    title: tracks.length === 1 ? `"${tracks[0].name.value}" has warped takes` : `${tracks.length} of the tracks you're comping have warped takes`,
    paras: [
      'When you swipe a section of a warped take, Swipe Comping has LUNA copy it into the comp with the take\'s warps, so the comp plays it just as the take does.',
      'If you warp a take again after comping from it, the comp keeps the warps it was copied with, and a yellow line tells you. Re-swipe a section to bring the new warps in there, or update them all from the line, or leave them as they are. A swipe changes only the sections it touches.',
      'Warps you make on the comp itself last until a swipe covers them: that section is copied in again from its take, and the comp\'s own warp there is replaced. The first time a swipe would do that on a track, Swipe Comping warns you, once.',
      'So where you can, comp first and warp the finished comp last, so timing edits come at the end.',
    ],
    yes: 'Proceed',
    no: 'Not now',
  });
  if (yes) for (const t of tracks) await L.setFlag(session, t, 'warpAck').catch(() => {});
  return yes;
}

/**
 * The warning the first time a swipe would replace warps made on the comp itself, on these
 * tracks: front and center, saying it won't ask again there. Resolves whether to go ahead.
 */
async function compWarpWarning(clips, tracks) {
  const t = session.musical.timeline, at = (c) => `"${c.name.value}" at bar ${t.barBeat(c.start.value).bar}`;
  const one = clips.length === 1, many = tracks.length > 1;
  const listed = `${clips.slice(0, 3).map(at).join(', ')}${clips.length > 3 ? ` and ${clips.length - 3} more` : ''}`;
  const yes = await ask({
    title: 'This swipe replaces warps made on the comp',
    paras: [
      `${listed} ${one ? 'was' : 'were'} warped on the comp itself, in LUNA. This swipe copies ${one ? 'that section' : 'those sections'} in again from ${one ? 'its take' : 'their takes'}, so the comp's own warp${one ? '' : 's'} there ${one ? 'is' : 'are'} replaced. Cmd+Z takes the swipe back.`,
      `Swipe Comping won't ask again on ${many ? `these ${tracks.length} tracks` : 'this track'}: from now on, a swipe over warps made on the comp replaces them.`,
    ],
    yes: 'Replace them',
    no: 'Cancel my swipe',
  });
  if (yes) for (const tr of tracks) await L.setFlag(session, tr, 'compWarpsOk').catch(() => {});
  return yes;
}

/**
 * On opening a track with warped takes not yet comped with them: the heads-up, after the
 * waveforms, for it and the grouped tracks it comps with, so a group is told once.
 */
async function offerHeadsUp() {
  // After the waveforms, including a second pass for grouped tracks that came in meanwhile (it
  // starts just after the first ends).
  for (let i = 0; i < 2; i++) {
    while (analyzing) await passDone;
    await new Promise((r) => setTimeout(r, 60));
  }
  if (!track || askDone) return;
  const forTrack = track, unread = [];
  try {
    for (const m of compMembers(segments)) if (!L.flag(session, m.track, 'warpAck') && await L.hasWarpedTakes(session, m.track)) unread.push(m.track);
  } catch { return; }
  if (unread.length && track === forTrack && !askDone) await warpHeadsUp(unread);
}

// A take warped again after its sections were copied leaves the comp playing its old warps there:
// the yellow line says so (see paintNotice). Looked for when a track is opened, after a change or
// an undo, and when a take's rendering changes; a swipe of the same sections looks for itself.
let staleTimer;
function scheduleStale() {
  clearTimeout(staleTimer);
  staleTimer = setTimeout(() => void checkStale(), 400);
}
async function checkStale() {
  if (!session || !track || !compLane) { stale = []; return; }
  if (busy) { scheduleStale(); return; }
  const forTrack = track;
  let found = [];
  try {
    found = (await Promise.all(compMembers(segments).filter((m) => m.lane)
      .map(async (m) => (await L.staleSections(session, m.track, m.lane, m.list)).map((p) => ({ ...p, track: m.track }))))).flat();
  } catch (e) {
    trace('stale check failed:', e.message ?? e);
  }
  if (track !== forTrack) return;
  if (found.length) trace('stale:', found.length, 'section(s) behind their takes:', [...new Set(found.map((p) => p.name))].join(', '));
  stale = found;
  paintNotice();
}

/** Have LUNA draw any take it has no waveform for yet. Only while stopped, so nothing is heard. */
function drawMissingWaveforms() {
  if (analyzing) { analyzeAgain = true; return passDone; }   // asked again mid-run (the group came in): once more after
  passDone = runWaveformPass();
  return passDone;
}
async function runWaveformPass() {
  if (!track) return;
  if (busy || session.transport.playing.value) { passWanted = true; return; }   // run when stopped / free
  passWanted = false;
  analyzing = true;
  stopPass = false;
  let mine = false;   // whether this call set `busy`, so it only clears its own
  const forTrack = track;
  try {
    // Comping a group, the grouped tracks' takes and comps too (their rows draw them), in the same undo step.
    const others = groupActive() ? mates.flatMap((m) => [...(m.lane ? [m.lane] : []), ...L.takesOf(session, m.track)]) : [];
    const missing = await L.unanalyzed(session, [...(compLane ? [compLane] : []), ...takes, ...others], triedSources);
    if (!missing.length || busy || stopPass || session.transport.playing.value) return;
    busy = mine = true;
    trace('pass:', missing.length, 'files without waveforms on', forTrack.name.value, '|', [...new Set(missing.map((m) => m.lane.name.value))].join(', '));
    setStatus('Drawing waveforms...', 'busy');
    const { drawn, tried } = await L.analyzeTakes(session, forTrack, missing, {
      shouldStop: () => stopPass || session.transport.playing.value,
      onProgress: showPass,
    });
    trace('pass: tried', tried.length, 'drawn', drawn.length, stopPass ? '(stopped)' : '');
    for (const s of tried) triedSources.add(s.id);
    for (const s of drawn) cache.invalidate(s.id);
    if (session.transport.playing.value) passWanted = true;   // cut short by playback: finish once it stops
    const drawnIds = new Set(drawn.map((s) => s.id));
    const left = new Set(missing.filter((m) => !drawnIds.has(m.source.id)).map((m) => m.lane)).size;
    setStatus(left ? `${summary()} · ${left} take${left === 1 ? '' : 's'} without a waveform` : summary());
  } catch (e) {
    trace('pass: failed:', e.message ?? e);
    setStatus(`Could not get every waveform: ${e.message ?? e}`, 'error');
  } finally {
    passBox.style.display = 'none';
    coverDown();
    analyzing = false;
    if (mine) {
      busy = false;
      paintUndo();
      if (rebindLater) await bindTrack(track?.id, false);
    }
    scheduleGather();
    schedulePaint();
    if (analyzeAgain) { analyzeAgain = false; if (!stopPass || track !== forTrack) setTimeout(() => void drawMissingWaveforms(), 0); }
  }
}

async function audition(lane) {
  if (!lane || blocked()) return;
  await quietPass();
  if (busy) return;
  try { await playEverywhere(lane); } catch (e) { setStatus(e.message, 'error'); }
  schedulePaint();
}

// ── pointer and wheel ──────────────────────────────────────────────────────────────────

const takesCanvas = $('takesCanvas'), topCanvas = $('topCanvas');
const localX = (e, el) => e.clientX - el.getBoundingClientRect().left;
const localY = (e, el) => e.clientY - el.getBoundingClientRect().top;

// Section edges can be grabbed: on a take's row, the edges of that take's lit sections; on the
// comp row, any section's edges, a seam between two sections being one edge. LUNA's web view
// draws no w-resize / e-resize pointer (fact 118), so the edge pointer is an SVG image.
const EDGE_PX = 5;
const EDGE_CURSOR = `url("data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="22" height="16"><path d="M1 8 L6 3 V6 H16 V3 L21 8 L16 13 V10 H6 V13 Z" fill="white" stroke="black" stroke-width="1"/></svg>',
)}") 11 8, ew-resize`;
const minLen = () => Math.max(Luna.TICKS_PER_BEAT / 16, ((view.end - view.start) / Math.max(1, widthCss() - GUTTER)) * 4);

/** The grabbable edge nearest `px`: { sec, side }, or undefined. Only `takeId`'s sections when given. */
function edgeAt(px, takeId) {
  const list = current();
  let best;
  for (const s of list) {
    if (takeId && s.take !== takeId) continue;
    for (const side of ['start', 'stop']) {
      const d = Math.abs(x(s[side]) - px);
      if (d <= EDGE_PX && (!best || d < best.d)) best = { sec: s, side, d };
    }
  }
  if (best && !takeId && best.side === 'start') {
    const prev = list.find((p) => p.stop === best.sec.start);   // a seam: drag it as the left section's end
    if (prev) return { sec: prev, side: 'stop' };
  }
  return best;
}

function beginEdgeDrag(e, el, edge) {
  const take = session.playlists.byId(edge.sec.take);
  drag = { kind: 'edge', edge, extent: take ? L.extent([take]) : undefined, x0: localX(e, el) };
  el.setPointerCapture(e.pointerId);
}

function moveEdgeDrag(px) {
  if (!preview && Math.abs(px - drag.x0) < 2) return;
  const list = L.moveEdge(current(), drag.edge.sec, drag.edge.side, snapTick(tickAt(px)), { extent: drag.extent, minLen: minLen() });
  preview = { list };
  schedulePaint();
}

function endDrag() {
  const next = preview?.list, rect = preview?.rect;
  drag = undefined;
  preview = undefined;
  // A swipe refreshes sections behind their take only where it covers (an edge drag, nowhere).
  if (next) void commit(next, rect && !rect.erase ? { refresh: [[rect.a, rect.b]] } : {});
  else schedulePaint();
}

// On a take row `drag.take` is the take the comp list knows: this track's take, or, on a grouped
// track's row, the take of this track it matches (`drag.track` is the row's own track).
// The lower edge of a take lane (or a grouped track's comp row), in the name column: where a drag
// sets the height of them all.
function laneEdgeAt(e) {
  if (localX(e, takesCanvas) >= GUTTER) return undefined;
  const y = localY(e, takesCanvas), rows = rowsOf(), sized = (r) => r.kind === 'take' || r.kind === 'mate';
  const i = rows.findIndex((r) => sized(r) && Math.abs(y - (r.top + r.h)) <= 4);
  if (i < 0) return undefined;
  const k = rows.slice(0, i).filter(sized).length;
  return { k, fixed: rows[i].top - k * LANE_H };
}
let laneDragEnded = 0;   // a drag on a name's edge ends with a click on the name: not a click to hear the take

takesCanvas.addEventListener('pointerdown', (e) => {
  if (track && e.button === 0) {
    const edge = laneEdgeAt(e);
    if (edge) { drag = { kind: 'laneHeight', ...edge }; takesCanvas.setPointerCapture(e.pointerId); return; }
  }
  if (!track || blocked() || e.button !== 0) return;   // during the waveform pass the swipe goes ahead; commit waits for it
  const px = localX(e, takesCanvas), row = rowAt(e);
  if (!row || px < GUTTER || row.kind === 'leadHead') return;   // clicks on a name are handled by click / dblclick below
  if (row.kind === 'mate') {
    // A grouped track's comp: its seams are the comp's seams, so they drag like the comp row's.
    const edge = edgeAt(px);
    if (edge) beginEdgeDrag(e, takesCanvas, edge);
    return;
  }
  const edge = !e.altKey && edgeAt(px, row.lead.id);
  if (edge) { beginEdgeDrag(e, takesCanvas, edge); return; }
  drag = { kind: 'swipe', take: row.lead, track: row.track, x0: px, t0: tickAt(px), erase: e.altKey };
  takesCanvas.setPointerCapture(e.pointerId);
});

takesCanvas.addEventListener('pointermove', (e) => {
  const px = localX(e, takesCanvas);
  if (!drag) {
    const row = rowAt(e);
    const over = track && row && px >= GUTTER && !blocked() && row.kind !== 'leadHead' && (row.kind === 'mate' ? edgeAt(px) : edgeAt(px, row.lead.id));
    takesCanvas.style.cursor = over ? EDGE_CURSOR : track && laneEdgeAt(e) ? 'ns-resize' : track && row && px < GUTTER ? 'pointer' : '';
    const chip = track && soloChipAt(e);
    const tip = !chip ? '' : chip === track ? `Solo ${track.name.value} (the same as Solo at the top)`
      : L.soloLinked(groupInfo, chip.id)
        ? `${chip.name.value} solos together with ${track.name.value}: its group has Mix on in LUNA`
        : `Solo ${chip.name.value} too, or take it out of the solo`;
    if (takesCanvas.title !== tip) takesCanvas.title = tip;
    return;
  }
  if (drag.kind === 'laneHeight') {
    const h = L.laneHeightAt(localY(e, takesCanvas), drag.fixed, drag.k);
    if (h !== LANE_H) { LANE_H = h; schedulePaint(); }
    return;
  }
  if (drag.kind === 'edge') { moveEdgeDrag(px); return; }
  if (!preview && Math.abs(px - drag.x0) < 4) return;
  const range = L.clampToExtent(snapTick(drag.t0), snapTick(tickAt(px)), L.extent([drag.take]));
  preview = range
    ? {
        list: drag.erase ? L.clearRange(current(), range[0], range[1]) : L.applySwipe(current(), drag.take.id, range[0], range[1]),
        rect: { take: drag.take.id, track: drag.track?.id, a: range[0], b: range[1], erase: drag.erase },
      }
    : undefined;
  schedulePaint();
});

takesCanvas.addEventListener('pointerup', (e) => {
  if (!drag) return;
  if (drag.kind === 'laneHeight') { drag = undefined; laneDragEnded = performance.now(); saveViewSoon(); schedulePaint(); return; }
  if (drag.kind === 'edge') { endDrag(); return; }
  const d = drag, px = localX(e, takesCanvas);
  if (!preview && Math.abs(px - d.x0) < 4) {
    const tick = tickAt(px), list = current();
    let next, refresh;
    if (d.erase) {
      const hit = list.find((s) => s.start <= tick && tick < s.stop);
      next = hit ? L.clearRange(list, hit.start, hit.stop) : undefined;
    } else {
      next = L.clickChoose(list, d.take.id, tick, L.extent([d.take]));
      const sec = next?.find((s) => s.start <= tick && tick < s.stop);   // a click covers the section it chose
      if (sec) refresh = [[sec.start, sec.stop]];
    }
    drag = undefined;
    if (next) void commit(next, refresh ? { refresh } : {});
    else schedulePaint();
    return;
  }
  endDrag();
});

takesCanvas.addEventListener('pointercancel', () => { drag = undefined; preview = undefined; schedulePaint(); });

// A take's name: one click plays that take alone (on every grouped track, comping a group),
// after a short wait in case it is the first click of a double-click; a double-click renames
// it. A grouped track's header: one click opens or closes its takes; a double-click makes it the
// track the page is on.
let nameClickTimer;
takesCanvas.addEventListener('click', (e) => {
  if (!track || localX(e, takesCanvas) >= GUTTER) return;
  if (performance.now() - laneDragEnded < 400) return;   // the end of a lane height drag
  const chip = soloChipAt(e);
  if (chip) {
    // A small Solo: this track's always; a grouped track's adds it to the solo or takes it out,
    // unless LUNA links it to this track's.
    clearTimeout(nameClickTimer);
    if (!blocked() && chip.solo && (chip === track || !L.soloLinked(groupInfo, chip.id))) {
      quietPass().then(() => chip.solo.toggle()).catch((err) => setStatus(err.message ?? String(err), 'error'));
    }
    return;
  }
  const row = rowAt(e);
  if (!row) return;
  clearTimeout(nameClickTimer);
  if (row.kind === 'leadHead') {   // this track's header: hide or show its takes
    leadClosed = !leadClosed;
    scheduleGather();
    schedulePaint();
    return;
  }
  nameClickTimer = setTimeout(() => {
    if (row.kind === 'take') { void audition(row.lead); return; }
    const id = row.mate.track.id;
    if (opened.has(id)) opened.delete(id); else opened.add(id);
    scheduleGather();
    schedulePaint();
  }, 250);
});
takesCanvas.addEventListener('dblclick', (e) => {
  if (!track || localX(e, takesCanvas) >= GUTTER || soloChipAt(e) || laneEdgeAt(e)) return;
  clearTimeout(nameClickTimer);
  const row = rowAt(e);
  if (!row) return;
  if (row.kind === 'leadHead') return;
  if (row.kind === 'mate') { if (!blocked()) void bindTrack(row.mate.track.id, false); return; }
  startRename(row.lead, row.top);
});

function startRename(take, top) {
  const input = $('rename');
  input.value = take.name.value ?? '';
  input.style.top = `${top + 2}px`;
  input.style.width = `${GUTTER - 14}px`;
  input.hidden = false;
  input.focus();
  input.select();
  let done = false;
  const finish = async (save) => {
    if (done) return;
    done = true;
    input.hidden = true;
    input.onkeydown = input.onblur = null;
    if (save) await quietPass();
    if (save && !busy) {
      busy = true;
      try {
        if (groupActive()) {
          // Comping a group, the matching take on each grouped track gets the name too: one undo step.
          await session.transaction('Rename take', async () => {
            await L.renameTake(session, take, input.value, compLane, current());
            for (const m of mates) {
              const other = session.playlists.byId(m.map.get(take.id));
              if (other) await L.renameTake(session, other, input.value, m.lane, L.savedSegments(session, m.track));
            }
          });
        } else {
          await L.renameTake(session, take, input.value, compLane, current());
        }
      } catch (e) {
        setStatus(`Could not rename the take: ${e.message ?? e}`, 'error');
      } finally {
        busy = false;
      }
    }
    schedulePaint();
  };
  input.onkeydown = (e) => {
    e.stopPropagation();   // typing a name is not LUNA shortcuts
    if (e.key === 'Enter') { e.preventDefault(); void finish(true); }
    if (e.key === 'Escape') { e.preventDefault(); void finish(false); }
  };
  input.onblur = () => void finish(true);
}

const compEdgeAt = (px, py) => px < GUTTER && Math.abs(py - SIL_TOP) <= 4;   // the comp row's lower edge, in its name
topCanvas.addEventListener('pointerdown', (e) => {
  if (!track || e.button !== 0) return;
  const px = localX(e, topCanvas), py = localY(e, topCanvas);
  if (compEdgeAt(px, py)) { drag = { kind: 'compHeight' }; topCanvas.setPointerCapture(e.pointerId); return; }
  const inComp = py >= RULER_H && py < SIL_TOP, inSilence = py >= SIL_TOP;
  if (px < GUTTER) { if (inComp && compLane) void audition(compLane); return; }
  if (inSilence && markAt(px, py)) { tidyOpen = true; tidyShown = ''; schedulePaint(); return; }
  const tag = tagAt(px, py);
  if (tag) { moveHead(tag.m.location.value); return; }
  if (inBars(py)) {
    const range = L.loopRange(session), hit = range && loopHit(px);
    drag = { kind: 'loop', mode: hit ?? 'new', x0: px, t0: tickAt(px), range };
    topCanvas.setPointerCapture(e.pointerId);
    return;
  }
  if (inSilence) {
    if (blocked()) return;
    drag = { kind: 'silence', x0: px, t0: tickAt(px) };
    topCanvas.setPointerCapture(e.pointerId);
    return;
  }
  const edge = inComp && !blocked() && edgeAt(px);
  if (edge) { beginEdgeDrag(e, topCanvas, edge); return; }
  moveHead(tickAt(px));
});
function moveHead(tick) {
  L.moveHead(session, tick).catch((e) => setStatus(e.message ?? String(e), 'error'));
}
topCanvas.addEventListener('pointermove', (e) => {
  const px = localX(e, topCanvas), py = localY(e, topCanvas);
  if (!drag) {
    const tag = track && px >= GUTTER ? tagAt(px, py) : undefined, bars = !!track && px >= GUTTER && inBars(py);
    const hold = bars ? loopHit(px) : undefined, offRange = hold === 'move' && loopShown()?.on === false;
    const tip = tag ? markerTip(tag.m) : offRange ? LOOP_OFF_TIP : bars ? LOOP_TIP : '';
    if (topCanvas.title !== tip) topCanvas.title = tip;
    if (offRange !== loopHover) { loopHover = offRange; schedulePaint(); }
    topCanvas.style.cursor = !track ? '' : px < GUTTER ? (compEdgeAt(px, py) ? 'ns-resize' : '') : tag || markAt(px, py) || offRange ? 'pointer' : hold === 'move' ? 'grab' : hold ? 'ew-resize' : py >= RULER_H && py < SIL_TOP && !blocked() && edgeAt(px) ? EDGE_CURSOR : '';
    return;
  }
  if (drag.kind === 'compHeight') {
    const h = L.compHeightAt(py, RULER_H);
    if (h !== COMP_H) { COMP_H = h; SIL_TOP = RULER_H + COMP_H; schedulePaint(); }
    return;
  }
  if (drag.kind === 'loop') {
    if (!drag.moved && Math.abs(px - drag.x0) < 4) return;
    drag.moved = true;
    loopPreview = L.loopDrag(drag.mode, drag.range, drag.t0, tickAt(px), { snap: snapTick });
    topCanvas.style.cursor = drag.mode === 'move' ? 'grabbing' : 'ew-resize';
    schedulePaint();
    return;
  }
  if (drag.kind === 'edge') { moveEdgeDrag(px); return; }
  if (drag.kind === 'silence') {
    if (!preview && Math.abs(px - drag.x0) < 4) return;
    const t0 = snapTick(drag.t0), t1 = snapTick(tickAt(px));
    const a = Math.max(0, Math.min(t0, t1)), b = Math.max(t0, t1);
    preview = b > a ? { list: L.clearRange(current(), a, b), rect: { silence: true, a, b } } : undefined;
    schedulePaint();
  }
});
topCanvas.addEventListener('pointerup', (e) => {
  if (drag?.kind === 'compHeight') { drag = undefined; saveViewSoon(); schedulePaint(); return; }
  if (drag?.kind === 'loop') {
    const d = drag, want = loopPreview;
    drag = undefined;
    topCanvas.style.cursor = '';
    if (!d.moved) { moveHead(d.t0); return; }   // a click on the bar numbers moves the playhead
    if (!want) { loopPreview = undefined; schedulePaint(); return; }
    // The band stays where it was dropped until LUNA has the new loop points.
    L.setLoop(session, want.start, want.stop)
      .catch((err) => setStatus(err.message ?? String(err), 'error'))
      .finally(() => { if (loopPreview === want) loopPreview = undefined; schedulePaint(); });
    return;
  }
  if (drag?.kind === 'edge') { endDrag(); return; }
  if (drag?.kind !== 'silence') return;
  if (!preview) {
    // A click on the strip silences the whole comp section above it.
    const tick = tickAt(localX(e, topCanvas)), list = current();
    const hit = list.find((s) => s.start <= tick && tick < s.stop);
    drag = undefined;
    if (hit) void commit(L.clearRange(list, hit.start, hit.stop));
    else schedulePaint();
    return;
  }
  endDrag();
});
topCanvas.addEventListener('pointercancel', () => { drag = undefined; preview = undefined; loopPreview = undefined; schedulePaint(); });
topCanvas.addEventListener('pointerleave', () => { if (loopHover) { loopHover = false; schedulePaint(); } });

let waveWheel = 0, waveWheelAt = 0;
function onWheel(e) {
  if (!track) return;
  if (e.altKey && !e.ctrlKey && !e.metaKey) {
    // Option+scroll: the waveforms taller (scrolling up) or shorter, a step per 80 px of scroll.
    e.preventDefault();
    if (e.timeStamp - waveWheelAt > 400) waveWheel = 0;
    waveWheelAt = e.timeStamp;
    waveWheel += Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    while (Math.abs(waveWheel) >= 80) { stepWave(waveWheel < 0); waveWheel -= Math.sign(waveWheel) * 80; }
    return;
  }
  if (e.ctrlKey || e.metaKey) {
    e.preventDefault();
    zoom(Math.exp(e.deltaY * 0.01), tickAt(localX(e, $('top'))));
  } else if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey) {
    e.preventDefault();
    const d = e.deltaX || e.deltaY;
    pan((d / Math.max(1, widthCss() - GUTTER)) * (view.end - view.start));
  }
}
$('top').addEventListener('wheel', onWheel, { passive: false });
$('scroller').addEventListener('wheel', onWheel, { passive: false });

// Leave this page for LUNA's own Timeline or Mixer. LUNA keeps the Add On a click away, on its
// toolbar and in the Timeline / Mixer / Add On view toggle.
async function goTo(page) {
  try {
    if (luna && (await luna.gui.available())) await luna.gui.setPage(page);
  } catch (e) {
    setStatus(`Could not switch to the ${page}: ${e.message ?? e}`, 'error');
  }
}
$('toTimeline').onclick = () => void goTo('timeline');
$('toMixer').onclick = () => void goTo('mixer');

// A warning line when what LUNA will play is not the comp: another playlist is playing on this
// track, or a solo elsewhere silences it. Each comes with a one-click fix.
let noticeFix, noticeAlt, noticeTimer;
// Names arrive one by one after an undo or a rename; look once they have settled.
function scheduleNotice() {
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(paintNotice, 200);
}
function paintNotice() {
  let text = '', fixLabel = '', altLabel = '';
  noticeFix = noticeAlt = undefined;
  if (session && track) {
    const playing = session.playlistFor(track);
    const othersSoloed = session.visibleTracks.filter((t) => t !== track && t.solo?.on === true);
    if (held) {
      const one = held.count === 1;
      text = `${compLane?.name.value ?? L.COMP_NAME} has ${held.count} clip${one ? '' : 's'} Swipe Comping didn't put there (a recording, or an edit made in LUNA). Your change would replace ${one ? 'it' : 'them'}.`;
      fixLabel = `Replace ${one ? 'it' : 'them'}`;
      const { next, opts } = held;
      noticeFix = () => commit(next, { ...opts, force: true, replaceForeign: true });
      altLabel = 'Cancel my change';
      noticeAlt = () => { held = undefined; paintNotice(); schedulePaint(); };
    } else if (groupMode === 'ask' && mates.length && together() === undefined) {
      // In a group that doesn't link edits: ask once (per set of tracks) whether to comp it together.
      const n = mates.length;
      text = `${track.name.value} is in ${groupName()} with ${n} other track${n === 1 ? '' : 's'}, but its edit grouping is off in LUNA. Comp the whole group together, or just this track?`;
      fixLabel = `Comp the group (${n + 1} tracks)`;
      noticeFix = () => chooseGroup(true);
      altLabel = 'Just this track';
      noticeAlt = () => chooseGroup(false);
    } else if (compLane && stale.some((p) => !p.left)) {
      // Sections whose take was warped again after they were copied (see checkStale). They stay as
      // they are until swiped over, updated from here, or left as they are.
      const due = stale.filter((p) => !p.left);
      const names = [...new Set(due.map((p) => p.name))], n = due.length, tracks = new Set(due.map((p) => p.track)).size;
      const one = names.length === 1;
      text = `${names.map((q) => `"${q}"`).join(', ')} ${one ? 'has' : 'have'} different warps from when you comped from ${one ? 'it' : 'them'}, so the comp still plays the old warps in ${n} section${n === 1 ? '' : 's'}${tracks > 1 ? ` across ${tracks} tracks` : ''}. Re-swipe a section to bring the new warps in there.`;
      fixLabel = n === 1 ? 'Update it' : 'Update them all';
      noticeFix = () => commit(current(), { force: true, refresh: true });
      altLabel = 'Leave them as they are';
      noticeAlt = async () => {
        // Remember every section behind its take on each track, so none is mentioned again until its take changes again.
        for (const t of new Set(stale.map((p) => p.track))) await L.setWarpsLeft(session, t, stale.filter((p) => p.track === t).map((p) => p.key));
        await checkStale();
      };
    } else if (!compLane && segments.length) {
      text = `The ${L.COMP_NAME} playlist is gone (deleted in LUNA?). Your ${segments.length} comp section${segments.length === 1 ? ' is' : 's are'} still saved.`;
      fixLabel = 'Rebuild it';
      noticeFix = () => commit(current(), { force: true });
    } else if (compLane && playing && playing !== compLane) {
      text = `LUNA is playing ${playing.name.value} on this track, not the comp.`;
      fixLabel = 'Hear the comp';
      noticeFix = () => audition(compLane);
    } else if (compLane && groupActive() && mates.some((m) => m.lane && session.playlistFor(m.track) !== m.lane)) {
      const off = mates.filter((m) => m.lane && session.playlistFor(m.track) !== m.lane);
      text = `${off.map((m) => `"${m.track.name.value}"`).join(', ')} ${off.length === 1 ? 'is' : 'are'} not playing ${off.length === 1 ? 'its' : 'their'} comp.`;
      fixLabel = 'Hear the comp';
      noticeFix = () => audition(compLane);
    } else if (othersSoloed.length && track.solo?.on !== true) {
      text = `Solo is on for ${othersSoloed.map((t) => `"${t.name.value}"`).join(', ')}, so this track is silent.`;
      fixLabel = 'Solo this track too';
      noticeFix = () => track.solo.toggle();
    } else if (compLane && L.compBelowNewer(session, track, compLane) && L.keepsOnTop(session, track)) {
      text = `${compLane.name.value} is below newer takes in LUNA's playlist list. Your next change moves it back to the top.`;
      fixLabel = 'Move it to the top now';
      noticeFix = async () => {
        for (const m of [{ track, lane: compLane }, ...(groupActive() ? mates.filter((x) => x.lane) : [])]) await L.keepCompOnTop(session, m.track, m.lane);
      };
      altLabel = 'Leave it here';
      noticeAlt = async () => {
        for (const t of [track, ...(groupActive() ? mates.map((m) => m.track) : [])]) await L.setKeepOnTop(session, t, false);
        paintNotice();
      };
    } else if (compLane && !busy && L.misnamedCompClips(session, compLane, segments).length) {
      const n = L.misnamedCompClips(session, compLane, segments).length;
      text = `${n} comp clip${n === 1 ? '' : 's'} in LUNA's Timeline ${n === 1 ? 'has' : 'have'} a name that isn't ${n === 1 ? 'its' : 'their'} take's (after an undo, or a take renamed in LUNA). Your next change names them too.`;
      fixLabel = 'Name them now';
      noticeFix = async () => { busy = true; try { await L.nameCompClips(session, compLane, segments); } finally { busy = false; paintNotice(); } };
    }
  }
  paintRaise();
  $('notice').style.display = text ? 'flex' : 'none';
  if ($('noticeText').textContent !== text) $('noticeText').textContent = text;
  $('noticeFix').textContent = fixLabel;
  $('noticeAlt').textContent = altLabel;
  $('noticeAlt').style.display = altLabel ? '' : 'none';
}
// After "Leave it here": a quiet button in the comp row's name area, for when SwipeComp should
// go back to the top of LUNA's list (and stay there as you comp).
function paintRaise() {
  const show = !!(session && track && compLane && L.compBelowNewer(session, track, compLane) && !L.keepsOnTop(session, track));
  $('raise').hidden = !show;
}
$('raise').addEventListener('mousedown', (e) => e.preventDefault());
$('raise').onclick = () => {
  if (!session || !track || !compLane || blocked()) return;
  const all = [{ track, lane: compLane }, ...(groupActive() ? mates.filter((m) => m.lane) : [])];
  (async () => { await quietPass(); for (const m of all) await L.keepCompOnTop(session, m.track, m.lane); })()
    .then(paintNotice, (e) => setStatus(e.message ?? String(e), 'error'));
};

for (const [id, get] of [['noticeFix', () => noticeFix], ['noticeAlt', () => noticeAlt]]) {
  $(id).addEventListener('mousedown', (e) => e.preventDefault());
  $(id).onclick = () => { const fn = get(); if (fn) quietPass().then(fn).catch((e) => setStatus(e.message ?? String(e), 'error')); };
}

// Play / stop and solo, mirroring LUNA's state.
function paintTransport() {
  paintNotice();
  const playing = session?.transport.playing.value === true, soloed = track?.solo?.on === true;
  const play = $('play'), solo = $('solo'), loop = $('loop');
  const text = playing ? '■ Stop' : '▶ Play';
  if (play.textContent !== text) play.textContent = text;
  play.classList.toggle('on', playing);
  solo.classList.toggle('on', soloed);
  solo.disabled = !track;
  loop.classList.toggle('on', !!session && L.isLooping(session));
  loop.disabled = !track;
}
$('play').onclick = async () => {
  if (!session) return;
  if (!session.transport.playing.value) await quietPass();   // no take switched in while it plays
  L.playOrStop(session, view.start, view.end).catch((e) => setStatus(e.message ?? String(e), 'error'));
};
$('loop').onclick = () => {
  if (!session || !track) return;
  L.toggleLoop(session, current(), session.transport.tick)
    .then((r) => { if (r === 'none') setStatus('Nothing to loop yet: drag across the bar numbers to set a loop, or put the playhead in a comp section.'); })
    .catch((e) => setStatus(e.message ?? String(e), 'error'));
};
$('solo').onclick = () => { if (track) quietPass().then(() => track.solo.toggle()).catch((e) => setStatus(e.message ?? String(e), 'error')); };

// Undo and Redo step through LUNA's own undo history (shared with everything done in LUNA). LUNA's
// Cmd+Z is not sure to reach a full Add On page, so the page has buttons, named after the step
// they would take, and handles Cmd+Z and Shift+Cmd+Z itself.
let undoSteps = { undo: '', redo: '' }, undoTimer;
function scheduleUndoSteps() {
  clearTimeout(undoTimer);
  undoTimer = setTimeout(() => void readUndoSteps(), 120);
}
async function readUndoSteps() {
  if (!session) { undoSteps = { undo: '', redo: '' }; paintUndo(); return; }
  try {
    const at = `/sessions/${session.uid}`;
    const [cur, queue] = await Promise.all([luna.raw.get(`${at}/undo_uid`), luna.raw.get(`${at}/undo_queues`, { levels: 2 })]);
    const entries = (queue?.children ?? []).filter((c) => c.properties).map((c) => ({
      rowid: c.properties.rowid?.value, uid: c.properties.uid?.value, name: c.properties.name?.value,
    }));
    undoSteps = L.undoSteps(entries, cur?.value, { canUndo: session.canUndo.value, canRedo: session.canRedo.value });
  } catch {
    undoSteps = { undo: '', redo: '' };   // the buttons still work, unnamed
  }
  paintUndo();
}
function paintUndo() {
  const u = $('undo'), r = $('redo');
  const canU = !!session && !blocked() && session.canUndo.value === true, canR = !!session && !blocked() && session.canRedo.value === true;
  if (u.disabled !== !canU) u.disabled = !canU;
  if (r.disabled !== !canR) r.disabled = !canR;
  const ut = keyNames(undoSteps.undo ? `Undo "${undoSteps.undo}" (Cmd+Z)` : 'Undo (Cmd+Z)');
  const rt = keyNames(undoSteps.redo ? `Redo "${undoSteps.redo}" (Shift+Cmd+Z)` : 'Redo (Shift+Cmd+Z)');
  if (u.title !== ut) u.title = ut;
  if (r.title !== rt) r.title = rt;
}
async function undoOrRedo(redo) {
  if (!session || blocked()) return;
  await quietPass();
  if (busy) return;
  if (!(redo ? session.canRedo.value : session.canUndo.value)) return;
  const name = redo ? undoSteps.redo : undoSteps.undo;
  const step = name ? `"${name}"` : 'the last change';
  trace(redo ? 'redo' : 'undo', step);
  // A big undo can take a while (one took 103 s on 11/27, before AddOnLogic.indexStore), so the
  // page is covered meanwhile, as for a comp change: a second Cmd+Z pressed because it seemed stuck
  // would undo another step.
  busy = true;
  $('scroller').classList.add('busy');
  paintUndo();
  startWork({ title: `${redo ? 'Redoing' : 'Undoing'} ${step}`, line: `LUNA is ${redo ? 'redoing' : 'undoing'} it` });
  const mark = () => luna.raw.get(`/sessions/${session.uid}/undo_uid`).then((v) => v?.value);
  let before;
  try { before = await mark(); } catch { before = undefined; }
  try {
    await (redo ? session.redo() : session.undo());
    setStatus(`${redo ? 'Redid' : 'Undid'} ${step}`);
  } catch (e) {
    // LUNA cuts the page's connection during a long undo and goes on with it: see what it holds.
    trace(redo ? 'redo' : 'undo', 'failed:', e.message ?? e);
    let after;
    if (before !== undefined && await connectedAgain()) {
      try { after = await mark(); } catch { after = undefined; }
    }
    if (after !== undefined && after !== before) setStatus(`${redo ? 'Redid' : 'Undid'} ${step}. LUNA was slow to confirm it, but it is done.`);
    else setStatus(e.message ?? String(e), 'error');
  } finally {
    stopWork();
    busy = false;
    $('scroller').classList.remove('busy');
    paintUndo();
    if (rebindLater) await bindTrack(track?.id, false);
    scheduleGather();
    schedulePaint();
    scheduleNotice();
    scheduleStale();
  }
}
$('undo').onclick = () => void undoOrRedo(false);
$('redo').onclick = () => void undoOrRedo(true);
window.addEventListener('keydown', (e) => {
  if (!(e.metaKey || e.ctrlKey) || e.altKey || e.key.toLowerCase() !== 'z') return;
  const el = e.target;
  if ((el instanceof HTMLInputElement && el.type !== 'checkbox') || el instanceof HTMLTextAreaElement) return;   // a text box keeps its own undo
  e.preventDefault();   // claimed, so LUNA does not undo a second time
  void undoOrRedo(e.shiftKey);
}, true);

// Header controls never keep the keyboard focus, so Space always reaches LUNA as play / stop
// rather than pressing the last button clicked (Clear comp, say) again.
for (const b of document.querySelectorAll('header button')) b.addEventListener('mousedown', (e) => e.preventDefault());
for (const el of document.querySelectorAll('header select, header input')) {
  el.addEventListener('change', () => el.blur());
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === 'Escape') el.blur(); });
}

$('fit').onclick = fit;
$('zoomIn').onclick = () => zoom(0.5);
$('zoomOut').onclick = () => zoom(2);
$('clear').onclick = () => { if (track && !blocked() && current().length) void commit([]); };
$('track').onchange = () => void bindTrack($('track').value, true);

// Base: fill the comp's gaps with one take (on an empty comp, the whole take).
function fillBaseSelect() {
  const sel = $('base');
  sel.replaceChildren(new Option('a take…', ''), ...takes.map((t) => new Option(t.name.value ?? t.id, t.id)));
  sel.value = '';
}
$('base').onchange = () => {
  const take = takes.find((t) => t.id === $('base').value);
  $('base').value = '';
  if (!take || !track || blocked()) return;
  const next = L.fillGaps(current(), take.id, L.extent([take]));
  if (sameList(next, current())) { setStatus(`No gaps for ${take.name.value} to fill: the comp has a section wherever it has audio.`); return; }
  void commit(next);
};
// What Base does depends on the comp: on an empty one it starts the comp from a whole take.
function paintBase() {
  const text = current().length ? 'Fill gaps from' : 'Start from';
  if ($('baseText').textContent !== text) $('baseText').textContent = text;
}

// ── Tidy: tiny gaps and scraps ──────────────────────────────────────────────────────────
// A swipe that stops just short of a section leaves a sliver of silence; one that stops just
// past it leaves a scrap of a take a few ms long. Tidy lists them (under L.TINY_MS). For each,
// the user picks which neighbouring take fills it (or silence, for a scrap), or to leave it
// alone; nothing is picked for them. Apply makes the picks as one undo step; "Leave it" is
// remembered, and those stop being counted.
let tidyBits = [], tidyOpen = false, tidyShown = '';
const tinyMs = (a, b) => { const t = session.musical.timeline; return (t.seconds(b) - t.seconds(a)) * 1000; };
const extentOf = (id) => { const p = session.playlists.byId(id); return p ? L.extent([p]) : undefined; };
const msText = (v) => (v < 10 ? `${v.toFixed(1)} ms` : `${Math.round(v)} ms`);
const tidyRows = () => [...$('tidyList').querySelectorAll('.tidyRow')];
// Red arrows under the Tidy button, angled in from either side and bouncing toward it, when a
// tiny gap or scrap appears (more than were open on this track), so the button isn't missed.
// They fade after 6 s and go at once on a click on Tidy; they take no clicks.
const tidyArrows = document.createElement('div');
tidyArrows.id = 'tidyArrows';
tidyArrows.hidden = true;
{
  const arrow = '<svg width="28" height="51" viewBox="0 0 28 50"><path d="M14 1 L27 18 L18 18 L18 49 L10 49 L10 18 L1 18 Z" fill="#ff3b30" stroke="#5a0b07" stroke-width="1.5" stroke-linejoin="round"/></svg>';
  tidyArrows.innerHTML = `<div class="tidyArrow" data-side="l"><div>${arrow}</div></div><div class="tidyArrow" data-side="r"><div>${arrow}</div></div>`;
}
document.body.append(tidyArrows);
let tidySeen = { track: undefined, open: 0 }, tidyArrowTimer;
function placeTidyArrows() {
  const r = $('tidy').getBoundingClientRect();
  if (!r.width) { hideTidyArrows(); return; }
  const [left, right] = tidyArrows.children;
  left.style.left = `${r.left + r.width * 0.3 - 14}px`;
  right.style.left = `${r.right - r.width * 0.3 - 14}px`;
  left.style.top = right.style.top = `${r.bottom + 2}px`;
}
function showTidyArrows() {
  tidyArrows.hidden = false;
  placeTidyArrows();
  if (tidyArrows.hidden) return;
  tidyArrows.classList.remove('go');
  void tidyArrows.offsetWidth;   // restart the bounce and the fade
  tidyArrows.classList.add('go');
  clearTimeout(tidyArrowTimer);
  tidyArrowTimer = setTimeout(hideTidyArrows, 6000);
}
function hideTidyArrows() {
  clearTimeout(tidyArrowTimer);
  tidyArrows.hidden = true;
  tidyArrows.classList.remove('go');
}
window.addEventListener('resize', () => { if (!tidyArrows.hidden) placeTidyArrows(); });
function paintTidy() {
  tidyBits = session && track && session.musical.timeline.tempoLoaded ? L.tinyBits(current(), tinyMs) : [];
  const alone = track ? L.leftAlone(session, track) : new Set();
  const open = tidyBits.filter((b) => !alone.has(b.key)).length, btn = $('tidy');
  btn.hidden = tidyBits.length === 0;
  const label = open ? `Tidy (${open})` : 'Tidy';
  if (btn.textContent !== label) btn.textContent = label;
  btn.classList.toggle('quiet', !open);
  // New ones to tidy (or a track opened with some waiting): point at the button.
  if (track?.id !== tidySeen.track) tidySeen = { track: track?.id, open: 0 };
  if (open > tidySeen.open && !tidyOpen) showTidyArrows();
  else if (!open) hideTidyArrows();
  tidySeen.open = open;
  if (!tidyArrows.hidden) placeTidyArrows();
  if (!tidyBits.length) tidyOpen = false;
  $('tidyPanel').hidden = !tidyOpen;
  if (tidyOpen) fillTidyList(alone);
  $('tidyGo').disabled = busy || !tidyRows().some((r) => r.dataset.use && r.dataset.use !== 'leave');
}
function fillTidyList(alone) {
  const sig = tidyBits.map((b) => b.key).join('|');
  if (sig === tidyShown) return;
  const picked = new Map(tidyRows().map((r) => [r.dataset.key, r.dataset.use]));
  tidyShown = sig;
  const t = session.musical.timeline;
  $('tidyList').replaceChildren(...tidyBits.map((b) => {
    const bb = t.barBeat(b.start), where = `bar ${bb.bar}, beat ${bb.beat}`;
    const what = b.kind === 'gap'
      ? `${msText(b.ms)} of silence between ${nameOf(b.before)} and ${nameOf(b.after)}, ${where}`
      : `${msText(b.ms)} of ${nameOf(b.take)}${b.before || b.after ? ` between ${b.before ? nameOf(b.before) : 'silence'} and ${b.after ? nameOf(b.after) : 'silence'}` : ' on its own'}, ${where}`;
    const row = document.createElement('div');
    row.className = 'tidyRow';
    row.dataset.key = b.key;
    row.dataset.use = picked.get(b.key) ?? (alone.has(b.key) ? 'leave' : '');
    const text = document.createElement('span');
    text.textContent = what;
    const choices = document.createElement('span');
    choices.className = 'choices';
    const choice = (value, caption, title, ok = true) => {
      const c = document.createElement('button');
      c.textContent = caption;
      c.title = title;
      c.dataset.value = value;
      c.disabled = !ok;
      c.classList.toggle('picked', row.dataset.use === value);
      c.onclick = () => {
        row.dataset.use = row.dataset.use === value ? '' : value;   // a second click unpicks
        for (const o of choices.children) o.classList.toggle('picked', o.dataset.value === row.dataset.use);
        schedulePaint();
      };
      return c;
    };
    choices.append(document.createTextNode(b.kind === 'gap' ? 'Fill with' : 'Replace with'));
    for (const o of L.tidyTakes(b, extentOf)) {
      choices.append(choice(o.take, nameOf(o.take), o.ok ? `${nameOf(o.take)} fills it` : `${nameOf(o.take)} has no audio there`, o.ok));
    }
    if (b.kind === 'scrap') choices.append(choice('silence', 'Silence', 'Make it silent'));
    choices.append(choice('leave', 'Leave it', 'Leave it as it is, and stop counting it'));
    const show = document.createElement('button');
    show.textContent = 'Show';
    show.title = 'Zoom in on it';
    show.onclick = () => showTick(b.start, b.stop);
    row.append(text, choices, show);
    return row;
  }));
}
function showTick(a, b) {
  const span = Math.max(Luna.QUARTER_NOTE, (b - a) * 60), mid = (a + b) / 2;
  view = { start: Math.max(0, mid - span / 2), end: Math.max(0, mid - span / 2) + span };
  scheduleGather();
  schedulePaint();
}
async function closeTidy(apply) {
  const rows = tidyRows();
  const leave = rows.filter((r) => r.dataset.use === 'leave').map((r) => r.dataset.key);
  const choices = rows
    .filter((r) => r.dataset.use && r.dataset.use !== 'leave')
    .map((r) => ({ bit: tidyBits.find((b) => b.key === r.dataset.key), use: r.dataset.use === 'silence' ? null : r.dataset.use }))
    .filter((c) => c.bit);
  tidyOpen = false;
  tidyShown = '';
  if (track) await L.setLeftAlone(session, track, leave);
  if (apply && choices.length) await commit(L.tidy(current(), choices));
  schedulePaint();
}
$('tidy').onclick = () => { hideTidyArrows(); tidyOpen = !tidyOpen; tidyShown = ''; schedulePaint(); };
$('tidyGo').onclick = () => void closeTidy(true);
$('tidyClose').onclick = () => void closeTidy(false);
// Like the header's controls, the panel never keeps the keyboard focus (Space stays play / stop).
$('tidyPanel').addEventListener('mousedown', (e) => e.preventDefault());

window.addEventListener('resize', () => { scheduleGather(); schedulePaint(); });

// ── binding to LUNA ────────────────────────────────────────────────────────────────────

function fillTrackSelect() {
  const sel = $('track'), list = session ? L.compableTracks(session) : [];
  // Every audio track, in the session's order, with its number of takes. A track with one take
  // is comped by keeping the parts of it you want (and silencing the rest).
  sel.replaceChildren(...list.map((t) => {
    const n = L.takesOf(session, t).length;
    return new Option(`${t.name.value ?? t.id} (${n} take${n === 1 ? '' : 's'})`, t.id);
  }));
  if (track && list.includes(track)) sel.value = track.id;
  const empty = $('empty');
  empty.style.display = list.length ? 'none' : 'block';
  empty.textContent = session ? 'This session has no audio tracks yet.' : '';
  return list;
}

let rebindTimer;
function scheduleRebind() {
  clearTimeout(rebindTimer);
  rebindTimer = setTimeout(() => { if (busy) rebindLater = true; else void bindTrack(track?.id, false); }, 60);
}

function bindClipProps() {
  release(clipOffs);
  for (const lane of compLane ? [compLane, ...takes] : takes) {
    for (const clip of lane.clips.items) {
      if (clip.clipType.value === 'midi') {
        const offs = clipOffs;   // notes edited in LUNA redraw the take
        void clip.midi.ready().then(() => { if (offs === clipOffs) clipOffs.push(clip.midi.notes.onChange(scheduleGather)); }, () => {});
      }
      for (const prop of [clip.start, clip.stop, clip.sourceStart, clip.layer, clip.gain, clip.renderSourceUid]) clipOffs.push(prop.onChange(scheduleGather));
      if (lane === compLane) clipOffs.push(clip.name.onChange(scheduleNotice));
      else clipOffs.push(clip.renderSourceUid.onChange(scheduleStale));   // a take warped anew
    }
  }
}

async function bindTrack(id, refit) {
  release(trackOffs);
  release(clipOffs);
  rebindLater = false;
  const opened = !track || track.id !== id;   // a track newly opened, not the same one refreshed after an edit
  if (opened) {
    if (analyzing) stopPass = true;               // the last track's waveform pass gives way
    askDone?.(false);                             // and so does a question about it
    leadClosed = false;                           // a track opened shows its takes
    held = undefined;                                  // a held change belongs to its track
    stale = [];
    mates = []; release(groupOffs); paintGroup();      // and so does a group, until refreshGroup looks again
  }
  track = id ? session.tracks.byId(id) : undefined;
  if (!track) { takes = []; compLane = undefined; segments = []; scene = undefined; mates = []; release(groupOffs); paintGroup(); setStatus(summary()); schedulePaint(); return; }
  $('track').value = track.id;
  const lanes = L.playlistsOf(session, track);
  await Promise.all([...lanes.map((p) => p.clips.load()), track.controls.load()]);
  trackOffs.push(track.solo.real.onChange(paintTransport));
  paintTransport();
  compLane = L.compLaneOf(session, track);
  const oldestFirst = L.takesOf(session, track);
  // Colours follow recording order among takes with something on them: the order group comping
  // pairs takes in, so take 1 is one colour on every grouped track, take 2 another, and an empty
  // New Version on one track does not shift them.
  const recorded = L.recordedTakes(session, track);
  colorIndex = new Map([...recorded, ...oldestFirst.filter((p) => !recorded.includes(p))].map((p, i) => [p.id, i]));
  takes = [...oldestFirst].reverse();   // newest take at the top, as in LUNA's Timeline
  fillBaseSelect();
  // The crossfade length this track's comp was built with (10 ms for a comp built before the
  // page saved it, which is what those were built with unless the box was changed).
  if (track.id !== fadeShownFor) { $('fade').value = String(L.savedFadeMs(session, track) ?? 10); fadeShownFor = track.id; }
  $('fadeBox').hidden = L.isMidiTrack(track);   // LUNA fades audio clips only
  segments = L.prune(L.savedSegments(session, track), takes.map((p) => p.id));
  const saved = L.store(session).value(track.id, 'segments');
  trackOffs.push(saved.onChange(() => {
    segments = L.prune(L.savedSegments(session, track), takes.map((p) => p.id));
    if (!busy) setStatus(summary());
    schedulePaint();
    scheduleNotice();
    scheduleStale();
  }));
  trackOffs.push(L.store(session).value(track.id, 'placed').onChange(() => { scheduleNotice(); scheduleStale(); }));
  trackOffs.push(track.playlistUid.onChange(() => { paintNotice(); schedulePaint(); }));
  trackOffs.push(L.store(session).value(track.id, 'onTop').onChange(paintNotice));
  trackOffs.push(track.name.onChange(() => { fillTrackSelect(); setStatus(summary()); }));
  for (const lane of lanes) {
    // scheduleGroup: a take that just got its recording changes the take counts the group comp checks.
    trackOffs.push(lane.clips.onChange(() => { bindClipProps(); scheduleGather(); scheduleNotice(); scheduleGroup(); }));
    trackOffs.push(lane.name.onChange(() => { fillBaseSelect(); schedulePaint(); scheduleNotice(); }));
    trackOffs.push(lane.version.onChange(scheduleRebind));   // take numbers moved: re-sort the takes
  }
  bindClipProps();
  setStatus(summary());
  const grouped = refreshGroup().catch(() => {});
  if (refit === 'luna') lunaView();
  else if (refit) fit();
  scheduleGather();
  schedulePaint();
  // Waveforms are fetched when a track is opened (or a pass is still owed), never on the refresh
  // after an edit or an undo: that would add a step after the user's own and end their redo.
  // Then, on opening, the warp heads-up if the track needs it, and a look for sections behind their takes.
  void (async () => {
    await nameClipsIfNeeded();
    if (opened || passWanted) await drawMissingWaveforms();
    if (opened) { await grouped; await offerHeadsUp(); void checkStale(); }
  })();
}

async function bindSession() {
  release(sessionOffs);
  release(trackOffs);
  release(clipOffs);
  track = undefined; compLane = undefined; takes = []; segments = []; scene = undefined; fadeShownFor = undefined;
  session = luna.sessions.current();
  if (!session) { fillTrackSelect(); setStatus('No session open'); schedulePaint(); return; }
  setStatus(`Loading ${session.name.value ?? ''}...`);
  await session.ready();
  await Promise.all([session.musical.ready(), session.playlists.load(), session.sources?.load(), L.store(session).load(), session.markers.load()]);
  // LUNA's markers on the ruler: follow them being added, removed, moved, renamed or recoloured.
  let markerOffs = [];
  const watchMarkers = () => {
    release(markerOffs);
    for (const m of session.markers.items) for (const p of [m.name, m.location, m.color]) markerOffs.push(p.onChange(schedulePaint));
    schedulePaint();
  };
  sessionOffs.push(() => release(markerOffs));
  sessionOffs.push(session.markers.onChange(watchMarkers));
  watchMarkers();
  sessionOffs.push(session.playlists.onChange(() => {
    fillTrackSelect();
    if (busy) rebindLater = true;
    else void bindTrack(track?.id, false);
  }));
  // Every track's solo, so the page can say when a solo elsewhere silences this track.
  let soloOffs = [];
  const watchSolos = async () => {
    release(soloOffs);
    await Promise.all(session.visibleTracks.map((t) => t.controls.load().catch(() => {})));
    for (const t of session.visibleTracks) if (t.solo) soloOffs.push(t.solo.real.onChange(() => { paintTransport(); schedulePaint(); }));   // the grouped tracks' small Solos too
    paintTransport();
  };
  sessionOffs.push(() => release(soloOffs));
  sessionOffs.push(session.tracks.onChange(() => { fillTrackSelect(); void watchSolos(); }));
  void watchSolos();
  sessionOffs.push(session.transport.location.onChange(schedulePlayhead));
  for (const p of [session.transport.looping, session.transport.loopStart, session.transport.loopStop]) {
    sessionOffs.push(p.onChange(() => { paintTransport(); schedulePaint(); }));   // LUNA's loop, set here or in LUNA
  }
  // LUNA's newest undo entry (session.undoUid, SDK 3.1.2 Update 2) moves with every new step, undo
  // and redo. The other three alone missed some: after a swipe the Undo button could still name
  // the step before it (seen 12/9).
  for (const p of [session.canUndo, session.canRedo, session.changeCount, session.undoUid].filter(Boolean)) sessionOffs.push(p.onChange(scheduleUndoSteps));
  // Groups switched on or off (the edit context's group selection), or their members changed.
  sessionOffs.push(luna.raw.subscribe(`${session.path}/contexts/main`, scheduleGroup));
  sessionOffs.push(luna.raw.subscribe(`${session.path}/groups`, scheduleGroup, { recursive: true }));
  sessionOffs.push(() => release(groupOffs));
  scheduleUndoSteps();
  sessionOffs.push(session.transport.playing.onChange(() => {
    paintTransport();
    if (!session.transport.playing.value && passWanted) void drawMissingWaveforms();
  }));
  paintTransport();
  sessionOffs.push(session.musical.timeline.onChange(scheduleGather));
  // The waveform height: the track's or group's once set here, else LUNA's (see stepWave, applyView).
  sessionOffs.push(session.context.waveformZoom.onChange(() => { if (waveZoom === undefined) scheduleGather(); }));
  for (const p of [session.context.grid, session.context.gridEnable, session.context.property('grid_modifier'), session.context.property('grid_adaptive')]) {
    sessionOffs.push(p.onChange(schedulePaint));   // LUNA's Grid: the lines drawn and what Snap uses
  }
  if (session.sources) sessionOffs.push(session.sources.onChange(scheduleGather));
  // Open LUNA's selected track; failing that, the first with takes to swipe between.
  const list = fillTrackSelect(), focused = session.focusedTrack.value;
  const severalTakes = list.find((t) => L.takesOf(session, t).length > 1);
  await bindTrack((list.find((t) => t === focused) ?? severalTakes ?? list[0])?.id, 'luna');   // opens where LUNA's Timeline was working
}

async function connect() {
  for (;;) {
    try {
      // Three minutes for each answer, not the SDK's ten seconds, as a margin: a request given up on
      // does not stop LUNA from finishing it. (The long waits once seen here were the page's own
      // copy of the session catching up, not LUNA: see AddOnLogic.indexStore.)
      luna = await Luna.connect({ requestTimeoutMs: 180000 });
      // Before anything loads: keeps the SDK's copy of the session small, leaving out the warp
      // markers that every comp clip copied from a warped take carries.
      if (!L.indexStore(luna.store)) trace('indexStore: the SDK store is not as expected; left as it is');
      break;
    } catch (e) {
      setStatus(e instanceof Luna.NotRunning ? 'Waiting for LUNA...' : e.message);
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
  void showVersion();
  // Option-Cmd-] and Option-Cmd-[ (Ctrl-Alt on Windows), LUNA's own waveform zoom keys, step the
  // page's waveform height, as Option+scroll does. Inside LUNA they reach the page once it has the
  // keyboard (seen 12/9: each press arrived, aimed at the page's body), and the page claims them.
  window.addEventListener('keydown', (e) => {
    if (!e.altKey || !(e.metaKey || e.ctrlKey) || e.shiftKey || (e.code !== 'BracketRight' && e.code !== 'BracketLeft')) return;
    e.preventDefault();
    e.stopPropagation();
    if (session) stepWave(e.code === 'BracketRight');
  });
  // LUNA's undo, redo, play and record keys keep working while this page has the focus.
  const keys = Luna.bindShortcuts(luna);
  // Inside LUNA the page leaves keys to LUNA (bindShortcuts installs nothing there). But once the
  // takes area has been clicked (a take's name, say) and has takes to scroll through, the web view
  // uses Space to scroll it, and LUNA never sees the key: Space did nothing until Play was clicked
  // (seen in LUNA 3.1.2). So inside LUNA the page takes Space itself and plays or stops, as Play does.
  if (!keys.installed) {
    window.addEventListener('keydown', (e) => {
      if (e.key !== ' ' || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      const el = e.target;
      if ((el instanceof HTMLInputElement && el.type !== 'checkbox') || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) return;
      e.preventDefault();
      $('play').onclick();
    });
  }
  await luna.sessions.ready();
  const rebind = () => bindSession().catch((e) => setStatus(`Could not read the session: ${e.message ?? e}`, 'error'));
  luna.sessions.focused.onChange(rebind);
  luna.sessions.items.onChange(rebind);
  luna.status.onChange(() => { if (luna.status.value === 'disconnected') setStatus('Reconnecting...'); });
  await rebind();
}

connect();
