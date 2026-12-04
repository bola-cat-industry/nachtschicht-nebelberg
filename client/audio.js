export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.ambienceGain = null;
    this.listenerPos = { x: 0, y: 0, z: 0 };
    this.listenerYaw = 0;
    this.muted = false;
    this.volume = 0.72;
    this.bmovieVoiceEnabled = true;
    this.lastHeartbeatAt = 0;
    this.pinkTimer = null;
    this.pinkDrone = null;
  }

  startPinkNightmareMusic(durationSec = 36) {
    if (!this.ctx || !this.master || this.pinkTimer) return;
    // Deep dissonant sub-bass drone underneath the creepy doll music box
    const drone = this.ctx.createOscillator();
    const droneGain = this.ctx.createGain();
    drone.type = 'sawtooth';
    drone.frequency.value = 55;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 140;
    droneGain.gain.value = 0.08;
    drone.connect(lp);
    lp.connect(droneGain);
    droneGain.connect(this.master);
    drone.start();
    this.pinkDrone = { drone, droneGain };

    // Creepy minor-key, slow, detuned toy-box melody (Barbie-style horror parody)
    // Eerie minor/diminished intervals mimicking the bouncy pop hook turned sinister
    const notes = [
      392.0, 311.13, 392.0, 523.25, 415.3, 0,
      349.23, 277.18, 349.23, 466.16, 392.0, 0,
      311.13, 261.63, 311.13, 392.0, 293.66, 0,
      349.23, 311.13, 293.66, 261.63, 246.94, 0,
    ];
    let step = 0;
    const startAt = performance.now();

    this.speakBMovie('Ich bin eine Plastikpuppe… in einer Plastikwelt… Komm spiel mit mir… für immer!', 1.55, 0.72);

    this.pinkTimer = setInterval(() => {
      if (!this.ctx || !this.master) return;
      const elapsed = (performance.now() - startAt) / 1000;
      if (elapsed > durationSec) {
        this.stopPinkNightmareMusic();
        return;
      }
      const f = notes[step % notes.length];
      step++;
      if (f > 0) {
        // Slowly drift out of tune as nightmare deepens!
        const detuneRatio = 1 - Math.sin(elapsed * 1.4) * 0.025 - (elapsed / durationSec) * 0.04;
        this.playTone(f * detuneRatio, 0.34, 'triangle', 0.14, this.master, f * detuneRatio * 0.96);
        this.playTone(f * detuneRatio * 2.01, 0.22, 'sine', 0.05, this.master);
      }
      if (step === 24) {
        this.speakBMovie('Plastik ist fantastisch… hihihi… lauf nicht weg!', 1.6, 0.7);
      }
    }, 340);
  }

  stopPinkNightmareMusic() {
    if (this.pinkTimer) {
      clearInterval(this.pinkTimer);
      this.pinkTimer = null;
    }
    if (this.pinkDrone) {
      try {
        this.pinkDrone.drone.stop();
        this.pinkDrone.drone.disconnect();
      } catch {}
      this.pinkDrone = null;
    }
  }

  playHeartbeat(intensity = 0.5) {
    if (!this.ctx || !this.master) return;
    const now = performance.now();
    const minInterval = Math.max(380, 1100 - intensity * 650);
    if (now - this.lastHeartbeatAt < minInterval) return;
    this.lastHeartbeatAt = now;
    const vol = 0.14 + intensity * 0.2;
    this.playTone(58, 0.09, 'sine', vol, this.master, 34);
    setTimeout(() => this.playTone(52, 0.08, 'sine', vol * 0.78, this.master, 30), 130);
  }

  speakBMovie(text, pitch = 1.0, rate = 1.05) {
    if (!this.bmovieVoiceEnabled || typeof window === 'undefined' || !window.speechSynthesis) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'de-DE';
      u.pitch = Math.max(0.4, Math.min(1.8, pitch));
      u.rate = Math.max(0.6, Math.min(1.6, rate));
      u.volume = Math.max(0, Math.min(1, 0.65 * (this.volume / 0.72)));
      const voices = window.speechSynthesis.getVoices?.() || [];
      const deVoice = voices.find((v) => v.lang && v.lang.toLowerCase().startsWith('de'));
      if (deVoice) u.voice = deVoice;
      window.speechSynthesis.speak(u);
    } catch {
      // Ignore speechSynthesis errors on unsupported browsers
    }
  }

  init(sharedCtx = null) {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return this.ctx;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    this.ctx = sharedCtx || new AudioCtx();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.volume;
    this.master.connect(this.ctx.destination);
    this.startDroneAmbience();
    return this.ctx;
  }

  setVolume(val) {
    this.volume = Math.max(0, Math.min(1.5, val));
    if (this.master) this.master.gain.value = this.volume;
  }

  updateListener(pos, yaw) {
    this.listenerPos = pos;
    this.listenerYaw = yaw;
    if (!this.ctx || !this.ctx.listener) return;
    const l = this.ctx.listener;
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    if (l.positionX) {
      l.positionX.value = pos.x;
      l.positionY.value = pos.y + 1.5;
      l.positionZ.value = pos.z;
      l.forwardX.value = fx;
      l.forwardY.value = 0;
      l.forwardZ.value = fz;
      l.upX.value = 0;
      l.upY.value = 1;
      l.upZ.value = 0;
    }
  }

  startDroneAmbience() {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.value = 46;
    filter.type = 'lowpass';
    filter.frequency.value = 115;
    gain.gain.value = 0.045;
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    osc.start();
    this.ambienceGain = gain;
  }

  makeSpatialOutput(x, y, z, maxDist = 22) {
    if (!this.ctx || !this.master) return null;
    const panner = this.ctx.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'linear';
    panner.refDistance = 1.5;
    panner.maxDistance = maxDist;
    panner.rolloffFactor = 1;
    panner.positionX.value = x;
    panner.positionY.value = y + 1.0;
    panner.positionZ.value = z;
    panner.connect(this.master);
    return panner;
  }

  playTone(freq, dur, type = 'sine', vol = 0.2, dest = null, slideTo = null) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(g);
    g.connect(dest || this.master);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  playNoise(dur, filterFreq = 800, vol = 0.15, dest = null) {
    if (!this.ctx) return;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.value = filterFreq;
    const g = this.ctx.createGain();
    const now = this.ctx.currentTime;
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(dest || this.master);
    src.start(now);
  }

  playFootstep(surface = 'carpet', sprinting = false) {
    if (!this.ctx) return;
    const vol = sprinting ? 0.14 : 0.065;
    const freqMap = {
      carpet: 220,
      wood: 340,
      tile: 680,
      metal: 920,
      water: 1100,
    };
    this.playNoise(surface === 'water' ? 0.14 : 0.07, freqMap[surface] || 300, vol);
  }

  playWorldSound(sound, x, y, z, radius = 18, extra = {}) {
    if (!this.ctx) return;
    const dist = Math.hypot(x - this.listenerPos.x, y - this.listenerPos.y, z - this.listenerPos.z);
    if (sound !== 'quest_done' && dist > radius * 1.4) return;

    const out = sound === 'quest_done' ? this.master : this.makeSpatialOutput(x, y, z, radius);
    if (!out) return;

    switch (sound) {
      case 'door_creak':
        this.playTone(190, 0.42, 'sawtooth', 0.12, out, 125);
        break;
      case 'door_slam':
        this.playNoise(0.22, 180, 0.42, out);
        this.playTone(85, 0.18, 'triangle', 0.35, out, 40);
        break;
      case 'locked':
        this.playTone(130, 0.08, 'square', 0.18, out);
        setTimeout(() => this.playTone(110, 0.08, 'square', 0.18, out), 90);
        break;
      case 'service_bell':
        this.playTone(1760, 0.75, 'sine', 0.3, out);
        this.playTone(3520, 0.45, 'sine', 0.14, out);
        break;
      case 'clown_horn':
        this.playTone(460, 0.18, 'sawtooth', 0.45, out, 390);
        setTimeout(() => this.playTone(540, 0.25, 'sawtooth', 0.45, out, 420), 190);
        break;
      case 'squeak':
        this.playTone(1250, 0.11, 'triangle', 0.28, out, 1850);
        break;
      case 'camera_flash':
        this.playNoise(0.09, 2400, 0.25, out);
        this.playTone(2200, 0.16, 'sine', 0.12, out, 900);
        break;
      case 'jumpscare':
        this.playTone(145, 0.55, 'sawtooth', 0.45, out, 62);
        this.playTone(620, 0.4, 'square', 0.35, out, 280);
        this.playNoise(0.45, 1400, 0.4, out);
        break;
      case 'whisper_mimic':
        this.playNoise(0.9, 1200, 0.22, out);
        this.playTone(290, 0.85, 'sine', 0.14, out, 210);
        break;
      case 'revive':
        this.playTone(440, 0.25, 'sine', 0.25, out, 880);
        setTimeout(() => this.playTone(880, 0.35, 'sine', 0.25, out, 1320), 180);
        break;
      case 'quest_done':
        this.playTone(523, 0.18, 'triangle', 0.22);
        setTimeout(() => this.playTone(659, 0.18, 'triangle', 0.22), 140);
        setTimeout(() => this.playTone(784, 0.32, 'triangle', 0.25), 280);
        break;
      case 'piano_note': {
        const map = { C: 261.6, D: 293.7, E: 329.6, F: 349.2, G: 392.0 };
        this.playTone(map[extra.note] || 261.6, 0.6, 'triangle', 0.32, out);
        break;
      }
      case 'gramophone': {
        const map = { C: 261.6, D: 293.7, E: 329.6, F: 349.2, G: 392.0 };
        (extra.melody || []).forEach((n, idx) => {
          setTimeout(() => this.playTone(map[n] || 300, 0.4, 'sawtooth', 0.18, out), idx * 450);
        });
        break;
      }
      case 'spark':
      case 'power_down':
        this.playNoise(0.35, 1800, 0.32, out);
        this.playTone(120, 0.45, 'sawtooth', 0.2, out, 45);
        break;
      case 'steam':
        this.playNoise(0.5, 2100, 0.25, out);
        break;
      case 'beep':
        this.playTone(980, 0.11, 'square', 0.18, out);
        break;
      case 'pickup':
        this.playTone(540, 0.09, 'sine', 0.16, out, 780);
        break;
      case 'vending':
        this.playTone(320, 0.12, 'square', 0.18, out, 520);
        break;
      case 'pistol_shot':
        this.playNoise(0.12, 1600, 0.42, out);
        this.playTone(210, 0.1, 'sawtooth', 0.28, out, 65);
        break;
      case 'shotgun_shot':
        this.playNoise(0.26, 950, 0.55, out);
        this.playTone(130, 0.2, 'sawtooth', 0.42, out, 42);
        break;
      case 'flare_shot':
        this.playTone(540, 0.25, 'triangle', 0.25, out, 180);
        this.playNoise(0.2, 2200, 0.22, out);
        break;
      case 'taser_zap':
        this.playTone(1100, 0.16, 'square', 0.22, out, 850);
        this.playNoise(0.14, 3400, 0.18, out);
        break;
      case 'axe_swing':
        this.playNoise(0.14, 520, 0.22, out);
        break;
      case 'reload_click':
        this.playTone(760, 0.05, 'square', 0.16, out);
        setTimeout(() => this.playTone(1040, 0.06, 'square', 0.18, out), 110);
        break;
      case 'empty_click':
        this.playTone(420, 0.04, 'square', 0.14, out);
        break;
      case 'crate_smash':
        this.playNoise(0.24, 360, 0.38, out);
        this.playTone(110, 0.16, 'triangle', 0.25, out, 50);
        break;
      case 'explosion':
        this.playNoise(0.65, 220, 0.65, out);
        this.playTone(80, 0.55, 'sawtooth', 0.5, out, 28);
        break;
      case 'alarm_siren':
        this.playTone(640, 0.35, 'sawtooth', 0.28, out, 980);
        setTimeout(() => this.playTone(980, 0.35, 'sawtooth', 0.28, out, 640), 360);
        break;
      case 'music_box':
        [659, 622, 659, 622, 659, 494, 587, 523, 440].forEach((f, idx) => {
          setTimeout(() => this.playTone(f, 0.28, 'sine', 0.2, out), idx * 210);
        });
        break;
      case 'oil_slip':
        this.playTone(320, 0.16, 'sine', 0.22, out, 980);
        setTimeout(() => this.playNoise(0.12, 300, 0.25, out), 160);
        break;
      case 'locker_creak':
        this.playTone(260, 0.22, 'sawtooth', 0.15, out, 180);
        break;
      case 'chapter_gong':
        this.playTone(72, 1.4, 'sawtooth', 0.35);
        this.playTone(108, 1.1, 'triangle', 0.28);
        break;
      case 'hit_crit':
        this.playTone(1320, 0.08, 'triangle', 0.22);
        setTimeout(() => this.playTone(1760, 0.1, 'triangle', 0.2), 60);
        break;
      case 'rescue_fanfare':
        [523, 659, 784, 1046].forEach((f, idx) => {
          setTimeout(() => this.playTone(f, 0.2, 'triangle', 0.22), idx * 90);
        });
        break;
      case 'spell_good':
        [440, 554, 659, 880, 1108].forEach((f, idx) => {
          setTimeout(() => this.playTone(f, 0.22, 'sine', 0.2, out), idx * 70);
        });
        break;
      case 'fire_roar':
        this.playNoise(1.4, 280, 0.55, out);
        this.playTone(68, 1.2, 'sawtooth', 0.35, out, 42);
        break;
      case 'brick_break':
        this.playNoise(0.45, 220, 0.5, out);
        this.playTone(95, 0.28, 'triangle', 0.38, out, 35);
        break;
      case 'baby_cry':
        this.playTone(620, 0.35, 'sawtooth', 0.28, out, 880);
        setTimeout(() => this.playTone(740, 0.42, 'sawtooth', 0.26, out, 510), 220);
        setTimeout(() => this.playTone(680, 0.38, 'triangle', 0.22, out, 940), 500);
        break;
      case 'dilemma_gong':
        this.playTone(98, 1.1, 'sawtooth', 0.32);
        this.playTone(147, 0.9, 'triangle', 0.24);
        break;
      case 'teleport':
        this.playTone(220, 0.5, 'sine', 0.3, out, 1800);
        this.playTone(1800, 0.5, 'triangle', 0.12, out, 300);
        break;
      case 'dog_bark':
        [0, 180].forEach((d) => setTimeout(() => { this.playTone(320, 0.12, 'sawtooth', 0.35, out, 180); this.playNoise(0.1, 900, 0.25, out); }, d));
        break;
      case 'dog_growl':
        this.playTone(85, 0.9, 'sawtooth', 0.25, out, 70);
        this.playNoise(0.9, 160, 0.15, out);
        break;
      case 'dog_whine':
        this.playTone(900, 0.6, 'sine', 0.18, out, 620);
        break;
      case 'dog_happy':
        [0, 120, 240].forEach((d) => setTimeout(() => this.playTone(520, 0.08, 'triangle', 0.22, out, 700), d));
        break;
      case 'clone_say':
        // No recording of that person: the browser's own voice says the line.
        if (extra.text) this.speakBMovie(extra.text, 1.1, 1.0);
        break;
      case 'bear_trap':
        this.playNoise(0.08, 3200, 0.6, out);
        this.playTone(900, 0.12, 'square', 0.4, out, 300);
        setTimeout(() => this.playTone(1400, 0.25, 'triangle', 0.15, out, 1300), 60);
        break;
      case 'trapdoor':
        this.playTone(240, 0.3, 'sawtooth', 0.25, out, 120);
        setTimeout(() => this.playNoise(0.3, 220, 0.45, out), 280);
        break;
      case 'throw':
        this.playNoise(0.28, 900, 0.22, out);
        this.playTone(300, 0.25, 'triangle', 0.1, out, 120);
        break;
      case 'crash':
        this.playNoise(0.3, 420, 0.3, out);
        this.playTone(140, 0.2, 'square', 0.12, out, 60);
        break;
      case 'fart': {
        // Trash horror needs this. A wobbly low buzz with a little noise.
        const p = extra.pitch || 1;
        this.playTone(95 * p, 0.55, 'sawtooth', 0.32, out, 55 * p);
        this.playTone(130 * p, 0.35, 'square', 0.12, out, 70 * p);
        this.playNoise(0.45, 180 * p, 0.2, out);
        break;
      }
      case 'jester_pop':
        // POP, then a rising slide whistle and a cackle.
        this.playNoise(0.12, 2600, 0.6, out);
        this.playTone(220, 0.08, 'square', 0.5, out, 90);
        setTimeout(() => this.playTone(500, 0.7, 'sine', 0.4, out, 2400), 90);
        [520, 610, 480, 700, 430].forEach((f, i) => setTimeout(() => this.playTone(f, 0.12, 'square', 0.2, out, f * 0.7), 800 + i * 110));
        break;
      case 'jester_close':
        this.playTone(2200, 0.6, 'sine', 0.3, out, 300);
        setTimeout(() => this.playNoise(0.15, 300, 0.35, out), 600);
        break;
      default:
        this.playTone(400, 0.15, 'sine', 0.15, out);
    }
  }

  // ---------------------------------------------------------------- music box
  // "Pop Goes the Weasel" (traditional, public domain) as a music box. Each
  // Springteufel calls this every frame; the tempo comes from the server and
  // rises until the box pops open.
  tickMusicBox(id, tempo, x, y, z) {
    if (!this.ctx) return;
    if (!this.musicBoxes) this.musicBoxes = new Map();
    let mb = this.musicBoxes.get(id);
    const now = this.ctx.currentTime;
    if (!mb) {
      mb = { index: 0, nextTime: now + 0.05 };
      this.musicBoxes.set(id, mb);
    }
    mb.seen = now;
    const dist = Math.hypot(x - this.listenerPos.x, y - this.listenerPos.y, z - this.listenerPos.z);
    const eighth = 0.27 / Math.max(0.3, tempo);
    while (mb.nextTime < now + 0.15) {
      const [freq, len] = WEASEL[mb.index];
      if (freq > 0 && dist < 40) this.musicBoxNote(freq, mb.nextTime, Math.min(0.9, eighth * len * 1.6), x, y, z);
      mb.nextTime += eighth * len;
      mb.index = (mb.index + 1) % WEASEL.length;
    }
  }

  // Forget boxes that were not ticked for a while (jester popped or gone).
  pruneMusicBoxes() {
    if (!this.musicBoxes || !this.ctx) return;
    for (const [id, mb] of this.musicBoxes) {
      if (this.ctx.currentTime - mb.seen > 0.5) this.musicBoxes.delete(id);
    }
  }

  musicBoxNote(freq, at, dur, x, y, z) {
    const out = this.makeSpatialOutput(x, y, z, 40);
    if (!out) return;
    // A tine: bright sine plus a quiet octave, fast attack, long ring.
    for (const [mul, vol] of [[1, 0.22], [2, 0.06], [3.01, 0.025]]) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * mul, at);
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(vol, at + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0005, at + dur);
      osc.connect(g);
      g.connect(out);
      osc.start(at);
      osc.stop(at + dur + 0.05);
    }
  }
}

// "Pop Goes the Weasel", one octave up for a music box: [frequency, length in eighths].
const C5 = 523.25, D5 = 587.33, E5 = 659.25, F5 = 698.46, G5 = 783.99, A5 = 880.0, G4 = 392.0;
const WEASEL = [
  [C5, 2], [C5, 1], [D5, 2], [D5, 1], [E5, 1], [G5, 1], [E5, 1], [C5, 3],
  [G4, 1], [C5, 2], [C5, 1], [D5, 2], [D5, 1], [E5, 3], [C5, 3],
  [C5, 2], [C5, 1], [D5, 2], [D5, 1], [E5, 1], [G5, 1], [E5, 1], [C5, 3],
  [A5, 3], [D5, 2], [F5, 1], [E5, 3], [C5, 3],
  [0, 3],
];
