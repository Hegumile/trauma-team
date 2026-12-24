import { Cabin } from "./cabin.mjs";
import { clips, medicalClips, medicalSound, sampleRate } from "./medical-audio.mjs";
const ID = "trauma-team";
const stoneWalk = "modules/multilevel-tokens/sfx/sfx_mlt_walk_stone_1.ogg";
// Start, duration and relative level of individual contacts in the walking take.
const steps = [[0.08, 0.41, 0.36], [0.935, 0.34, 0.38], [1.615, 0.42, 0.29], [2.335, 0.28, 0.65]];
const shotPath = "systems/trauma-team/solo/assets/long-gun-shot-fx.wav";
const shotOnset = 0.036;
// Playback rate, tail (seconds), crack frequency and low-end punch.
const shots = {
  vHeavyPistol: [0.77, 0.83, 1450, 83],
  heavySmg: [1.22, 0.25, 3300, 153],
  sniperRifle: [0.86, 1.65, 4700, 112],
  grenadeLauncher: [0.56, 0.38, 560, 94],
  rocketLauncher: [0.62, 0.85, 820, 67],
  medPistol: [1.48, 0.32, 3900, 185],
  heavyPistol: [0.91, 0.60, 1900, 98],
  smg: [1.76, 0.18, 5100, 235],
  assaultRifle: [1, 0.92, 2700, 130],
  shotgun: [0.72, 1.15, 1050, 75],
  turret: [0.82, 0.70, 3200, 90]
};

export const audioSettings = {
  menuTrack: ["Musique des menus", "Chemin relatif à Data vers ta piste d’ambiance."],
  combatTrack: ["Musique d’exploration", "Chemin relatif à Data vers ta piste de combat."],
  clickSound: ["Son des boutons", "Chemin relatif à Data vers ton clic d’interface."],
  footstepSound: ["Son des pas", "Chemin relatif à Data vers ton bruit de pas."]
};
const tracks = {
  menuTrack: { interval: 0.36, notes: [38,0,45,0,48,0,43,0,36,0,43,0,46,0,41,0,41,0,48,0,53,0,46,0,34,0,41,0,48,0,43,0,38,0,45,0,50,0,48,0,33,0,40,0,45,0,43,0,36,0,43,0,48,0,46,0,34,0,41,0,46,0,43,0], beat: false },
  combatTrack: { interval: 0.16, notes: [38,38,0,38,45,0,38,36,38,0,41,38,34,0,41,0,38,0,38,38,46,0,45,43,34,34,0,41,33,0,36,0,38,38,0,38,45,0,38,36,41,0,41,48,36,0,46,0,39,39,0,39,46,0,44,41,38,0,38,41,34,0,36,0], beat: true }
};

const clampVolume = value => {
  const num = Number(value);
  return Number.isFinite(num) ? Math.max(0, Math.min(1, num)) : 1;
};

const readVolumes = () => {
  const saved = game.settings.get(ID, "audioVolumes");
  const raw = saved && typeof saved === "object" ? saved : {};
  return {
    master: clampVolume(raw.master ?? 1),
    effects: clampVolume(raw.effects ?? 1),
    music: clampVolume(raw.music ?? 1)
  };
};

export class SoloAudio {
  constructor() {
    this.muted = game.settings.get(ID, "muted");
    this.volumes = readVolumes();
    this.shortSounds = new Set();
  }

  get musicGain() {
    return this.volumes.master * this.volumes.music;
  }

  get effectsGain() {
    return this.volumes.master * this.volumes.effects;
  }

  applyVolumes() {
    const musicLevel = 0.21 * this.musicGain;
    const sfxLevel = this.effectsGain;
    if (this.music) this.music.gain.value = musicLevel;
    if (this.effects) this.effects.gain.value = sfxLevel;
    if (this.media) this.media.volume = musicLevel;
    this.cabin?.setVolume(sfxLevel);
    for (const sound of this.shortSounds) {
      sound.volume = clampVolume((sound._lrBaseVolume ?? 1) * sfxLevel);
    }
  }

  setVolume(channel, value) {
    if (!(channel in this.volumes)) return;
    this.volumes = { ...this.volumes, [channel]: clampVolume(value) };
    this.applyVolumes();
    void game.settings.set(ID, "audioVolumes", { ...this.volumes }).catch(console.warn);
  }

