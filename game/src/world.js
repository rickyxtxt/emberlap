// The race itself: four cars, one canyon circuit, three laps. Cars are little bicycle-model
// machines — forward pull, a lateral slide that grip eats away, gravel that drags — and the
// rivals steer for a point ahead on the centreline, braking for the corners the curvature
// promises. Lap timing is honest: progress only accrues inside a corridor around the
// centreline and a lap only counts when all eight checkpoint gates were passed in order,
// so cutting across the infield wins nothing.

import { CAR, DRIVERS, RACE, STEP, TRACK } from './config.js';
import { angleDelta, createTrack, nearestOnTrack, pointAt } from './track.js';
import { createRandom } from './random.js';

export const EVENT_BEEP = 1;
export const EVENT_GO = 2;
export const EVENT_LAP = 4;
export const EVENT_FINAL_LAP = 8;
export const EVENT_FINISH = 16;
export const EVENT_COLLIDE = 32;

export const PHASE_GRID = 'grid';
export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACE = 'race';
export const PHASE_FINISHED = 'finished';

/** The input a car is driven with when nobody is at its wheel. */
export function idleInput() {
  return { throttle: 0, steer: 0 };
}

function makeCar(driverIndex, track) {
  const driver = DRIVERS[driverIndex];
  return {
    driver: driverIndex,
    name: driver.name,
    number: driver.number,
    x: 0, y: 0, angle: 0, vx: 0, vy: 0,
    speed: 0,
    steerVis: 0,
    steerCur: 0,
    dist: 0,
    sampleIndex: track.startIndex,
    lastCum: track.startCum,
    completedLaps: 0,
    nextGate: 0,
    lapStart: 0,
    lastLap: 0,
    bestLap: 0,
    finished: false,
    finishTime: 0,
    position: driverIndex + 1,
    offTrack: false,
    sliding: false,
    aiPhase: driverIndex * 1.7,
  };
}

/** Put a car on the centreline bookkeeping: `dist` is its unwrapped distance past the start line. */
function placeOnLine(state, car, dist, lateral, speed) {
  const track = state.track;
  const p = pointAt(track, track.startCum + dist, lateral);
  car.x = p.x;
  car.y = p.y;
  car.angle = p.angle;
  car.vx = Math.cos(p.angle) * speed;
  car.vy = Math.sin(p.angle) * speed;
  car.speed = speed;
  car.dist = dist;
  car.sampleIndex = p.index;
  car.lastCum = track.samples[p.index].cum;
}

function gridWorld(state) {
  const track = state.track;
  // Grid order: SABLE on pole, KIRO beside him, the player third, PETRA fourth.
  const order = [1, 2, 0, 3];
  order.forEach((driverIndex, slot) => {
    const car = state.cars[driverIndex];
    const back = 54 + Math.floor(slot / 2) * 46;
    const lateral = slot % 2 === 0 ? -27 : 27;
    Object.assign(car, {
      vx: 0, vy: 0, speed: 0, steerVis: 0, steerCur: 0, completedLaps: 0, nextGate: 0,
      lapStart: 0, lastLap: 0, bestLap: 0, finished: false, finishTime: 0,
      position: slot + 1, offTrack: false, sliding: false,
    });
    placeOnLine(state, car, -back, lateral, 0);
  });
  state.phase = PHASE_GRID;
  state.countdownT = RACE.countdown;
  state.countBeep = 4;
  state.raceTime = 0;
  state.message = '';
  state.messageT = 0;
  state.particles.length = 0;
}

