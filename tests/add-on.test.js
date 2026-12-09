// Runs against Luna.MockEngine: no LUNA needed. `npm test`.
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';

// The SDK bundle the page itself loads (vendor/luna.global.js, Luna.MockEngine included), so the
// tests run the code that ships and need nothing from UA beyond this folder.
const Luna = new Function(`${readFileSync(new URL('../vendor/luna.global.js', import.meta.url), 'utf8')}\nreturn Luna;`)();

globalThis.Luna = Luna; // logic.js is a classic script that reads the Luna global
await import('../logic.js');
const L = globalThis.AddOnLogic;
const BAR = Luna.WHOLE_NOTE;
const BEAT = Luna.QUARTER_NOTE;

describe('the comp list', () => {
  it('a swipe takes over what it covers and splits what it lands inside', () => {
    let s = L.applySwipe([], 'A', 0, 8 * BAR);
    s = L.applySwipe(s, 'B', 2 * BAR, 4 * BAR);
    expect(s).toEqual([
      { start: 0, stop: 2 * BAR, take: 'A' },
      { start: 2 * BAR, stop: 4 * BAR, take: 'B' },
      { start: 4 * BAR, stop: 8 * BAR, take: 'A' },
    ]);
  });

  it('swiping right to left is the same as left to right, and neighbours from one take join', () => {
    let s = L.applySwipe([], 'A', 4 * BAR, 0);
    s = L.applySwipe(s, 'A', 4 * BAR, 6 * BAR);
    expect(s).toEqual([{ start: 0, stop: 6 * BAR, take: 'A' }]);
  });

  it('clearing a range leaves a gap', () => {
    const s = L.clearRange([{ start: 0, stop: 8 * BAR, take: 'A' }], 2 * BAR, 3 * BAR);
    expect(s).toEqual([{ start: 0, stop: 2 * BAR, take: 'A' }, { start: 3 * BAR, stop: 8 * BAR, take: 'A' }]);
  });

  it('a click switches the section under it to the clicked take, keeping its edges', () => {
    const s = [{ start: 0, stop: 2 * BAR, take: 'A' }, { start: 2 * BAR, stop: 4 * BAR, take: 'B' }];
    expect(L.clickChoose(s, 'C', 3 * BAR, { start: 0, stop: 8 * BAR })).toEqual([
      { start: 0, stop: 2 * BAR, take: 'A' },
      { start: 2 * BAR, stop: 4 * BAR, take: 'C' },
    ]);
  });

  it('a click in a gap fills the gap, as far as the take reaches; on an empty comp, the whole take', () => {
    const s = [{ start: 0, stop: 2 * BAR, take: 'A' }, { start: 6 * BAR, stop: 8 * BAR, take: 'A' }];
    expect(L.clickChoose(s, 'B', 3 * BAR, { start: BAR, stop: 5 * BAR })).toEqual([
      { start: 0, stop: 2 * BAR, take: 'A' },
      { start: 2 * BAR, stop: 5 * BAR, take: 'B' },
      { start: 6 * BAR, stop: 8 * BAR, take: 'A' },
    ]);
    expect(L.clickChoose([], 'B', 3 * BAR, { start: BAR, stop: 5 * BAR })).toEqual([{ start: BAR, stop: 5 * BAR, take: 'B' }]);
  });

  it('a swipe is kept inside the take', () => {
    expect(L.clampToExtent(5 * BAR, 0, { start: BAR, stop: 4 * BAR })).toEqual([BAR, 4 * BAR]);
    expect(L.clampToExtent(5 * BAR, 6 * BAR, { start: BAR, stop: 4 * BAR })).toBeUndefined();
  });

  it('segments from takes that are gone are dropped', () => {
    expect(L.prune([{ start: 0, stop: BAR, take: 'A' }, { start: BAR, stop: 2 * BAR, take: 'X' }], ['A'])).toEqual([{ start: 0, stop: BAR, take: 'A' }]);
  });
});

describe('dragging a section edge', () => {
  const two = [{ start: 0, stop: 4 * BAR, take: 'A' }, { start: 4 * BAR, stop: 8 * BAR, take: 'B' }];

  it('dragging the seam right grows the left section and shrinks the right one', () => {
    expect(L.moveEdge(two, two[0], 'stop', 5 * BAR)).toEqual([
      { start: 0, stop: 5 * BAR, take: 'A' },
      { start: 5 * BAR, stop: 8 * BAR, take: 'B' },
    ]);
  });

  it('dragging an edge inward lets the touching neighbour take up the space', () => {
    expect(L.moveEdge(two, two[1], 'start', 6 * BAR)).toEqual([
      { start: 0, stop: 6 * BAR, take: 'A' },
      { start: 6 * BAR, stop: 8 * BAR, take: 'B' },
    ]);
  });

  it('with nothing next to it, dragging inward opens a gap and dragging outward grows into empty space', () => {
    expect(L.moveEdge(two, two[1], 'stop', 7 * BAR)).toEqual([
      { start: 0, stop: 4 * BAR, take: 'A' },
      { start: 4 * BAR, stop: 7 * BAR, take: 'B' },
    ]);
    expect(L.moveEdge(two, two[0], 'start', -2 * BAR, { extent: { start: -BAR, stop: 9 * BAR } })[0]).toEqual({ start: -BAR, stop: 4 * BAR, take: 'A' });
  });

  it('a section never shrinks below its minimum or grows past its take', () => {
    expect(L.moveEdge(two, two[0], 'stop', 0, { minLen: 10 })[0]).toEqual({ start: 0, stop: 10, take: 'A' });
    expect(L.moveEdge(two, two[1], 'stop', 20 * BAR, { extent: { start: 0, stop: 9 * BAR } })[1]).toEqual({ start: 4 * BAR, stop: 9 * BAR, take: 'B' });
  });
});

describe('a base take', () => {
  it('on an empty comp, uses the whole take', () => {
    expect(L.fillGaps([], 'A', { start: BAR, stop: 9 * BAR })).toEqual([{ start: BAR, stop: 9 * BAR, take: 'A' }]);
  });

  it('fills only the gaps, keeping what was chosen', () => {
    const s = [{ start: 2 * BAR, stop: 3 * BAR, take: 'B' }, { start: 5 * BAR, stop: 6 * BAR, take: 'C' }];
    expect(L.fillGaps(s, 'A', { start: 0, stop: 8 * BAR })).toEqual([
      { start: 0, stop: 2 * BAR, take: 'A' },
      { start: 2 * BAR, stop: 3 * BAR, take: 'B' },
      { start: 3 * BAR, stop: 5 * BAR, take: 'A' },
      { start: 5 * BAR, stop: 6 * BAR, take: 'C' },
      { start: 6 * BAR, stop: 8 * BAR, take: 'A' },
    ]);
  });
});

describe('tidying tiny gaps and scraps', () => {
  // Ticks stand for ms here, to keep the numbers readable.
  const ms = (a, b) => b - a;
  const S = (start, stop, take) => ({ start, stop, take });
  const everywhere = () => ({ start: 0, stop: 100000 });

  it('finds gaps and sections shorter than 100 ms, and nothing longer', () => {
    const comp = [S(0, 1000, 'T3'), S(1050, 1053, 'T11'), S(1053, 2000, 'T20'), S(2300, 3000, 'T23')];
    const bits = L.tinyBits(comp, ms);
    expect(bits.map((b) => [b.kind, b.start, b.stop, b.ms, b.before, b.after])).toEqual([
      ['gap', 1000, 1050, 50, 'T3', 'T11'],
      ['scrap', 1050, 1053, 3, undefined, 'T20'],
    ]);
  });

  it('offers the touching takes that have audio there, and chooses none of them', () => {
    const comp = [S(0, 1000, 'A'), S(1040, 2000, 'B'), S(2000, 2050, 'C'), S(2050, 3000, 'B2')];
    const [gap, scrap] = L.tinyBits(comp, ms);
    expect(L.tidyTakes(gap, everywhere)).toEqual([{ take: 'A', ok: true }, { take: 'B', ok: true }]);
    const aEndsAt1000 = (t) => (t === 'A' ? { start: 0, stop: 1000 } : everywhere());
    expect(L.tidyTakes(gap, aEndsAt1000)).toEqual([{ take: 'A', ok: false }, { take: 'B', ok: true }]);
    expect(L.tidyTakes(scrap, everywhere).map((o) => o.take)).toEqual(['B', 'B2']);
  });

  it('fills a gap or a scrap with the take the user picks, or silences a scrap', () => {
    const comp = [S(0, 1000, 'A'), S(1040, 2000, 'B'), S(2000, 2050, 'C'), S(2050, 3000, 'D')];
    const [gap, scrap] = L.tinyBits(comp, ms);
    expect(L.fillBit(comp, gap, 'A')).toEqual([S(0, 1040, 'A'), S(1040, 2000, 'B'), S(2000, 2050, 'C'), S(2050, 3000, 'D')]);
    expect(L.fillBit(comp, gap, 'B')).toEqual([S(0, 1000, 'A'), S(1000, 2000, 'B'), S(2000, 2050, 'C'), S(2050, 3000, 'D')]);
    expect(L.fillBit(comp, scrap, 'D')).toEqual([S(0, 1000, 'A'), S(1040, 2000, 'B'), S(2000, 3000, 'D')]);
    expect(L.fillBit(comp, scrap, null)).toEqual([S(0, 1000, 'A'), S(1040, 2000, 'B'), S(2050, 3000, 'D')]);
  });

  it('applies only the choices made, the same whatever order they were picked in', () => {
    const comp = [S(0, 1000, 'A'), S(1020, 1025, 'C'), S(1025, 2000, 'B'), S(2000, 2040, 'E'), S(2040, 3000, 'F')];
    const [gap, c] = L.tinyBits(comp, ms);
    const choices = [{ bit: gap, use: 'A' }, { bit: c, use: 'A' }];   // E is left alone
    expect(L.tidy(comp, choices)).toEqual([S(0, 1025, 'A'), S(1025, 2000, 'B'), S(2000, 2040, 'E'), S(2040, 3000, 'F')]);
    expect(L.tidy(comp, [...choices].reverse())).toEqual(L.tidy(comp, choices));
  });
});

describe("LUNA's grid", () => {
  const bar = 4 * Luna.TICKS_PER_BEAT;
  it('reads the grid setting as a step in ticks, with triplets and dotted values', () => {
    expect(L.gridStep('1_16', 'normal', bar)).toBe(Luna.WHOLE_NOTE / 16);
    expect(L.gridStep('1_4', 'normal', bar)).toBe(Luna.QUARTER_NOTE);
    expect(L.gridStep('bar', 'normal', 3 * Luna.TICKS_PER_BEAT)).toBe(3 * Luna.TICKS_PER_BEAT);
    expect(L.gridStep('1_8', 'triplet', bar)).toBeCloseTo((Luna.WHOLE_NOTE / 8) * (2 / 3));
    expect(L.gridStep('1_8', 'dotted', bar)).toBe((Luna.WHOLE_NOTE / 8) * 1.5);
    expect(L.gridStep('something new', 'normal', bar)).toBeUndefined();
    expect([L.gridLabel('1_16', 'normal'), L.gridLabel('1_8', 'triplet'), L.gridLabel('bar', 'normal')]).toEqual(['1/16', '1/8T', 'Bar']);
  });
  it('snaps to the nearest grid line in the bar, the next downbeat included', () => {
    const q = Luna.QUARTER_NOTE;
    expect(L.snapInBar(1000 + q * 1.4, 1000, 1000 + bar, q)).toBe(1000 + q);
    expect(L.snapInBar(1000 + q * 3.8, 1000, 1000 + bar, q)).toBe(1000 + bar);
    // A dotted step that doesn't divide the bar: the last line before the bar end, or the end.
    expect(L.snapInBar(1000 + bar - 10, 1000, 1000 + bar, q * 1.5)).toBe(1000 + bar);
  });
});

describe("LUNA's markers on the ruler", () => {
  it('turns LUNA colours into CSS, lightened on request, with text that reads on them', () => {
    // A real marker colour from LUNA: 0xff51275a, a dark purple.
    expect(L.argbCss(0xff51275a)).toBe('rgba(81, 39, 90, 1)');
    expect(L.argbCss(0xff000000, 0.5, 0.5)).toBe('rgba(128, 128, 128, 0.5)');
    expect(L.textOn(0xff51275a)).toBe('#ffffff');
    expect(L.textOn(0xfff7c449)).toBe('#141414');
  });
  it('lays tags out in timeline order, each cut short where the next marker starts', () => {
    const tags = L.layoutTags([{ x: 300, want: 80, id: 'b' }, { x: 200, want: 150, id: 'a' }, { x: 302, want: 50, id: 'c' }], 1000);
    expect(tags.map((t) => [t.id, t.w])).toEqual([['a', 98], ['b', 4], ['c', 50]]);
    expect(L.layoutTags([{ x: 950, want: 120 }], 1000)[0].w).toBe(48);
  });
});

describe('what a playlist plays', () => {
  const clip = (id, start, stop, layer = 0) => ({ id, start: { value: start }, stop: { value: stop }, layer: { value: layer } });

  it('a clip on a higher layer hides the middle of one below', () => {
    const below = clip('a', 0, 10), above = clip('b', 4, 6, 1);
    expect(L.compile([below, above]).map((p) => [p.clip.id, p.start, p.stop])).toEqual([['a', 0, 4], ['b', 4, 6], ['a', 6, 10]]);
  });

  it('on the same layer the narrower clip wins', () => {
    expect(L.compile([clip('a', 0, 10), clip('b', 2, 3)]).map((p) => [p.clip.id, p.start, p.stop])).toEqual([['a', 0, 2], ['b', 2, 3], ['a', 3, 10]]);
  });
});

