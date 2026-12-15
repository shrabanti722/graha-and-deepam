# Graha 🪐

A one-button orbit game. You circle a planet on your own. **Tap to let go** and
you fly dead straight. If you drift into the next world's pull, it catches you
and you orbit again. Climb from world to world, gather stars, and stay ahead of
the dark that rises behind you.

Plain TypeScript and Canvas 2D. No game engine, no backend needed.

## Play

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # 28 tests
npm run build      # static site in dist/ , deploy anywhere
```

Tap, click or press Space.

## How it plays

- **Orbit.** The ship circles a graha (Surya, Chandra, Mangala, Budha, Guru,
  Shukra, Shani, Rahu, Ketu).
- **Let go.** Tapping sends you along the straight line you were facing. A
  dotted line shows exactly where you will go, bouncing off the glass walls.
- **Catch.** Pass through a planet's dashed catch zone and you are pulled into
  orbit. The ring glows when your aim threads one.
- **Stars** add points. Some sit in rings around a planet, so grabbing them
  means staying longer, and the dark is climbing.
- **The dark** rises faster the longer you last. It is the only way to lose.
  The side walls reflect you, so a miss costs time, not the run.

Score is metres climbed plus 8 per star.

## Social: race a friend's ghost

"Challenge a friend" makes a link that carries your **entire run** (about 160
characters for a two-minute flight). Your friend opens the same course and races
your ghost. Because a run is just the seed plus the ticks you tapped on, the
game **replays it to work out the score itself**. The link has no score field to
edit, so it cannot be faked.

Every course also remembers your own best run and races that as a ghost on the
next attempt.

- **Today's Course:** the same stars and planets for everyone that day (seeded
  by the UTC date).
- **Free Flight:** a random course, shareable the same way.

## What makes it tick

- **Deterministic sim.** `core/sim.ts` advances in fixed 1/60 s steps; the only
  input is "tap on this tick". Same seed and taps, same game, on any device.
- **Tuned with a robot.** `core/bot.ts` has a perfect autopilot and a
  human-flawed one (late reactions, skipped windows). The difficulty curve was
  set against them, and the tests pin it: a perfect pilot is never caught, a
  sloppy one is caught within a few minutes, and a precise one lasts clearly
  longer than a sloppy one.
- **Catch rule fix worth knowing:** a planet cannot re-catch you until you have
  flown clear of its zone once, otherwise letting go of a planet just recaptured
  you 0.4 s later.
- Sound is synthesised live with Web Audio (temple bells on a pentatonic scale,
  a whoosh, a low swell for the dark). No audio files.
- Respects `prefers-reduced-motion`, has a mute button.

## Code map

```
src/core/     pure game logic, no DOM, unit-tested
  world.ts      seeded planets and stars, by index
  sim.ts        the fixed-step game and replay
  bot.ts        autopilots used for tuning, tests and the home screen
  codec.ts      runs <-> short URL text (with hardening against bad input)
src/ui/view.ts  the canvas renderer, camera, effects, ghost
src/screens/    home (an autopilot flies behind it), play
src/            audio, storage, share, courses, nav, main
```

## Honest notes

- Checked in a browser: the home demo, a real run, taps releasing the ship, the
  dark arriving, the end sheet, a ghost race from a link, a phone-sized layout.
- **Not checked:** how it actually *feels* under a human thumb (all difficulty is
  tuned against robots, so expect to nudge `darkSpeed` and the catch radius after
  a few real playtests), how the sound *sounds*, a real phone, or Safari.
- No online leaderboard yet; scores travel in challenge links. A daily board
  would need a Firebase config, and the replay check above is what would let a
  server trust the scores.
