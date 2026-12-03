// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between title, countdown, race, pause and results.
//
// ?seed=N fixes the circuit. ?shot=grid|race|finish|results (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady.
import { BEST_KEY, STEP } from './config.js';
import {
  createWorld, formatTime, idleInput,
  EVENT_BEEP, EVENT_COLLIDE, EVENT_FINAL_LAP, EVENT_FINISH, EVENT_GO, EVENT_LAP,
  PHASE_COUNTDOWN, PHASE_FINISHED, PHASE_GRID, PHASE_RACE,
} from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_RESULTS, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';
import { engineSound, sfx, unlockAudio } from './sound.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);

function readBest() {
  try {
    const raw = window.localStorage.getItem(BEST_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (typeof parsed?.time !== 'number' || typeof parsed?.pos !== 'number') return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, JSON.stringify(value));
  } catch {
    // Storage can be off (private windows): the best finish then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, null);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let game = world;
  let accumulator = 0;
  let last = performance.now();
  let announcedFinish = false;

  function announce(message) {
    status.textContent = message;
  }

  function inRect(point, rect) {
    return point !== null && rect !== null
      && point.x >= rect.x && point.x <= rect.x + rect.w
      && point.y >= rect.y && point.y <= rect.y + rect.h;
  }

  function startRace() {
    game.beginCountdown();
    screen = SCREEN_PLAY;
    announcedFinish = false;
    announce('Countdown. Three laps. Lights out soon.');
  }

  function restartRace() {
    game.restart();
    screen = SCREEN_PLAY;
    announcedFinish = false;
    announce('Back on the grid. Countdown again.');
  }

  function playSounds(events) {
    if (events & EVENT_BEEP) sfx.beep();
    if (events & EVENT_GO) sfx.go();
    if (events & EVENT_LAP) sfx.lap();
    if (events & EVENT_FINAL_LAP) sfx.finalLap();
    if (events & EVENT_FINISH) sfx.finish();
    if (events & EVENT_COLLIDE) sfx.collide();
  }

  function stepOnce() {
    const state = game.state;
    const actions = input.takeActions();
    const click = input.takeClick();
    if (actions & ACTION_CONFIRM) unlockAudio();

    if (screen === SCREEN_TITLE) {
      // The grid idles behind the title panel; a confirm starts the countdown, but a
      // mouse confirm only counts on the button itself.
      if ((actions & ACTION_CONFIRM) && (click === null || inRect(click, renderer.buttons.start))) startRace();
      return;
    }
    if (screen === SCREEN_RESULTS) {
      if (actions & ACTION_RESTART) restartRace();
      else if ((actions & ACTION_CONFIRM) && inRect(click, renderer.buttons.again)) restartRace();
      return;
    }
    if (actions & ACTION_PAUSE) {
      screen = screen === SCREEN_PAUSED ? SCREEN_PLAY : SCREEN_PAUSED;
      announce(screen === SCREEN_PAUSED ? 'Paused.' : 'Racing.');
      return;
    }
    if (screen === SCREEN_PAUSED) return;
    if ((actions & ACTION_RESTART) && state.phase !== PHASE_GRID) {
      restartRace();
      return;
    }
    if (state.phase === PHASE_GRID) {
      startRace();
      return;
    }

    const drive = state.phase === PHASE_COUNTDOWN ? idleInput() : input.drive();
    const prevLaps = state.cars[0].completedLaps;
    const events = game.step(STEP, drive);
    playSounds(events);
    const player = state.cars[0];
    if (player.completedLaps > prevLaps && !player.finished) {
      game.state.message = player.completedLaps === 2 ? 'FINAL LAP' : `LAP ${player.completedLaps + 1}`;
      game.state.messageT = 2.2;
    }
    if (state.phase === PHASE_FINISHED && !announcedFinish) {
      announcedFinish = true;
      screen = SCREEN_RESULTS;
      const result = { time: player.finishTime, pos: player.position };
      if (best === null || result.pos < best.pos || (result.pos === best.pos && result.time < best.time)) {
        best = result;
        saveBest(best);
      }
      announce(`Chequered flag. You finished P${player.position} in ${formatTime(player.finishTime)}.`);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    while (accumulator >= STEP) {
      stepOnce();
      accumulator -= STEP;
      if (screen === SCREEN_PAUSED || screen === SCREEN_TITLE || screen === SCREEN_RESULTS) { accumulator = 0; break; }
    }
    const state = game.state;
    const player = state.cars[0];
    engineSound(
      Math.min(1, Math.abs(player.speed) / 452),
      player.sliding,
      player.offTrack,
      screen === SCREEN_PLAY && (state.phase === PHASE_RACE || state.phase === PHASE_COUNTDOWN),
    );
    renderer.draw(state, screen, best);
  }

  // Leaving the tab pauses a running race rather than letting it run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY && game.state.phase === PHASE_RACE) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Emberlap. Click Start Engine or press Enter to race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