const realSessionCommand = L.sessionCommand;
async function sessionWithTakes({ count = 3 } = {}) {
  const engine = new Luna.MockEngine();
  engine.addSession('s', { name: 'Demo', tracks: ['Vox'], packageUid: 'pkg' });
  engine.addSource('pkg', 'rec', { name: 'rec.wav', lengthNs: 120e9 });
  // The mock numbers clips per playlist (clip1 in every lane), so copying or deleting by uid
  // across playlists hits the wrong clip; LUNA's uids are unique in the session.
  let clipCounter = 0;
  engine.nextClipId = () => `clip${++clipCounter}`;
  // The mock's set_playlists answers without switching; make it switch, as LUNA does.
  engine.overrideCommand('/sessions/s/set_playlists', (data, e) => {
    for (const t of data.track_uid) {
      const pl = e.children('/sessions/s/playlists').find((p) =>
        e.value(`/sessions/s/playlists/${p}`, 'track_uid') === t && e.value(`/sessions/s/playlists/${p}`, 'version') === data.version);
      if (pl) e.setValue(`/sessions/s/tracks/${t}`, 'playlist_uid', pl);
    }
    return null;
  });
  // The mock has no set_playlist_name (and cannot be given one): catch it on the way out and
  // rename as LUNA does, the track and version picking the playlist.
  const renames = [];
  L.sessionCommand = (s, name, payload) => {
    if (name !== 'set_playlist_name') return realSessionCommand(s, name, payload);
    renames.push(payload);
    const pl = engine.children('/sessions/s/playlists').find((p) =>
      engine.value(`/sessions/s/playlists/${p}`, 'track_uid') === payload.track_uid && engine.value(`/sessions/s/playlists/${p}`, 'version') === payload.version);
    if (pl) engine.setValue(`/sessions/s/playlists/${pl}`, 'name', payload.name);
    return Promise.resolve(null);
  };
  await engine.settled();
  const luna = await Luna.connect({ port_: engine.port() });
  const session = await luna.session();
  await session.ready();
  await Promise.all([session.musical.ready(), session.playlists.load(), session.sources?.load(), L.store(session).load()]);
  const track = session.tracks.items[0];
  // Three takes (unless asked otherwise) of bars 1-9, recorded back to back in one file (as
  // loop recording does).
  for (let i = 1; i < count; i++) await session.newPlaylists([track.id]);
  await engine.settled();
  await session.playlists.membersReady();
  const lanes = L.playlistsOf(session, track);
  const t = session.musical.timeline, seconds = t.seconds(8 * BAR) - t.seconds(0);
  for (const [i, lane] of lanes.entries()) {
    await session.insertClip({ playlistUid: lane.id, sourceUid: 'rec', startTick: 0, stopTick: 8 * BAR, sourceStartNs: i * seconds * 1e9, sourceStopNs: (i + 1) * seconds * 1e9 });
  }
  await engine.settled();
  for (const lane of lanes) await lane.clips.load();
  return { engine, luna, session, track, lanes, t, renames };
}

describe('which edges a comp change fades', () => {
  const P = (a, b) => ({ startTick: a, stopTick: b });
  it('a comp built fresh fades in, crossfades every seam and fades out', () => {
    const pieces = [P(0, 10), P(10, 20), P(30, 40)];
    expect(L.fadeEdits(pieces, ['a', 'b', 'c'], [true, true, true], new Map())).toEqual([
      { kind: 'in', clip: 'a', at: 0, i: 0 },
      { kind: 'cross', left: 'a', right: 'b', at: 10, i: 0 },
      { kind: 'out', clip: 'b', at: 20, i: 1 },
      { kind: 'in', clip: 'c', at: 30, i: 2 },
      { kind: 'out', clip: 'c', at: 40, i: 2 },
    ]);
  });
  it('leaves the far edges of kept clips alone, and fades only around what changed', () => {
    // a and c stay; the middle is new (b2 replaces b).
    const pieces = [P(0, 10), P(10, 20), P(20, 30)];
    const before = new Map([['a', { left: null, right: 'b' }], ['c', { left: 'b', right: null }]]);
    expect(L.fadeEdits(pieces, ['a', 'b2', 'c'], [false, true, false], before)).toEqual([
      { kind: 'cross', left: 'a', right: 'b2', at: 10, i: 0 },
      { kind: 'cross', left: 'b2', right: 'c', at: 20, i: 1 },
    ]);
  });
  it('a kept clip whose neighbour was erased gets a fade-out where the silence starts', () => {
    const pieces = [P(0, 10), P(20, 30)];
    const before = new Map([['a', { left: null, right: 'b' }], ['c', { left: 'b', right: null }]]);
    expect(L.fadeEdits(pieces, ['a', 'c'], [false, false], before)).toEqual([
      { kind: 'out', clip: 'a', at: 10, i: 0 },
      { kind: 'in', clip: 'c', at: 20, i: 1 },
    ]);
  });
});

describe('undo and redo names', () => {
  // As LUNA lists them (read from a session on LUNA 3.1.2): "origin" first, by rowid, with gaps.
  const entries = [
    { rowid: 1, uid: 'o', name: 'origin' },
    { rowid: 416, uid: 'a', name: 'Mute Change' },
    { rowid: 418, uid: 'b', name: 'Swipe Comp' },
    { rowid: 420, uid: 'c', name: 'Move SwipeComp to the top' },
  ];
  it('names the step Undo takes back, and the one Redo puts back', () => {
    expect(L.undoSteps(entries, 'c', { canUndo: true, canRedo: false })).toEqual({ undo: 'Move SwipeComp to the top', redo: '' });
    expect(L.undoSteps(entries, 'b', { canUndo: true, canRedo: true })).toEqual({ undo: 'Swipe Comp', redo: 'Move SwipeComp to the top' });
  });
  it('names nothing at the start of the history or when the position is unknown', () => {
    expect(L.undoSteps(entries, 'o', { canUndo: false, canRedo: true })).toEqual({ undo: '', redo: 'Mute Change' });
    expect(L.undoSteps(entries, 'zzz')).toEqual({ undo: '', redo: '' });
  });
});

/** A bass DI and amp track in an edit group, three loop passes recorded together on both. */
async function groupSession({ extraAmpTake = false, recordedAmpTake = false } = {}) {
  const engine = new Luna.MockEngine();
  engine.addSession('s', { name: 'Demo', tracks: ['DI', 'Amp'], packageUid: 'pkg' });
  engine.addSource('pkg', 'recDI', { name: 'DI.wav', lengthNs: 120e9 });
  engine.addSource('pkg', 'recAmp', { name: 'Amp.wav', lengthNs: 120e9 });
  let clipCounter = 0;
  engine.nextClipId = () => `clip${++clipCounter}`;
  engine.overrideCommand('/sessions/s/set_playlists', (data, e) => {
    for (const t of data.track_uid) {
      const pl = e.children('/sessions/s/playlists').find((p) =>
        e.value(`/sessions/s/playlists/${p}`, 'track_uid') === t && e.value(`/sessions/s/playlists/${p}`, 'version') === data.version);
      if (pl) e.setValue(`/sessions/s/tracks/${t}`, 'playlist_uid', pl);
    }
    return null;
  });
  await engine.settled();
  const luna = await Luna.connect({ port_: engine.port() });
  const session = await luna.session();
  await session.ready();
  await Promise.all([session.musical.ready(), session.playlists.load(), session.sources?.load(), L.store(session).load()]);
  const [di, amp] = session.tracks.items;
  // LUNA's answer to group_affected_tracks with the group switched on (the mock has no groups).
  L.sessionCommand = (s, name, payload) => {
    if (name === 'group_affected_tracks') return Promise.resolve({ tracks: [di.id, amp.id] });
    return realSessionCommand(s, name, payload);
  };
  for (const t of [di, amp]) { await session.newPlaylists([t.id]); await session.newPlaylists([t.id]); }
  if (extraAmpTake || recordedAmpTake) await session.newPlaylists([amp.id]);   // a New Version on the amp only
  await engine.settled();
  await session.playlists.membersReady();
  const t = session.musical.timeline, seconds = t.seconds(8 * BAR) - t.seconds(0);
  for (const [track, src] of [[di, 'recDI'], [amp, 'recAmp']]) {
    const lanes = L.playlistsOf(session, track).slice(0, 3);
    for (const [i, lane] of lanes.entries()) {
      await session.insertClip({ playlistUid: lane.id, sourceUid: src, startTick: 0, stopTick: 8 * BAR, sourceStartNs: i * seconds * 1e9, sourceStopNs: (i + 1) * seconds * 1e9 });
    }
  }
  if (recordedAmpTake) {   // a fourth pass, recorded on the amp alone
    const lane = L.playlistsOf(session, amp)[3];
    await session.insertClip({ playlistUid: lane.id, sourceUid: 'recAmp', startTick: 0, stopTick: 8 * BAR, sourceStartNs: 3 * seconds * 1e9, sourceStopNs: 4 * seconds * 1e9 });
  }
  await engine.settled();
  for (const p of session.playlists.items) await p.clips.load();
  return { engine, session, di, amp };
}

// An instrument track with three MIDI takes of bars 1-4, each a different line, for MIDI comping.
const realContextCommand = L.contextCommand;
async function midiSession() {
  const engine = new Luna.MockEngine();
  engine.addSession('s', { name: 'Demo', tracks: ['Vox'], packageUid: 'pkg' });
  // The mock's set_playlists answers without switching; make it switch, as LUNA does.
  engine.overrideCommand('/sessions/s/set_playlists', (data, e) => {
    for (const t of data.track_uid) {
      const pl = e.children('/sessions/s/playlists').find((p) =>
        e.value(`/sessions/s/playlists/${p}`, 'track_uid') === t && e.value(`/sessions/s/playlists/${p}`, 'version') === data.version);
      if (pl) e.setValue(`/sessions/s/tracks/${t}`, 'playlist_uid', pl);
    }
    return null;
  });
  await engine.settled();
  const luna = await Luna.connect({ port_: engine.port() });
  const session = await luna.session();
  await session.ready();
  await Promise.all([session.musical.ready(), session.playlists.load(), L.store(session).load()]);
  const [keys] = await session.newTrack({ name: 'Keys', trackType: 'instrument' });
  await engine.settled();
  await session.playlists.membersReady();
  for (let i = 1; i < 3; i++) await session.newPlaylists([keys.id]);
  await engine.settled();
  await session.playlists.membersReady();
  const lanes = L.playlistsOf(session, keys);
  for (const [i, lane] of lanes.entries()) {
    // Take i plays pitch 60 + i on every beat of bars 1-4.
    await lane.createNotes(Array.from({ length: 16 }, (_, k) => ({ pitch: 60 + i, startTick: k * BEAT, stopTick: (k + 1) * BEAT - BEAT / 4 })));
  }
  await engine.settled();
  for (const lane of lanes) await lane.clips.load();
  // LUNA's promote_takes (which the mock lacks): copy what a take has in a range into the track's
  // current playlist, notes in place, cut to the range, as measured on LUNA 3.1.2.
  const calls = [];
  let promoted = 0;
  L.contextCommand = (s2, name, payload) => {
    calls.push(name);
    if (name !== 'promote_takes') return realContextCommand(s2, name, payload);
    for (const pl of payload.playlist_uid) {
      const trackUid = engine.value(`/sessions/s/playlists/${pl}`, 'track_uid');
      const dest = String(engine.value(`/sessions/s/tracks/${trackUid}`, 'playlist_uid'));
      for (const c of engine.children(`/sessions/s/playlists/${pl}/clips`)) {
        const at = `/sessions/s/playlists/${pl}/clips/${c}`;
        const start = engine.value(at, 'start'), stop = engine.value(at, 'stop');
        const a = Math.max(start, payload.start), b = Math.min(stop, payload.stop);
        if (!(b > a)) continue;
        // A uid unique in the session, as LUNA's are (the mock numbers MIDI clips per playlist).
        const id = `promoted${++promoted}`, to = `/sessions/s/playlists/${dest}/clips/${id}`;
        engine.addNode(to, { properties: {
          uid: id, name: engine.value(at, 'name'), start: a, stop: b, source_uid: '', source_start: a, source_stop: b, clip_type: 2,
          gain: 0, bypass: false, render_source_uid: null, render_state: 'none', midi_source_start: engine.value(at, 'midi_source_start') + (a - start), layer: 0, mute: false,
        } });
        engine.addNode(`${to}/midi/table`, { properties: { row_data: engine.value(`${at}/midi/table`, 'row_data') } });
      }
    }
    return Promise.resolve(null);
  };
  return { engine, session, keys, lanes, calls };
}
const playedNotes = async (lane) => {
  await lane.clips.load();
  const out = [];
  for (const c of lane.clips.items) {
    await c.midi.ready();
    for (const n of c.midi.notes.items) {
      const on = c.start.value + n.startTick;
      if (on >= c.start.value && on < c.stop.value) out.push([on / BEAT, n.pitch]);
    }
  }
  return out.sort((x, y) => x[0] - y[0]);
};

describe('warped comp clips', () => {
  it('asks before a change replaces a clip warped in LUNA, and not when the change leaves it', async () => {
    const { engine, session, track, lanes } = await sessionWithTakes();
    const comp = await L.ensureCompLane(session, track);
    let list = L.applySwipe([], lanes[0].id, 0, 2 * BAR);
    list = L.applySwipe(list, lanes[1].id, 2 * BAR, 4 * BAR);
    await L.buildComp(session, track, comp, list);
    await L.setFadeMs(session, track, 10);   // as the page records it after every build
    await engine.settled();
    await comp.clips.load();
    const second = comp.clips.items.find((c) => c.start.value === 2 * BAR);
    const first = comp.clips.items.find((c) => c.start.value === 0);
    expect(await L.isWarped(session, second)).toBe(false);
    // A warp made in LUNA: a moved marker under the clip's warps (LUNA may also render the clip
    // anew, and later drop the rendering); its span and source offset stay.
    engine.addNode(`${second.path}/warps/537`, { properties: { rowid: 537, type: 'warp', warp_type: 0, start: 78e9, start_original: 124e9, source_start: 33e9, source_start_original: 33e9 } });
    await engine.settled();
    expect(await L.isWarped(session, second)).toBe(true);
    // A rendering alone does not count: LUNA renders crossfaded clips too. A rendering of a clip
    // stretched whole (its recording and timeline lengths differ) does.
    engine.setValue(first.path, 'render_source_uid', 'rendered1');
    await engine.settled();
    expect(L.isStretched(session, first)).toBe(false);
    expect(await L.isWarped(session, first)).toBe(false);
    const stop0 = engine.value(first.path, 'source_stop'), start0 = engine.value(first.path, 'source_start');
    engine.setValue(first.path, 'source_stop', start0 + Math.round((stop0 - start0) * 1.05));
    await engine.settled();
    expect(L.isStretched(session, first)).toBe(true);
    expect(await L.isWarped(session, first)).toBe(true);
    engine.setValue(first.path, 'source_stop', stop0);
    engine.setValue(first.path, 'render_source_uid', '');
    await engine.settled();
    // A warp marker just added (not moved yet) makes it warped too: LUNA plays it through warping.
    engine.addNode(`${first.path}/warps/601`, { properties: { rowid: 601, type: 'warp', warp_type: 0, start: 10e9, start_original: 10e9, source_start: 5e9, source_start_original: 5e9 } });
    await engine.settled();
    expect(await L.isWarped(session, first)).toBe(true);
    engine.removeNode(`${first.path}/warps/601`);
    await engine.settled();
    expect(await L.isWarped(session, first)).toBe(false);
    // A swipe elsewhere keeps the warped clip; one across it would replace it.
    expect(await L.warpedClipsReplaced(session, track, comp, L.applySwipe(list, lanes[2].id, 0, BAR))).toEqual([]);
    expect(await L.warpedClipsReplaced(session, track, comp, L.applySwipe(list, lanes[2].id, 3 * BAR, 5 * BAR))).toEqual([second]);
    // A new crossfade length rebuilds every clip, so it would replace it too.
    expect(await L.warpedClipsReplaced(session, track, comp, list, { fadeMs: 40 })).toEqual([second]);
  });
});