export function createWorld(seed) {
  const track = createTrack(seed);
  const state = {
    seed,
    track,
    cars: DRIVERS.map((_, i) => makeCar(i, track)),
    phase: PHASE_GRID,
    countdownT: RACE.countdown,
    countBeep: 4,
    raceTime: 0,
    message: '',
    messageT: 0,
    particles: [],
    particleRandom: createRandom(seed ^ 0xd057),
    shake: 0,
  };
  gridWorld(state);

  const world = {
    state,
    step(dt, playerInput) {
      return stepWorld(state, dt, playerInput ?? idleInput());
    },
    /** Send every car back to the grid and run the countdown again, same circuit. */
    restart() {
      gridWorld(state);
      state.phase = PHASE_COUNTDOWN;
      state.countdownT = RACE.countdown;
      state.countBeep = 4;
    },
    /** Leave the grid: start the 3-2-1. */
    beginCountdown() {
      if (state.phase === PHASE_GRID) {
        state.phase = PHASE_COUNTDOWN;
        state.countdownT = RACE.countdown;
        state.countBeep = 4;
      }
    },
    staging: {
      placeCar(i, dist, lateral, speed) { placeOnLine(state, state.cars[i], dist, lateral, speed); },
      /** Pretend a car is partway round a lap, its earlier gates honestly behind it. */
      setLap(i, completedLaps, inLapDist, lateral, speed) {
        const car = state.cars[i];
        car.completedLaps = completedLaps;
        const sectorLen = state.track.lapLength / RACE.checkpoints;
        car.nextGate = Math.min(RACE.checkpoints, Math.floor(inLapDist / sectorLen) + 1);
        placeOnLine(state, car, completedLaps * state.track.lapLength + inLapDist, lateral, speed);
      },
      setTimes(raceTime, laps) {
        state.raceTime = raceTime;
        for (const [i, t] of Object.entries(laps ?? {})) {
          const car = state.cars[Number(i)];
          car.lastLap = t.last ?? 0;
          car.bestLap = t.best ?? 0;
          car.lapStart = raceTime - (t.inLap ?? 0);
        }
      },
      setPhase(phase) { state.phase = phase; },
      /** Close the race out: finish times in seconds, indexed by driver; everyone else is a DNF of distance. */
      finishRace(finishTimes) {
        for (const [i, t] of Object.entries(finishTimes)) {
          const car = state.cars[Number(i)];
          car.finished = true;
          car.finishTime = t;
          car.completedLaps = RACE.laps;
        }
        state.phase = PHASE_FINISHED;
        rankCars(state);
      },
      setMessage(text, seconds) {
        state.message = text;
        state.messageT = seconds;
      },
    },
  };
  return world;
}

function aiControl(state, car) {
  const track = state.track;
  // The player's own entry has no AI profile; after the flag their car cruises on this one.
  const ai = DRIVERS[car.driver].ai ?? { skill: 0.9, offset: 0, nerve: 0.9 };
  const fwd = car.speed;
  const look = 62 + Math.abs(fwd) * 0.55;
  const wobble = Math.sin(car.dist * 0.0016 + car.aiPhase) * 11;
  const target = pointAt(track, track.startCum + car.dist + look, ai.offset + wobble);
  const desired = Math.atan2(target.y - car.y, target.x - car.x);
  const steer = Math.max(-1, Math.min(1, angleDelta(desired, car.angle) * 2.4));

  // The speed the corners ahead allow: read the curvature at three points up the road.
  let cornerFactor = 1;
  for (const ahead of [70, 140, 220]) {
    const p = pointAt(track, track.startCum + car.dist + ahead, 0);
    const curve = track.samples[p.index].curve;
    const factor = Math.max(0.4, Math.min(1, 1.32 - curve * 118));
    if (factor < cornerFactor) cornerFactor = factor;
  }
  const player = state.cars[0];
  const band = 1 + Math.max(-0.03, Math.min(0.025, (player.dist - car.dist) * 0.00004));
  const targetSpeed = Math.min(CAR.maxSpeed, CAR.maxSpeed * ai.skill * band * cornerFactor * ai.nerve);
  let throttle;
  if (fwd < targetSpeed - 6) throttle = 1;
  else if (fwd > targetSpeed + 34) throttle = -1;
  else throttle = 0;
  return { throttle, steer };
}

