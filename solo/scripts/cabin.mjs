const clamp = x => Math.max(0, Math.min(1, x));

export class Cabin {
  constructor(context, volume = 1) {
    this.sounds = [];
    this.nodes = [];
    this.volume = clamp(volume);
    this.leftBase = .055;
    this.rightBase = .11;
    this.phase = Math.random() * Math.PI * 2;
    this.context = context?.state === "running" && context.createMediaElementSource ? context : null;
    this.left = this.play("engine", this.leftBase, .69, -.39, 340);
    this.right = this.play("engine-idle", this.rightBase, .91, .42, 290);
  }

  setVolume(volume) {
    this.volume = clamp(volume);
    for (const sound of this.sounds) {
      sound.volume = clamp((sound._lrBaseVolume ?? 0) * this.volume);
    }
  }

  play(name, volume, rate, pan, cutoff, loop = true) {
    const path = "systems/trauma-team/solo/assets/cabin/" + name + ".wav";
    const sound = new Audio(globalThis.foundry?.utils?.getRoute(path) ?? path);
    this.sounds.push(sound);
    sound.loop = loop;
    sound.preservesPitch = false;
    sound.playbackRate = rate;
    sound._lrBaseVolume = volume;
    sound.volume = clamp(volume * this.volume);
    const ctx = this.context;
    if (ctx) {
      // Muffled direct path and a short reflection from the opposite bulkhead.
      const source = ctx.createMediaElementSource(sound);
      const wall = ctx.createBiquadFilter();
      wall.type = "lowpass";
      wall.frequency.value = cutoff;
      const direct = ctx.createStereoPanner();
      direct.pan.value = pan;
      const echo = ctx.createDelay();
      echo.delayTime.value = .019 + .009 * pan;
      const level = ctx.createGain();
      level.gain.value = .12;
      const opposite = ctx.createStereoPanner();
      opposite.pan.value = -pan;
      source.connect(wall).connect(direct).connect(ctx.destination);
      wall.connect(echo).connect(level).connect(opposite).connect(ctx.destination);
      this.nodes.push(source, wall, direct, echo, level, opposite);
      if (name === "engine") this.wall = wall;
    }
    void sound.play().catch(error => {
      if (error.name === "NotAllowedError" && loop) this.blocked = true;
    });
    return sound;
  }

  update(elapsed, remaining) {
    const t = elapsed / 1000, end = remaining / 1000;
    const approach = clamp((12 - end) / 9);
    const thrust = .55 * Math.sin(.47 * t + this.phase) + .3 * Math.sin(.81 * t)
      + .15 * Math.sin(1.87 * t + this.phase);
    const bank = Math.sin(.32 * t + this.phase);
    const load = thrust + .8 * clamp(1 - t / 5) - .55 * approach;
    const fade = .45 + .55 * clamp(t / 1.5);
    this.left.playbackRate = .69 + .048 * load;
    this.right.playbackRate = .91 + .052 * load + .012 * bank;
    this.leftBase = fade * (.055 + .009 * load + .004 * bank);
    this.rightBase = fade * (.11 + .014 * load - .016 * bank + .018 * approach);
    this.left._lrBaseVolume = this.leftBase;
    this.right._lrBaseVolume = this.rightBase;
    this.left.volume = clamp(this.leftBase * this.volume);
    this.right.volume = clamp(this.rightBase * this.volume);
    if (this.wall) this.wall.frequency.setTargetAtTime(340 + 40 * load + 45 * approach, this.context.currentTime, .2);

    // Trigger once on crossing each threshold, even if the panel is redrawn.
    if (this.previous > 9 && end <= 9 && end > 7)
      this.play("flaps-motor", .08, .84, .48, 650, false);
    if (this.previous > 1.6 && end <= 1.6 && end > .8)
      this.play("flaps-click", .07, .93, .38, 950, false);
    this.previous = end;
  }

  stop() {
    for (const sound of this.sounds) sound.pause();
    for (const node of this.nodes) node.disconnect();
  }
}