describe('sections from a warped take', () => {
  afterEach(() => { L.contextCommand = realContextCommand; });

  // A comp of take 1 (bars 0-2) and take 2 (bars 2-4), take 2 warped in LUNA (a marker moved from
  // where it was set), with promote_takes, which the mock lacks: it copies the take's clip, cut to
  // the range, into the track's current playlist, with a uid unique in the session, and every one
  // of the take's warp markers at the same place in the song (as LUNA does, measured 11/23).
  async function warpedComp() {
    const { engine, session, track, lanes } = await sessionWithTakes();
    const takeClip = lanes[1].clips.items[0];
    engine.addNode(`${takeClip.path}/warps/589`, { properties: { rowid: 589, type: 'warp', warp_type: 0, start: 514e9, start_original: 576e9, source_start: 3.6e9, source_start_original: 3.6e9 } });
    await engine.settled();
    const calls = [];
    let promoted = 0;
    L.contextCommand = (s2, name, payload) => {
      calls.push(name);
      if (name !== 'promote_takes') return realContextCommand(s2, name, payload);
      for (const pl of payload.playlist_uid) {
        const dest = String(engine.value(`/sessions/s/tracks/${engine.value(`/sessions/s/playlists/${pl}`, 'track_uid')}`, 'playlist_uid'));
        for (const c of engine.children(`/sessions/s/playlists/${pl}/clips`)) {
          const from = `/sessions/s/playlists/${pl}/clips/${c}`, start = engine.value(from, 'start'), stop = engine.value(from, 'stop');
          const a = Math.max(start, payload.start), b = Math.min(stop, payload.stop);
          if (!(b > a)) continue;
          const id = `promoted${++promoted}`, to = `/sessions/s/playlists/${dest}/clips/${id}`;
          const props = Object.fromEntries(['name', 'source_uid', 'source_stop', 'clip_type', 'gain', 'bypass', 'render_state', 'midi_source_start', 'layer', 'mute'].map((k) => [k, engine.value(from, k)]));
          engine.addNode(to, { properties: { ...props, uid: id, start: a, stop: b, source_start: engine.value(from, 'source_start') + (a - start) / BAR * 1e9, render_source_uid: '' } });
          for (const [k, w] of engine.children(`${from}/warps`).entries()) {
            const wp = `${from}/warps/${w}`, shift = start - a;   // marker starts count from the clip's own start
            engine.addNode(`${to}/warps/${1000 * promoted + k}`, { properties: {
              rowid: 1000 * promoted + k, type: engine.value(wp, 'type'), warp_type: 0,
              start: engine.value(wp, 'start') + shift, start_original: engine.value(wp, 'start_original') + shift,
              source_start: engine.value(wp, 'source_start'), source_start_original: engine.value(wp, 'source_start_original'),
            } });
          }
        }
      }
      return Promise.resolve(null);
    };
    const comp = await L.ensureCompLane(session, track);
    let list = L.applySwipe([], lanes[0].id, 0, 2 * BAR);
    list = L.applySwipe(list, lanes[1].id, 2 * BAR, 4 * BAR);
    await L.buildComp(session, track, comp, list);
    await L.setFadeMs(session, track, 10);
    await engine.settled();
    await comp.clips.load();
    const made = comp.clips.items.find((c) => c.id.startsWith('promoted'));
    // A change elsewhere, and one across the copied section.
    const later = () => L.applySwipe(L.savedSegments(session, track), lanes[2].id, 6 * BAR, 7 * BAR);
    const across = () => L.applySwipe(L.savedSegments(session, track), lanes[2].id, 3 * BAR, 5 * BAR);
    const record = () => L.store(session).value(track.id, 'placed').value.find((r) => r.byLuna);
    return { engine, session, track, lanes, takeClip, comp, list, calls, made, later, across, record };
  }

  it("are copied by LUNA's promote_takes, crossfaded, kept by later changes, and not taken for the user's warps", async () => {
    const { engine, session, track, lanes, comp, list, calls, made, later, across, record } = await warpedComp();
    expect(calls.filter((c) => c === 'promote_takes')).toHaveLength(1);
    expect(comp.clips.items.map((c) => [c.start.value / BAR, c.stop.value / BAR, c.id.startsWith('promoted')]).sort()).toEqual([[0, 2, false], [2, 4, true]]);
    expect(L.foreignClips(session, comp, track)).toEqual([]);
    expect(L.madeByLuna(session, track, comp)).toEqual([made]);
    expect(L.misnamedCompClips(session, comp, list).map((m) => m.clip)).not.toContain(made);
    // Found inside the change: named after its take and recorded by id as LUNA's, with the
    // fingerprint of the warps it was copied with.
    expect(made.name.value).toBe(lanes[1].name.value);
    expect(record()).toMatchObject({ id: made.id, byLuna: true });
    expect(typeof record().sig).toBe('string');
    expect(await L.staleSections(session, track, comp, list)).toEqual([]);
    // A later change elsewhere keeps it (no second copy), and the warp guard does not take the
    // take's own warps for the user's, even for a change across it.
    calls.length = 0;
    expect(await L.warpedClipsReplaced(session, track, comp, later())).toEqual([]);
    expect(await L.warpedClipsReplaced(session, track, comp, across())).toEqual([]);
    await L.buildComp(session, track, comp, later());
    await engine.settled();
    await comp.clips.load();
    expect(calls.includes('promote_takes')).toBe(false);
    expect(comp.clips.items).toContain(made);
  });

  it('a take warped again after it was copied: the comp keeps the old warps until a swipe covers the section, or the user asks', async () => {
    const { engine, session, track, lanes, takeClip, comp, list, calls, made, later, record } = await warpedComp();
    const oldSig = record().sig;
    engine.setValue(`${takeClip.path}/warps/589`, 'start', 300e9);   // the take's marker moved again, in LUNA
    await engine.settled();
    const behind = await L.staleSections(session, track, comp, list);
    expect(behind).toHaveLength(1);
    expect(behind[0]).toMatchObject({ take: lanes[1].id, name: lanes[1].name.value, startTick: 2 * BAR, stopTick: 4 * BAR, left: false });
    // Not the user's warp on the comp: the comp clip is as it was copied.
    expect(await L.warpedClipsReplaced(session, track, comp, later())).toEqual([]);
    // A swipe elsewhere leaves it as it is, old warps and all (a swipe changes only what it covers).
    calls.length = 0;
    await L.buildComp(session, track, comp, later(), { refresh: [[6 * BAR, 7 * BAR]] });
    await engine.settled();
    await comp.clips.load();
    expect(calls.includes('promote_takes')).toBe(false);
    expect(comp.clips.items).toContain(made);
    expect(record().sig).toBe(oldSig);
    expect(await L.staleSections(session, track, comp, L.savedSegments(session, track))).toHaveLength(1);
    // Left as it is: no longer mentioned, and "Update them all" passes it by.
    await L.setWarpsLeft(session, track, [behind[0].key]);
    await engine.settled();
    expect((await L.staleSections(session, track, comp, L.savedSegments(session, track)))[0].left).toBe(true);
    await L.buildComp(session, track, comp, L.savedSegments(session, track), { refresh: true });
    await engine.settled();
    await comp.clips.load();
    expect(calls.includes('promote_takes')).toBe(false);
    // A swipe over part of it copies it afresh, with the take's new warps.
    await L.buildComp(session, track, comp, L.savedSegments(session, track), { refresh: [[3 * BAR, 3.5 * BAR]] });
    await engine.settled();
    await comp.clips.load();
    expect(calls.filter((c) => c === 'promote_takes')).toHaveLength(1);
    expect(comp.clips.items).not.toContain(made);
    expect(record().sig).not.toBe(oldSig);
    expect(await L.staleSections(session, track, comp, L.savedSegments(session, track))).toEqual([]);
  });

  it('"Update them all" copies every section behind its take afresh; leaving one lasts until its take changes again', async () => {
    const { engine, session, track, takeClip, comp, list, calls, made, record } = await warpedComp();
    const oldSig = record().sig;
    engine.setValue(`${takeClip.path}/warps/589`, 'start', 300e9);
    await engine.settled();
    const [one] = await L.staleSections(session, track, comp, list);
    await L.setWarpsLeft(session, track, [one.key]);
    await engine.settled();
    // The take changes again: the section is behind again, and mentioned again.
    engine.setValue(`${takeClip.path}/warps/589`, 'start', 250e9);
    await engine.settled();
    expect((await L.staleSections(session, track, comp, list))[0].left).toBe(false);
    calls.length = 0;
    await L.buildComp(session, track, comp, list, { refresh: true });
    await engine.settled();
    await comp.clips.load();
    expect(calls.filter((c) => c === 'promote_takes')).toHaveLength(1);
    expect(comp.clips.items).not.toContain(made);
    expect(record().sig).not.toBe(oldSig);
  });

  it('a warp made on a comp clip LUNA copied is kept by a change elsewhere, and counted as the comp\'s own by one across it', async () => {
    const { engine, session, track, comp, list, calls, made, later, across } = await warpedComp();
    const w = engine.children(`${made.path}/warps`)[0];
    engine.setValue(`${made.path}/warps/${w}`, 'start', engine.value(`${made.path}/warps/${w}`, 'start') + 10e9);   // warped on the comp, in LUNA
    await engine.settled();
    expect(await L.staleSections(session, track, comp, list)).toEqual([]);   // the take is unchanged
    expect(await L.warpedClipsReplaced(session, track, comp, later())).toEqual([]);
    expect(await L.warpedClipsReplaced(session, track, comp, across())).toEqual([made]);
    calls.length = 0;
    await L.buildComp(session, track, comp, later());
    await engine.settled();
    await comp.clips.load();
    expect(calls.includes('promote_takes')).toBe(false);
    expect(comp.clips.items).toContain(made);
  });

  it('a record from before fingerprints is taken as copied, and gets one at the next change', async () => {
    const { engine, session, track, comp, list, calls, made, later, across, record } = await warpedComp();
    const sig = record().sig;
    const placed = L.store(session).value(track.id, 'placed').value.map(({ sig: _s, ...r }) => r);
    await L.store(session).set(track.id, 'placed', placed, { undoable: false });
    await engine.settled();
    expect(record().sig).toBeUndefined();
    expect(await L.staleSections(session, track, comp, list)).toEqual([]);
    expect(await L.warpedClipsReplaced(session, track, comp, across())).toEqual([]);
    calls.length = 0;
    await L.buildComp(session, track, comp, later());
    await engine.settled();
    await comp.clips.load();
    expect(calls.includes('promote_takes')).toBe(false);
    expect(comp.clips.items).toContain(made);
    expect(record().sig).toBe(sig);
  });

  it('a fingerprint ignores the few ticks LUNA places a copy off, but not a moved marker', () => {
    const m = [[0, 0], [2 * BAR, 1e9], [3 * BAR + 1e9, 1.5e9], [4 * BAR, 2e9], [5 * BAR, 2.5e9], [8 * BAR, 4e9]].map(([tick, ns]) => ({ tick, ns }));
    const sig = L.warpSig(m, 2 * BAR, 4 * BAR);
    expect(L.warpSig(m.map((x, i) => ({ ...x, tick: x.tick + (i % 2 ? 100 : -56) })), 2 * BAR, 4 * BAR)).toBe(sig);
    expect(L.warpSig(m.map((x, i) => (i === 2 ? { ...x, tick: x.tick + 5e9 } : x)), 2 * BAR, 4 * BAR)).not.toBe(sig);
    expect(L.warpSig(m.map((x, i) => (i === 0 ? { ...x, tick: x.tick + 5e9 } : x)), 2 * BAR, 4 * BAR)).not.toBe(sig);   // the one just before shapes it too
    expect(L.warpSig(m.map((x, i) => (i === 5 ? { ...x, tick: x.tick + 5e9 } : x)), 2 * BAR, 4 * BAR)).toBe(sig);       // one further off does not
    expect(L.warpSig([], 0, BAR)).toBe(L.warpSig([], 2 * BAR, 3 * BAR));
  });

  it('tells a track with a warped take from one without', async () => {
    const { engine, session, track, lanes } = await sessionWithTakes();
    expect(await L.hasWarpedTakes(session, track)).toBe(false);
    engine.addNode(`${lanes[2].clips.items[0].path}/warps/7`, { properties: { rowid: 7, type: 'warp', warp_type: 0, start: 10e9, start_original: 20e9, source_start: 1e9, source_start_original: 1e9 } });
    await engine.settled();
    expect(await L.hasWarpedTakes(session, track)).toBe(true);
  });
});

describe('per-track answers', () => {
  it('are kept in the session, off by default, and can be changed', async () => {
    const { engine, session, track } = await sessionWithTakes();
    await L.store(session).load();
    expect(L.flag(session, track, 'warpAck')).toBe(false);
    await L.setFlag(session, track, 'warpAck');
    await engine.settled();
    expect(L.flag(session, track, 'warpAck')).toBe(true);
    expect(L.flag(session, track, 'compWarpsOk')).toBe(false);
    await L.setFlag(session, track, 'warpAck', false);
    await engine.settled();
    expect(L.flag(session, track, 'warpAck')).toBe(false);
  });
});