function driveCar(state, car, control, dt) {
  const track = state.track;
  const near = nearestOnTrack(track, car.x, car.y, car.sampleIndex);
  car.sampleIndex = near.index;
  car.offTrack = Math.abs(near.lateral) > TRACK.gravelBeyond;

  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  let fwd = car.vx * fx + car.vy * fy;
  let lat = car.vx * -fy + car.vy * fx;

  // The wheel itself turns at a finite rate — a tapped key nudges, a held key winds on —
  // and the lock tightens away as speed builds, so fast corners are arcs, not spins.
  const steerRate = 3.2 * dt;
  car.steerCur += Math.max(-steerRate, Math.min(steerRate, control.steer - car.steerCur));
  const speedRatio = Math.min(1, Math.abs(fwd) / CAR.maxSpeed);
  const steerAngle = car.steerCur * CAR.maxSteer / (1 + speedRatio * 2.8);
  car.steerVis = car.steerCur;
  if (Math.abs(fwd) > 0.5) {
    car.angle += (fwd / CAR.wheelbase) * Math.tan(steerAngle) * dt;
  }

  const hardSlide = Math.abs(car.steerCur) > 0.72 && Math.abs(fwd) > CAR.driftSpeed;
  const grip = car.offTrack ? CAR.gravelGrip : (hardSlide ? CAR.gripDrift : CAR.grip);
  car.sliding = Math.abs(lat) > 46 || hardSlide;

  if (control.throttle > 0) {
    // On gravel the engine mostly digs: a quarter of the pull, and the stones drag hard.
    fwd += CAR.accel * (car.offTrack ? 0.25 : 1) * control.throttle * dt;
  } else if (control.throttle < 0) {
    if (fwd > 8) fwd += CAR.brake * control.throttle * dt;
    else fwd = Math.max(-CAR.maxReverse, fwd + CAR.accel * 0.55 * control.throttle * dt);
  }
  fwd -= fwd * CAR.drag * dt;
  if (fwd > 0) fwd = Math.max(0, fwd - CAR.rollDrag * dt);
  else if (fwd < 0) fwd = Math.min(0, fwd + CAR.rollDrag * dt);
  if (car.offTrack && fwd > CAR.gravelMaxSpeed) {
    fwd -= (fwd - CAR.gravelMaxSpeed) * CAR.gravelDrag * dt;
  }
  if (fwd > CAR.maxSpeed) fwd -= (fwd - CAR.maxSpeed) * 2.4 * dt;
  lat *= Math.exp(-grip * dt);

  const nfx = Math.cos(car.angle);
  const nfy = Math.sin(car.angle);
  car.vx = nfx * fwd + -nfy * lat;
  car.vy = nfy * fwd + nfx * lat;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.x = Math.max(24, Math.min(track.world.width - 24, car.x));
  car.y = Math.max(24, Math.min(track.world.height - 24, car.y));
  car.speed = fwd;
}

function trackProgress(state, car, dt) {
  const track = state.track;
  const near = nearestOnTrack(track, car.x, car.y, car.sampleIndex);
  car.sampleIndex = near.index;
  const cum = track.samples[near.index].cum;
  let delta = cum - car.lastCum;
  const L = track.lapLength;
  if (delta > L / 2) delta -= L;
  else if (delta < -L / 2) delta += L;
  const prevDist = car.dist;
  if (Math.abs(near.lateral) <= TRACK.corridor) car.dist += delta;
  car.lastCum = cum;

  if (state.phase !== PHASE_RACE || car.finished) return 0;
  let events = 0;
  // Checkpoint gates, in order, from where the car sits in its current lap.
  const inLap = car.dist - car.completedLaps * L;
  if (inLap >= 0) {
    const sector = Math.min(RACE.checkpoints - 1, Math.floor(inLap / (L / RACE.checkpoints)));
    if (sector >= car.nextGate) car.nextGate = sector + 1;
  }
  // Lap boundaries crossed this step.
  for (let k = car.completedLaps + 1; k <= RACE.laps; k += 1) {
    if (prevDist < k * L && car.dist >= k * L) {
      if (car.nextGate >= RACE.checkpoints) {
        const lapTime = state.raceTime - car.lapStart;
        car.lastLap = lapTime;
        if (car.bestLap === 0 || lapTime < car.bestLap) car.bestLap = lapTime;
        car.completedLaps = k;
        car.lapStart = state.raceTime;
        car.nextGate = 0;
        if (car.completedLaps >= RACE.laps) {
          car.finished = true;
          car.finishTime = state.raceTime;
          if (car.driver === 0) events |= EVENT_FINISH;
        } else if (car.driver === 0) {
          events |= car.completedLaps === RACE.laps - 1 ? EVENT_FINAL_LAP : EVENT_LAP;
        }
      } else {
        // Crossed the line with gates outstanding (should not happen inside the corridor,
        // but the lap is not counted until they are): hold the lap open.
        car.dist = k * L - 1;
      }
    }
  }
  return events;
}

