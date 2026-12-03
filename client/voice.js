import { countWallOcclusions, getRoomAt } from '../shared/mapData.js';
import { MSG } from '../shared/protocol.js';

// A link that is not connected this long after it was set up (or that dropped
// and did not recover) gets a fresh ICE negotiation from the offering side.
const STUCK_RESTART_MS = 10000;
const DISCONNECTED_RESTART_MS = 4000;
const MAX_ICE_RESTARTS = 4;

const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

export class VoiceManager {
  constructor(network, soundEngine) {
    this.net = network;
    this.sound = soundEngine;
    this.ctx = null;
    this.localStream = null;
    this.analyser = null;
    this.timeData = null;
    this.peers = new Map(); // peerId -> { pc, audioEl, source, lowpass, bandpass, dryGain, wetGain, panner, radioMode }
    this.masterGain = null;
    this.convolver = null;
    this.voiceAvailable = false;
    this.micMuted = false;
    this.voiceLevel = 0;
    this.voiceVolume = 1.0;
    this.recorder = null;
    this.clipInterval = null;
    this.lastClipSentAt = 0;
    this.onStatusChange = null;
    this.iceServers = [...ICE_SERVERS];
  }

  async init(audioCtx) {
    this.ctx = audioCtx;
    try {
      const query = this.net.key ? `?key=${encodeURIComponent(this.net.key)}` : '';
      const resp = await fetch(`/api/ice-config${query}`);
      if (resp.ok) {
        const cfg = await resp.json();
        if (Array.isArray(cfg.iceServers) && cfg.iceServers.length > 0) {
          this.iceServers = cfg.iceServers;
        }
      }
    } catch {
      // Fallback to default STUN servers
    }
    if (!this.masterGain) {
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.voiceVolume;
      this.masterGain.connect(this.ctx.destination);
      this.convolver = this.createImpulseReverb(1.5, 2.4);
      this.convolver.connect(this.masterGain);
    }

    if (this.localStream) return true;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this.voiceAvailable = false;
      this.notifyStatus('Kein Mikrofonzugriff (HTTPS oder localhost erforderlich)');
      return false;
    }