describe('comping MIDI', () => {
  afterEach(() => { L.contextCommand = realContextCommand; });

  it('counts an instrument track as comp-able, even with one take', async () => {
    const { session, keys } = await midiSession();
    expect(L.isMidiTrack(keys)).toBe(true);
    expect(L.compableTracks(session)).toContain(keys);
  });

  it("copies each section's notes in place from its own take, with no fades, as one undo step", async () => {
    const { engine, session, keys, lanes, calls } = await midiSession();
    const comp = await L.ensureCompLane(session, keys);
    let list = L.applySwipe([], lanes[0].id, 0, 4 * BEAT);
    list = L.applySwipe(list, lanes[2].id, 4 * BEAT, 6 * BEAT);
    engine.transactions.length = 0;
    await L.buildComp(session, keys, comp, list);
    await engine.settled();
    expect(engine.transactions).toEqual(['begin', 'commit']);
    expect(calls.filter((c) => c === 'promote_takes')).toHaveLength(2);
    expect(calls.some((c) => c === 'set_fade' || c === 'delete_fades')).toBe(false);
    // Beats 0-3 from take 1 (pitch 60), beats 4-5 from take 3 (pitch 62), nothing after.
    expect(await playedNotes(comp)).toEqual([[0, 60], [1, 60], [2, 60], [3, 60], [4, 62], [5, 62]]);
    // The page knows these clips as its own, though LUNA made them.
    expect(L.foreignClips(session, comp, keys)).toEqual([]);
  });

  it('rewrites the whole comp on a change', async () => {
    const { session, keys, lanes } = await midiSession();
    const comp = await L.ensureCompLane(session, keys);
    await L.buildComp(session, keys, comp, L.applySwipe([], lanes[1].id, 0, 8 * BEAT));
    await L.buildComp(session, keys, comp, L.applySwipe(L.savedSegments(session, keys), lanes[0].id, 2 * BEAT, 3 * BEAT));
    expect((await playedNotes(comp)).map(([, p]) => p)).toEqual([61, 61, 60, 61, 61, 61, 61, 61]);
  });
});

describe('comping an edit group', () => {
  it("finds the group's other tracks as LUNA reports them", async () => {
    const { session, di, amp } = await groupSession();
    expect(await L.groupMates(session, di)).toEqual([amp]);
  });

  it('pairs takes in order (take 1 with take 1), not counting an empty extra take on one track', async () => {
    const { session, di, amp } = await groupSession({ extraAmpTake: true });
    const map = L.matchTakes(session, di, amp);
    const d = L.takesOf(session, di), a = L.takesOf(session, amp).filter((p) => p.clips.items.length);
    expect(L.recordedTakes(session, amp)).toHaveLength(3);
    expect([...map.entries()]).toEqual(d.map((p, i) => [p.id, a[i].id]));
  });

  it("matches nothing when the tracks' take counts differ (Logic's rule)", async () => {
    const { session, di, amp } = await groupSession({ recordedAmpTake: true });
    expect(L.recordedTakes(session, di)).toHaveLength(3);
    expect(L.recordedTakes(session, amp)).toHaveLength(4);
    expect(L.matchTakes(session, di, amp).size).toBe(0);
  });

  it('lets the group comp only when every track has the same number of takes', async () => {
    const even = await groupSession({ extraAmpTake: true });   // an empty extra take doesn't count
    expect(L.groupTakeCheck(even.session, even.di, [even.amp])).toEqual({ lead: 3, counts: [{ track: even.amp, count: 3 }], same: true });
    const odd = await groupSession({ recordedAmpTake: true });
    const check = L.groupTakeCheck(odd.session, odd.di, [odd.amp]);
    expect(check.same).toBe(false);
    expect(check.counts.map((c) => c.count)).toEqual([4]);
  });

  it("reads LUNA's group list: which groups the track is in, switched on or not, with Edit or Mix or not", () => {
    const group = (uid, name, attrs, ids) => ({
      properties: { uid: { value: uid }, name: { value: name }, group_attributes: { value: attrs } },
      children: [{ path: 'members', children: ids.map((id) => ({ properties: { track_uid: { value: id } } })) }],
    });
    const node = { children: [group('g1', 'Drums', 'edit,mix', ['k', 's', 'oh']), group('g2', 'Vox', 'mix', ['v1', 'v2']), group('g3', 'All', 'edit', ['k', 'v1'])] };
    expect(L.readGroups(node, ['g1'], 'k')).toEqual([
      { uid: 'g1', name: 'Drums', on: true, edit: true, mix: true, trackIds: ['s', 'oh'] },
      { uid: 'g3', name: 'All', on: false, edit: true, mix: false, trackIds: ['v1'] },
    ]);
    expect(L.readGroups(node, ['g1'], 'nobody')).toEqual([]);
    // Solo goes with Mix, and only in a group switched on.
    const groups = L.readGroups(node, ['g1', 'g2'], 'k');
    expect(L.soloLinked(groups, 's')).toBe(true);
    expect(L.soloLinked(groups, 'v1')).toBe(false);   // All has no Mix
    expect(L.soloLinked(L.readGroups(node, [], 'k'), 's')).toBe(false);   // Drums switched off
  });

  it('comps a group with Edit on only together, and asks about a group without it', () => {
    const g = (on, edit, trackIds, name = 'G') => ({ uid: name, name, on, edit, trackIds });
    expect(L.groupPlan([g(true, true, ['a', 'b'], 'Drums')], ['a', 'b'])).toEqual({ mode: 'edit', trackIds: ['a', 'b'], names: ['Drums'], uids: ['Drums'] });
    // LUNA's answer first; the group list when LUNA gives none.
    expect(L.groupPlan([g(true, true, ['a'], 'Drums')], [])).toEqual({ mode: 'edit', trackIds: ['a'], names: ['Drums'], uids: ['Drums'] });
    // Switched off, or switched on without Edit: the user chooses.
    expect(L.groupPlan([g(false, true, ['a'], 'BGVs'), g(true, false, ['b', 'a'], 'Mix')], [])).toEqual({ mode: 'ask', trackIds: ['a', 'b'], names: ['BGVs', 'Mix'], uids: ['BGVs', 'Mix'] });
    expect(L.groupPlan([], [])).toEqual({ mode: 'none', trackIds: [], names: [], uids: [] });
  });

  it('builds the same sections on every grouped track from its own takes, as one undo step', async () => {
    const { engine, session, di, amp } = await groupSession();
    const diComp = await L.ensureCompLane(session, di);
    const map = L.matchTakes(session, di, amp);
    const [d1, d2] = L.takesOf(session, di).filter((p) => p !== diComp);
    let list = L.applySwipe([], d1.id, 0, 4 * BAR);
    list = L.applySwipe(list, d2.id, 4 * BAR, 8 * BAR);
    engine.transactions.length = 0;
    const lanes = await L.buildGroupComp(session, di, diComp, [{ track: amp, lane: undefined, map }], list);
    await engine.settled();
    expect(engine.transactions).toEqual(['begin', 'commit']);
    const ampComp = lanes[1];
    expect(ampComp.name.value).toBe(L.COMP_NAME);
    expect(L.compLaneOf(session, amp)).toBe(ampComp);
    for (const lane of lanes) await lane.clips.load();
    const edges = (lane) => [...lane.clips.items].sort((a, b) => a.start.value - b.start.value).map((c) => [c.start.value, c.stop.value]);
    expect(edges(ampComp)).toEqual(edges(diComp));
    expect(L.savedSegments(session, amp).map((s) => s.take)).toEqual([map.get(d1.id), map.get(d2.id)]);
    const src = (lane) => [...lane.clips.items].sort((a, b) => a.start.value - b.start.value).map((c) => Math.round(c.sourceStart.value / 1e6));
    expect(src(ampComp)).toEqual(src(diComp));   // the same moment of each pass on both tracks
  });

  it('maps sections into a grouped track, dropping those with no matching take', () => {
    const map = new Map([['a', 'A']]);
    expect(L.mapSegments([{ take: 'a', start: 0, stop: 5 }, { take: 'b', start: 5, stop: 9 }], map)).toEqual([{ take: 'A', start: 0, stop: 5 }]);
  });
});

describe('play and stop', () => {
  it('starts from the left edge of the screen when the playhead is off screen, and stops when playing', async () => {
    const { engine, session } = await sessionWithTakes();
    expect(session.transport.tick).toBe(0);
    await L.playOrStop(session, 4 * BAR, 8 * BAR);
    await engine.settled();
    expect(session.transport.playing.value).toBe(true);
    expect(session.transport.tick).toBe(4 * BAR);
    await L.playOrStop(session, 4 * BAR, 8 * BAR);
    await engine.settled();
    expect(session.transport.playing.value).toBe(false);
  });

  it('starts from the playhead when it is on screen', async () => {
    const { engine, session } = await sessionWithTakes();
    await session.transport.seek(5 * BAR);
    await engine.settled();
    const seeksBefore = engine.requests.length;
    await L.playOrStop(session, 4 * BAR, 8 * BAR);
    await engine.settled();
    expect(session.transport.tick).toBe(5 * BAR);
    expect(engine.requests.slice(seeksBefore).some((r) => /seek|play_start|locate/.test(r.path))).toBe(false);
  });
});

describe('lane and waveform height', () => {
  it('a dragged lane edge stays under the pointer, all lanes one height, within limits', () => {
    // Three lanes of 60 above the dragged one's edge, below 40 px of other rows: edge at 40 + 4*60 = 280.
    expect(L.laneHeightAt(280, 40, 3)).toBe(60);
    expect(L.laneHeightAt(440, 40, 3)).toBe(100);           // the edge followed to 440: lanes of 100
    expect(L.laneHeightAt(50, 40, 3)).toBe(L.LANE_MIN);     // not shorter than LANE_MIN
    expect(L.laneHeightAt(5000, 40, 0)).toBe(L.LANE_MAX);   // nor taller than LANE_MAX
  });

  it('Option-Cmd-] doubles and Option-Cmd-[ halves the waveform height, within LUNA\'s 1/8 to 256', () => {
    expect(L.stepWaveZoom(1, true)).toBe(2);
    expect(L.stepWaveZoom(4, false)).toBe(2);
    expect(L.stepWaveZoom(256, true)).toBe(256);
    expect(L.stepWaveZoom(1 / 8, false)).toBe(1 / 8);
    expect(L.stepWaveZoom(undefined, true)).toBe(2);
  });

  it('keeps the page\'s own waveform height once set, else none (LUNA\'s is drawn)', () => {
    expect(L.openWaveZoom({ page: 8 })).toBe(8);
    expect(L.openWaveZoom({ page: 8, luna: 2 })).toBe(8);   // saved by an earlier test build
    expect(L.openWaveZoom(null)).toBeUndefined();
    expect(L.openWaveZoom({ page: 0 })).toBeUndefined();
    expect(L.openWaveZoom({ page: 1000 })).toBeUndefined();
  });

  it('the comp row has its own height, set by dragging its lower edge, within limits', () => {
    expect(L.compHeightAt(40 + 72, 40)).toBe(72);
    expect(L.compHeightAt(40 + 150.4, 40)).toBe(150);
    expect(L.compHeightAt(45, 40)).toBe(L.COMP_MIN);
    expect(L.compHeightAt(900, 40)).toBe(L.COMP_MAX);
  });
});

describe('settings kept in LUNA\'s preferences', () => {
  it('a value set by one page is read by the next (an update\'s fresh page included)', async () => {
    const engine = new Luna.MockEngine();
    engine.addSession('s', { name: 'Demo', tracks: ['Vox'], packageUid: 'pkg' });
    await engine.settled();
    const before = await Luna.connect({ port_: engine.port() });
    await before.preferences.context('com.neilsattin.swipe_comp').set('laneHeight', 85);
    await before.preferences.context('com.neilsattin.swipe_comp').set('groupChoice', { 'a|b': true });
    const after = await Luna.connect({ port_: engine.port() });   // another page, with empty browser storage
    const ctx = after.preferences.context('com.neilsattin.swipe_comp');
    expect(await ctx.get('laneHeight')).toBe(85);
    expect(await ctx.get('groupChoice')).toEqual({ 'a|b': true });
    expect(await ctx.get('compHeight')).toBeUndefined();
  });
});

describe('view settings kept in the session', () => {
  it('a group keeps one record by its LUNA id, through member changes; a track alone has its own', () => {
    expect(L.viewRecord('kick', { groupUids: ['g7'], memberIds: ['snare', 'hat'] })).toBe('group:g7');
    expect(L.viewRecord('kick', { groupUids: ['g7'], memberIds: ['snare', 'hat', 'tom'] })).toBe('group:g7');   // a member added
    expect(L.viewRecord('snare', { groupUids: ['g7'], memberIds: ['kick'] })).toBe('group:g7');                  // opened from another of its tracks
    expect(L.viewRecord('kick', { groupUids: ['g9', 'g7', 'g7'] })).toBe('group:g7+g9');                         // two groups combined
    expect(L.viewRecord('kick', { memberIds: ['snare'] })).toBe('group:tracks:kick,snare');                      // no uid from LUNA
    expect(L.viewRecord('vox')).toBe('vox');
  });

  it('reads stored settings within their bounds, and the defaults for what is missing', () => {
    expect(L.readView(undefined)).toEqual({ laneHeight: 60, compHeight: 72, waveHeight: undefined });
    expect(L.readView({ laneHeight: 85, compHeight: 120, waveHeight: 4 })).toEqual({ laneHeight: 85, compHeight: 120, waveHeight: 4 });
    expect(L.readView({ laneHeight: 5, compHeight: 9999, waveHeight: null })).toEqual({ laneHeight: L.LANE_MIN, compHeight: L.COMP_MAX, waveHeight: undefined });
  });

  it('writes them into the session outside the undo history, where another page finds them', async () => {
    const { engine, session } = await sessionWithTakes();
    const steps = engine.undoEntries ? engine.undoEntries('s').length : 0;
    await L.keepInSession(session, 'group:g7', 'view', { laneHeight: 85, compHeight: 120, waveHeight: 2 });
    await L.keepInSession(session, 'group:g7', 'view', { laneHeight: 90, compHeight: 120, waveHeight: 2 });   // set again
    await L.keepInSession(session, 'group:g7', 'together', true);
    await engine.settled();
    if (engine.undoEntries) expect(engine.undoEntries('s')).toHaveLength(steps);
    const other = await Luna.connect({ port_: engine.port() });
    const s2 = await other.session();
    await s2.ready();
    await L.store(s2).load();
    expect(L.readView(L.store(s2).value('group:g7', 'view').value)).toEqual({ laneHeight: 90, compHeight: 120, waveHeight: 2 });
    expect(L.store(s2).value('group:g7', 'together').value).toBe(true);
  });
});

