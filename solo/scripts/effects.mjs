const red = 0x9f1734;
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function flash(update, withAudio = false) {
  const layer = canvas.interface;
  const graphic = canvas.ready && layer && !reducedMotion() ? new PIXI.Graphics() : null;
  if (!graphic && !withAudio) return;
  if (graphic) {
    graphic.eventMode = "none";
    graphic.zIndex = 100;
    layer.addChild(graphic);
  }
  return new Promise(resolve => {
    const started = performance.now();
    const schedule = callback => document.hidden ? setTimeout(callback, 16) : requestAnimationFrame(callback);
    function frame() {
      const elapsed = performance.now() - started;
      if (canvas.interface !== layer || graphic?.destroyed) {
        resolve();
        return;
      }
      graphic?.clear();
      if (!update(graphic, elapsed)) {
        graphic?.destroy();
        resolve();
        return;
      }
      schedule(frame);
    }
    schedule(frame);
  });
}

function glow(ctx, x, y, radius, colors) {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  colors.forEach((color, i) => gradient.addColorStop(i / (colors.length - 1), color));
  ctx.fillStyle = gradient;
  ctx.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
}

// Upload only the local effect, in grid units, to Foundry's interface layer.
async function grenadeEffect(span, draw) {
  if (!canvas.ready || !canvas.interface || reducedMotion()) return;
  const surface = document.createElement("canvas");
  surface.width = surface.height = span * 112;
  const ctx = surface.getContext("2d");
  const sprite = PIXI.Sprite.from(surface);
  sprite.anchor.set(0.5);
  sprite.width = sprite.height = canvas.grid.size * span;
  ctx.translate(surface.width / 2, surface.height / 2);
  ctx.scale(112, 112);
  try {
    await flash((g, ms) => {
      if (!sprite.parent) g.addChild(sprite);
      ctx.clearRect(-span / 2, -span / 2, span, span);
      ctx.save();
      const active = draw(ctx, sprite, ms);
      ctx.restore();
      sprite.texture.baseTexture.update();
      return active;
    });
  } finally {
    if (!sprite.destroyed) sprite.destroy({ texture: true, baseTexture: true });
  }
}

export function grenadeFlight(from, target) {
  const dx = target.x - from.x, dy = target.y - from.y;
  const size = canvas.grid.size;
  const distance = Math.hypot(dx, dy) / size;
  const duration = 400 + 52 * distance;
  const height = Math.min(1.05, distance * 0.21);
  const bounce = Math.min(0.14, 0.4 / Math.max(distance, 1));
  return grenadeEffect(3, (ctx, sprite, ms) => {
    const flight = Math.min(1, ms / duration);
    const hop = Math.max(0, Math.min(1, (ms - duration) / 180));
    const roll = Math.max(0, Math.min(1, (ms - duration - 180) / 140));
    const p = flight * (1 - bounce) + bounce * (0.8 * hop + 0.2 * roll * (2 - roll));
    const z = height * 4 * (flight * (1 - flight) + 0.1 * hop * (1 - hop));
    sprite.position.set(from.x + dx * p, from.y + dy * p);
    ctx.save();
    ctx.scale(1, 0.48);
    ctx.globalAlpha = 0.86 / (1 + z * 3);
    glow(ctx, 0, 0, 0.22 + z * 0.13, ["#040609", "#06080bbb", "#06080b00"]);
    ctx.restore();
    ctx.translate(0, -z);
    ctx.rotate((dx < 0 ? -1 : 1) * (flight * 11 + hop * 2.2 + roll * (2 - roll) * 0.85));
    ctx.scale(1 + z * 0.35, 1 + z * 0.35);
    // Ribbed olive casing, brass band and steel fuse.
    ctx.fillStyle = "#191d1b";
    ctx.fillRect(-0.055, -0.183, 0.11, 0.09);
    ctx.fillStyle = "#c9ced0";
    ctx.fillRect(-0.05, -0.18, 0.12, 0.026);
    const metal = ctx.createLinearGradient(-0.105, 0, 0.105, 0);
    ["#34392a", "#afb084", "#676c46", "#363c2c", "#171b17"].forEach((c,i) => metal.addColorStop(i/4,c));
    ctx.beginPath();
    ctx.roundRect(-0.105, -0.125, 0.21, 0.255, 0.076);
    ctx.fillStyle = metal;
    ctx.fill();
    ctx.strokeStyle = "#101513";
    ctx.lineWidth = 0.014;
    ctx.stroke();
    ctx.fillStyle = "#e2ad45";
    ctx.fillRect(-0.092, -0.086, 0.184, 0.027);
    ctx.fillStyle = "#171b17aa";
    for (const y of [-0.032, 0.02, 0.072]) ctx.fillRect(-0.098, y, 0.196, 0.014);
    return ms < duration + 360;
  });
}