  activate() {
    if (this.muted || !window.AudioContext) return;
    if (!this.context) {
      this.context = new AudioContext();
      this.music = this.context.createGain();
      this.music.gain.value = 0.21 * this.musicGain;
      this.music.connect(this.context.destination);
      this.effects = this.context.createGain();
      this.effects.gain.value = this.effectsGain;
      this.effects.connect(this.context.destination);
      this.noise = this.context.createBuffer(1, Math.floor(this.context.sampleRate * 0.2), this.context.sampleRate);
      const samples = this.noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      const context = this.context;
      if (game.modules?.has("multilevel-tokens")) {
        void fetch(foundry.utils.getRoute(stoneWalk))
          .then(response => response.ok ? response.arrayBuffer() : Promise.reject())
          .then(data => context.decodeAudioData(data))
          .then(buffer => { if (buffer.duration >= 2.615) this.walk = buffer; })
          .catch(() => {}); // Keep the built-in effect if the optional recording is missing.
      }
      void fetch(foundry.utils.getRoute("systems/trauma-team/solo/assets/navi-medical.wav"))
        .then(response => response.arrayBuffer())
        .then(data => context.decodeAudioData(data))
        .then(buffer => { this.medicalBank = buffer; })
        .catch(() => {}); // Procedural fallback for missing or unsupported audio.
      void fetch(foundry.utils.getRoute(shotPath)).then(response => {
        if (!response.ok) throw new Error("Son de tir indisponible");
        return response.arrayBuffer();
      }).then(data => context.decodeAudioData(data)).then(buffer => { this.shotSample = buffer; }).catch(() => {});
    }
    void this.context.resume().catch(() => {});
  }

