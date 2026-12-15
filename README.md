# Graha & Light the Deepam

Two small, original, non-violent browser games of orbit and light. Plain TypeScript
and Canvas 2D, no game engine and no backend. Both are fully playable alone, and both
can send a friend a challenge link.

| Game | Play | Source |
| --- | --- | --- |
| **Graha**: a one-button orbit game. Circle a planet, tap to let go, get caught by the next world, and stay ahead of the rising dark. | https://graha-orbit-game.netlify.app/ | [`games/graha`](games/graha) |
| **Light the Deepam**: a calm light puzzle. Turn the mirrors so the beam kindles every lamp, in as few moves as you can. | https://light-the-deepam-game.netlify.app/ | [`games/light-the-deepam`](games/light-the-deepam) |

Both from one page: https://graha-and-deepam.netlify.app/ (source in [`hub`](hub)).

## Run a game

```bash
cd games/graha            # or games/light-the-deepam
npm install
npm run dev               # http://localhost:5173
npm test                  # Graha: 28 tests, Light the Deepam: 41 tests
npm run build             # static site in dist/, deploy anywhere
```

The hub is a single static page with no build step. Open `hub/index.html`.

## What is in each game

- **Graha** is a deterministic fixed-step simulation, so a run is the course seed plus the
  ticks you tapped on. A challenge link carries the whole run; the game replays it to work
  out the score, so a link has no number to fake. A new shared course every day.
- **Light the Deepam** builds each puzzle backwards from a solution that is guaranteed to
  exist, then a brute-force solver finds the true minimum number of moves. A new puzzle
  every day plus 60 levels.

Each game's own README has the how-to-play, a code map and honest notes on what has and
has not been tested.

## Not included

There is no online leaderboard. Scores travel in challenge links.
