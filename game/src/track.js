// The EMBERLAP circuit: a closed loop of control points through a desert canyon, smoothed
// into a Catmull-Rom spline and sampled densely. Every sample knows its position, tangent,
// normal and distance around the lap, which is all the physics, the AI, the lap timing and
// the renderer ever ask of the track. Scenery — mesas, cacti, rocks, the grandstand — is
// scattered from the same seeded stream, always clear of the asphalt.

import { TRACK, WORLD } from './config.js';
import { createRandom, hash2 } from './random.js';

/** Control points of the loop, in world units, in racing order. The start/finish straight
 *  runs along the bottom, past the grandstand. */
const CONTROL = [
  [430, 1470], [900, 1565], [1420, 1485], [1880, 1590],
  [2260, 1360], [2315, 950], [2060, 700], [2160, 415],
  [1660, 325], [1200, 470], [800, 350], [475, 520],
  [350, 900], [425, 1200],
];

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

export function createTrack(seed) {
  const n = CONTROL.length;
  const per = TRACK.samplesPerSegment;
  const raw = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = CONTROL[(i - 1 + n) % n];
    const p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n];
    const p3 = CONTROL[(i + 2) % n];
    for (let j = 0; j < per; j += 1) {
      const t = j / per;
      raw.push({ x: catmull(p0[0], p1[0], p2[0], p3[0], t), y: catmull(p0[1], p1[1], p2[1], p3[1], t) });
    }
  }
  const count = raw.length;
  const samples = new Array(count);
  let lapLength = 0;
  for (let i = 0; i < count; i += 1) {
    const prev = raw[(i - 1 + count) % count];
    const next = raw[(i + 1) % count];
    let tx = next.x - prev.x;
    let ty = next.y - prev.y;
    const len = Math.hypot(tx, ty) || 1;
    tx /= len;
    ty /= len;
    const ahead = raw[(i + 1) % count];
    lapLength += Math.hypot(ahead.x - raw[i].x, ahead.y - raw[i].y);
    samples[i] = { x: raw[i].x, y: raw[i].y, tx, ty, nx: -ty, ny: tx, cum: 0, curve: 0 };
  }
  // Cumulative distance around the lap, and curvature (heading change per unit travelled).
  let acc = 0;
  for (let i = 0; i < count; i += 1) {
    samples[i].cum = acc;
    const next = samples[(i + 1) % count];
    acc += Math.hypot(next.x - samples[i].x, next.y - samples[i].y);
  }
  lapLength = acc;
  for (let i = 0; i < count; i += 1) {
    const a = samples[(i - 2 + count) % count];
    const b = samples[(i + 2) % count];
    const angA = Math.atan2(a.ty, a.tx);
    const angB = Math.atan2(b.ty, b.tx);
    let d = angB - angA;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    const span = ((b.cum - a.cum) + lapLength) % lapLength || 1;
    samples[i].curve = Math.abs(d) / span;
  }

  // The start line sits on the bottom straight, on the sample nearest control point 1.
  let startIndex = 0;
  let bestD = Infinity;
  for (let i = 0; i < count; i += 1) {
    const d = Math.hypot(samples[i].x - CONTROL[1][0], samples[i].y - CONTROL[1][1]);
    if (d < bestD) { bestD = d; startIndex = i; }
  }

  const track = {
    samples,
    count,
    lapLength,
    halfWidth: TRACK.halfWidth,
    startIndex,
    startCum: samples[startIndex].cum,
    world: { width: WORLD.width, height: WORLD.height },
    scenery: scatterScenery(seed, samples),
    stand: null,
  };
  // The grandstand watches the start straight from outside the loop (the normal at the
  // start points away from the infield on this stretch — checked against the loop centre).
  const s = samples[startIndex];
  const cx = WORLD.width / 2;
  const cy = WORLD.height / 2;
  const outSign = Math.sign((s.x - cx) * s.nx + (s.y - cy) * s.ny) || 1;
  track.stand = {
    x: s.x + s.nx * outSign * (TRACK.halfWidth + 92),
    y: s.y + s.ny * outSign * (TRACK.halfWidth + 92),
    angle: Math.atan2(s.ty, s.tx),
    side: outSign,
    at: { x: s.x, y: s.y },
  };
  return track;
}