export function grenadeExplosion(center) {
  const particles = Array.from({ length: 92 }, (_, i) => {
    const angle = Math.random() * Math.PI * 2;
    const reach = i < 32 ? 0.18 + Math.random() * 0.97 : 0.8 + Math.random() * 1.45;
    return { x: Math.cos(angle) * reach, y: Math.sin(angle) * reach,
      radius: 0.23 + Math.random() * 0.42, life: 0.55 + Math.random() * 0.45 };
  });
  return grenadeEffect(5, (ctx, sprite, ms) => {
    sprite.position.set(center.x, center.y);
    const t = ms / 1000;
    const spread = 1 - Math.exp(-7 * t);
    for (const [i, part] of particles.entries()) {
      const age = t / part.life;
      if (age >= 1) continue;
      if (i < 32) {
        const x = part.x * spread, y = part.y * spread - age * age * 0.46;
        const r = part.radius * (0.14 + spread + age * 0.32);
        ctx.globalAlpha = (1 - age) ** 1.6;
        glow(ctx, x, y, r, ["#302c29", "#443e38ef", "#96857400"]);
        glow(ctx, x - r * 0.18, y - r * 0.32, r * 0.7, ["#c2af9599", "#85756400"]);
        if (age < 0.31) {
          ctx.globalAlpha = (1 - age / 0.31) ** 1.4;
          glow(ctx, x, y, r, ["#ffffda", "#ffbe48", "#fa5512bb", "#ae300000"]);
        }
      } else {
        const u = age * 1.7;
        if (u >= 1) continue;
        const d = 1 - (1 - u) ** 4;
        const tail = Math.max(0, d - 0.17 * (1 - u) ** 3);
        ctx.globalAlpha = 1 - u;
        ctx.strokeStyle = i % 3 ? (u < 0.3 ? "#fff2af" : "#ff8c35") : "#281f18";
        ctx.lineWidth = part.radius * 0.038;
        ctx.beginPath();
        ctx.moveTo(part.x * tail, part.y * tail + u * u * 0.32);
        ctx.lineTo(part.x * d, part.y * d + u * u * 0.32);
        ctx.stroke();
      }
    }
    if (t < 0.22) {
      ctx.globalAlpha = (1 - t / 0.22) ** 2;
      ctx.globalCompositeOperation = "lighter";
      glow(ctx, 0, 0, 2.38, ["#ffffff", "#ffdf85", "#ff7b2244", "#ff681000"]);
      const front = 2.22 * (1 - Math.exp(-15 * t));
      const pressure = ctx.createRadialGradient(0, 0, front * 0.7, 0, 0, front + 0.12);
      pressure.addColorStop(0, "#ffdaa000");
      pressure.addColorStop(0.74, "#ffe6b477");
      pressure.addColorStop(1, "#ffdaa000");
      ctx.fillStyle = pressure;
      ctx.fillRect(-2.5, -2.5, 5, 5);
    }
    return t < 1;
  });
}

export function showAttackResult(target, label) {
  if (!canvas.ready || !canvas.interface || reducedMotion()) return;
  const hit = label !== "MISS";
  const size = canvas.grid.size;
  void canvas.interface.createScrollingText(
    { x: target.x, y: target.y - size * 0.4 + (typeof label === "number" ? 22 : 0) }, String(label), {
      duration: 850, distance: size * 0.45,
      direction: CONST.TEXT_ANCHOR_POINTS.TOP,
      fontSize: 18, fontWeight: "bold", fill: hit ? 0xff5969 : 0xe0e9f2,
      stroke: 0x10121a, strokeThickness: 3
    });
}

