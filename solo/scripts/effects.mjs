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
    // One result per attack, when the first projectile reaches the target.
    if (g && !resultShown && elapsed - pulses[0] >= 265 * 0.36) {
      resultShown = true;
      const size = canvas.grid.size;
      void canvas.interface.createScrollingText(
        { x: target.x, y: target.y - size * 0.4 }, hit ? "HIT" : "MISS", {
          duration: 850, distance: size * 0.45,
          direction: CONST.TEXT_ANCHOR_POINTS.TOP,
          fontSize: 18, fontWeight: "bold", fill: hit ? 0xff5969 : 0xe0e9f2,
          stroke: 0x10121a, strokeThickness: 3
        });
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


