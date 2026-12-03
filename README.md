# emberlap

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/rickyxtxt/emberlap/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/rickyxtxt/emberlap/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

**EMBERLAP** — an original 2D top-down grand-prix racer that plays offline in a desktop browser. A closed circuit winds through a desert canyon of mesas, cacti and red-and-white kerbs: a chequered start/finish line under its own gantry, a grandstand on the home straight, and three named rivals — SABLE, KIRO and PETRA — who brake for the corners and fight for the racing line. Drive with WASD or the arrow keys and the mouse for menus: a 3-2-1 countdown, three laps, live position, lap and speed readouts, a standings table and a minimap. The cars run a bicycle-model drive with speed-sensitive steering, a sliding tail when you push too hard, gravel that drags and rattles if you leave the asphalt, and soft car-to-car contact; lap timing is honest, with eight checkpoint gates per lap and progress that only counts near the centreline, so cutting the infield wins nothing. A full classification screen closes the race with positions, gaps and best laps. All art is drawn in code and all sound — the engine note, the skids, the countdown — is synthesized with WebAudio oscillators. `main.ts` hands the game in: it copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with the vendored make.fun library.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 to play. To build the hand-in dossier instead: `MAKEFUN_OUTPUT_DIR=out node main.ts`.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
