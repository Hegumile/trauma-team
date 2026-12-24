import test from "node:test";
import assert from "node:assert/strict";
import { SoloAudio } from "../scripts/audio.mjs";

test("mute resumes the same music unless the scene needs another track", () => {
  globalThis.window = globalThis;
  globalThis.game = { settings: { get: () => false, set: async () => {} } };
  globalThis.Audio = class {
    addEventListener() {}
    async play() { this.paused = false; }
    pause() { this.paused = true; }
  };
  const audio = new SoloAudio();
  audio.path = key => key;
  audio.stage("menu");
  const music = audio.media;
  music.currentTime = 42.5;
  audio.toggle();
  assert.ok(music.paused);
  audio.stage("menu");
  audio.toggle();
  assert.equal(audio.media, music);
  assert.equal(audio.media.currentTime, 42.5);
  assert.equal(music.paused, false);
  audio.toggle();
  audio.stage("flight");
  audio.toggle();
  assert.equal(audio.current, "combatTrack");
  const cabin = audio.cabin;
  assert.equal(cabin.sounds.length, 2);
  assert.ok(cabin.sounds.every(sound => sound.loop && !sound.paused));
  cabin.update(0, 60000);
  const start = cabin.left.volume;
  cabin.update(20000, 40000);
  assert.notEqual(cabin.left.volume, start);
  cabin.update(51000, 9000);
  cabin.update(51000, 9000);
  cabin.update(58500, 1500);
  assert.equal(cabin.sounds.filter(sound => !sound.loop).length, 2);
  audio.stage("flight");
  assert.equal(audio.cabin, cabin);
  audio.toggle();
  assert.ok(cabin.sounds.every(sound => sound.paused));
  audio.toggle();
  const resumed = audio.cabin;
  const combat = audio.media;
  audio.stage("tactical");
  assert.ok(resumed.sounds.every(sound => sound.paused));
  assert.equal(audio.media, combat);
  assert.notEqual(audio.media, music);
  assert.ok(music.paused);
  audio.close();
  assert.equal(audio.media, null);
});

test("audio volume sliders scale music, effects and cabin live and persist", () => {
  const saved = {};
  globalThis.window = globalThis;
  globalThis.game = {
    settings: {
      get: (_id, key) => key === "audioVolumes" ? { master: 0.8, effects: 0.5, music: 0.5 } : false,
      set: async (_id, key, value) => { saved[key] = value; }
    }
  };
  globalThis.Audio = class {
    addEventListener() {}
    async play() { this.paused = false; }
    pause() { this.paused = true; }
  };
  const audio = new SoloAudio();
  audio.path = key => key;
  audio.stage("flight");
  const music = audio.media;
  const cabin = audio.cabin;
  assert.ok(Math.abs(music.volume - 0.21 * 0.4) < 1e-6);
  const leftBase = cabin.left._lrBaseVolume;
  assert.ok(Math.abs(cabin.left.volume - leftBase * 0.4) < 1e-6);

  const click = new Audio("click");
  click._lrBaseVolume = 0.27;
  audio.shortSounds.add(click);
  audio.music = { gain: { value: 0 } };
  audio.effects = { gain: { value: 0 } };

  audio.setVolume("master", 0.5);
  audio.setVolume("music", 1);
  audio.setVolume("effects", 0.2);
  assert.deepEqual(saved.audioVolumes, { master: 0.5, effects: 0.2, music: 1 });
  assert.ok(Math.abs(music.volume - 0.21 * 0.5) < 1e-6);
  assert.ok(Math.abs(audio.music.gain.value - 0.21 * 0.5) < 1e-6);
  assert.ok(Math.abs(audio.effects.gain.value - 0.1) < 1e-6);
  assert.ok(Math.abs(cabin.left.volume - leftBase * 0.1) < 1e-6);
  assert.ok(Math.abs(click.volume - 0.27 * 0.1) < 1e-6);
  audio.close();
});
