// The renderer: canyon first (sand, mesas, cacti), then the circuit — gravel apron, red-and-
// white kerbs, asphalt, the chequered start line under its gantry, the grandstand on the
// home straight — then the cars, the dust they kick up, and finally the HUD and screens.
// Everything is drawn from the world state each frame; nothing is pre-rendered or fetched.

import { CAR, DRIVERS, PALETTE, RACE, VIEW, FONT, FONT_UI } from './config.js';
import { formatTime, standings, PHASE_COUNTDOWN, PHASE_GRID, PHASE_RACE } from './world.js';
import { hash2 } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_RESULTS = 'results';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const buttons = { start: null, again: null };

  function camera(state) {
    const player = state.cars[0];
    const t = state.raceTime * 7 + state.cars[0].dist * 0.05;
    const shakeX = state.shake > 0 ? Math.sin(t * 39) * state.shake : 0;
    const shakeY = state.shake > 0 ? Math.cos(t * 47) * state.shake * 0.7 : 0;
    const gravelShake = player.offTrack && Math.abs(player.speed) > 60 && state.phase === PHASE_RACE
      ? Math.sin(state.raceTime * 61) * 2.2
      : 0;
    const x = Math.max(0, Math.min(state.track.world.width - VIEW.width, player.x - VIEW.width / 2 + shakeX));
    const y = Math.max(0, Math.min(state.track.world.height - VIEW.height, player.y - VIEW.height / 2 + shakeY + gravelShake));
    return { x, y };
  }

  function drawGround(state, cam) {
    const { mesas, cacti, rocks } = state.track.scenery;
    ctx.fillStyle = PALETTE.sand;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    // Sun-baked patches: a hashed grid so the sand is never one flat colour.
    const cell = 90;
    const x0 = Math.floor(cam.x / cell);
    const y0 = Math.floor(cam.y / cell);
    for (let gx = x0; gx <= x0 + VIEW.width / cell + 1; gx += 1) {
      for (let gy = y0; gy <= y0 + VIEW.height / cell + 1; gy += 1) {
        const h = hash2(gx, gy);
        if (h < 0.42) continue;
        ctx.fillStyle = h < 0.72 ? 'rgba(160, 118, 66, 0.10)' : 'rgba(255, 240, 200, 0.10)';
        ctx.fillRect(gx * cell - cam.x, gy * cell - cam.y, cell, cell);
      }
    }
    // Mesas: flat-topped canyon rock, a lit top over a shadowed skirt.
    for (const mesa of mesas) {
      if (mesa.x + mesa.r + 160 < cam.x || mesa.x - mesa.r - 160 > cam.x + VIEW.width) continue;
      if (mesa.y + mesa.r + 160 < cam.y || mesa.y - mesa.r - 160 > cam.y + VIEW.height) continue;
      ctx.beginPath();
      mesa.points.forEach((p, i) => {
        const px = p.x - cam.x + 14;
        const py = p.y - cam.y + 18;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();
      ctx.fillStyle = PALETTE.rockShadow;
      ctx.fill();
      ctx.beginPath();
      mesa.points.forEach((p, i) => {
        const px = p.x - cam.x;
        const py = p.y - cam.y;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();
      ctx.fillStyle = PALETTE.rock;
      ctx.fill();
      ctx.beginPath();
      mesa.points.forEach((p, i) => {
        const px = mesa.x + (p.x - mesa.x) * 0.72 - cam.x;
        const py = mesa.y + (p.y - mesa.y) * 0.72 - cam.y - 7;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();
      ctx.fillStyle = mesa.tone > 0.5 ? PALETTE.rockLight : PALETTE.rock;
      ctx.fill();
    }
    for (const rock of rocks) {
      if (rock.x < cam.x - 30 || rock.x > cam.x + VIEW.width + 30 || rock.y < cam.y - 30 || rock.y > cam.y + VIEW.height + 30) continue;
      ctx.fillStyle = rock.tone > 0.5 ? '#9a8a76' : '#87755f';
      ctx.beginPath();
      ctx.arc(rock.x - cam.x, rock.y - cam.y, rock.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.13)';
      ctx.beginPath();
      ctx.arc(rock.x - cam.x + rock.r * 0.3, rock.y - cam.y + rock.r * 0.35, rock.r * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const cactus of cacti) {
      if (cactus.x < cam.x - 40 || cactus.x > cam.x + VIEW.width + 40 || cactus.y < cam.y - 60 || cactus.y > cam.y + VIEW.height + 40) continue;
      drawCactus(cactus.x - cam.x, cactus.y - cam.y, cactus.h, cactus.lean);
    }
  }

  function drawCactus(x, y, h, lean) {
    ctx.fillStyle = 'rgba(90, 60, 30, 0.25)';
    ctx.beginPath();
    ctx.ellipse(x + 4, y + 3, 10, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PALETTE.cactus;
    ctx.lineCap = 'round';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + lean * 3, y - h * 0.55, x + lean * 5, y - h);
    ctx.stroke();
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x + lean * 2, y - h * 0.45);
    ctx.quadraticCurveTo(x - 9, y - h * 0.5, x - 9, y - h * 0.72);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + lean * 3, y - h * 0.6);
    ctx.quadraticCurveTo(x + 10, y - h * 0.66, x + 10, y - h * 0.88);
    ctx.stroke();
    ctx.strokeStyle = PALETTE.cactusDark;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x - 2, y - 2);
    ctx.quadraticCurveTo(x + lean * 3 - 2, y - h * 0.55, x + lean * 5 - 2, y - h + 2);
    ctx.stroke();
  }

  function trackPath(cam, width, style, dash) {
    const samples = state0.track.samples;
    ctx.beginPath();
    for (let i = 0; i <= samples.length; i += 1) {
      const s = samples[i % samples.length];
      const px = s.x - cam.x;
      const py = s.y - cam.y;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.setLineDash(dash ?? []);
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.setLineDash([]);
  }
  let state0 = null;

  function drawTrack(state, cam) {
    state0 = state;
    const track = state.track;
    const half = track.halfWidth;
    // Gravel apron, then the white edge, then the asphalt itself.
    trackPath(cam, (half + 36) * 2, PALETTE.gravel);
    trackPath(cam, (half + 13) * 2, PALETTE.shoulder);
    trackPath(cam, (half + 2) * 2, PALETTE.kerbWhite);
    trackPath(cam, half * 2, PALETTE.asphalt);
    trackPath(cam, half * 2 - 26, PALETTE.asphaltDark);
    // Kerbs: red and white stripes marching along both edges.
    const samples = track.samples;
    ctx.lineCap = 'butt';
    for (let i = 0; i < samples.length; i += 2) {
      const a = samples[i];
      const b = samples[(i + 2) % samples.length];
      const stripe = Math.floor(a.cum / 30) % 2 === 0 ? PALETTE.kerbRed : PALETTE.kerbWhite;
      ctx.strokeStyle = stripe;
      for (const sideSign of [1, -1]) {
        ctx.beginPath();
        ctx.moveTo(a.x + a.nx * sideSign * (half - 1) - cam.x, a.y + a.ny * sideSign * (half - 1) - cam.y);
        ctx.lineTo(b.x + b.nx * sideSign * (half - 1) - cam.x, b.y + b.ny * sideSign * (half - 1) - cam.y);
        ctx.lineWidth = 11;
        ctx.stroke();
      }
    }
    // Centre dashes.
    trackPath(cam, 3.5, PALETTE.lineWhite, [26, 34]);
    drawStartLine(state, cam);
    drawGantry(state, cam);
    drawStand(state, cam);
  }

  function drawStartLine(state, cam) {
    const track = state.track;
    const s = track.samples[track.startIndex];
    ctx.save();
    ctx.translate(s.x - cam.x, s.y - cam.y);
    ctx.rotate(Math.atan2(s.ty, s.tx));
    const cols = 9;
    const rows = 3;
    const cw = 13;
    const ch = (track.halfWidth * 2) / cols;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#15151a' : '#f4ecd9';
        ctx.fillRect(-(rows * cw) / 2 + r * cw, -track.halfWidth + c * ch, cw, ch + 0.5);
      }
    }
    ctx.restore();
  }

  function drawGantry(state, cam) {
    const track = state.track;
    // The gantry stands a few metres past the line, so the chequers stay clear of its beam.
    const s = track.samples[(track.startIndex + 2) % track.count];
    const half = track.halfWidth;
    ctx.save();
    ctx.translate(s.x - cam.x, s.y - cam.y);
    ctx.rotate(Math.atan2(s.ty, s.tx));
    // Posts either side of the road, then the banner beam across it (local x runs along
    // the track, local y across it).
    ctx.fillStyle = '#5d3a22';
    ctx.fillRect(-5, -half - 30, 10, 26);
    ctx.fillRect(-5, half + 4, 10, 26);
    ctx.fillStyle = '#8f2d1d';
    roundRect(ctx, -12, -half - 28, 24, (half + 28) * 2, 5);
    ctx.fill();
    ctx.fillStyle = 'rgba(253, 246, 227, 0.25)';
    ctx.fillRect(-12, -half - 28, 24, 5);
    ctx.fillRect(-12, half + 23, 24, 5);
    ctx.save();
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = '#fdf6e3';
    ctx.font = `bold 14px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('E M B E R L A P', 0, 1);
    ctx.restore();
    ctx.restore();
  }

  function drawStand(state, cam) {
    const stand = state.track.stand;
    if (!stand) return;
    ctx.save();
    ctx.translate(stand.x - cam.x, stand.y - cam.y);
    ctx.rotate(stand.angle);
    // Bleachers: five stepped rows of crowd over a concrete base, roof on posts.
    ctx.fillStyle = '#7c6a55';
    roundRect(ctx, -120, -34, 240, 74, 5);
    ctx.fill();
    for (let row = 0; row < 5; row += 1) {
      ctx.fillStyle = row % 2 ? '#8d7a61' : '#99876c';
      ctx.fillRect(-112 + row * 3, -26 + row * 12, 224 - row * 6, 10);
      for (let seat = 0; seat < 34; seat += 1) {
        const h = hash2(seat * 3 + row, row * 7 + 1);
        if (h < 0.25) continue;
        const colours = ['#e8e3d5', '#c9452c', '#3f6fb5', '#e0a81c', '#57a05a', '#e8e3d5'];
        ctx.fillStyle = colours[Math.floor(h * colours.length) % colours.length];
        ctx.beginPath();
        ctx.arc(-104 + seat * 6.4 + row * 3, -21 + row * 12, 2.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = '#5d3a22';
    ctx.fillRect(-124, -52, 248, 9);
    ctx.fillRect(-118, -43, 6, 12);
    ctx.fillRect(112, -43, 6, 12);
    ctx.fillStyle = '#fdf6e3';
    ctx.font = `bold 10px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.fillText('CANYON GRAND PRIX', 0, -45.5);
    ctx.restore();
  }

  function drawParticles(state, cam) {
    for (const p of state.particles) {
      const fade = 1 - p.age / p.life;
      ctx.fillStyle = p.gravel ? `rgba(196, 158, 102, ${0.5 * fade})` : `rgba(120, 118, 124, ${0.4 * fade})`;
      ctx.beginPath();
      ctx.arc(p.x - cam.x, p.y - cam.y, p.size * (1 + p.age * 1.6), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawCar(car, cam) {
    const driver = DRIVERS[car.driver];
    ctx.save();
    ctx.translate(car.x - cam.x, car.y - cam.y);
    // Shadow first, unrotated light from the south-west.
    ctx.fillStyle = 'rgba(80, 48, 20, 0.35)';
    ctx.beginPath();
    ctx.ellipse(4, 6, 25, 14, car.angle, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(car.angle);
    // Wheels; the fronts turn with the wheel.
    ctx.fillStyle = '#17171b';
    for (const [wx, wy, front] of [[13, -13, 1], [13, 13, 1], [-13, -13, 0], [-13, 13, 0]]) {
      ctx.save();
      ctx.translate(wx, wy);
      if (front) ctx.rotate(car.steerVis * 0.42);
      roundRect(ctx, -6, -3.4, 12, 6.8, 2.5);
      ctx.fill();
      ctx.restore();
    }
    // Body: a tapered nose over a wide tail, stripe down the middle, cabin and wing.
    ctx.fillStyle = driver.body;
    ctx.beginPath();
    ctx.moveTo(24, 0);
    ctx.lineTo(12, -9);
    ctx.lineTo(-8, -11.5);
    ctx.lineTo(-21, -10);
    ctx.lineTo(-23, 0);
    ctx.lineTo(-21, 10);
    ctx.lineTo(-8, 11.5);
    ctx.lineTo(12, 9);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = driver.dark;
    ctx.fillRect(-23, -10, 7, 20);
    ctx.fillStyle = driver.stripe;
    ctx.fillRect(-6, -3.2, 26, 6.4);
    ctx.fillStyle = '#20242c';
    roundRect(ctx, -6, -7.6, 13, 15.2, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(190, 225, 255, 0.75)';
    roundRect(ctx, 1.5, -6.4, 5, 12.8, 2.4);
    ctx.fill();
    ctx.fillStyle = driver.dark;
    ctx.fillRect(-25.5, -13, 4.5, 26);
    // Number roundel.
    ctx.fillStyle = '#fdf6e3';
    ctx.beginPath();
    ctx.arc(-12, 0, 6.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#20242c';
    ctx.font = `bold 8.5px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(driver.number), -12, 0.4);
    ctx.restore();
    if (car.driver === 0) {
      // A floating ember marker so the player can always find their car in a fight.
      const bob = Math.sin(performance.now() / 300) * 2.5;
      ctx.fillStyle = PALETTE.ember;
      ctx.beginPath();
      ctx.moveTo(car.x - cam.x, car.y - cam.y - 34 + bob);
      ctx.lineTo(car.x - cam.x - 7, car.y - cam.y - 44 + bob);
      ctx.lineTo(car.x - cam.x + 7, car.y - cam.y - 44 + bob);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawHud(state, screen) {
    const player = state.cars[0];
    const lap = Math.min(RACE.laps, player.completedLaps + 1);
    // Lap + position, top left.
    panel(ctx, 16, 16, 196, 86);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `bold 12px ${FONT_UI}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(`LAP ${lap} / ${RACE.laps}`, 30, 42);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 34px ${FONT_UI}`;
    ctx.fillText(`P${player.position}`, 30, 84);
    ctx.font = `bold 15px ${FONT_UI}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(`/ ${RACE.cars}`, 92, 84);
    if (state.phase === PHASE_GRID) {
      ctx.fillStyle = PALETTE.accent;
      ctx.font = `bold 13px ${FONT_UI}`;
      ctx.fillText('ON THE GRID', 118, 42);
    }
    if (player.finished) {
      ctx.fillStyle = PALETTE.good;
      ctx.font = `bold 13px ${FONT_UI}`;
      ctx.fillText('FINISHED', 128, 42);
    }
    // Times, top right.
    panel(ctx, VIEW.width - 252, 16, 236, 86);
    ctx.font = `bold 12px ${FONT_UI}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('TIME', VIEW.width - 232, 40);
    ctx.fillText('LAST', VIEW.width - 152, 40);
    ctx.fillText('BEST', VIEW.width - 76, 40);
    ctx.font = `bold 15px ${FONT_UI}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(formatTime(state.raceTime), VIEW.width - 232, 66);
    ctx.fillText(formatTime(player.lastLap), VIEW.width - 152, 66);
    ctx.fillStyle = PALETTE.accent;
    ctx.fillText(formatTime(player.bestLap), VIEW.width - 76, 66);
    ctx.font = `11px ${FONT_UI}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('EMBERLAP · CANYON GP', VIEW.width - 232, 90);
    // Speed, bottom right.
    const kmh = Math.round(Math.abs(player.speed) * 0.5);
    panel(ctx, VIEW.width - 208, VIEW.height - 118, 192, 102);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 52px ${FONT_UI}`;
    ctx.textAlign = 'right';
    ctx.fillText(String(kmh), VIEW.width - 62, VIEW.height - 52);
    ctx.font = `bold 13px ${FONT_UI}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.textAlign = 'left';
    ctx.fillText('km/h', VIEW.width - 56, VIEW.height - 52);
    const frac = Math.min(1, Math.abs(player.speed) / CAR.maxSpeed);
    ctx.fillStyle = 'rgba(253, 246, 227, 0.18)';
    ctx.fillRect(VIEW.width - 188, VIEW.height - 40, 152, 8);
    ctx.fillStyle = player.offTrack ? PALETTE.bad : PALETTE.ember;
    ctx.fillRect(VIEW.width - 188, VIEW.height - 40, 152 * frac, 8);
    ctx.font = `bold 12px ${FONT_UI}`;
    if (player.offTrack && state.phase === PHASE_RACE) {
      ctx.fillStyle = PALETTE.bad;
      ctx.fillText('GRAVEL!', VIEW.width - 188, VIEW.height - 96);
    } else if (player.speed < -4) {
      ctx.fillStyle = PALETTE.accent;
      ctx.fillText('REVERSE', VIEW.width - 188, VIEW.height - 96);
    }
    ctx.textAlign = 'left';
    // Standings, bottom left: gaps in metres behind the car ahead's line.
    panel(ctx, 16, VIEW.height - 142, 218, 126);
    ctx.font = `bold 12px ${FONT_UI}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('STANDINGS', 30, VIEW.height - 116);
    const order = [...state.cars].sort((a, b) => a.position - b.position);
    const leader = order[0];
    order.forEach((car, i) => {
      const y = VIEW.height - 92 + i * 23;
      ctx.font = car.driver === 0 ? `bold 14px ${FONT_UI}` : `13px ${FONT_UI}`;
      ctx.fillStyle = car.driver === 0 ? PALETTE.accent : PALETTE.text;
      const gap = car === leader
        ? (car.finished ? formatTime(car.finishTime) : '—')
        : (car.finished && leader.finished ? `+${(car.finishTime - leader.finishTime).toFixed(1)} s` : `+${Math.max(0, Math.round(leader.dist - car.dist))} m`);
      ctx.fillText(`P${car.position}  ${car.name}`, 30, y);
      ctx.textAlign = 'right';
      ctx.fillText(gap, 220, y);
      ctx.textAlign = 'left';
    });
    drawMinimap(state);
    // Centre announcements: the countdown, GO, and lap messages.
    if (state.phase === PHASE_COUNTDOWN) {
      const n = Math.max(1, Math.ceil(state.countdownT - 0.4));
      ctx.fillStyle = PALETTE.text;
      ctx.font = `bold 120px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(String(n), VIEW.width / 2, VIEW.height / 2 - 60);
      ctx.font = `bold 20px ${FONT_UI}`;
      ctx.fillStyle = PALETTE.accent;
      ctx.fillText('LIGHTS OUT SOON…', VIEW.width / 2, VIEW.height / 2 - 16);
      ctx.textAlign = 'left';
    } else if (state.phase === PHASE_RACE && state.raceTime < 0.8) {
      ctx.fillStyle = PALETTE.good;
      ctx.font = `bold 110px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('GO!', VIEW.width / 2, VIEW.height / 2 - 60);
      ctx.textAlign = 'left';
    } else if (state.messageT > 0 && state.message) {
      ctx.globalAlpha = Math.min(1, state.messageT / 0.5);
      ctx.fillStyle = PALETTE.accent;
      ctx.font = `bold 44px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(state.message, VIEW.width / 2, 150);
      ctx.globalAlpha = 1;
      ctx.textAlign = 'left';
    }
    if (screen === SCREEN_PAUSED) {
      ctx.fillStyle = 'rgba(10, 8, 6, 0.55)';
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      ctx.fillStyle = PALETTE.text;
      ctx.font = `bold 54px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2);
      ctx.font = `16px ${FONT_UI}`;
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText('P or Esc to race on · R to restart', VIEW.width / 2, VIEW.height / 2 + 36);
      ctx.textAlign = 'left';
    }
  }

  function drawMinimap(state) {
    const w = 208;
    const h = 160;
    const x = VIEW.width / 2 - w / 2;
    const y = 14;
    panel(ctx, x, y, w, h);
    const track = state.track;
    const sx = (w - 24) / track.world.width;
    const sy = (h - 24) / track.world.height;
    const s = Math.min(sx, sy);
    const ox = x + (w - track.world.width * s) / 2;
    const oy = y + (h - track.world.height * s) / 2;
    ctx.beginPath();
    const samples = track.samples;
    for (let i = 0; i <= samples.length; i += 4) {
      const p = samples[i % samples.length];
      const px = ox + p.x * s;
      const py = oy + p.y * s;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = 'rgba(253, 246, 227, 0.75)';
    ctx.lineWidth = 3;
    ctx.stroke();
    for (const car of state.cars) {
      ctx.fillStyle = DRIVERS[car.driver].body;
      ctx.beginPath();
      ctx.arc(ox + car.x * s, oy + car.y * s, car.driver === 0 ? 4 : 3, 0, Math.PI * 2);
      ctx.fill();
      if (car.driver === 0) {
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
    }
  }

  function drawTitle(state, best) {
    ctx.fillStyle = 'rgba(16, 10, 6, 0.62)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    panel(ctx, VIEW.width / 2 - 320, 168, 640, 430);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.ember;
    ctx.font = `bold 76px ${FONT}`;
    ctx.fillText('EMBERLAP', VIEW.width / 2, 268);
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `bold 19px ${FONT_UI}`;
    ctx.fillText('C A N Y O N   G R A N D   P R I X', VIEW.width / 2, 302);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `16px ${FONT_UI}`;
    ctx.fillText('Three laps of a desert circuit carved through the mesas.', VIEW.width / 2, 344);
    ctx.fillText('Out-drive SABLE, KIRO and PETRA — and stay off the gravel.', VIEW.width / 2, 368);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `14.5px ${FONT_UI}`;
    ctx.fillText('W A S D / arrows — drive      mouse — menus', VIEW.width / 2, 414);
    ctx.fillText('P / Esc — pause      R — restart the race', VIEW.width / 2, 440);
    if (best) {
      ctx.fillStyle = PALETTE.accent;
      ctx.font = `bold 15px ${FONT_UI}`;
      ctx.fillText(`Your best: P${best.pos} in ${formatTime(best.time)}`, VIEW.width / 2, 478);
    }
    const bx = VIEW.width / 2 - 110;
    const by = 506;
    buttons.start = { x: bx, y: by, w: 220, h: 52 };
    ctx.fillStyle = PALETTE.ember;
    roundRect(ctx, bx, by, 220, 52, 10);
    ctx.fill();
    ctx.fillStyle = '#fff7ea';
    ctx.font = `bold 20px ${FONT_UI}`;
    ctx.fillText('START ENGINE', VIEW.width / 2, by + 34);
    ctx.textAlign = 'left';
  }

  function drawResults(state) {
    const player = state.cars[0];
    ctx.fillStyle = 'rgba(16, 10, 6, 0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    panel(ctx, VIEW.width / 2 - 330, 150, 660, 470);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 44px ${FONT}`;
    ctx.fillText(player.position === 1 ? 'VICTORY AT EMBERLAP' : 'CHEQUERED FLAG', VIEW.width / 2, 216);
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `bold 21px ${FONT_UI}`;
    ctx.fillText(`You finished P${player.position} of ${RACE.cars} — ${formatTime(player.finishTime)} · best lap ${formatTime(player.bestLap)}`, VIEW.width / 2, 252);
    // The classification table.
    const rows = standings(state);
    ctx.font = `bold 12.5px ${FONT_UI}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.textAlign = 'left';
    ctx.fillText('POS', VIEW.width / 2 - 280, 300);
    ctx.fillText('DRIVER', VIEW.width / 2 - 218, 300);
    ctx.fillText('TIME / GAP', VIEW.width / 2 + 30, 300);
    ctx.fillText('BEST LAP', VIEW.width / 2 + 168, 300);
    rows.forEach((row, i) => {
      const y = 340 + i * 46;
      if (row.car.driver === 0) {
        ctx.fillStyle = 'rgba(255, 106, 38, 0.16)';
        roundRect(ctx, VIEW.width / 2 - 292, y - 27, 584, 38, 7);
        ctx.fill();
      }
      ctx.fillStyle = row.car.driver === 0 ? PALETTE.accent : PALETTE.text;
      ctx.font = row.car.driver === 0 ? `bold 19px ${FONT_UI}` : `18px ${FONT_UI}`;
      ctx.fillText(`P${row.car.position}`, VIEW.width / 2 - 280, y);
      ctx.fillStyle = DRIVERS[row.car.driver].body;
      ctx.fillRect(VIEW.width / 2 - 218, y - 15, 14, 14);
      ctx.fillStyle = row.car.driver === 0 ? PALETTE.accent : PALETTE.text;
      ctx.fillText(row.car.name, VIEW.width / 2 - 196, y);
      ctx.fillText(row.gap, VIEW.width / 2 + 30, y);
      ctx.fillText(formatTime(row.car.bestLap), VIEW.width / 2 + 168, y);
    });
    const bx = VIEW.width / 2 - 110;
    const by = 540;
    buttons.again = { x: bx, y: by, w: 220, h: 50 };
    ctx.fillStyle = PALETTE.ember;
    roundRect(ctx, bx, by, 220, 50, 10);
    ctx.fill();
    ctx.fillStyle = '#fff7ea';
    ctx.font = `bold 19px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.fillText('RACE AGAIN', VIEW.width / 2, by + 33);
    ctx.font = `13px ${FONT_UI}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('or press R', VIEW.width / 2, by + 72);
    ctx.textAlign = 'left';
  }

  function draw(state, screen, best) {
    buttons.start = null;
    buttons.again = null;
    const cam = camera(state);
    drawGround(state, cam);
    drawTrack(state, cam);
    drawParticles(state, cam);
    const sorted = [...state.cars].sort((a, b) => a.y - b.y);
    for (const car of sorted) drawCar(car, cam);
    if (screen !== SCREEN_TITLE) drawHud(state, screen);
    else {
      drawHud(state, SCREEN_PLAY);
      drawTitle(state, best);
    }
    if (screen === SCREEN_RESULTS) drawResults(state);
  }

  return { draw, buttons };
}