describe('the loop', () => {
  const sec = [{ take: 'A', start: 2 * BAR, stop: 4 * BAR }, { take: 'B', start: 4 * BAR, stop: 6 * BAR }];

  it('a drag on the bar numbers draws a loop, moves one end, or slides it along', () => {
    const r = { start: 2 * BAR, stop: 4 * BAR }, bar = (t) => Math.round(t / BAR) * BAR;
    expect(L.loopDrag('new', undefined, 5 * BAR, 3 * BAR)).toEqual({ start: 3 * BAR, stop: 5 * BAR });
    expect(L.loopDrag('new', r, 5.2 * BAR, 6.9 * BAR, { snap: bar })).toEqual({ start: 5 * BAR, stop: 7 * BAR });
    expect(L.loopDrag('start', r, 2 * BAR, 1.1 * BAR, { snap: bar })).toEqual({ start: 1 * BAR, stop: 4 * BAR });
    expect(L.loopDrag('stop', r, 4 * BAR, 6 * BAR)).toEqual({ start: 2 * BAR, stop: 6 * BAR });
    expect(L.loopDrag('stop', r, 4 * BAR, 1 * BAR)).toEqual({ start: 1 * BAR, stop: 2 * BAR });   // dragged past the start
    expect(L.loopDrag('move', r, 3 * BAR, 6.1 * BAR, { snap: bar })).toEqual({ start: 5 * BAR, stop: 7 * BAR });
    expect(L.loopDrag('move', r, 3 * BAR, 0)).toEqual({ start: 0, stop: 2 * BAR });            // not before the start of the session
    expect(L.loopDrag('new', undefined, 3.2 * BAR, 3.4 * BAR, { snap: bar })).toBeUndefined(); // snapped to nothing
  });

  it('sets the loop points, turns looping on, and puts the stopped playhead at the start', async () => {
    const { engine, session } = await sessionWithTakes();
    const t = session.transport;
    expect(L.loopRange(session)).toBeUndefined();
    expect(await L.setLoop(session, 6 * BAR, 2 * BAR)).toBe(true);
    await engine.settled();
    expect(L.loopRange(session)).toEqual({ start: 2 * BAR, stop: 6 * BAR });
    expect(t.looping.value).toBe(true);
    expect(t.tick).toBe(2 * BAR);
    // A loop later than the old one entirely: its points never cross on the way.
    expect(await L.setLoop(session, 8 * BAR, 9 * BAR)).toBe(true);
    await engine.settled();
    expect(L.loopRange(session)).toEqual({ start: 8 * BAR, stop: 9 * BAR });
    expect(await L.setLoop(session, 3 * BAR, 3 * BAR)).toBe(false);
  });

  it('while looping, moving the playhead keeps the loop; with looping off it is LUNA\'s locate', async () => {
    const { engine, session } = await sessionWithTakes();
    const t = session.transport;
    await L.setLoop(session, 2 * BAR, 4 * BAR);
    await engine.settled();
    await L.moveHead(session, 7 * BAR);
    await engine.settled();
    expect(t.tick).toBe(7 * BAR);
    expect(L.loopRange(session)).toEqual({ start: 2 * BAR, stop: 4 * BAR });
    await t.looping.set(false);
    await L.moveHead(session, 5 * BAR);
    await engine.settled();
    expect(t.tick).toBe(5 * BAR);
    expect(L.loopRange(session)).toBeUndefined();   // both points on the playhead, as LUNA's ruler click leaves them
  });

  it('the Loop button turns looping off and on, and with no loop set loops the comp section under the playhead', async () => {
    const { engine, session } = await sessionWithTakes();
    const t = session.transport;
    await t.seek(1 * BAR);
    await engine.settled();
    expect(await L.toggleLoop(session, sec, t.tick)).toBe('none');
    expect(t.looping.value).not.toBe(true);
    await t.seek(4.5 * BAR);
    await engine.settled();
    expect(await L.toggleLoop(session, sec, t.tick)).toBe('section');
    await engine.settled();
    expect(L.loopRange(session)).toEqual({ start: 4 * BAR, stop: 6 * BAR });
    expect(t.looping.value).toBe(true);
    expect(await L.toggleLoop(session, sec, t.tick)).toBe('off');
    await engine.settled();
    expect(t.looping.value).toBe(false);
    expect(L.loopRange(session)).toEqual({ start: 4 * BAR, stop: 6 * BAR });   // the points stay
    expect(await L.toggleLoop(session, sec, t.tick)).toBe('on');
    await engine.settled();
    expect(t.looping.value).toBe(true);
    // LUNA's resting state after a click on its ruler: looping on, the range empty. That loops
    // nothing, so the button isn't lit, and a press loops the section under the playhead.
    await t.seek(2.5 * BAR);
    await engine.settled();
    expect(t.looping.value).toBe(true);
    expect(L.isLooping(session)).toBe(false);
    expect(await L.toggleLoop(session, sec, t.tick)).toBe('section');
    await engine.settled();
    expect(L.loopRange(session)).toEqual({ start: 2 * BAR, stop: 4 * BAR });
    expect(L.isLooping(session)).toBe(true);
  });

  it('a loop changed while playing is handed over at the next bar line, so LUNA plays the new one', async () => {
    const { engine, session } = await sessionWithTakes();
    const t = session.transport;
    const tl = session.musical.timeline, bar = (n) => tl.tickAt({ bar: n });
    await L.setLoop(session, bar(2), bar(6));
    await t.play();
    await engine.settled();
    const syncs = (from) => engine.requests.slice(from).filter((r) => /sync_playback/.test(r.path));
    // The playhead in bar 3, the new loop 2-8: playback carries on from bar 4 on the new loop.
    engine.setValue('/sessions/s', 'location', engine.locationAt('/sessions/s', bar(3) + BEAT));
    await engine.settled();
    let from = engine.requests.length;
    await L.setLoop(session, bar(2), bar(8));
    await engine.settled();
    expect(syncs(from)).toHaveLength(1);
    expect(t.playStart.value).toBe(bar(4));
    expect(L.loopRange(session)).toEqual({ start: bar(2), stop: bar(8) });
    // A new loop away from the playhead: playback moves to its start at the bar line.
    from = engine.requests.length;
    await L.setLoop(session, bar(10), bar(12));
    await engine.settled();
    expect(syncs(from)).toHaveLength(1);
    expect(t.playStart.value).toBe(bar(10));
    // Looping off while playing: handed over too, carrying on from the next bar.
    from = engine.requests.length;
    expect(await L.toggleLoop(session, [], t.tick)).toBe('off');
    await engine.settled();
    expect(syncs(from)).toHaveLength(1);
    await t.stop();
    await engine.settled();
    // Stopped: no hand-over; the playhead just goes to the loop's start.
    from = engine.requests.length;
    await L.setLoop(session, bar(1), bar(2));
    await engine.settled();
    expect(syncs(from)).toHaveLength(0);
    expect(t.tick).toBe(bar(1));
  });

  it('a comp change puts back the selection, loop and play start that LUNA moved on the way', async () => {
    const { engine, session } = await sessionWithTakes();
    const t = session.transport, c = session.context;
    await L.setLoop(session, 2 * BAR, 6 * BAR);
    await c.selectionStart.set(BAR);
    await c.selectionStop.set(3 * BAR);
    await engine.settled();
    // As LUNA's promote_takes does: the selection, and with it the loop and play start, to a section.
    const before = engine.requests.length;
    const r = await L.keepPlace(session, async () => {
      await c.selectionStart.set(7 * BAR); await c.selectionStop.set(8 * BAR);
      await t.loopStart.set(7 * BAR); await t.loopStop.set(8 * BAR); await t.playStart.set(7 * BAR);
      return 'done';
    });
    await engine.settled();
    expect(r).toBe('done');
    expect(L.loopRange(session)).toEqual({ start: 2 * BAR, stop: 6 * BAR });
    expect([c.selectionStart.value, c.selectionStop.value]).toEqual([BAR, 3 * BAR]);
    expect(t.playStart.value).toBe(2 * BAR);
    expect(engine.requests.slice(before).filter((q) => q.verb === 'set').length).toBe(5 + 5);   // the five moved, and the five put back
    // Nothing moved: nothing written back.
    const from = engine.requests.length;
    await L.keepPlace(session, async () => {});
    await engine.settled();
    expect(engine.requests.slice(from).filter((q) => q.verb === 'set')).toEqual([]);
    // Nothing selected before (LUNA's cleared selection, null): nothing selected after.
    for (const p of [c.selectionStart, c.selectionStop, c.selectionTracks]) await p.set(null);
    await engine.settled();
    await L.keepPlace(session, async () => {
      await c.selectionStart.set(7 * BAR); await c.selectionStop.set(8 * BAR); await c.selectionTracks.set(['t1']);
    });
    await engine.settled();
    expect([c.selectionStart.value, c.selectionStop.value, c.selectionTracks.value]).toEqual([null, null, null]);
    // LUNA ties the loop and play start to the selection whenever the selection is written
    // (measured 12/9). With that link, a change that moved only the selection must still leave the
    // loop as it was, after the selection is put back (else the loop ends up cleared).
    const realSet = engine.set.bind(engine);
    engine.set = (from, path, value, params) => {
      const r = realSet(from, path, value, params);
      if (/\/contexts\/main\/selection_(start|stop)$/.test(path)) {
        const v = (n) => { const x = engine.value('/sessions/s/contexts/main', n); return typeof x === 'number' ? x : 0; };
        engine.setValue('/sessions/s', 'loop_start', v('selection_start'));
        engine.setValue('/sessions/s', 'loop_stop', v('selection_stop'));
        engine.setValue('/sessions/s', 'play_start', v('selection_start'));
      }
      return r;
    };
    // What LUNA holds (the page reads LUNA itself; the mock's link pushes can reach the SDK's copy late).
    const held = () => ({ loop: [engine.value('/sessions/s', 'loop_start'), engine.value('/sessions/s', 'loop_stop')], play: engine.value('/sessions/s', 'play_start'),
      sel: [engine.value('/sessions/s/contexts/main', 'selection_start'), engine.value('/sessions/s/contexts/main', 'selection_stop')] });
    for (const p of [c.selectionStart, c.selectionStop]) await p.set(null);   // nothing selected; the link puts the loop at 0..0
    await engine.settled();
    await t.loopStart.set(2 * BAR); await t.loopStop.set(6 * BAR); await t.playStart.set(2 * BAR);
    await engine.settled();
    expect(held().loop).toEqual([2 * BAR, 6 * BAR]);
    await L.keepPlace(session, async () => {
      await c.selectionStart.set(7 * BAR); await c.selectionStop.set(8 * BAR);   // the link moves the loop too
      await engine.settled();
    });
    await engine.settled();
    expect(held()).toEqual({ loop: [2 * BAR, 6 * BAR], play: 2 * BAR, sel: ['null', 'null'] });
    await L.keepPlace(session, async () => {
      await c.selectionStart.set(7 * BAR); await c.selectionStop.set(8 * BAR);
      await engine.settled();
      await t.loopStart.set(2 * BAR); await t.loopStop.set(6 * BAR); await t.playStart.set(2 * BAR);   // the loop as before, the selection not
      await engine.settled();
    });
    await engine.settled();
    expect(held()).toEqual({ loop: [2 * BAR, 6 * BAR], play: 2 * BAR, sel: ['null', 'null'] });
    engine.set = realSet;
    // A failing change still fails, after the loop is put back.
    await expect(L.keepPlace(session, async () => { await t.loopStart.set(9 * BAR); await t.loopStop.set(10 * BAR); throw new Error('refused'); })).rejects.toThrow('refused');
    await engine.settled();
    expect(L.loopRange(session)).toEqual({ start: 2 * BAR, stop: 6 * BAR });
  });

  it('opens at LUNA\'s zoom around the selection, the loop, or the playhead', () => {
    const W = 1000, px = W / (8 * BAR);   // LUNA showing 8 bars across that width
    const extent = { start: 0, stop: 100 * BAR };
    expect(L.openView({ pxPerTick: px, widthPx: W, playhead: 30 * BAR, extent })).toEqual({ start: 30 * BAR - (8 * BAR) / 3, end: 30 * BAR - (8 * BAR) / 3 + 8 * BAR });
    // A selection wins over the loop, and is centred.
    expect(L.openView({ pxPerTick: px, widthPx: W, selection: { start: 40 * BAR, stop: 42 * BAR }, loop: { start: 10 * BAR, stop: 11 * BAR }, playhead: 30 * BAR, extent })).toEqual({ start: 37 * BAR, end: 45 * BAR });
    // An empty selection (LUNA's after a click) doesn't count; the loop does.
    expect(L.openView({ pxPerTick: px, widthPx: W, selection: { start: 5 * BAR, stop: 5 * BAR }, loop: { start: 10 * BAR, stop: 12 * BAR }, extent })).toEqual({ start: 7 * BAR, end: 15 * BAR });
    // A range wider than LUNA's zoom shows: zoomed out to show it whole.
    const wide = L.openView({ pxPerTick: px, widthPx: W, selection: { start: 20 * BAR, stop: 40 * BAR }, extent });
    expect(wide.end - wide.start).toBe(25 * BAR);
    expect(wide.start).toBe(17.5 * BAR);
    // Not before the start of the session.
    expect(L.openView({ pxPerTick: px, widthPx: W, playhead: BAR, extent }).start).toBe(0);
    // Nothing to go on, or a place away from every take: undefined, and the page fits the takes.
    expect(L.openView({ widthPx: W, playhead: 30 * BAR, extent })).toBeUndefined();
    expect(L.openView({ pxPerTick: px, widthPx: W, playhead: 300 * BAR, extent })).toBeUndefined();
  });

  it('Play with the playhead off screen starts from the loop when looping and the loop is on screen', async () => {
    const { engine, session } = await sessionWithTakes();
    const t = session.transport;
    await L.setLoop(session, 5 * BAR, 6 * BAR);
    await engine.settled();
    await L.moveHead(session, 20 * BAR);
    await engine.settled();
    await L.playOrStop(session, 4 * BAR, 8 * BAR);
    await engine.settled();
    expect(t.playing.value).toBe(true);
    expect(t.playStart.value).toBe(5 * BAR);
    expect(L.loopRange(session)).toEqual({ start: 5 * BAR, stop: 6 * BAR });
    await L.playOrStop(session, 4 * BAR, 8 * BAR);
  });
});

