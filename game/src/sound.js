// Every sound is synthesized — no audio files, nothing fetched. A sawtooth engine note
// follows the player's speed, a filtered noise band hisses when the tyres slide or the car
// runs the gravel, and the countdown, laps and the flag get little oscillator jingles.
// Sound starts on the first user gesture (browsers refuse it before then) and every
// failure is swallowed: the game plays the same in silence.

let context = null;
let master = null;
let engine = null;
let engineGain = null;
let skid = null;
let skidGain = null;

export function unlockAudio() {
  if (context !== null) {
    if (context.state === 'suspended') context.resume().catch(() => {});
    return;
  }
  try {
    context = new (window.AudioContext || window.webkitAudioContext)();
    master = context.createGain();
    master.gain.value = 0.15;
    master.connect(context.destination);

    // The engine: a sawtooth through a lowpass, its pitch set every frame from the speed.
    engine = context.createOscillator();
    engine.type = 'sawtooth';
    engine.frequency.value = 55;
    const engineFilter = context.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 640;
    engineGain = context.createGain();
    engineGain.gain.value = 0;
    engine.connect(engineFilter).connect(engineGain).connect(master);
    engine.start();

    // The skid/gravel band: looped noise through a bandpass, silent until the tyres work.
    const length = context.sampleRate;
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    skid = context.createBufferSource();
    skid.buffer = buffer;
    skid.loop = true;
    const skidFilter = context.createBiquadFilter();
    skidFilter.type = 'bandpass';
    skidFilter.frequency.value = 900;
    skidFilter.Q.value = 0.8;
    skidGain = context.createGain();
    skidGain.gain.value = 0;
    skid.connect(skidFilter).connect(skidGain).connect(master);
    skid.start();
  } catch {
    context = null;
    engine = null;
    skid = null;
  }
}

/** Feed the continuous sounds: engine pitch from speed, skid hiss from slide and gravel. */
export function engineSound(speedRatio, sliding, offTrack, running) {
  if (context === null || engine === null || skidGain === null) return;
  try {
    const now = context.currentTime;
    const target = running ? 0.16 + speedRatio * 0.1 : 0;
    engineGain.gain.setTargetAtTime(target, now, 0.08);
    engine.frequency.setTargetAtTime(52 + speedRatio * 165, now, 0.05);
    const hiss = !running ? 0 : offTrack ? 0.34 : sliding ? 0.22 : 0;
    skidGain.gain.setTargetAtTime(hiss * Math.min(1, speedRatio * 2.4), now, 0.06);
  } catch {
    // Silence is fine.
  }
}

function tone(freqFrom, freqTo, seconds, type, volume, delay = 0) {
  if (context === null || master === null) return;
  try {
    const now = context.currentTime + delay;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqFrom, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqTo), now + seconds);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + seconds);
    osc.connect(gain).connect(master);
    osc.start(now);
    osc.stop(now + seconds + 0.02);
  } catch {
    // A sound that fails must never break a frame.
  }
}

function thock(seconds, volume) {
  if (context === null || master === null) return;
  try {
    const now = context.currentTime;
    const length = Math.max(1, Math.floor(context.sampleRate * seconds));
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 700;
    const gain = context.createGain();
    gain.gain.value = volume;
    source.connect(filter).connect(gain).connect(master);
    source.start(now);
  } catch {
    // Silence is fine.
  }
}

export const sfx = {
  beep() { tone(440, 440, 0.16, 'square', 0.2); },
  go() { tone(880, 880, 0.34, 'square', 0.22); },
  lap() { tone(660, 660, 0.1, 'sine', 0.22); tone(990, 990, 0.16, 'sine', 0.22, 0.1); },
  finalLap() { tone(587, 587, 0.1, 'sine', 0.22); tone(880, 880, 0.1, 'sine', 0.22, 0.1); tone(1174, 1174, 0.2, 'sine', 0.22, 0.2); },
  finish() { tone(523, 523, 0.12, 'triangle', 0.25); tone(659, 659, 0.12, 'triangle', 0.25, 0.12); tone(784, 784, 0.12, 'triangle', 0.25, 0.24); tone(1046, 1046, 0.3, 'triangle', 0.25, 0.36); },
  collide() { thock(0.14, 0.6); tone(140, 70, 0.14, 'sawtooth', 0.14); },
};