function collideCars(state) {
  let events = 0;
  const cars = state.cars;
  for (let i = 0; i < cars.length; i += 1) {
    for (let j = i + 1; j < cars.length; j += 1) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = CAR.radius * 2 - 4;
      if (d === 0 || d >= min) continue;
      const nx = dx / d;
      const ny = dy / d;
      const push = (min - d) / 2;
      a.x -= nx * push;
      a.y -= ny * push;
      b.x += nx * push;
      b.y += ny * push;
      const rvx = b.vx - a.vx;
      const rvy = b.vy - a.vy;
      const vn = rvx * nx + rvy * ny;
      if (vn < 0) {
        const impulse = -(1 + 0.25) * vn / 2;
        a.vx -= impulse * nx;
        a.vy -= impulse * ny;
        b.vx += impulse * nx;
        b.vy += impulse * ny;
        if ((a.driver === 0 || b.driver === 0) && vn < -60) {
          events |= EVENT_COLLIDE;
          state.shake = Math.min(7, -vn * 0.03);
        }
      }
    }
  }
  return events;
}

function rankCars(state) {
  const sorted = [...state.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.dist - a.dist;
  });
  sorted.forEach((car, i) => { car.position = i + 1; });
  return sorted;
}

function spawnDust(state, car, dt) {
  if (!(car.offTrack || car.sliding) || Math.abs(car.speed) < 55) return;
  if (state.particles.length > 260) return;
  const rnd = state.particleRandom;
  if (rnd() > dt * 34) return;
  const back = -CAR.radius * (0.7 + rnd() * 0.4);
  state.particles.push({
    x: car.x + Math.cos(car.angle) * back + (rnd() - 0.5) * 14,
    y: car.y + Math.sin(car.angle) * back + (rnd() - 0.5) * 14,
    vx: -car.vx * 0.12 + (rnd() - 0.5) * 26,
    vy: -car.vy * 0.12 + (rnd() - 0.5) * 26,
    life: 0.55 + rnd() * 0.3,
    age: 0,
    size: 5 + rnd() * 8,
    gravel: car.offTrack,
  });
}

function stepWorld(state, dt, playerInput) {
  let events = 0;
  if (state.messageT > 0) state.messageT -= dt;
  state.shake = Math.max(0, state.shake - dt * 16);

  // Particles always drift, whatever the phase: the results screen races on behind its panel.
  for (let i = state.particles.length - 1; i >= 0; i -= 1) {
    const p = state.particles[i];
    p.age += dt;
    if (p.age >= p.life) { state.particles.splice(i, 1); continue; }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }

  if (state.phase === PHASE_GRID) return events;

  if (state.phase === PHASE_COUNTDOWN) {
    state.countdownT -= dt;
    const whole = Math.ceil(state.countdownT);
    if (whole < state.countBeep && whole >= 1) {
      state.countBeep = whole;
      events |= EVENT_BEEP;
    }
    if (state.countdownT <= 0) {
      state.phase = PHASE_RACE;
      state.raceTime = 0;
      for (const car of state.cars) car.lapStart = 0;
      events |= EVENT_GO;
    }
    return events;
  }

  // Race and finished: the field drives on (after the flag, the player cruises under AI
  // control so the results backdrop stays alive).
  if (state.phase === PHASE_RACE) state.raceTime += dt;
  for (const car of state.cars) {
    const control = state.phase === PHASE_RACE && car.driver === 0 && !car.finished
      ? playerInput
      : aiControl(state, car);
    driveCar(state, car, control, dt);
  }
  events |= collideCars(state);
  for (const car of state.cars) {
    events |= trackProgress(state, car, dt);
    spawnDust(state, car, dt);
  }
  rankCars(state);
  if (state.phase === PHASE_RACE && state.cars[0].finished) {
    state.phase = PHASE_FINISHED;
    state.message = '';
    state.messageT = 0;
  }
  return events;
}

/** Race time as m:ss.mmm — the only format the HUD and results ever print. */
export function formatTime(seconds) {
  if (!seconds || seconds <= 0) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(3)}`;
}

/** The standings as the results screen prints them: finishers by time, the rest by distance, with gaps. */
export function standings(state) {
  const sorted = rankCars(state);
  const winner = sorted[0];
  return sorted.map((car) => {
    let gap;
    if (car.finished && winner.finished) {
      gap = car === winner ? formatTime(car.finishTime) : `+${(car.finishTime - winner.finishTime).toFixed(3)} s`;
    } else if (car.finished) {
      gap = formatTime(car.finishTime);
    } else {
      const remaining = Math.max(0, RACE.laps * state.track.lapLength - car.dist);
      const avg = state.raceTime > 4 && car.dist > 0 ? car.dist / state.raceTime : CAR.maxSpeed * 0.6;
      gap = `+${(remaining / Math.max(60, avg)).toFixed(1)} s (est)`;
    }
    return { car, gap };
  });
}

export { STEP };
