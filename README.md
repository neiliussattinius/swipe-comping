# Swipe Comping

![Swipe Comping](icon.png)

Swipe comping for Universal Audio LUNA: see every take on a track at once, and swipe across the
best parts to build a crossfaded comp, the way Quick Swipe Comping works in Logic Pro.

Swipe Comping is a full LUNA page that shows every take on a track stacked like a take folder.
Drag across the part of a take you want, and it goes into the comp, crossfaded at every seam.

![Swipe Comping on a lead vocal: the comp on top built from four takes, each take's part lit in its own colour, with a loop set over the prechorus](docs/screenshot-loop.png)

Needs LUNA 3.1.2 or newer. Tested on macOS; not yet on Windows.

## What it can do

- **Swipe to comp.** Drag across a take to use that stretch of it; the comp is crossfaded at every
  seam. Click a take to switch a section to it, or drag a seam to move it.
- **Every take at once,** newest on top, each in its own colour, with waveforms, LUNA's markers
  and LUNA's grid.
- **Loop while you comp.** Swipe across the bar numbers to loop a phrase, then swipe takes in
  while it plays.
- **Groups comp together.** Drum mics, or a bass DI and amp, in a LUNA group with Edit on comp as
  one: the same sections on every track, each from its own matching take, as one undo step.
- **Warped takes** go into the comp with their warps, and a yellow line tells you when a take is
  warped again after you comped from it.
- **MIDI takes** show their notes and comp the same way.
- **Your view.** Make lanes and waveforms taller or shorter; each track, and each group, keeps its
  own with the session.
- **Clean-up tools.** Swipe under the comp to silence a stretch, fill the gaps from one take, and
  let Tidy find the tiny gaps and scraps a swipe can leave.
- **LUNA's own undo.** Every change is one step in LUNA's undo history, with Undo and Redo on the
  page.

## What's new in 0.2.6

- **Loop while you comp.** Swipe across the bar numbers to set a loop, and it starts looping. Drag its ends to change it, or its middle to move it. The Loop button turns looping on and off; with no loop set, it loops the comp section under the playhead. Change the loop while it plays and the new one takes over at the next bar line. A loop left set with looping off shows in grey: click it to clear it.
- **Your loop stays where you put it.** Swiping leaves your loop, LUNA's selection and the playhead as they were, and moving the playhead while looping keeps the loop.
- **Opens where you were working.** Swipe Comping opens at the Timeline's zoom, around your selection, your loop or the playhead.
- **Taller lanes, bigger waveforms.** Drag the lower edge of a take's name to make every take lane taller or shorter, or of SwipeComp's name for the comp row. Option-Cmd-] and Option-Cmd-[, as in LUNA, or Option+scroll, make the waveforms taller or shorter. Each track, and each group, keeps its own, saved with the session.
- **Your version, at a glance.** The version is at the top right; click it to see what's new. After an update, a Reload button brings the new version in.
- **Undo's label is always right.** Hover over Undo to see which step it will take back, such as Undo "Swipe Comp". That name now updates the moment LUNA records each step, so it's right straight after a swipe too, and so is the line saying what was undone.
- **Up to date with LUNA.** Built on UA's latest LUNA Builder SDK.

Earlier versions: see [Releases](https://github.com/neiliussattinius/swipe-comping/releases).

## Installing

Any one of these:

- Download `Swipe-Comping-<version>.lunaaddon` from the latest release on this page and
  double-click it.
- In LUNA's Add On showcase, import this repo by its address,
  `https://github.com/neiliussattinius/swipe-comping`. LUNA reads the latest release, and checks
  for a newer one each time it starts.
- If someone shared the `.lunaaddon` with you by a Dropbox, Google Drive or iCloud Drive link,
  import that link the same way.

Then open it from LUNA's Add Ons menu, under Apps. LUNA may need a relaunch before a newly
installed Add On shows in the menu.

## Using it

- Pick a track in the Track menu. Every audio track is listed with its number of takes. Each
  loop-record pass in LUNA is a playlist, and each playlist is a take here. Newest takes are at
  the top, as in LUNA's Timeline, and each take keeps its own colour.
- Drag across a take to use that stretch of it in the comp. Click a take to switch the comp
  section under the pointer to that take. Drag the edge of a section, or a seam in the comp
  row, to move it.
- The Silence strip under the comp row: swipe across it to make that stretch silent, or click
  it to silence the section above. Option-drag on a take (Alt-drag on Windows) does the same.
- "Fill gaps from" fills every empty part of the comp with one take, keeping the sections you
  chose. On an empty comp it is "Start from", which starts the comp from a whole take.
- Tidy appears when swipes have left tiny gaps or scraps (under 100 ms). It lists each one,
  and you choose which neighbouring take fills it, silence, or to leave it alone.
- Click a take's name to hear that take alone; click Comp to hear the comp. Double-click a
  take's name to rename it (LUNA's playlist menu shows the new name too).
- Space or Play plays and stops. Solo solos the track. Click the ruler to move the playhead.
  Cmd+scroll (Ctrl+scroll on Windows) or pinch zooms; sideways scroll moves along.
- Looping: swipe across the bar numbers to set a loop, and it starts looping. Drag its ends to
  change it, or its middle to move it. Loop in the header turns looping on and off; with no loop
  set, it loops the comp section under the playhead. Change the loop while it plays and the new
  one takes over at the next bar line. While looping, clicking the ruler moves the playhead and
  keeps the loop. A loop left set with looping off shows in grey: click it to clear it. Swiping
  leaves your loop, LUNA's selection and the playhead as they were.
- Swipe Comping opens at the Timeline's zoom, around your selection, your loop or the playhead.
- Drag the lower edge of a take's name to make every take lane taller or shorter, or of
  SwipeComp's name for the comp row. Option-Cmd-] and Option-Cmd-[ (Ctrl-Alt on Windows), as in
  LUNA, or Option+scroll over the lanes, make the waveforms taller or shorter (on this page only;
  clip gain is never touched). Each track, and each group when you comp it together, keeps its
  own heights, saved with the session.
- Snap uses LUNA's own Grid setting and switch, so it snaps where LUNA's Timeline would.
- LUNA's markers show above the bar numbers, with a line in each marker's colour down through
  the takes. Click one to move the playhead there.
- Every change is one step in LUNA's own undo history. Undo and Redo are in the header too,
  named after the step they would take.
- The version is at the top right of the page; click it to see what's new in it. After an
  update, a Reload button there brings the new version in (or go to the Timeline and back).

## Grouped tracks

![Comping a group of four vocal tracks: the comp on top, built from three takes, each take's part lit in its own colour](docs/screenshot-audio.png)

When the track is in a LUNA group that is switched on and has Edit ticked, its tracks comp only
together, never one alone: every change makes the same sections on each grouped audio track,
each from its own matching take, crossfaded at the same points, as one undo step. A drum kit's
mics, or a bass DI and amp, stay together. When the track is in a group without that (switched
off, or Edit not ticked), Swipe Comping asks once whether to comp the group together or just this
track; the "Comp the group" box in the header changes the answer.

As in Logic, grouped tracks comp together only when they have the same number of takes, and
take 1 goes with take 1, take 2 with take 2, and so on. Take 1 has the same colour on every
track, take 2 another. An empty New Version is not counted. In a group with Edit on whose takes
don't match, Swipe Comping shows what to do instead of the takes: delete the takes that weren't
recorded on every track, or turn off Edit for the group to comp one track at a time. (Recording
a new take can't fix it, since a new take can't stand in for a pass that already happened.) If you build the takes yourself
from imported files and one track is missing a pass, give it a stand-in at that pass's place in
the order: a playlist with a short silent clip on it (an empty one isn't counted). Then the
counts match and that track plays silence wherever the comp uses that pass. In a group without Edit
whose takes don't match, it comps only the track you're on. Clicking a take's name plays that
take on every grouped track, and renaming a take renames its match on each one.

Comping a group, the track you're on gets a header row of its own above its takes (click its
name to hide or show them), and the grouped tracks show below, as in Logic, each after a
dark band in its track colour: a header row with its own comp, drawn from its own recording.
Click a grouped track's name to show or hide its takes; you can swipe on those too, and the whole group follows. Double-click
it to make it the track you're working on.

Each track's header has a small S, lit when LUNA has that track soloed, so you can see
whether the group follows the Solo button at the top. If the group has Mix on in LUNA, it does,
and the small buttons only show it. If not, the top Solo solos just the track you're on, and
clicking a small S adds that track to the solo, or takes it out.

Group comping has been used in LUNA on a drum kit recorded together and on groups made from
copied tracks. Reports welcome.

## MIDI tracks

Instrument tracks comp the same way. Each take shows its notes instead of a waveform, and you
swipe across them just as with audio. Swipe Comping builds the comp with LUNA's own take
promoting, so each section is LUNA's copy of that stretch of the take, with every note where
it was played; notes at a section's edges behave as they do when you trim a MIDI clip in LUNA.
MIDI has no crossfades (LUNA fades audio clips only), so the Crossfade setting is hidden.

![Swipe Comping on a MIDI track: three takes, and a comp built from a part of each](docs/screenshot-midi.png)

## Things to know

- The comp is an ordinary LUNA playlist named "SwipeComp" on the track, made the first time
  you swipe. It plays without the Add On. Your takes are never edited.
- Comp clips are named after their takes, so LUNA's Timeline shows where every piece came from.
- A swipe changes only what it touches. Clip gain or a crossfade you edited in LUNA's Timeline
  stays until a swipe moves that piece or seam.
- If SwipeComp holds clips the page didn't put there (a recording, say), the page asks before
  replacing them.
- LUNA has no waveform for a take until it has been on the Timeline. The first time the page
  opens a track with such takes, a box in the middle of the page says it is drawing them and
  shows each one in LUNA for a moment; that takes a few seconds, happens once per take, and
  leaves one undo step, "Draw take waveforms", that changes nothing.
- Grouped MIDI tracks comp one track at a time for now; group comping is audio only.
- Warped and time-stretched takes work. A section from a warped take is copied into the comp
  by LUNA itself, with its warp markers where they were, and its waveform is drawn from the
  original recording through those markers, as LUNA plays it. The first time you comp a track
  with warped takes, a box explains what happens to warps; you can go ahead or not.
- If you warp a take again after comping from it, the comp keeps the warps it was copied with,
  and a yellow line tells you. Re-swipe a section to bring the new warps in there, update them
  all from the line, or leave them as they are. A swipe changes only the sections it touches.
- Warps you make on the comp itself last until a swipe covers them. The first time a swipe would
  replace them on a track, a box warns you, once; after that the page doesn't ask on that track.
  Where you can, comp first and warp the finished comp last.
- What the page remembers (the comp's sections, which playlist is SwipeComp) is saved inside
  the LUNA session.

## Feedback

Please use this repo's Issues page: what you did, what you expected, and what happened. Your
LUNA version and computer help.

## Building it yourself

Node 22 or newer.

```sh
npm install
npm test                  # runs against the SDK's simulated LUNA; no LUNA needed
```

Running it against LUNA, installing it from source, and packing it use UA's `ua-builder`, which
comes with UA's LUNA Builder SDK plugin for Claude Code
(`/plugin marketplace add uaudio-labs/luna-builder-sdk`, then install ua-luna-builder).
`tools/ua-builder.mjs` finds it there, or in a folder named by `LUNA_BUILDER_SDK`.

```sh
npm run serve             # http://localhost:8790/ with LUNA running
npm run install-addon     # link it into LUNA's Add Ons folder
npm run release           # dist/Swipe-Comping-<version>.lunaaddon, built from the last commit
```

| File | What it is |
|---|---|
| `index.html`, `main.js` | The page: drawing, swipes, connecting to LUNA. |
| `logic.js` | The comp rules and building the comp. No page code; tested. |
| `tests/` | Tests against the SDK's simulated LUNA. |
| `vendor/` | UA's LUNA Builder SDK bundle, under UA's Apache 2.0 license (`vendor/LICENSE`, `vendor/NOTICE`). |
| `tools/` | Finding UA's `ua-builder`, and building the release file. |

## License

Swipe Comping is under the MIT License (`LICENSE`). The SDK bundle in `vendor/` is Universal
Audio's, under the Apache License 2.0.

LUNA is a trademark of Universal Audio, Inc., and Logic Pro of Apple Inc. Swipe Comping is an
independent add-on, not made or endorsed by either.