describe('building the comp', () => {
  it('makes a SwipeComp playlist and fills it with the right part of each take, as one undo step', async () => {
    const { engine, session, track, lanes, t } = await sessionWithTakes();
    const [A, B] = lanes;
    const comp = await L.ensureCompLane(session, track);
    await engine.settled();
    expect(L.takesOf(session, track)).toHaveLength(3);
    expect(L.compLaneOf(session, track)).toBe(comp);

    let list = L.applySwipe([], A.id, 0, 4 * BAR);
    list = L.applySwipe(list, B.id, 4 * BAR, 8 * BAR);
    engine.transactions.length = 0;
    const n = await L.buildComp(session, track, comp, list, { fadeMs: 10 });
    await engine.settled();
    expect(n).toBe(2);
    expect(engine.transactions).toEqual(['begin', 'commit']);
    expect(session.playlistFor(track)).toBe(comp);

    await comp.clips.load();
    const clips = [...comp.clips.items].sort((a, b) => a.start.value - b.start.value);
    expect(clips.map((c) => [c.start.value, c.stop.value])).toEqual([[0, 4 * BAR], [4 * BAR, 8 * BAR]]);
    // Take B's audio at bar 5 is one take-length into the file plus four bars.
    const bStart = (t.seconds(8 * BAR) - t.seconds(0) + t.seconds(4 * BAR) - t.seconds(0)) * 1e9;
    expect(Math.abs(clips[1].sourceStart.value - bStart)).toBeLessThan(1000);
    expect(L.savedSegments(session, track)).toEqual(list);
  });

  it('comps a track with one take: keeps the parts swiped, silent between, as one undo step', async () => {
    const { engine, session, track, lanes, t } = await sessionWithTakes({ count: 1 });
    expect(lanes).toHaveLength(1);
    expect(L.compableTracks(session)).toContain(track);
    const [only] = lanes;
    const comp = await L.ensureCompLane(session, track);
    await engine.settled();
    expect(L.takesOf(session, track)).toEqual([only]);

    // Keep the first two bars and bars 5 to 7 of the one take; bars 3 and 4 go silent.
    let list = L.applySwipe([], only.id, 0, 2 * BAR);
    list = L.applySwipe(list, only.id, 4 * BAR, 7 * BAR);
    engine.transactions.length = 0;
    const n = await L.buildComp(session, track, comp, list, { fadeMs: 10 });
    await engine.settled();
    expect(n).toBe(2);
    expect(engine.transactions).toEqual(['begin', 'commit']);
    expect(session.playlistFor(track)).toBe(comp);
    await comp.clips.load();
    const clips = [...comp.clips.items].sort((a, b) => a.start.value - b.start.value);
    expect(clips.map((c) => [c.start.value, c.stop.value])).toEqual([[0, 2 * BAR], [4 * BAR, 7 * BAR]]);
    // Each piece plays the take's own audio at that point of the timeline.
    expect(Math.abs(clips[1].sourceStart.value - (t.seconds(4 * BAR) - t.seconds(0)) * 1e9)).toBeLessThan(1000);
    // Silence the middle of the second part: it splits in two.
    expect(L.clearRange(list, 5 * BAR, 6 * BAR).map((s) => [s.start, s.stop])).toEqual([[0, 2 * BAR], [4 * BAR, 5 * BAR], [6 * BAR, 7 * BAR]]);
  });

  it("names each comp clip after its take, and renaming a take renames its comp clips, in one undo step", async () => {
    const { engine, session, track, lanes } = await sessionWithTakes();
    const [A, B] = lanes;
    const comp = await L.ensureCompLane(session, track);
    let list = L.applySwipe([], A.id, 0, 4 * BAR);
    list = L.applySwipe(list, B.id, 4 * BAR, 8 * BAR);
    await L.buildComp(session, track, comp, list);
    await engine.settled();
    await comp.clips.load();
    const byStart = () => [...comp.clips.items].sort((a, b) => a.start.value - b.start.value).map((c) => c.name.value);
    expect(byStart()).toEqual([A.name.value, B.name.value]);

    engine.transactions.length = 0;
    expect(await L.renameTake(session, B, '  Big ending  ', comp, list)).toBe(true);
    await engine.settled();
    expect(B.name.value).toBe('Big ending');
    expect(byStart()).toEqual([A.name.value, 'Big ending']);
    expect(engine.transactions).toEqual(['begin', 'commit']);
    expect(await L.renameTake(session, B, '   ', comp, list)).toBe(false);
  });

  it("touches only the comped track: no playlist command carries LUNA's edit context (which would reach its edit group)", async () => {
    const { engine, session, track, lanes, renames } = await sessionWithTakes();
    const from = engine.requests.length;
    const comp = await L.ensureCompLane(session, track);
    const list = L.applySwipe([], lanes[1].id, 0, 8 * BAR);
    await L.buildComp(session, track, comp, list);
    await L.renameTake(session, lanes[1], 'Keeper', comp, list);
    await L.showPlaylist(session, track.id, lanes[0].version.value);
    await engine.settled();
    const posts = engine.requests.slice(from).filter((r) => /\/(set_playlists|new_playlists)$/.test(r.path)).map((r) => r.data);
    expect(posts.length).toBe(3);   // the new SwipeComp, switching to it, switching back
    for (const data of [...posts, ...renames]) {
      expect(data.context_type).toBeUndefined();
      expect([].concat(data.track_uid)).toEqual([track.id]);
    }
    expect(renames).toEqual([{ track_uid: track.id, version: lanes[1].version.value, name: 'Keeper' }]);
    expect(lanes[1].name.value).toBe('Keeper');
  });

  it('knows which take each comp clip came from by its own record, even when the saved sections disagree', async () => {
    const { engine, session, track, lanes } = await sessionWithTakes();
    const [A, B] = lanes;
    const comp = await L.ensureCompLane(session, track);
    let list = L.applySwipe([], A.id, 0, 4 * BAR);
    list = L.applySwipe(list, B.id, 4 * BAR, 8 * BAR);
    await L.buildComp(session, track, comp, list);
    await engine.settled();
    await comp.clips.load();
    expect(L.store(session).value(track.id, 'placed').value.map((p) => p.take)).toEqual([A.id, B.id]);
    // Say the sections arrive ahead of the clips after an undo: all of it from A.
    const allA = L.applySwipe([], A.id, 0, 8 * BAR);
    expect(L.misnamedCompClips(session, comp, allA)).toEqual([]);
    expect(await L.nameCompClips(session, comp, allA)).toBe(0);
  });

  it('a swipe keeps the comp clips it does not change, with what was done to them in LUNA', async () => {
    const { engine, session, track, lanes } = await sessionWithTakes();
    const [A, B, C] = lanes;
    const comp = await L.ensureCompLane(session, track);
    let list = L.applySwipe([], A.id, 0, 4 * BAR);
    list = L.applySwipe(list, B.id, 4 * BAR, 8 * BAR);
    await L.buildComp(session, track, comp, list);
    await L.setFadeMs(session, track, 10);
    await engine.settled();
    await comp.clips.load();
    const clipA = [...comp.clips.items].find((c) => c.start.value === 0);
    engine.setValue(clipA.path, 'gain', 0.5);   // say the clip gain was changed in LUNA
    await engine.settled();
    const from = engine.requests.length;
    engine.transactions.length = 0;
    // Swipe C over the end: A's piece is untouched, B's is shortened, C's is new.
    list = L.applySwipe(list, C.id, 6 * BAR, 8 * BAR);
    await L.buildComp(session, track, comp, list);
    await engine.settled();
    await comp.clips.load();
    expect(engine.transactions).toEqual(['begin', 'commit']);
    const now = [...comp.clips.items].sort((a, b) => a.start.value - b.start.value);
    expect(now.map((c) => [c.start.value, c.stop.value])).toEqual([[0, 4 * BAR], [4 * BAR, 6 * BAR], [6 * BAR, 8 * BAR]]);
    expect(now[0].id).toBe(clipA.id);
    expect(now[0].gain.value).toBe(0.5);
    const posted = engine.requests.slice(from).map((r) => r.path.split('/').pop());
    expect(posted).not.toContain('batch_fades');
    const fades = engine.requests.slice(from).find((r) => r.path.endsWith('/set_fade')).data.clips;
    // No new fade at A's start: whatever fade it has there stays.
    expect(fades.map((f) => [f.fade_type, f.clip_uid === clipA.id ? 'A' : 'new'])).toEqual([
      ['cross_fade', 'A'], ['cross_fade', 'new'], ['fade_out', 'new'],
    ]);
    expect(L.store(session).value(track.id, 'placed').value.map((p) => p.take)).toEqual([A.id, B.id, C.id]);
  });

  it('a new crossfade length rebuilds every seam', async () => {
    const { engine, session, track, lanes } = await sessionWithTakes();
    const comp = await L.ensureCompLane(session, track);
    const list = L.applySwipe([], lanes[0].id, 0, 8 * BAR);
    await L.buildComp(session, track, comp, list);
    await L.setFadeMs(session, track, 10);
    await engine.settled();
    const from = engine.requests.length;
    await L.buildComp(session, track, comp, L.applySwipe(list, lanes[1].id, 2 * BAR, 3 * BAR), { fadeMs: 25 });
    await engine.settled();
    const posted = engine.requests.slice(from).map((r) => r.path.split('/').pop());
    expect(posted).toContain('batch_fades');
    expect(posted).not.toContain('set_fade');
  });

  it('names the clips of a comp built before clips were named', async () => {
    const { engine, session, track, lanes } = await sessionWithTakes();
    const comp = await L.ensureCompLane(session, track);
    const list = L.applySwipe([], lanes[1].id, 0, 8 * BAR);
    await L.buildComp(session, track, comp, list);
    await engine.settled();
    await comp.clips.load();
    await comp.clips.items[0].name.set('Vox_1');
    await engine.settled();
    expect(L.misnamedCompClips(session, comp, list)).toHaveLength(1);
    expect(await L.nameCompClips(session, comp, list)).toBe(1);
    await engine.settled();
    expect(comp.clips.items[0].name.value).toBe(lanes[1].name.value);
    expect(await L.nameCompClips(session, comp, list)).toBe(0);
  });

  it("leaves the user's own playlist called \"Comp\" alone: it is a take, and the page makes its own SwipeComp", async () => {
    const { engine, session, track, lanes } = await sessionWithTakes();
    const mine = lanes[2];
    await mine.property('name').set('Comp');
    await engine.settled();
    expect(L.compLaneOf(session, track)).toBeUndefined();
    expect(L.takesOf(session, track)).toContain(mine);
    const comp = await L.ensureCompLane(session, track);
    await engine.settled();
    expect(comp).not.toBe(mine);
    expect(comp.name.value).toBe('SwipeComp');
    await L.buildComp(session, track, comp, L.applySwipe([], lanes[0].id, 0, 8 * BAR));
    await engine.settled();
    await mine.clips.load();
    expect(mine.clips.items).toHaveLength(1);
    expect(mine.name.value).toBe('Comp');
  });

  it('when the SwipeComp playlist is deleted, the saved sections survive and a rebuild makes a new one', async () => {
    const { engine, session, track, lanes } = await sessionWithTakes();
    const comp = await L.ensureCompLane(session, track);
    const list = L.applySwipe([], lanes[1].id, 0, 8 * BAR);
    await L.buildComp(session, track, comp, list);
    await engine.settled();
    engine.removeNode(`/sessions/s/playlists/${comp.id}`);
    await engine.settled();
    await session.playlists.membersReady();
    expect(L.compLaneOf(session, track)).toBeUndefined();
    expect(L.savedSegments(session, track)).toEqual(list);
    const again = await L.ensureCompLane(session, track);
    await L.buildComp(session, track, again, L.savedSegments(session, track));
    await engine.settled();
    await again.clips.load();
    expect(again).not.toBe(comp);
    expect(L.compLaneOf(session, track)).toBe(again);
    expect(again.clips.items).toHaveLength(1);
  });

  it('notices a clip on the comp that the page did not put there, and a moved one', async () => {
    const { engine, session, track, lanes } = await sessionWithTakes();
    const comp = await L.ensureCompLane(session, track);
    await L.buildComp(session, track, comp, L.applySwipe([], lanes[0].id, 0, 4 * BAR));
    await engine.settled();
    await comp.clips.load();
    expect(L.foreignClips(session, comp, track)).toEqual([]);
    // A "recording" lands on the comp playlist.
    await session.insertClip({ playlistUid: comp.id, sourceUid: 'rec', startTick: 6 * BAR, stopTick: 7 * BAR, sourceStartNs: 0, sourceStopNs: 1e9 });
    await engine.settled();
    await comp.clips.load();
    expect(L.foreignClips(session, comp, track)).toHaveLength(1);
    // The next build records everything on the comp as its own again.
    await L.buildComp(session, track, comp, L.applySwipe([], lanes[1].id, 0, 2 * BAR));
    await engine.settled();
    await comp.clips.load();
    expect(L.foreignClips(session, comp, track)).toEqual([]);
  });

  it('keeps SwipeComp at the top of the take numbers when newer takes arrive, as part of the next build', async () => {
    const { engine, session, track, lanes } = await sessionWithTakes();
    const comp = await L.ensureCompLane(session, track);   // take 4
    await session.newPlaylists([track.id]);                  // a newer take, 5
    await session.newPlaylists([track.id]);                  // and 6
    await engine.settled();
    await session.playlists.membersReady();
    const [t5, t6] = L.playlistsOf(session, track).filter((p) => p.version.value > comp.version.value);
    const [n5, n6] = [t5.name.value, t6.name.value];
    expect(L.compBelowNewer(session, track, comp)).toBe(true);
    engine.transactions.length = 0;
    await L.buildComp(session, track, comp, L.applySwipe([], lanes[0].id, 0, 8 * BAR));
    await engine.settled();
    expect(engine.transactions).toEqual(['begin', 'commit']);
    expect(comp.version.value).toBe(6);
    expect([t5.version.value, t6.version.value]).toEqual([4, 5]);
    expect([t5.name.value, t6.name.value]).toEqual([n5, n6]);
    const versions = L.playlistsOf(session, track).map((p) => p.version.value);
    expect(new Set(versions).size).toBe(versions.length);
    expect(L.compBelowNewer(session, track, comp)).toBe(false);
    expect(await L.keepCompOnTop(session, track, comp)).toBe(false);
  });

  it('"Leave it here" keeps SwipeComp below a newer take through later builds, until "Move to top"', async () => {
    const { engine, session, track, lanes } = await sessionWithTakes();
    const comp = await L.ensureCompLane(session, track);   // take 4
    await session.newPlaylists([track.id]);                  // a newer take, 5
    await engine.settled();
    await session.playlists.membersReady();
    const [t5] = L.playlistsOf(session, track).filter((p) => p.version.value > comp.version.value);
    expect(L.keepsOnTop(session, track)).toBe(true);
    await L.setKeepOnTop(session, track, false);
    await engine.settled();
    expect(L.keepsOnTop(session, track)).toBe(false);
    // Swiping from the new take leaves the numbers alone.
    await L.buildComp(session, track, comp, L.applySwipe([], t5.id, 0, 8 * BAR));
    await engine.settled();
    expect([comp.version.value, t5.version.value]).toEqual([4, 5]);
    expect(L.compBelowNewer(session, track, comp)).toBe(true);
    // "Move to top" moves it in one undo step and keeps it on top again.
    engine.transactions.length = 0;
    expect(await L.keepCompOnTop(session, track, comp)).toBe(true);
    await engine.settled();
    expect(engine.transactions).toEqual(['begin', 'commit']);
    expect([comp.version.value, t5.version.value]).toEqual([5, 4]);
    expect(L.keepsOnTop(session, track)).toBe(true);
    // The next newer take is moved under SwipeComp at the next build, as before.
    await session.newPlaylists([track.id]);
    await engine.settled();
    await session.playlists.membersReady();
    await L.buildComp(session, track, comp, L.applySwipe([], lanes[0].id, 0, 8 * BAR));
    await engine.settled();
    expect(L.compBelowNewer(session, track, comp)).toBe(false);
  });

  it("remembers each track's crossfade length in the session", async () => {
    const { engine, session, track } = await sessionWithTakes();
    expect(L.savedFadeMs(session, track)).toBeUndefined();
    await L.setFadeMs(session, track, 30);
    await engine.settled();
    expect(L.savedFadeMs(session, track)).toBe(30);
    await L.setFadeMs(session, track, 12);
    await engine.settled();
    expect(engine.value(`/sessions/s/storage/${L.STORE}/${track.id}`, 'fadeMs')).toBe(12);
  });

  it('the choice is kept per track, in the session', async () => {
    const { engine, session, track } = await sessionWithTakes();
    await L.setKeepOnTop(session, track, false);
    await engine.settled();
    expect(engine.value(`/sessions/s/storage/${L.STORE}/${track.id}`, 'onTop')).toBe(false);
    await L.setKeepOnTop(session, track, true);
    await engine.settled();
    expect(L.keepsOnTop(session, track)).toBe(true);
  });

  it('Clear comp with no comp playlist forgets the sections without making one', async () => {
    const { engine, session, track } = await sessionWithTakes();
    const before = session.playlists.items.length;
    await L.clearSaved(session, track);
    await engine.settled();
    expect(L.savedSegments(session, track)).toEqual([]);
    expect(session.playlists.items.length).toBe(before);
  });

  it('a rebuild replaces the old comp rather than adding to it', async () => {
    const { engine, session, track, lanes } = await sessionWithTakes();
    const comp = await L.ensureCompLane(session, track);
    await L.buildComp(session, track, comp, L.applySwipe([], lanes[0].id, 0, 8 * BAR));
    await L.buildComp(session, track, comp, L.applySwipe([], lanes[2].id, 0, 2 * BAR));
    await engine.settled();
    await comp.clips.load();
    expect(comp.clips.items.map((c) => [c.start.value, c.stop.value])).toEqual([[0, 2 * BAR]]);
  });
});