export function tracer(from, target, hit, burst, playShot) {
  const count = burst ? 3 : 1;
  const pulses = [];
  let resultShown = false;
  return flash((g, elapsed) => {
    // Keep pulses separate when a slow frame misses a scheduled interval.
    if (pulses.length < count && elapsed - (pulses.at(-1) ?? -66) >= 66) {
      pulses.push(elapsed);
      playShot();
    }
    // Show the outcome once, at the first impact.
    if (g && !resultShown && elapsed - pulses[0] >= 265 * 0.36) {
      resultShown = true;
      showAttackResult(target, hit ? "HIT" : "MISS");
    }
    if (elapsed - pulses.at(-1) >= 265) return false;
    if (!g) return true;
    for (const [index, started] of pulses.entries()) {
      const phase = (elapsed - started) / 265;
      if (phase >= 1) continue;
      const spread = index === 1 ? -11 : index === 2 ? 12 : 0;
      const x = target.x + (hit ? 0 : 20) + spread;
      const y = target.y - (hit ? 0 : 22) - spread * 0.6;
      const alpha = 1 - phase;
      const start = Math.max(0, phase * 1.8 - 0.44), end = Math.min(1, phase * 2.4 + 0.12);
      if (start < end) {
        g.lineStyle(5, 0xff532e, alpha * 0.57)
          .moveTo(from.x + (x - from.x) * start, from.y + (y - from.y) * start)
          .lineTo(from.x + (x - from.x) * end, from.y + (y - from.y) * end);
        g.lineStyle(1.7, 0xffebaa, alpha)
          .moveTo(from.x + (x - from.x) * start, from.y + (y - from.y) * start)
          .lineTo(from.x + (x - from.x) * end, from.y + (y - from.y) * end);
      }
      g.lineStyle(0).beginFill(0xffbd68, Math.max(0, 0.85 - phase * 3)).drawCircle(from.x, from.y, 13 + phase * 12).endFill();
      if (phase > 0.36) g.beginFill(0xffcc89, alpha * 0.7).drawCircle(x, y, 4 + phase * 6).endFill();
    }
    return true;
  }, true);
}

export function meleeSlash(from, target, hit, playHit) {
  let resultShown = false;
  let sounded = false;
  const dx = target.x - from.x;
  const dy = target.y - from.y;
  const baseAngle = Math.atan2(dy, dx);
  const reach = Math.min(Math.hypot(dx, dy) || 48, 72);
  const impactX = from.x + Math.cos(baseAngle) * reach * 0.9;
  const impactY = from.y + Math.sin(baseAngle) * reach * 0.9;
  return flash((g, elapsed) => {
    const duration = 260;
    const phase = elapsed / duration;
    if (!sounded && phase >= 0.25) {
      sounded = true;
      playHit?.();
    }
    if (g && !resultShown && phase >= 0.35) {
      resultShown = true;
      showAttackResult(target, hit ? "HIT" : "MISS");
    }
    if (phase >= 1) return false;
    if (!g) return true;
    const alpha = Math.max(0, 1 - Math.max(0, phase - 0.3) / 0.7);
    const sweep = 1.1;
    const startAngle = baseAngle - sweep + phase * sweep * 1.4;
    const endAngle = startAngle + Math.min(1.15, phase * 2.8);
    const cx = from.x + Math.cos(baseAngle) * (reach * 0.35);
    const cy = from.y + Math.sin(baseAngle) * (reach * 0.35);
    const radius = reach * 0.68;
    g.lineStyle(8, 0xff532e, alpha * 0.45)
      .arc(cx, cy, radius, startAngle, endAngle);
    g.lineStyle(2.5, 0xfff0c2, alpha)
      .arc(cx, cy, radius, startAngle, endAngle);
    if (hit && phase >= 0.3 && phase < 0.85) {
      const spark = 1 - (phase - 0.3) / 0.55;
      g.lineStyle(0).beginFill(0xffd28a, spark * 0.85)
        .drawCircle(impactX, impactY, 6 + (1 - spark) * 14).endFill();
    }
    return true;
  }, true);
}

export function wound(target) {
  flash((g, elapsed) => {
    const phase = elapsed / 490;
    if (phase >= 1) return false;
    for (let i = 0; i < 10; i++) {
      const angle = i * 2.39996;
      const spread = 8 + phase * (17 + i * 2.3);
      g.beginFill(i % 3 ? red : 0xe4394c, 1 - phase)
        .drawCircle(target.x + Math.cos(angle) * spread, target.y + Math.sin(angle) * spread, 2 + i % 4).endFill();
    }
    return true;
  });
}

export function stain(graphic, { x, y }) {
  graphic.beginFill(0x5e1425, 0.77).drawEllipse(x + 4, y - 6, 12, 7).endFill();
  for (let i = 0; i < 6; i++) {
    const angle = i * 2.39996, spread = 12 + i * 2.3;
    graphic.beginFill(red, 0.68).drawCircle(x + Math.cos(angle) * spread, y + Math.sin(angle) * spread, 2 + i % 3).endFill();
  }
}


