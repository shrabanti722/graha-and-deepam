# Light the Deepam 🪔

A calm light puzzle. Turn the mirrors, guide the beam, and kindle every lamp.
Fewer moves earn more stars. There is a new puzzle every day, a 60-level
journey, and a link that lets you challenge a friend on the exact same board.

Plain TypeScript, the DOM and Canvas 2D. No game engine, no backend needed.

## Play

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # 41 tests
npm run build      # static site in dist/ , deploy anywhere
```

## How to play

1. **Tap** a mirror to turn it (or use the arrow keys and Space).
2. **Guide** the light from the glowing source so it passes through every lamp.
3. **Fewer moves** earn more stars. Every tap counts, including Undo and Reset.

| Piece | What it does |
| --- | --- |
| Silver mirror, with a ring | Turns when you tap it. Light bounces off it. |
| Bronze mirror | Fixed. Work around it. |
| Teal glass splitter | Turn it too. Light carries straight on **and** bends at once. |
| Lotus stone | A wall. It stops the light. |
| Clay lamp | Lights up when the beam passes through. The beam carries on after it. |

Stars: **3** for par (the true minimum number of turns), **2** for within two
moves of par or if you used a hint, **1** for finishing.

## What makes it tick

- **Puzzles are built backwards, so they are always solvable.** The generator
  lays out a beam that already lights every lamp, then adds decoy mirrors,
  walls and fixed mirrors, then scrambles the turnable ones. A brute-force
  solver then finds the real minimum number of turns, which becomes par and
  powers the hint button. Hints always point at a square on a shortest path.
- **Same puzzle for everyone.** A puzzle is named by a short id
  (`d:2026-12-15` or `l:7`) and made from a seeded generator, so it is
  identical on every device with no server.
- **Challenge links.** After a solve, "Share and challenge a friend" makes a
  link like `?p=d.2026-12-15&m=6&n=<name>`. The friend opens the same board and
  sees "Maya lit them all in 6 moves. Can you do better?" and, afterwards,
  whether they beat it. A damaged or tampered link never breaks the game: a bad
  puzzle id goes Home with a note, and a bad challenge is dropped so the
  puzzle still opens.
- **Sound** is synthesised live with Web Audio: temple bells tuned to a
  pentatonic scale, a wood tick for each mirror, and a rising run of bells on a
  win. No audio files.
- Respects `prefers-reduced-motion`, has a mute button, keyboard play and
  labelled controls.

## Code map

```
src/core/      pure game logic, no DOM, fully unit-tested
  grid.ts        the board, directions, mirror bounces
  trace.ts       follows the light (trace for drawing, countLit for the solver)
  solve.ts       minimum-turn solver (brute force over mirror states)
  generate.ts    seeded backwards puzzle generator and the level recipes
  session.ts     one attempt: moves, undo, reset, hints, stars
src/ui/        board.ts (canvas board and effects), stage.ts (night sky), dom.ts
src/screens/   home, journey, play
src/            audio, storage, share, puzzles, nav, main
```

## Honest notes

- Verified in a browser: the full play loop, hints, challenge links, bad links,
  the journey, a phone-sized layout. **Not verified:** how the sound actually
  *sounds* (it is only checked that nothing throws), real touch on a real phone,
  or Safari.
- There is no online leaderboard yet. Scores live on the device and travel in
  challenge links. A server-backed daily board would need a Firebase config.