// The waveform pass: LUNA draws a take only once it has been shown. Measured 11/23 on LUNA 3.1.2:
// an aborted continuous transaction leaves the connection replacing each command with the next,
// which broke every later comp change, and warped drum takes were never drawn however long the
// pass waited. So the pass must always commit, wait briefly, ask once, and give way when asked.
describe('the waveform pass', () => {
  afterEach(() => { L.sessionCommand = realSessionCommand; });

  /** Three takes, each its own file with no waveform; showing a take draws it when `draws(version)`. */
  async function sessionWithUndrawnTakes({ draws = () => false, failOn } = {}) {
    const engine = new Luna.MockEngine();
    engine.addSession('s', { name: 'Demo', tracks: ['Vox'], packageUid: 'pkg' });
    for (const uid of ['r1', 'r2', 'r3']) engine.addSource('pkg', uid, { name: `${uid}.wav`, lengthNs: 20e9, analysis: false });
    let clipCounter = 0;
    engine.nextClipId = () => `clip${++clipCounter}`;
    const shown = [];
    engine.overrideCommand('/sessions/s/set_playlists', (data, e) => {
      if (failOn === data.version) throw new Error('LUNA refused the switch');
      for (const t of data.track_uid) {
        const pl = e.children('/sessions/s/playlists').find((p) =>
          e.value(`/sessions/s/playlists/${p}`, 'track_uid') === t && e.value(`/sessions/s/playlists/${p}`, 'version') === data.version);
        if (!pl) continue;
        e.setValue(`/sessions/s/tracks/${t}`, 'playlist_uid', pl);
        shown.push(data.version);
        if (draws(data.version)) {
          const path = `/workspace/sessions/pkg/audio/r${data.version}/analysis/overview`;
          e.addNode(path, { properties: { count: 100, md5: `md5-r${data.version}` } });
        }
      }
      return null;
    });
    await engine.settled();
    const luna = await Luna.connect({ port_: engine.port() });
    const session = await luna.session();
    await session.ready();
    await Promise.all([session.musical.ready(), session.playlists.load(), session.sources?.load()]);
    const track = session.tracks.items[0];
    for (let i = 1; i < 3; i++) await session.newPlaylists([track.id]);
    await engine.settled();
    await session.playlists.membersReady();
    const lanes = L.playlistsOf(session, track);
    for (const [i, lane] of lanes.entries()) await session.insertClip({ playlistUid: lane.id, sourceUid: `r${i + 1}`, startTick: 0, stopTick: 4 * BAR, sourceStartNs: 0, sourceStopNs: 8e9 });
    await engine.settled();
    for (const lane of lanes) await lane.clips.load();
    await L.showPlaylist(session, track.id, lanes[0].version.value);   // take 1 is playing
    await engine.settled();
    shown.length = 0;
    return { engine, session, track, lanes, shown };
  }

  it('a take LUNA never draws is waited for briefly, asked for once, and the track goes back', async () => {
    const { engine, session, track, lanes } = await sessionWithUndrawnTakes();
    const missing = await L.unanalyzed(session, lanes);
    expect(missing.map((m) => m.lane)).toEqual(lanes);
    engine.transactions.length = 0;
    const began = Date.now();
    const { drawn, tried } = await L.analyzeTakes(session, track, missing, { waitMs: 150 });
    expect(Date.now() - began).toBeLessThan(3000);
    expect(drawn).toEqual([]);
    expect(tried.map((s) => s.id).sort()).toEqual(['r1', 'r2', 'r3']);
    expect(engine.transactions).toEqual(['begin', 'commit']);
    await engine.settled();
    expect(session.playlistFor(track)).toBe(lanes[0]);
    // Not asked for again this visit.
    expect(await L.unanalyzed(session, lanes, new Set(tried.map((s) => s.id)))).toEqual([]);
  });

  it('says which take it is showing, one visit per take, the playing take not counted', async () => {
    const { session, track, lanes } = await sessionWithUndrawnTakes();
    const calls = [];
    await L.analyzeTakes(session, track, await L.unanalyzed(session, lanes), { waitMs: 50, onProgress: (n, of, lane) => calls.push([n, of, lane]) });
    expect(calls).toEqual([[1, 2, lanes[1]], [2, 2, lanes[2]]]);
  });

  it('a take that is drawn when shown is counted as drawn', async () => {
    const { session, track, lanes } = await sessionWithUndrawnTakes({ draws: (v) => v === 2 });
    const { drawn, tried } = await L.analyzeTakes(session, track, await L.unanalyzed(session, lanes), { waitMs: 150 });
    expect(drawn.map((s) => s.id)).toEqual(['r2']);
    expect(tried).toHaveLength(3);
  });

  it('a switch LUNA refuses does not abort the pass: it goes on, puts the track back and commits', async () => {
    const { engine, session, track, lanes } = await sessionWithUndrawnTakes({ failOn: 2 });
    engine.transactions.length = 0;
    const { tried } = await L.analyzeTakes(session, track, await L.unanalyzed(session, lanes), { waitMs: 100 });
    expect(tried).toHaveLength(3);
    expect(engine.transactions).toEqual(['begin', 'commit']);
    await engine.settled();
    expect(session.playlistFor(track)).toBe(lanes[0]);
  });

  it('asked to stop, the pass ends at once, puts the track back and commits', async () => {
    const { engine, session, track, lanes, shown } = await sessionWithUndrawnTakes();
    let stop = false;
    engine.transactions.length = 0;
    const run = L.analyzeTakes(session, track, await L.unanalyzed(session, lanes), { waitMs: 5000, shouldStop: () => stop });
    await new Promise((r) => setTimeout(r, 300));
    stop = true;
    const began = Date.now();
    const { tried } = await run;
    expect(Date.now() - began).toBeLessThan(1000);
    expect(tried).toHaveLength(2);   // take 1, playing (asked for, not visited), and the one visit made
    expect(shown).toEqual([lanes[1].version.value, lanes[0].version.value]);
    expect(engine.transactions).toEqual(['begin', 'commit']);
    await engine.settled();
    expect(session.playlistFor(track)).toBe(lanes[0]);
  });

  it('a take already playing is never visited, and with nothing else to visit there is no transaction', async () => {
    const { engine, session, track, lanes, shown } = await sessionWithUndrawnTakes();
    const playing = (await L.unanalyzed(session, lanes)).filter((m) => m.lane === lanes[0]);
    engine.transactions.length = 0;
    const { tried, drawn } = await L.analyzeTakes(session, track, playing, { waitMs: 100 });
    expect(tried.map((s) => s.id)).toEqual(['r1']);
    expect(drawn).toEqual([]);
    expect(shown).toEqual([]);
    expect(engine.transactions).toEqual([]);
  });

  it('already asked to stop, the pass starts no transaction', async () => {
    const { engine, session, track, lanes, shown } = await sessionWithUndrawnTakes();
    engine.transactions.length = 0;
    await L.analyzeTakes(session, track, await L.unanalyzed(session, lanes), { shouldStop: () => true });
    expect(shown).toEqual([]);
    expect(engine.transactions).toEqual([]);
  });

  it('the whole pass stops after its time budget', async () => {
    const { session, track, lanes } = await sessionWithUndrawnTakes();
    const { tried } = await L.analyzeTakes(session, track, await L.unanalyzed(session, lanes), { waitMs: 400, budgetMs: 300 });
    expect(tried.length).toBeLessThan(3);
  });
});

// Warped clips are drawn from their recordings through their warp markers (LUNA never analyses
// the rendering it plays; measured 11/23 on 96 warped clips).
describe('drawing warped clips', () => {
  const tl = { seconds: (tk) => tk / 100 };   // 100 ticks a second
  const clip = { start: { value: 0 }, stop: { value: 1000 }, sourceStart: { value: 0 }, sourceStop: { value: 10e9 } };

  it('between markers the audio runs evenly; outside them at its own speed', () => {
    const nsAt = L.warpedNsAt(tl, clip, [{ tick: 200, ns: 1.5e9 }, { tick: 500, ns: 5e9 }]);
    expect(nsAt(200)).toBe(1.5e9);
    expect(nsAt(500)).toBe(5e9);
    expect(nsAt(350)).toBeCloseTo(3.25e9);
    expect(nsAt(100)).toBeCloseTo(0.5e9);   // 1 s before the first marker: 1 s earlier in the file
    expect(nsAt(700)).toBeCloseTo(7e9);
  });

  it('with no markers (stretched whole) it runs evenly across the clip', () => {
    const nsAt = L.warpedNsAt(tl, { ...clip, sourceStop: { value: 5e9 } }, []);
    expect(nsAt(500)).toBeCloseTo(2.5e9);
    expect(nsAt(1000)).toBeCloseTo(5e9);
  });

  it("a warped clip is drawn from its recording, through markers counted from the clip's start", async () => {
    const engine = new Luna.MockEngine();
    engine.addSession('s', { name: 'Demo', tracks: ['Vox'], packageUid: 'pkg' });
    engine.addSource('pkg', 'rec', { name: 'rec.wav', lengthNs: 20e9 });
    engine.addSource('pkg', 'rnd', { name: 'rnd.wav', lengthNs: 8e9, analysis: false });
    const luna = await Luna.connect({ port_: engine.port() });
    const session = await luna.session();
    await session.ready();
    await Promise.all([session.musical.ready(), session.playlists.load(), session.sources?.load()]);
    const track = session.tracks.items[0];
    const lane = L.playlistsOf(session, track)[0];
    const c = await session.insertClip({ playlistUid: lane.id, sourceUid: 'rec', startTick: 4 * BAR, stopTick: 8 * BAR, sourceStartNs: 0, sourceStopNs: 8e9 });
    await engine.settled();
    await lane.clips.load();
    const plain = lane.clips.items[0];
    expect(L.isRendered(plain)).toBe(false);
    expect(L.drawSource(session, plain).id).toBe('rec');
    engine.setValue(c.path, 'render_source_uid', 'rnd');
    engine.setValue(c.path, 'render_state', 'current');
    engine.addNode(`${c.path}/warps/w1`, { properties: { type: 'warp', start: BAR, start_original: BAR + 10, source_start: 2.5e9, source_start_original: 2.5e9 } });
    await engine.settled();
    await lane.clips.reload?.();
    await lane.clips.load();
    const warped = lane.clips.items[0];
    expect(L.isRendered(warped)).toBe(true);
    expect(L.drawSource(session, warped).id).toBe('rec');   // the recording, not the rendering
    expect(await L.warpMarkers(session, warped)).toEqual([{ tick: 5 * BAR, ns: 2.5e9, moved: true }]);
    const audio = L.drawAudio(session, warped, await L.warpMarkers(session, warped));
    expect(audio.source.id).toBe('rec');
    expect(audio.nsAt(5 * BAR)).toBe(2.5e9);
    // The waveform pass asks about the recording (drawn here), so this take needs no visit.
    expect(await L.unanalyzed(session, [lane])).toEqual([]);
    // LUNA dropped the rendering but the moved marker stayed: still drawn warped, as building treats it.
    engine.setValue(c.path, 'render_source_uid', '');
    engine.setValue(c.path, 'render_state', 'none');
    await engine.settled();
    await lane.clips.load();
    const dropped = lane.clips.items[0];
    expect(L.isRendered(dropped)).toBe(false);
    const again = L.drawAudio(session, dropped, await L.warpMarkers(session, dropped));
    expect(again.warped).toBe(true);
    expect(again.nsAt(5 * BAR)).toBe(2.5e9);
  });
});