    try {
      this.localStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
      this.voiceAvailable = true;

      const src = this.ctx.createMediaStreamSource(this.localStream);
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.timeData = new Uint8Array(this.analyser.fftSize);
      src.connect(this.analyser);

      // Attach local tracks to existing peers
      for (const peer of this.peers.values()) {
        for (const track of this.localStream.getTracks()) {
          peer.pc.addTrack(track, this.localStream);
        }
      }

      this.setupMimicClipBuffer();
      this.notifyStatus('Mikrofon aktiv');
      return true;
    } catch {
      this.voiceAvailable = false;
      this.notifyStatus('Mikrofon deaktiviert (Text-Funk mit Taste T verfügbar)');
      return false;
    }
  }

  notifyStatus(text) {
    if (this.onStatusChange) this.onStatusChange({ available: this.voiceAvailable, text });
  }

  setMuted(muted) {
    this.micMuted = muted;
    if (this.localStream) {
      this.localStream.getAudioTracks().forEach((t) => {
        t.enabled = !muted;
      });
    }
  }

  setVolume(val) {
    this.voiceVolume = Math.max(0, Math.min(1.5, val));
    if (this.masterGain) this.masterGain.gain.value = this.voiceVolume;
  }

  createImpulseReverb(duration = 1.4, decay = 2.5) {
    const rate = this.ctx.sampleRate;
    const len = Math.floor(rate * duration);
    const buf = this.ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
      }
    }
    const conv = this.ctx.createConvolver();
    conv.buffer = buf;
    return conv;
  }

  setupMimicClipBuffer() {
    if (!window.MediaRecorder || !this.localStream) return;
    try {
      const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : 'audio/webm';
      const tryCapture = () => {
        if (!this.localStream || this.micMuted) return;
        if (this.voiceLevel < 0.14 || Date.now() - this.lastClipSentAt < 9500) return;
        try {
          const rec = new MediaRecorder(this.localStream, { mimeType: mime });
          const chunks = [];
          rec.ondataavailable = (ev) => {
            if (ev.data && ev.data.size > 0) chunks.push(ev.data);
          };
          rec.onstop = () => {
            if (chunks.length === 0) return;
            const blob = new Blob(chunks, { type: mime });
            if (blob.size < 1000 || blob.size > 95000) return;
            const reader = new FileReader();
            reader.onloadend = () => {
              const base64 = String(reader.result || '').split(',')[1];
              if (base64) {
                this.lastClipSentAt = Date.now();
                this.net.send(MSG.VOICE_CLIP, { mime, data: base64 });
              }
            };
            reader.readAsDataURL(blob);
          };
          rec.start();
          setTimeout(() => {
            if (rec.state === 'recording') rec.stop();
          }, 2200);
        } catch {
          // Ignore browser-specific codec errors
        }
      };
      if (this.clipInterval) clearInterval(this.clipInterval);
      this.clipInterval = setInterval(tryCapture, 2400);
    } catch {
      // Optional feature
    }
  }

  async playMimicClip(x, y, z, mime, base64, disguised = false) {
    if (!this.ctx || !this.masterGain) return;
    try {
      const bin = atob(base64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const audioBuf = await this.ctx.decodeAudioData(bytes.buffer.slice(0));
      const src = this.ctx.createBufferSource();
      src.buffer = audioBuf;
      src.playbackRate.value = disguised ? 0.96 : 0.85;

      const flt = this.ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.value = disguised ? 1350 : 950;
      flt.Q.value = disguised ? 0.6 : 1.1;

      const panner = this.ctx.createPanner();
      panner.panningModel = 'HRTF';
      panner.refDistance = 2.0;
      panner.maxDistance = 24.0;
      panner.positionX.value = x;
      panner.positionY.value = y + 1.5;
      panner.positionZ.value = z;

      const g = this.ctx.createGain();
      g.gain.value = 0.9;

      src.connect(flt);
      flt.connect(g);
      g.connect(panner);
      panner.connect(this.masterGain);
      if (this.convolver) panner.connect(this.convolver);
      src.start();
    } catch {
      this.sound.playWorldSound('whisper_mimic', x, y, z, 18);
    }
  }

  sampleMicLevel() {
    if (!this.analyser || !this.timeData || this.micMuted || !this.voiceAvailable) {
      this.voiceLevel = 0;
      return 0;
    }
    this.analyser.getByteTimeDomainData(this.timeData);
    let sum = 0;
    for (let i = 0; i < this.timeData.length; i++) {
      const v = (this.timeData[i] - 128) / 128;
      sum += v * v;
    }
    const rms = Math.sqrt(sum / this.timeData.length);
    const level = Math.min(1, Math.max(0, (rms - 0.015) * 4.5));
    this.voiceLevel = this.voiceLevel * 0.65 + level * 0.35;
    return this.voiceLevel;
  }

  syncPeers(localId, playersList) {
    if (!localId) return;
    const activeIds = new Set(playersList.map((p) => p.id).filter((id) => id !== localId));

    // Remove disconnected peers
    for (const [pid, peer] of this.peers.entries()) {
      if (!activeIds.has(pid)) {
        this.closePeer(pid);
      }
    }

    // Create connections for new peers
    for (const pid of activeIds) {
      if (!this.peers.has(pid)) {
        const shouldOffer = localId < pid;
        this.createPeer(pid, shouldOffer);
      }
    }
  }

  createPeer(peerId, shouldOffer) {
    const pc = new RTCPeerConnection({ iceServers: this.iceServers });
    const entry = {
      pc,
      audioEl: null,
      source: null,
      lowpass: null,
      bandpass: null,
      dryGain: null,
      wetGain: null,
      panner: null,
      directGain: null,
      isOfferer: shouldOffer,
      // Signals for one peer are handled strictly in order: an ICE candidate
      // must not be applied while the offer it belongs to is still being set.
      signalChain: Promise.resolve(),
      // Candidates that arrive before the remote description is set.
      pendingIce: [],
      restarts: 0,
      restartTimer: null,
    };
    this.peers.set(peerId, entry);

    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        pc.addTrack(track, this.localStream);
      }
    } else {
      pc.addTransceiver('audio', { direction: 'recvonly' });
    }

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        this.net.send(MSG.WEBRTC_ICE, { targetId: peerId, candidate: ev.candidate });
      }
    };

    pc.ontrack = (ev) => {
      // After an ICE restart the same track may be announced again.
      if (entry.source) return;
      const stream = ev.streams[0] || new MediaStream([ev.track]);
      this.attachRemoteStream(peerId, stream);
    };

    pc.onconnectionstatechange = () => {
      const state = pc.connectionState;
      if (state === 'connected') {
        entry.restarts = 0;
        this.clearRestartTimer(entry);
      } else if (state === 'failed') {
        this.restartIce(peerId);
      } else if (state === 'disconnected') {
        // Often recovers by itself within a second or two.
        this.scheduleRestart(peerId, DISCONNECTED_RESTART_MS);
      }
    };

    if (shouldOffer) this.sendOffer(peerId, false);
    this.scheduleRestart(peerId, STUCK_RESTART_MS);

    return entry;
  }

  sendOffer(peerId, iceRestart) {
    const entry = this.peers.get(peerId);
    if (!entry) return;
    const { pc } = entry;
    if (pc.signalingState !== 'stable') return;
    pc.createOffer(iceRestart ? { iceRestart: true } : undefined)
      .then((offer) => pc.setLocalDescription(offer))
      .then(() => {
        this.net.send(MSG.WEBRTC_OFFER, { targetId: peerId, sdp: pc.localDescription });
      })
      .catch(() => {});
  }

  clearRestartTimer(entry) {
    if (entry.restartTimer) {
      clearTimeout(entry.restartTimer);
      entry.restartTimer = null;
    }
  }

  // Restarts ICE if the link is still not connected after `ms`.
  scheduleRestart(peerId, ms) {
    const entry = this.peers.get(peerId);
    if (!entry) return;
    this.clearRestartTimer(entry);
    entry.restartTimer = setTimeout(() => {
      entry.restartTimer = null;
      if (this.peers.get(peerId) !== entry) return;
      if (entry.pc.connectionState !== 'connected') this.restartIce(peerId);
    }, ms);
  }

  // Only the offering side starts a new negotiation, so both ends never send
  // offers at the same time. It checks again later in case this one fails too.
  restartIce(peerId) {
    const entry = this.peers.get(peerId);
    if (!entry || !entry.isOfferer || entry.restarts >= MAX_ICE_RESTARTS) return;
    entry.restarts += 1;
    this.sendOffer(peerId, true);
    this.scheduleRestart(peerId, STUCK_RESTART_MS);
  }

  attachRemoteStream(peerId, stream) {
    const entry = this.peers.get(peerId);
    if (!entry || !this.ctx) return;

    // Hidden muted <audio> workaround so Chrome actually decodes WebRTC audio into AudioContext
    const audioEl = document.createElement('audio');
    audioEl.autoplay = true;
    audioEl.muted = true;
    audioEl.srcObject = stream;
    audioEl.play().catch(() => {});
    entry.audioEl = audioEl;

    const source = this.ctx.createMediaStreamSource(stream);
    const lowpass = this.ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 18000;

    const bandpass = this.ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.value = 1200;
    bandpass.Q.value = 0.7;

    const dryGain = this.ctx.createGain();
    dryGain.gain.value = 1.0;

    const wetGain = this.ctx.createGain();
    wetGain.gain.value = 0.15;

    const panner = this.ctx.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = 2.4;
    panner.maxDistance = 24.0;
    panner.rolloffFactor = 1.35;

    // Radio/Intercom bypass gain
    const directGain = this.ctx.createGain();
    directGain.gain.value = 0.0;

    source.connect(lowpass);
    lowpass.connect(dryGain);
    dryGain.connect(panner);
    panner.connect(this.masterGain);

    lowpass.connect(wetGain);
    if (this.convolver) wetGain.connect(this.convolver);

    source.connect(bandpass);
    bandpass.connect(directGain);
    directGain.connect(this.masterGain);

    entry.source = source;
    entry.lowpass = lowpass;
    entry.bandpass = bandpass;
    entry.dryGain = dryGain;
    entry.wetGain = wetGain;
    entry.panner = panner;
    entry.directGain = directGain;
  }

  handleSignal(msg) {
    const fromId = msg.fromId;
    if (!fromId) return Promise.resolve();
    let entry = this.peers.get(fromId);
    if (!entry) {
      entry = this.createPeer(fromId, false);
    }
    entry.signalChain = entry.signalChain.then(() => this.applySignal(entry, fromId, msg));
    return entry.signalChain;
  }

  async applySignal(entry, fromId, msg) {
    const { pc } = entry;
    if (pc.signalingState === 'closed') return;
    try {
      if (msg.type === MSG.WEBRTC_OFFER && msg.sdp) {
        await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
        await this.flushPendingIce(entry);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        this.net.send(MSG.WEBRTC_ANSWER, { targetId: fromId, sdp: pc.localDescription });
      } else if (msg.type === MSG.WEBRTC_ANSWER && msg.sdp) {
        if (pc.signalingState !== 'have-local-offer') return; // late duplicate
        await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
        await this.flushPendingIce(entry);
      } else if (msg.type === MSG.WEBRTC_ICE && msg.candidate) {
        if (!pc.remoteDescription) {
          entry.pendingIce.push(msg.candidate);
          return;
        }
        await pc.addIceCandidate(new RTCIceCandidate(msg.candidate));
      }
    } catch {
      // A single bad candidate or a stale answer is not fatal; restarts cover the rest.
    }
  }

  async flushPendingIce(entry) {
    const list = entry.pendingIce;
    entry.pendingIce = [];
    for (const candidate of list) {
      try {
        await entry.pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // Candidate from an older negotiation
      }
    }
  }

  updateSpatialAudio(localPlayer, remotePlayers, doorsState = {}) {
    if (!this.ctx || !localPlayer) return;
    const localHasEmf =
      localPlayer.slots &&
      localPlayer.slots[localPlayer.activeSlot]?.itemId === 'emf' &&
      localPlayer.slots[localPlayer.activeSlot]?.battery > 0;
    const localHasWalkie =
      localPlayer.slots && localPlayer.slots.some((s) => s && s.itemId === 'walkie' && s.battery > 0);

    for (const rp of remotePlayers) {
      const entry = this.peers.get(rp.id);
      if (!entry || !entry.panner) continue;

      entry.panner.positionX.value = rp.x;
      entry.panner.positionY.value = rp.y + 1.5;
      entry.panner.positionZ.value = rp.z;

      const walls = countWallOcclusions(localPlayer, rp, doorsState);
      const rm = getRoomAt(rp.x, rp.y, rp.z);
      const roomReverb = rm ? rm.reverb : 0.35;

      // Intercom PA or Walkie-Talkie global channel
      if (rp.inIntercom || (rp.talkingRadio && localHasWalkie)) {
        entry.dryGain.gain.value = 0.25;
        entry.wetGain.gain.value = rp.inIntercom ? 0.35 : 0.05;
        entry.directGain.gain.value = rp.inIntercom ? 0.85 : 0.72;
        entry.bandpass.frequency.value = rp.inIntercom ? 1050 : 1400;
        entry.lowpass.frequency.value = 4000;
        continue;
      }

      entry.directGain.gain.value = 0;

      // Ghost voice filtering
      if (!rp.alive && localPlayer.alive) {
        if (localHasEmf) {
          entry.lowpass.frequency.value = 3400;
          entry.dryGain.gain.value = 0.75;
          entry.wetGain.gain.value = 0.55;
        } else {
          // Faint spooky whispers up close only
          entry.lowpass.frequency.value = 520;
          entry.dryGain.gain.value = 0.16;
          entry.wetGain.gain.value = 0.22;
        }
        continue;
      }

      // Normal 3D proximity + wall occlusion
      const cutoff = Math.max(420, 17000 * Math.pow(0.45, walls));
      entry.lowpass.frequency.value = cutoff;
      entry.dryGain.gain.value = Math.max(0.18, 1.0 - walls * 0.14);
      entry.wetGain.gain.value = roomReverb * 0.42;
    }
  }

  closePeer(peerId) {
    const entry = this.peers.get(peerId);
    if (!entry) return;
    this.clearRestartTimer(entry);
    try {
      entry.pc.onconnectionstatechange = null;
      entry.pc.close();
      if (entry.audioEl) {
        entry.audioEl.srcObject = null;
        entry.audioEl.remove();
      }
      // Without this the audio graph of every peer who ever left stays alive.
      for (const node of [entry.source, entry.lowpass, entry.bandpass, entry.dryGain, entry.wetGain, entry.panner, entry.directGain]) {
        node?.disconnect();
      }
    } catch {}
    this.peers.delete(peerId);
  }

  destroy() {
    for (const pid of [...this.peers.keys()]) {
      this.closePeer(pid);
    }
    if (this.clipInterval) {
      clearInterval(this.clipInterval);
      this.clipInterval = null;
    }
    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => t.stop());
      this.localStream = null;
    }
  }
}