  path(key) {
    const path = game.settings.get(ID, key).trim();
    return /^(?!\/|\w+:)(?!.*(?:\.\.|[?#\\]))[\p{L}\p{N} _%().,'’/+\-]+\.(?:mp3|wav|ogg|m4a|opus|flac|webm)$/iu.test(path)
      ? foundry.utils.getRoute(encodeURI(decodePath(path))) : "";
  }

  tone(time, duration, freq, end, volume, type, output = this.effects ?? this.context.destination) {
    const source = this.context.createOscillator(), envelope = this.context.createGain();
    source.type = type;
    source.frequency.setValueAtTime(freq, time);
    source.frequency.exponentialRampToValueAtTime(end, time + duration);
    envelope.gain.setValueAtTime(volume, time);
    envelope.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    source.connect(envelope).connect(output);
    source.start(time); source.stop(time + duration);
  }

  texture(time, duration, frequency, volume, output = this.effects ?? this.context.destination) {
    const source = this.context.createBufferSource(), filter = this.context.createBiquadFilter(), envelope = this.context.createGain();
    source.buffer = this.noise;
    filter.type = "bandpass";
    filter.frequency.value = frequency;
    envelope.gain.setValueAtTime(volume, time);
    envelope.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    source.connect(filter).connect(envelope).connect(output);
    source.start(time); source.stop(time + duration);
  }

  explosion() {
    const ctx = this.context;
    if (this.muted || ctx?.state !== "running") return;
    const t = ctx.currentTime;
    this.texture(t, 0.095, 2850, 0.52);
    this.texture(t + 0.009, 0.19, 810, 0.65);
    this.tone(t, 0.48, 132, 34, 0.33, "sine");
    // A continuous noise tail loses its high frequencies as the blast recedes.
    const rumble = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    rumble.buffer = this.noise;
    rumble.loop = true;
    rumble.playbackRate.value = 0.47;
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(1700, t);
    filter.frequency.exponentialRampToValueAtTime(120, t + 0.72);
    gain.gain.setValueAtTime(0.78, t);
    gain.gain.exponentialRampToValueAtTime(0.002, t + 1.35);
    rumble.connect(filter).connect(gain).connect(this.effects ?? ctx.destination);
    rumble.start(t);
    rumble.stop(t + 1.35);
    for (const delay of [0.085, 0.17, 0.29, 0.43]) {
      this.texture(t + delay, 0.16, 480 + 1600 * delay, 0.21 * Math.exp(-5 * delay));
    }
  }

  playStep() {
    const ctx = this.context;
    const now = ctx.currentTime;
    if (now - this.lastStep < 0.16) return;
    this.lastStep = now;
    const [offset, duration, level] = steps[this.stepIndex ?? 0];
    this.stepIndex = ((this.stepIndex ?? 0) + 1) % steps.length;
    const source = ctx.createBufferSource();
    source.buffer = this.walk;
    const rate = 0.96 + Math.random() * 0.08;
    source.playbackRate.value = rate;
    const gain = ctx.createGain();
    const end = now + duration / rate;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(level, now + 0.008);
    gain.gain.setValueAtTime(level, end - 0.09);
    gain.gain.linearRampToValueAtTime(0, end);
    source.connect(gain).connect(this.effects ?? ctx.destination);
    this.activeSteps ??= new Set();
    this.activeSteps.add(source);
    source.onended = () => this.activeSteps.delete(source);
    source.start(now, offset, duration);
  }

  effect(key) {
    if (this.muted) return;
    const fallback = () => {
      if (!this.context || this.context.state !== "running" || this.muted) return;
      const t = this.context.currentTime;
      if (key === "clickSound") {
        this.tone(t, 0.045, 760, 510, 0.048, "triangle");
        this.texture(t, 0.035, 2100, 0.11);
      } else if (key === "footstepSound" && this.walk) {
        this.playStep();
      } else {
        this.tone(t, 0.09, 105, 47, 0.073, "sine");
        this.texture(t, 0.105, 350 + Math.random() * 290, 0.24);
      }
    };
    const path = this.path(key);
    if (!path) return fallback();
    const media = new Audio(path);
    media._lrBaseVolume = key === "clickSound" ? 0.27 : 0.35;
    media.volume = media._lrBaseVolume * this.effectsGain;
    this.shortSounds.add(media);
    media.addEventListener("ended", () => this.shortSounds.delete(media), { once: true });
    void media.play().catch(() => { this.shortSounds.delete(media); fallback(); });
  }

  pain(unit) {
    if (this.muted) return;
    const female = unit.enemy ? Number(unit.id.split("-").pop()) % 2 === 1
      : ["echo", "suture", "kite"].includes(unit.id);
    const file = (female ? "human-female" : "human") + "-hit-" + (1 + Math.floor(Math.random()*3)) + ".ogg";
    const voice = new Audio(foundry.utils.getRoute("systems/trauma-team/solo/assets/voices/" + file));
    voice._lrBaseVolume = 0.48;
    voice.volume = 0.48 * this.effectsGain;
    this.shortSounds.add(voice);
    const done = () => this.shortSounds.delete(voice);
    voice.addEventListener("ended", done, { once:true });
    void voice.play().catch(done);
  }

  gunshot(burst, type) {
    if (this.muted || this.context?.state !== "running") return;
    const time = this.context.currentTime;
    if (type === "bow" || type === "thrownWeapon") {
      if (type === "bow") this.tone(time,0.12,420,130,0.10,"triangle");
      this.texture(time,0.19,type === "bow" ? 2800 : 930,0.24);
      return;
    }
    if (type === "rocketLauncher") {
      for (let i=0; i<7; i++) this.texture(time+i*0.085,0.19,1460-i*165,0.32-i*0.035);
    }
    const [rate, tail, crack, punch] = shots[type] ?? shots.assaultRifle;
    this.texture(time, 0.055, crack, 0.32);
    this.tone(time, Math.min(tail/3,0.16), punch, 42, burst ? 0.09 : 0.17, "sine");
    if (type === "shotgun") {
      this.texture(time+0.38,0.13,880,0.34);
      this.texture(time+0.51,0.09,2450,0.28);
    }
    if (type === "turret") this.tone(time,0.10,680,120,0.05,"triangle");
    if (this.shotSample) {
      const source = this.context.createBufferSource(), gain = this.context.createGain();
      source.playbackRate.value = rate;
      const duration = Math.min(tail, burst ? 0.28 : Infinity, (this.shotSample.duration - shotOnset)/rate);
      source.buffer = this.shotSample;
      gain.gain.setValueAtTime(burst ? 0.35 : 0.52, time);
      gain.gain.setTargetAtTime(0.001, time + duration * 0.62, duration * 0.08);
      source.connect(gain).connect(this.effects ?? this.context.destination);
      source.start(time, shotOnset);
      source.stop(time + duration);
      return;
    }
    this.texture(time, 0.105, 740, 0.34);
  }

  stopCabin() {
    this.cabin?.stop();
    this.cabin = null;
  }

  stage(stage) {
    this.active = stage;
    if (stage !== "flight" || this.muted) this.stopCabin();
    else {
      if (this.cabin?.blocked) this.stopCabin();
      this.cabin ??= new Cabin(this.context, this.effectsGain);
    }
    const key = ["flight","tactical"].includes(stage) ? "combatTrack" : "menuTrack";
    if (this.muted || this.current === key) return;
    this.stopTrack();
    this.current = key;
    const path = this.path(key);
    if (!path) return this.loop(key);
    const media = new Audio(path);
    this.media = media;
    media.loop = true;
    media.volume = 0.21 * this.musicGain;
    media.addEventListener("error", () => this.trackFailed(media), { once: true });
    this.playTrack(media);
  }

  playTrack(media) {
    void media.play().catch(error => {
      if (error?.name !== "AbortError") this.trackFailed(media);
    });
  }

  trackFailed(media) {
    if (this.media !== media) return;
    this.media = null;
    this.loop(this.current);
  }

  loop(key) {
    if (!this.context || this.muted || this.timer) return;
    const track = tracks[key];
    let index = 0, next = this.context.currentTime + 0.02;
    this.timer = window.setInterval(() => {
      if (this.muted || this.context.state !== "running") return;
      next = Math.max(next, this.context.currentTime);
      while (next < this.context.currentTime + 0.14) {
        const note = track.notes[index % track.notes.length];
        if (note) {
          const freq = 440 * 2 ** ((note - 69) / 12);
          this.tone(next, track.interval * 1.7, freq, freq * 0.994, 0.14, "triangle", this.music);
          if (!track.beat) this.tone(next, track.interval * 3, freq * 2, freq * 2, 0.042, "sine", this.music);
        }
        if (track.beat && index % 4 === 0) this.tone(next, 0.15, 105, 42, 0.45, "sine", this.music);
        if (track.beat && index % 2 === 0) this.texture(next, 0.06, index % 4 === 0 ? 530 : 2300, 0.11, this.music);
        if (track.beat && index % 8 === 4) this.texture(next, 0.13, 1400, 0.3, this.music);
        next += track.interval;
        index++;
      }
    }, 75);
  }

  stopTrack() {
    window.clearInterval(this.timer);
    this.timer = null;
    this.media?.pause();
    this.media = null;
    this.current = null;
  }

  // Driven by the care animation frame so the monitor stops with the simulation.
  medicalBeat(integrity, alarm, remaining) {
    const critical = integrity < 30;
    const urgent = remaining < 1800;
    const interval = Math.max(310, 540 + integrity * 4 - (alarm ? 100 : 0) - (urgent ? 170 : 0));
    this.beatIndex = (this.beatIndex ?? 0) + 1;
    this.playMedical("beat", {critical,urgent,alarm,cycle:this.beatIndex});
    return interval * (.965 + Math.random()*.07);
  }

  playMedical(event, options) {
    if (this.muted || this.context?.state !== "running") return;
    if (this.medicalBank) {
      for (const [name, volume, delay=0, rate=1] of medicalClips(event,options)) {
        const [offset,length] = clips[name];
        const source = this.context.createBufferSource();
        const gain = this.context.createGain();
        source.buffer = this.medicalBank;
        source.playbackRate.value = rate;
        gain.gain.value = volume;
        source.connect(gain).connect(this.effects ?? this.context.destination);
        this.trackMedical(source,event,options);
        source.start(this.context.currentTime+delay,offset,length);
      }
      return;
    }
    const samples = medicalSound(event,options);
    const buffer = this.context.createBuffer(1,samples.length,sampleRate);
    buffer.copyToChannel(samples,0);
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.connect(this.effects ?? this.context.destination);
    this.trackMedical(source,event,options);
    source.start();
  }

  trackMedical(source,event,options) {
    (this.medicalSources ??= new Set()).add(source);
    source.onended = () => this.medicalSources.delete(source);
    if (event === "device" && !options.firing) this.priming = source;
  }

  medicalAlert(key) {
    this.playMedical("alert",{key});
  }

  medicalDevice(key, firing = false) {
    if (firing && this.medicalSources?.has(this.priming)) this.priming.stop();
    this.playMedical("device",{key,firing});
  }

  medicalCue(success) {
    this.playMedical(success ? "success" : "failure");
  }

  toggle() {
    this.muted = !this.muted;
    void game.settings.set(ID, "muted", this.muted).catch(console.warn);
    if (this.muted) return this.stop({ preserveTrack: true });
    this.activate();
    const paused = this.media;
    this.stage(this.active);
    if (paused && this.media === paused) this.playTrack(paused);
    else if (!this.media) this.loop(this.current);
  }

  stop({ preserveTrack = false } = {}) {
    this.stopCabin();
    for (const source of this.activeSteps ?? []) source.stop();
    this.lastStep = undefined;
    for (const source of this.medicalSources ?? []) source.stop();
    if (preserveTrack) this.media?.pause();
    else this.stopTrack();
    for (const media of this.shortSounds) media.pause();
    this.shortSounds.clear();
    if (this.context && this.context.state !== "closed") void this.context.suspend().catch(() => {});
  }

  close() {
    this.stop();
    if (this.context && this.context.state !== "closed") void this.context.close().catch(() => {});
  }
}

function decodePath(path) {
  try { return decodeURI(path); }
  catch { return path; }
}


