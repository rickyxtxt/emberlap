// The screenshot scenes behind ?shot=grid|race|finish|results. Each one is the real game,
// staged: the grid is the grid; the race scene is a real race driven forward by an autopilot
// until the player is fighting through a corner; the finish is staged a breath before the
// line on the last lap and then driven over it under the real rules; the results are a
// classification the real standings table prints. The same seed always stages the same
// frame, so the same screenshot always comes back.

import { CAR, RACE, STEP } from './config.js';
import { angleDelta, pointAt } from './track.js';
import { idleInput, PHASE_RACE } from './world.js';
import { SCREEN_PLAY, SCREEN_RESULTS } from './render.js';

/** A competent club racer at the player's wheel: centreline, braking for curvature. */
function pilot(state, car) {
  const track = state.track;
  const look = 62 + Math.abs(car.speed) * 0.55;
  const target = pointAt(track, track.startCum + car.dist + look, -8);
  const desired = Math.atan2(target.y - car.y, target.x - car.x);
  const steer = Math.max(-1, Math.min(1, angleDelta(desired, car.angle) * 2.4));
  let corner = 1;
  for (const ahead of [70, 140, 220]) {
    const p = pointAt(track, track.startCum + car.dist + ahead, 0);
    corner = Math.min(corner, Math.max(0.4, Math.min(1, 1.32 - track.samples[p.index].curve * 118)));
  }
  const targetSpeed = CAR.maxSpeed * 0.985 * corner;
  const throttle = car.speed < targetSpeed - 6 ? 1 : car.speed > targetSpeed + 34 ? -1 : 0;
  return { throttle, steer };
}

function stageGrid(world) {
  // The world is created on the grid: cars lined up under the gantry, HUD live.
  return { screen: SCREEN_PLAY };
}

function stageRace(world) {
  const state = world.state;
  world.beginCountdown();
  // Burn through the countdown, then race until the player is mid-corner with company.
  let guard = 0;
  while (state.phase !== PHASE_RACE && guard < 60 * 10) {
    world.step(STEP, idleInput());
    guard += 1;
  }
  guard = 0;
  while (guard < 60 * 40) {
    world.step(STEP, pilot(state, state.cars[0]));
    guard += 1;
    const player = state.cars[0];
    if (state.raceTime < 6) continue;
    const curve = state.track.samples[player.sampleIndex].curve;
    let company = false;
    for (const rival of state.cars.slice(1)) {
      if (Math.hypot(rival.x - player.x, rival.y - player.y) < 190) company = true;
    }
    if (curve > 0.0032 && company) break;
  }
  return { screen: SCREEN_PLAY };
}

function stageFinish(world) {
  const state = world.state;
  const staging = world.staging;
  const L = state.track.lapLength;
  staging.setPhase(PHASE_RACE);
  // SABLE is already home; the player leads KIRO over the line by a nose for P2.
  staging.setLap(1, RACE.laps, 0, 0, 0);
  state.cars[1].finished = true;
  state.cars[1].finishTime = 48.92;
  staging.setLap(0, RACE.laps - 1, L - 34, -6, 372);
  staging.setLap(2, RACE.laps - 1, L - 175, 14, 366);
  staging.setLap(3, RACE.laps - 1, L - 940, -12, 330);
  staging.setTimes(49.4, {
    0: { last: 16.412, best: 16.058, inLap: 15.9 },
    1: { last: 16.204, best: 15.981, inLap: 0 },
    2: { last: 16.377, best: 16.102, inLap: 15.7 },
    3: { last: 17.905, best: 17.44, inLap: 14.9 },
  });
  // Drive the last metres under the real rules: the flag falls as the line is crossed.
  for (let i = 0; i < 16; i += 1) world.step(STEP, { throttle: 1, steer: 0 });
  staging.setMessage('', 0);
  return { screen: SCREEN_PLAY };
}

function stageResults(world) {
  const state = world.state;
  const staging = world.staging;
  const L = state.track.lapLength;
  // The field cruises home behind the panel: spread them along the home straight.
  staging.placeCar(1, L * 3 + 320, -14, 240);
  staging.placeCar(0, L * 3 + 130, 12, 225);
  staging.placeCar(2, L * 3 - 60, -10, 235);
  staging.placeCar(3, L * 3 - 420, 8, 210);
  staging.setTimes(49.75, {
    0: { last: 16.171, best: 16.058 },
    1: { last: 16.204, best: 15.981 },
    2: { last: 16.377, best: 16.102 },
    3: { last: 17.905, best: 17.44 },
  });
  staging.finishRace({ 1: 48.92, 0: 49.75, 2: 50.61, 3: 55.3 });
  return { screen: SCREEN_RESULTS };
}

/** Set `world` to the named scene and return the screen to draw over it. */
export function stageShot(name, world) {
  if (name === 'race') return stageRace(world);
  if (name === 'finish') return stageFinish(world);
  if (name === 'results') return stageResults(world);
  if (name === 'grid') return stageGrid(world);
  return { screen: SCREEN_PLAY };
}