function scatterScenery(seed, samples) {
  const random = createRandom(seed ^ 0x5eed);
  const clear = (x, y, margin) => {
    for (let i = 0; i < samples.length; i += 6) {
      const dx = samples[i].x - x;
      const dy = samples[i].y - y;
      if (dx * dx + dy * dy < margin * margin) return false;
    }
    return true;
  };
  const mesas = [];
  for (let tries = 0; tries < 300 && mesas.length < 9; tries += 1) {
    const x = 120 + random() * (WORLD.width - 240);
    const y = 120 + random() * (WORLD.height - 240);
    if (!clear(x, y, 330)) continue;
    const r = 90 + random() * 130;
    const points = [];
    const verts = 7 + Math.floor(random() * 3);
    for (let v = 0; v < verts; v += 1) {
      const a = (v / verts) * Math.PI * 2;
      const rr = r * (0.78 + hash2(v, mesas.length) * 0.4);
      points.push({ x: x + Math.cos(a) * rr, y: y + Math.sin(a) * rr * 0.82 });
    }
    mesas.push({ x, y, r, points, tone: random() });
  }
  const cacti = [];
  for (let tries = 0; tries < 900 && cacti.length < 90; tries += 1) {
    const x = 50 + random() * (WORLD.width - 100);
    const y = 50 + random() * (WORLD.height - 100);
    if (!clear(x, y, TRACK.halfWidth + 46)) continue;
    cacti.push({ x, y, h: 20 + random() * 22, lean: random() * 2 - 1 });
  }
  const rocks = [];
  for (let tries = 0; tries < 700 && rocks.length < 130; tries += 1) {
    const x = 40 + random() * (WORLD.width - 80);
    const y = 40 + random() * (WORLD.height - 80);
    if (!clear(x, y, TRACK.halfWidth + 30)) continue;
    rocks.push({ x, y, r: 5 + random() * 13, tone: random() });
  }
  return { mesas, cacti, rocks };
}

/** The sample index a (possibly unwrapped) lap distance falls in, and the fraction through it. */
function locate(track, dist) {
  const L = track.lapLength;
  let d = dist % L;
  if (d < 0) d += L;
  const samples = track.samples;
  // Binary search over cumulative distances (the last sample wraps to lapLength).
  let lo = 0;
  let hi = track.count - 1;
  if (d < samples[0].cum) return { index: track.count - 1, frac: 0, d };
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (samples[mid].cum <= d) lo = mid;
    else hi = mid - 1;
  }
  const a = samples[lo];
  const b = samples[(lo + 1) % track.count];
  const segLen = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const frac = Math.min(1, Math.max(0, ((d - a.cum + L) % L) / segLen));
  return { index: lo, frac, d };
}

/** A point on the racing surface: `dist` around the lap (any real number, wraps), `lateral` off the centreline. */
export function pointAt(track, dist, lateral = 0) {
  const { index, frac } = locate(track, dist);
  const a = track.samples[index];
  const b = track.samples[(index + 1) % track.count];
  const x = a.x + (b.x - a.x) * frac;
  const y = a.y + (b.y - a.y) * frac;
  const tx = a.tx + (b.tx - a.tx) * frac;
  const ty = a.ty + (b.ty - a.ty) * frac;
  const len = Math.hypot(tx, ty) || 1;
  const ux = tx / len;
  const uy = ty / len;
  return { x: x + (-uy) * lateral, y: y + ux * lateral, angle: Math.atan2(uy, ux), index };
}

/**
 * The nearest centreline sample to a point, searched in a window around `hint` so a car can
 * never teleport its progress across the infield. Returns the sample index and the signed
 * lateral offset (positive to the left of travel).
 */
export function nearestOnTrack(track, x, y, hint, window = 72) {
  const samples = track.samples;
  const count = track.count;
  let best = hint;
  let bestSq = Infinity;
  for (let k = -window; k <= window; k += 1) {
    const i = (((hint + k) % count) + count) % count;
    const dx = samples[i].x - x;
    const dy = samples[i].y - y;
    const sq = dx * dx + dy * dy;
    if (sq < bestSq) { bestSq = sq; best = i; }
  }
  const s = samples[best];
  const lateral = (x - s.x) * s.nx + (y - s.y) * s.ny;
  return { index: best, lateral, distance: Math.sqrt(bestSq) };
}

/** Signed smallest difference between two headings. */
export function angleDelta(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}