describe("the page's own comp clips, placed a hair off by LUNA", () => {
  it('are still its own: not foreign, made by LUNA, found where they were asked for', async () => {
    const { engine, session, track, lanes } = await sessionWithTakes();
    const lane = await L.ensureCompLane(session, track);
    // LUNA's copy of a warped section lands 80 ticks early and 40 ticks late (seen 11/23).
    await session.insertClip({ playlistUid: lane.id, sourceUid: 'rec', startTick: 2 * BAR - 80, stopTick: 4 * BAR + 40, sourceStartNs: 0, sourceStopNs: 1e9 });
    await engine.settled();
    await lane.clips.load();
    const store = L.store(session);
    await store.set(track.id, 'placed', [{ id: null, start: 2 * BAR, stop: 4 * BAR, take: lanes[0].id, byLuna: true }], { undoable: false });
    expect(L.foreignClips(session, lane, track)).toEqual([]);
    expect(L.madeByLuna(session, track, lane)).toEqual(lane.clips.items);
    expect(await L.clipMadeAt(session, lane, 2 * BAR, 4 * BAR, new Set())).toBe(lane.clips.items[0].id);
    // A clip that really is somewhere else is still foreign.
    await session.insertClip({ playlistUid: lane.id, sourceUid: 'rec', startTick: 5 * BAR, stopTick: 6 * BAR, sourceStartNs: 0, sourceStopNs: 1e9 });
    await engine.settled();
    await lane.clips.load();
    expect(L.foreignClips(session, lane, track).map((c) => c.start.value)).toEqual([5 * BAR]);
  });
});

describe('progress while a comp change is made', () => {
  const ids = (lane) => new Set(lane.clips.items.map((c) => c.id));
  const changed = (a, b) => ({ out: [...a].filter((x) => !b.has(x)).length, in: [...b].filter((x) => !a.has(x)).length });

  it('counts the clips a change takes off and puts on, as it makes them', async () => {
    const { engine, session, track, lanes } = await sessionWithTakes();
    const [A, B, C] = lanes;
    const comp = await L.ensureCompLane(session, track);
    await engine.settled();
    const build = async (list) => {
      await comp.clips.load();
      const before = ids(comp);
      const plans = [];
      const ops = { out: 0, in: 0 };
      await L.buildComp(session, track, comp, list, { fadeMs: 10, onPlan: (c) => plans.push(c), onOp: (k) => ops[k]++ });
      await engine.settled();
      await comp.clips.load();
      return { plans, ops, made: changed(before, ids(comp)) };
    };
    let list = L.applySwipe(L.applySwipe([], A.id, 0, 4 * BAR), B.id, 4 * BAR, 8 * BAR);
    let r = await build(list);
    expect(r.plans).toEqual([[{ out: 0, in: 2 }]]);
    expect(r.made).toEqual({ out: 0, in: 2 });
    expect(r.ops).toEqual({ out: 0, in: 2 });
    // A swipe over bars 5 to 8: the first clip stays.
    list = L.applySwipe(list, C.id, 4 * BAR, 8 * BAR);
    r = await build(list);
    expect(r.plans).toEqual([[{ out: 1, in: 1 }]]);
    expect(r.made).toEqual({ out: 1, in: 1 });
    expect(r.ops).toEqual({ out: 1, in: 1 });
    // Clear comp.
    r = await build([]);
    expect(r.plans).toEqual([[{ out: 2, in: 0 }]]);
    expect(r.made).toEqual({ out: 2, in: 0 });
    expect(r.ops).toEqual({ out: 2, in: 0 });
    expect(comp.clips.items).toHaveLength(0);
  });

  it('counts every track of a group, and a fault in what is shown does not stop the change', async () => {
    const { engine, session, di, amp } = await groupSession();
    const diComp = await L.ensureCompLane(session, di);
    const map = L.matchTakes(session, di, amp);
    const [d1, d2] = L.takesOf(session, di).filter((p) => p !== diComp);
    const list = L.applySwipe(L.applySwipe([], d1.id, 0, 4 * BAR), d2.id, 4 * BAR, 8 * BAR);
    const plans = [];
    const ops = { out: 0, in: 0 };
    const lanes = await L.buildGroupComp(session, di, diComp, [{ track: amp, lane: undefined, map }], list, { onPlan: (c) => plans.push(c), onOp: (k) => ops[k]++ });
    await engine.settled();
    expect(plans).toEqual([[{ out: 0, in: 2 }, { out: 0, in: 2 }]]);
    expect(ops).toEqual({ out: 0, in: 4 });
    // Clearing both, with an onPlan that throws: the change is made all the same.
    await L.buildGroupComp(session, di, diComp, [{ track: amp, lane: lanes[1], map }], [], { onPlan: () => { throw new Error('display fault'); } });
    await engine.settled();
    for (const lane of lanes) {
      await lane.clips.load();
      expect(lane.clips.items).toHaveLength(0);
    }
  });

  it('estimates the time from the clips, and never fills the bar before LUNA answers', () => {
    const one = L.changeEstimate([{ out: 13, in: 13 }]);
    expect(one.ops).toBe(26);
    const total = (e) => e.body + e.save;
    expect(total(L.changeEstimate(Array.from({ length: 8 }, () => ({ out: 2, in: 2 }))))).toBeLessThan(1);   // a group swipe: measured 0.35 s
    const clear = L.changeEstimate(Array.from({ length: 8 }, () => ({ out: 25, in: 0 })));   // measured 0.16 s
    expect(total(clear)).toBeLessThan(1);
    expect(clear.out).toBe(200);
    // While the page takes clips off: by count, up to the body's share.
    const half = L.changeProgress(clear, { out: 100 });
    expect(half.share).toBeCloseTo(0.5 * clear.body / (clear.body + clear.save), 5);
    expect(half.left).toBeCloseTo(clear.body / 2 + clear.save, 5);
    // While LUNA ends it: by time, slower near the end, past the estimate still short of full.
    let last = 0;
    for (const s of [0, clear.save * 0.3, clear.save * 0.6, clear.save * 0.99, clear.save * 1.01, clear.save * 2, clear.save * 10]) {
      const p = L.changeProgress(clear, { saving: true, bodyS: clear.body, savingS: s });
      expect(p.share).toBeGreaterThanOrEqual(last);
      expect(p.share).toBeLessThan(1);
      if (s < clear.save) expect(p.left).toBeCloseTo(clear.save - s, 5);
      else expect(p.left).toBeUndefined();
      last = p.share;
    }
  });

  it('drops a click made under the box that LUNA hands over after it, and nothing else', () => {
    const at = { downAt: 60000, now: 60400, origin: 1.7e12 };
    // Made during the change, 20 s before the box came down, handed over 0.4 s after: dropped.
    expect(L.madeWhileCovered(40000, at)).toBe(true);
    // Made after the box came down: a fresh click.
    expect(L.madeWhileCovered(60100, at)).toBe(false);
    // An engine stamping in epoch milliseconds is read on the same clock.
    expect(L.madeWhileCovered(1.7e12 + 40000, at)).toBe(true);
    expect(L.madeWhileCovered(1.7e12 + 60100, at)).toBe(false);
    // No stamp, no box yet, or long after the box: never dropped.
    expect(L.madeWhileCovered(0, at)).toBe(false);
    expect(L.madeWhileCovered(40000, { ...at, downAt: -Infinity })).toBe(false);
    expect(L.madeWhileCovered(40000, { ...at, now: 66000 })).toBe(false);
    // A stamp from implausibly long ago (a clock that can't be trusted): not dropped.
    expect(L.madeWhileCovered(1, { downAt: 900000, now: 900100 })).toBe(false);
  });

  it('shows the box for a Clear comp after 1.5 s; for a swipe or an undo only once it has taken long', () => {
    expect(L.workBoxDue(0, { clearing: true })).toBe(false);
    expect(L.workBoxDue(1.4, { clearing: true })).toBe(false);
    expect(L.workBoxDue(1.5, { clearing: true })).toBe(true);
    expect(L.workBoxDue(0)).toBe(false);
    expect(L.workBoxDue(7.5)).toBe(false);
    expect(L.workBoxDue(10)).toBe(true);
  });
});

describe('the SDK mirror (indexStore)', () => {
  it('leaves out warp markers and otherwise mirrors what the SDK mirrors, removals included', async () => {
    const engine = new Luna.MockEngine();
    engine.addSession('s', { name: 'Demo', tracks: ['Vox'], packageUid: 'pkg' });
    const clip = (id, warps = 0) => {
      engine.addNode(`/sessions/s/playlists/pl/clips/${id}`, { properties: { uid: id, start: 0, stop: 10 } });
      engine.addNode(`/sessions/s/playlists/pl/clips/${id}/fades/f1`, { properties: { fade_type: 'fade_in' } });
      for (let w = 0; w < warps; w++) engine.addNode(`/sessions/s/playlists/pl/clips/${id}/warps/${w}`, { properties: { start: w, source_start: w } });
    };
    engine.addNode('/sessions/s/playlists/pl', { properties: { name: 'Comp', track_uid: 'x' } });
    clip('c1'); clip('c2', 5); clip('c10');
    await engine.settled();
    const plain = await Luna.connect({ port_: engine.port() });
    const fast = await Luna.connect({ port_: engine.port() });
    expect(L.indexStore(fast.store)).toBe(true);
    expect(L.indexStore(fast.store)).toBe(true);   // once is enough; a second call changes nothing
    const [a, b] = [await plain.session(), await fast.session()];
    await Promise.all([a.ready(), b.ready()]);
    const keys = (st, re = /./) => [...st.cells.keys()].filter((k) => re.test(k)).sort();
    const marker = /\/warps\/[^/]/;
    const same = () => {
      expect(keys(b.client.store)).toEqual(keys(a.client.store).filter((k) => !marker.test(k)));
      for (const m of ['childCells', 'loaded']) expect([...b.client.store[m].keys()].filter((k) => !marker.test(k)).sort()).toEqual([...a.client.store[m].keys()].filter((k) => !marker.test(k)).sort());
    };
    expect(keys(a.client.store, marker).length).toBeGreaterThan(0);   // the SDK holds the markers
    expect(keys(b.client.store, marker)).toEqual([]);                 // the indexed store doesn't
    same();
    // A clip removed (its fades and markers with it), one added, one changed: the same either way,
    // and nothing left under the removed clip (c1, not c10, whose path starts the same).
    engine.removeNode('/sessions/s/playlists/pl/clips/c1');
    clip('c3', 3);
    engine.setValue('/sessions/s/playlists/pl/clips/c2', 'stop', 20);
    await engine.settled();
    await new Promise((r) => setTimeout(r, 20));
    same();
    expect(keys(b.client.store, /\/clips\/c1\//)).toEqual([]);
    expect(keys(b.client.store, /\/clips\/c10\//).length).toBeGreaterThan(0);
    expect(b.client.store.cell('/sessions/s/playlists/pl/clips/c2', 'stop').value).toBe(20);
    expect(b.playlists.byId('pl').clips.items.map((c) => c.id).sort()).toEqual(['c10', 'c2', 'c3']);
    // A store that isn't shaped as expected is left alone.
    expect(L.indexStore({ cells: {} })).toBe(false);
  });
});

describe('the version', () => {
  it('tells a newer release from this one, part by part', () => {
    expect(L.isNewerVersion('0.2.5', '0.2.4')).toBe(true);
    expect(L.isNewerVersion('0.2.10', '0.2.9')).toBe(true);
    expect(L.isNewerVersion('1.0', '0.9.9')).toBe(true);
    expect(L.isNewerVersion('0.2.4', '0.2.4')).toBe(false);
    expect(L.isNewerVersion('0.2.4', '0.2.4.0')).toBe(false);
    expect(L.isNewerVersion('0.2.3', '0.2.4')).toBe(false);
    // Nothing to compare (no listing, a test build, an odd string): no update offered.
    for (const [a, b] of [[undefined, '0.2.4'], ['0.2.5', undefined], ['', '0.2.4'], ['0.2.5', ''], ['v0.2.5', '0.2.4'], [{}, '0.2.4']]) {
      expect(L.isNewerVersion(a, b)).toBe(false);
    }
  });
});

describe('copies LUNA made while a take only looked warped', () => {
  it('are up to date when their record has no warp markers, and behind when it has some', () => {
    const clip = { id: 'c1', start: { value: 0 }, stop: { value: 100 }, sourceStart: { value: 0 } };
    const lane = { clips: { items: [clip] } };
    const piece = { take: 'T', startTick: 0, stopTick: 100, warped: false, sourceStartNs: 0 };
    const rec = (sig) => [{ id: 'c1', start: 0, stop: 100, take: 'T', byLuna: true, sig }];
    let stale = [];
    expect(L.reusableClips(lane, rec('ztntfp.0'), [piece], { stale }).get(0)).toBe(clip);
    expect(stale).toEqual([]);
    stale = [];
    L.reusableClips(lane, rec('k3j2a.4'), [piece], { stale });
    expect(stale).toEqual([0]);
  });
});
