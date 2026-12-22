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
  assert.notEqual(audio.media, music);
  assert.ok(music.paused);
  audio.close();
  assert.equal(audio.media, null);
});
