import { balconyZone, resizeNavi, CREW, mapWidth, mapHeight, point, indexOf, units, visibleCells, blocks, facingBetween, routeFacings, clientPortrait, gangSprite } from "./game.mjs";
import { applyKit, ID, HP, roster, weaponOf, meleeWeaponOf, isMeleeWeapon, alignWeaponTable, readSheet, reloadWeapon, buildAttack, applyDamage, stabilizeClient } from "./cpr.mjs";

import { tracer, meleeSlash, grenadeFlight, grenadeExplosion, showAttackResult, wound, stain } from "./effects.mjs";
import { inBlast, inSmoke, canShoot, shotLine, scout, coverBonus, hasCoverShield, isObstacle, COVER_PENALTY, enemyHealthStatus } from "./game.mjs";
import { firingPosition, shotsAvailable } from "./rules.mjs";

export { ID };
const GRID = 96;
const ART_VERSION = 8;
const CITYSCAPE_SRC = "systems/trauma-team/solo/assets/night-city-precipice.png";
const CITYSCAPE_RATIO = 800 / 1800;
const SCALE = 0.56;
const panelWidth = () => Math.min(350, window.innerWidth * 0.42);
function center(pos, t) {
  const { x, y } = point(pos,t);
  return { x: (x + 0.5) * GRID, y: (y + 0.5) * GRID };
}
function mapWalls(tactical, size = GRID) {
  const edges = [];
  for (let y = 0; y < mapHeight(tactical); y++) {
    for (let x = 0; x < mapWidth(tactical); x++) {
      if (blocks(tactical.cells[indexOf(x,y,tactical)])) continue;
      const left = x * size, top = y * size, right = left + size, bottom = top + size;
      const adjacent = [
        [x - 1, y, [left, top, left, bottom]], [x + 1, y, [right, top, right, bottom]],
        [x, y - 1, [left, top, right, top]], [x, y + 1, [left, bottom, right, bottom]]
      ];
      for (const [nx, ny, c] of adjacent) {
        const outside = nx < 0 || nx >= mapWidth(tactical) || ny < 0 || ny >= mapHeight(tactical);
        const tile = outside ? undefined : tactical.cells[indexOf(nx,ny,tactical)];
        if (blocks(tile)) edges.push({ c, ...(isObstacle(tile) ? { sight: 0, light: 0 } : {}), flags: { [ID]: { terrain: true } } });
      }
    }
  }
  return edges;
}

function wallMask(tactical, x, y) {
  const partition = (x, y) => x < 0 || y < 0 || x >= mapWidth(tactical) || y >= mapHeight(tactical) || tactical.cells[indexOf(x,y,tactical)] === "#";
  return Number(partition(x, y - 1)) + 2 * Number(partition(x + 1, y))
    + 4 * Number(partition(x, y + 1)) + 8 * Number(partition(x - 1, y));
}

function drawMovement(graphic, t, movement) {
  if (!movement.length) return;
  const cells = new Set(movement);
  const width = mapWidth(t);
  const edges = [];
  graphic.lineStyle(0).beginFill(0x087aff, 0.18);
  for (const pos of cells) {
    const { x, y } = point(pos, t);
    const l = x * GRID, r = l + GRID, top = y * GRID, b = top + GRID;
    graphic.drawRect(l, top, GRID, GRID);
    if (!cells.has(pos - width)) edges.push([l, top, r, top]);
    if (!cells.has(pos + width)) edges.push([l, b, r, b]);
    if (!x || !cells.has(pos - 1)) edges.push([l, top, l, b]);
    if (x === width - 1 || !cells.has(pos + 1)) edges.push([r, top, r, b]);
  }
  graphic.endFill().lineStyle(3, 0x249aff, 0.52);
  const spacing = GRID / 6;
  for (const pos of cells) {
    const { x, y } = point(pos, t);
    const left = x * GRID, top = y * GRID;
    for (let d = spacing / 2; d < GRID; d += spacing) {
      graphic.moveTo(left, top + d).lineTo(left + d, top);
      graphic.moveTo(left + d, top + GRID).lineTo(left + GRID, top + d);
    }
  }
  graphic.lineStyle(5, 0x00eaff, 1);
  for (const [x, y, x2, y2] of edges) graphic.moveTo(x, y).lineTo(x2, y2);
  graphic.lineStyle(0);
}

function drawWalls(graphic, t, seen, visible, balcony = balconyZone(t)) {
  const edges = [], joints = new Map();
  const width = mapWidth(t);
  function endpoint(x, y, axis, lit) {
    const key = y * (width + 1) + x;
    const joint = joints.get(key) ?? { axes: 0, lit: false };
    joint.axes |= axis;
    joint.lit ||= lit;
    joints.set(key, joint);
    return joint;
  }
  const openCliff = (x, y, side) => {
    if (!balcony) return false;
    const nx = x + (side === 2 ? 1 : side === 8 ? -1 : 0);
    const ny = y + (side === 4 ? 1 : side === 1 ? -1 : 0);
    if (nx < 0 || ny < 0 || nx >= width || ny >= mapHeight(t)) {
      return balcony.side === "left" ? side === 8 : side === 2;
    }
    return balcony.abyssCells.has(indexOf(nx, ny, t));
  };
  for (const pos of seen) {
    if (t.cells[pos] === "#") continue;
    const { x, y } = point(pos, t);
    const mask = wallMask(t, x, y), lit = visible.has(pos);
    for (const side of [1, 2, 4, 8]) {
      if (!(mask & side) || openCliff(x, y, side)) continue;
      const horizontal = side === 1 || side === 4;
      const sx = x + Number(side === 2), sy = y + Number(side === 4);
      const dx = Number(horizontal), dy = 1 - dx, axis = horizontal ? 1 : 2;
      edges.push({
        x: sx * GRID, y: sy * GRID, dx, dy, lit,
        start: endpoint(sx, sy, axis, lit), end: endpoint(sx + dx, sy + dy, axis, lit)
      });
    }
  }
  // Paint each layer across all edges so adjoining tiles share seamless corners.
  for (const width of [18, 12, 4]) {
    for (const { x, y, dx, dy, lit, start, end } of edges) {
      const strip = (offset, length, color) => graphic.beginFill(color)
        .drawRect(x + dx * offset - width / 2, y + dy * offset - width / 2,
          dx * length + width, dy * length + width).endFill();
      if (width === 18) strip(0, GRID, 0x050c12);
      else if (width === 12) strip(0, GRID, lit ? 0x7094a4 : 0x364e5c);
      else {
        if (start.axes === 3) strip(0, 24, start.lit ? 0xc3f7ff : 0x779ba8);
        if (end.axes === 3) strip(GRID - 24, 24, end.lit ? 0xc3f7ff : 0x779ba8);
      }
    }
  }
}

function makeBuildingFacadeTexture(width = 384, height = 512) {
  const surface = document.createElement("canvas");
  surface.width = width;
  surface.height = height;
  const ctx = surface.getContext("2d");

  // Deterministic pseudo-random helper so the facade looks consistent across renders.
  let seed = 1337;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Base dark brutalist concrete facade gradient (brighter at x=0 cliff edge, darker as it recedes).
  const base = ctx.createLinearGradient(0, 0, width, 0);
  base.addColorStop(0.0, "#24323d");
  base.addColorStop(0.28, "#1b2630");
  base.addColorStop(0.62, "#111920");
  base.addColorStop(1.0, "#09131b");
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, width, height);

  // Subtle concrete grain & weathering noise.
  for (let i = 0; i < 2400; i++) {
    const gx = rand() * width;
    const gy = rand() * height;
    const gw = 1 + rand() * 3;
    const gh = 1 + rand() * 2;
    const bright = rand() > 0.5;
    ctx.fillStyle = bright
      ? `rgba(170, 200, 215, ${(0.015 + rand() * 0.035).toFixed(3)})`
      : `rgba(4, 9, 14, ${(0.06 + rand() * 0.12).toFixed(3)})`;
    ctx.fillRect(gx, gy, gw, gh);
  }

  // Perspective-foreshortened floor-slab bands running vertically along the wall (x=0 is the cliff rim).
  // Spacing tightens slightly as x increases to simulate vertical building perspective.
  const slabs = [];
  let cursor = 0;
  let step = 62;
  while (cursor < width - 16) {
    slabs.push({ x: cursor, w: step });
    cursor += step;
    step = Math.max(24, step * 0.82);
  }

  // Draw recessed window bands and concrete panel ledges for each story.
  for (const [si, slab] of slabs.entries()) {
    const slabEdge = Math.max(5, Math.round(slab.w * 0.18));
    const winX = slab.x + slabEdge;
    const winW = Math.max(6, slab.w - slabEdge - 4);
    const depthFade = 1 - slab.x / width;

    // Projecting concrete floor-slab rib.
    ctx.fillStyle = `rgba(54, 74, 88, ${(0.55 * depthFade).toFixed(3)})`;
    ctx.fillRect(slab.x, 0, slabEdge, height);
    // Warm/cool edge highlight facing the abyss light.
    ctx.fillStyle = `rgba(165, 198, 214, ${(0.28 * depthFade).toFixed(3)})`;
    ctx.fillRect(slab.x, 0, 2, height);
    // Cast shadow beneath each slab overhang.
    ctx.fillStyle = `rgba(3, 8, 12, ${(0.62 * depthFade).toFixed(3)})`;
    ctx.fillRect(slab.x + slabEdge, 0, Math.max(2, Math.round(slabEdge * 0.65)), height);

    // Recessed tinted glass window strip broken into individual bays.
    const bayH = 32;
    const mullionH = 4;
    for (let y = 0; y < height; y += bayH) {
      const r = rand();
      // Skip occasional bays for solid concrete mechanical/service panels.
      if (r < 0.22) {
        ctx.fillStyle = `rgba(26, 38, 48, ${(0.75 * depthFade).toFixed(3)})`;
        ctx.fillRect(winX, y + 2, winW, bayH - mullionH);
        // Subtle horizontal ventilation louvers.
        for (let ly = y + 6; ly < y + bayH - mullionH - 2; ly += 4) {
          ctx.fillStyle = `rgba(5, 10, 15, ${(0.55 * depthFade).toFixed(3)})`;
          ctx.fillRect(winX + 2, ly, Math.max(2, winW - 4), 1.5);
        }
        continue;
      }

      // Dark reflective glass pane.
      ctx.fillStyle = `rgba(9, 17, 24, ${(0.88 * depthFade).toFixed(3)})`;
      ctx.fillRect(winX, y + 2, winW, bayH - mullionH);

      // Faint diagonal glass reflection catching the Night City glow.
      ctx.fillStyle = `rgba(105, 165, 190, ${(0.07 * depthFade).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(winX, y + 2);
      ctx.lineTo(winX + winW * 0.6, y + 2);
      ctx.lineTo(winX + winW * 0.25, y + bayH - mullionH + 2);
      ctx.lineTo(winX, y + bayH - mullionH + 2);
      ctx.closePath();
      ctx.fill();

      // Occasional dim interior window lights (muted cyan / amber / pale slate).
      if (r > 0.84) {
        const isAmber = r > 0.93;
        const glow = isAmber
          ? `rgba(235, 158, 72, ${(0.18 + rand() * 0.22) * depthFade})`
          : `rgba(76, 212, 232, ${(0.15 + rand() * 0.20) * depthFade})`;
        ctx.fillStyle = glow;
        ctx.fillRect(winX + 2, y + 4, Math.max(2, winW - 4), Math.max(4, bayH - mullionH - 4));
        // Thin interior blind line for scale.
        ctx.fillStyle = `rgba(6, 12, 18, ${(0.45 * depthFade).toFixed(3)})`;
        ctx.fillRect(winX + 2, y + Math.round(bayH * 0.5), Math.max(2, winW - 4), 1.5);
      }

      // Subtle dark vertical mullions splitting taller window bays.
      if (si < 2) {
        ctx.fillStyle = `rgba(4, 9, 14, ${(0.6 * depthFade).toFixed(3)})`;
        ctx.fillRect(winX, y + Math.round(bayH * 0.5), winW, 1);
      }
    }
  }

  // Heavy horizontal concrete pilasters dividing the facade into structural sections (tileable at y=0/height).
  const pilasterStep = 128;
  for (let y = 0; y < height; y += pilasterStep) {
    ctx.fillStyle = "rgba(38, 52, 62, 0.72)";
    ctx.fillRect(0, y, width, 12);
    ctx.fillStyle = "rgba(155, 188, 204, 0.18)";
    ctx.fillRect(0, y, width, 2);
    ctx.fillStyle = "rgba(3, 8, 12, 0.65)";
    ctx.fillRect(0, y + 12, width, 4);
    // Subtle vertical conduit pipe along the pilaster.
    ctx.fillStyle = "rgba(14, 22, 28, 0.85)";
    ctx.fillRect(0, y + 4, width, 2);
  }

  // Subtle grime / rainwater streaks running along the wall into the abyss.
  for (let i = 0; i < 36; i++) {
    const sy = rand() * height;
    const len = 40 + rand() * (width * 0.55);
    const sh = 1 + rand() * 3.5;
    const streak = ctx.createLinearGradient(0, sy, len, sy);
    streak.addColorStop(0, "rgba(3, 7, 12, 0.28)");
    streak.addColorStop(1, "rgba(3, 7, 12, 0)");
    ctx.fillStyle = streak;
    ctx.fillRect(0, sy, len, sh);
  }

  // Smooth nonlinear fade to black (#09131b) across the width to simulate vertical height & depth.
  const fade = ctx.createLinearGradient(0, 0, width, 0);
  fade.addColorStop(0.0, "rgba(9, 19, 27, 0.0)");
  fade.addColorStop(0.22, "rgba(9, 19, 27, 0.18)");
  fade.addColorStop(0.48, "rgba(9, 19, 27, 0.52)");
  fade.addColorStop(0.76, "rgba(9, 19, 27, 0.86)");
  fade.addColorStop(1.0, "rgba(9, 19, 27, 1.0)");
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, width, height);

  return PIXI.Texture.from(surface);
}

class BalconyFacade {
  constructor() {
    this.texture = makeBuildingFacadeTexture(384, 512);
    this.root = new PIXI.Container();
    this.root.eventMode = "none";
    this.mask = new PIXI.Graphics();
    this.sprite = new PIXI.TilingSprite(this.texture, 384, 512);
    this.sprite.eventMode = "none";
    this.sprite.mask = this.mask;
    this.edgeGfx = new PIXI.Graphics();
    this.edgeGfx.eventMode = "none";
    this.root.addChild(this.mask, this.sprite, this.edgeGfx);
  }

  update(t, balcony) {
    if (!balcony || !t?.navi) {
      this.root.visible = false;
      return;
    }
    const width = mapWidth(t), height = mapHeight(t);
    const leftSide = balcony.side === "left";
    const dir = leftSide ? -1 : 1; // outward into the precipice
    const facadeWidth = GRID * 3.5;
    const edgeX = balcony.ledgeX * GRID;
    const totalH = height * GRID;
    const inwardStartX = leftSide ? balcony.ledgeX : Math.max(0, balcony.ledgeX - 4);
    const inwardEndX = leftSide ? Math.min(width - 1, balcony.ledgeX + 3) : balcony.ledgeX - 1;

    // Mask strictly to '#' wall cells flanking the balcony so playable floor tiles are never covered.
    const mask = this.mask.clear();
    const edgeGfx = this.edgeGfx.clear();
    let hasWall = false;
    const maskRuns = [];
    for (let y = balcony.top; y <= balcony.bottom; y++) {
      let runStart = null;
      for (let x = inwardStartX; x <= inwardEndX; x++) {
        const pos = indexOf(x, y, t);
        const isWall = t.cells[pos] === "#";
        if (isWall && runStart === null) runStart = x;
        if ((!isWall || x === inwardEndX) && runStart !== null) {
          const endX = isWall ? x : x - 1;
          maskRuns.push([runStart * GRID, y * GRID, (endX - runStart + 1) * GRID, GRID]);
          runStart = null;
          hasWall = true;
        }
      }
    }
    if (!hasWall) {
      this.root.visible = false;
      return;
    }
    this.root.visible = true;
    mask.beginFill(0xffffff);
    for (const [rx, ry, rw, rh] of maskRuns) mask.drawRect(rx, ry, rw, rh);
    mask.endFill();

    // Position the tiling facade sprite anchored to the cliff edge (mirrored if balcony is on the right).
    this.sprite.width = facadeWidth;
    this.sprite.height = totalH;
    this.sprite.tileScale.set(1, 1);
    if (leftSide) {
      this.sprite.scale.x = 1;
      this.sprite.position.set(edgeX, 0);
    } else {
      this.sprite.scale.x = -1;
      this.sprite.position.set(edgeX, 0);
    }

    // Continuous weathered concrete cornice/parapet rim & soft drop shadow along the flanking '#' wall.
    const wallEdgeCol = leftSide ? balcony.ledgeX : balcony.ledgeX - 1;
    const shadowSteps = 6;
    const shadowWidth = GRID * 0.55;
    const stepW = shadowWidth / shadowSteps;
    for (let y = balcony.top; y <= balcony.bottom; y++) {
      const pos = indexOf(wallEdgeCol, y, t);
      if (t.cells[pos] !== "#") continue;
      const py = y * GRID;
      for (let i = 0; i < shadowSteps; i++) {
        const sx = leftSide ? edgeX - (i + 1) * stepW : edgeX + i * stepW;
        const alpha = 0.14 * (1 - i / shadowSteps);
        edgeGfx.lineStyle(0).beginFill(0x02060a, alpha).drawRect(sx, py, stepW + 0.5, GRID).endFill();
      }
      // Thick brutalist parapet slab along the facade wall.
      edgeGfx.lineStyle(0).beginFill(0x111a21).drawRect(edgeX - 7, py, 14, GRID).endFill();
      edgeGfx.beginFill(0x55646d).drawRect(edgeX - 3, py, 6, GRID).endFill();
      const lipX = leftSide ? edgeX + 2 : edgeX - 4;
      edgeGfx.beginFill(0x9cb4c0, 0.55).drawRect(lipX, py, 2, GRID).endFill();
      // Subtle structural buttress ticks every tile along the parapet.
      edgeGfx.beginFill(0x28363f).drawRect(edgeX - 6, py + GRID * 0.5 - 3, 12, 6).endFill();
    }

    // Subtle red-orange bounce light glow near the top/bottom corners of the balcony bay.
    const gun = t.navi;
    const glowTop = Math.max(0, gun.y * GRID - GRID * 0.65);
    const glowBottom = Math.min(totalH, (gun.y + gun.height) * GRID + GRID * 0.65);
    const glowH = GRID * 0.9;
    const glowW = GRID * 0.7;
    for (const [gy, sign] of [[glowTop, -1], [glowBottom, 1]]) {
      const steps = 6;
      for (let i = 0; i < steps; i++) {
        const a = 0.12 * (1 - i / steps);
        const h = glowH / steps;
        const y0 = sign < 0 ? gy - (i + 1) * h : gy + i * h;
        const x0 = leftSide ? edgeX : edgeX - glowW;
        edgeGfx.beginFill(0xff3818, a).drawRect(x0, y0, glowW, h + 0.5).endFill();
      }
    }
  }

  destroy() {
    if (!this.root.destroyed) this.root.destroy({ children: true });
    if (!this.texture.destroyed) this.texture.destroy(true);
  }
}

function drawBalcony(graphic, t, seen, balcony) {
  if (!balcony || !t.navi) return;
  const gun = t.navi;
  const width = mapWidth(t), height = mapHeight(t);
  const leftSide = balcony.side === "left";
  const dir = leftSide ? -1 : 1; // points outward into the precipice
  const topPx = balcony.top * GRID;
  const bottomPx = (balcony.bottom + 1) * GRID;
  const bayTop = gun.y * GRID;
  const bayBottom = (gun.y + gun.height) * GRID;

  // Concrete balcony ledge curb & cast drop shadow along every walkable edge facing the precipice.
  const isAbyss = (x, y) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return true;
    return balcony.abyssCells.has(indexOf(x, y, t));
  };
  const edgeSegments = [];
  for (let y = balcony.top; y <= balcony.bottom; y++) {
    for (let x = Math.max(0, gun.x - 1); x <= Math.min(width - 1, gun.x + gun.width); x++) {
      const pos = indexOf(x, y, t);
      if (t.cells[pos] === "#" || balcony.abyssCells.has(pos) || !seen.has(pos)) continue;
      const nx = x + dir;
      if (!isAbyss(nx, y)) continue;
      const lx = (leftSide ? x : x + 1) * GRID;
      edgeSegments.push({ x: lx, y: y * GRID, inBay: y >= gun.y && y < gun.y + gun.height });
    }
  }

  // Smooth multi-step cast shadow falling off the concrete edge onto the city below.
  const shadowSteps = 8;
  const shadowWidth = GRID * 0.9;
  const stepW = shadowWidth / shadowSteps;
  for (const { x, y } of edgeSegments) {
    for (let i = 0; i < shadowSteps; i++) {
      const sx = leftSide ? x - (i + 1) * stepW : x + i * stepW;
      const alpha = 0.08 * (1 - i / shadowSteps);
      graphic.lineStyle(0).beginFill(0x02070c, alpha).drawRect(sx, y, stepW + 0.5, GRID).endFill();
    }
  }

  // Weathered concrete slab edge, warm top lip, guardrail posts, and dock chevrons.
  for (const { x, y, inBay } of edgeSegments) {
    graphic.lineStyle(0).beginFill(0x161f24).drawRect(x - 6, y, 12, GRID).endFill();
    graphic.beginFill(0x6e7879).drawRect(x - 3, y, 6, GRID).endFill();
    const lipX = leftSide ? x + 2 : x - 4;
    graphic.beginFill(0xc2b29c, 0.78).drawRect(lipX, y, 2, GRID).endFill();
    if (!inBay) {
      graphic.lineStyle(2, 0x26343c).moveTo(x, y + 6).lineTo(x, y + GRID - 6);
      graphic.lineStyle(0).beginFill(0x8fa3ad);
      for (const py of [y + 12, y + GRID / 2, y + GRID - 12]) graphic.drawRect(x - 4, py - 3, 8, 6);
      graphic.endFill();
    } else {
      graphic.lineStyle(0).beginFill(0xff8c2b, 0.75);
      for (let off = 6; off < GRID; off += 24) graphic.drawRect(x - 2, y + off, 4, 12);
      graphic.endFill();
    }
  }

  // Iconic Trauma Team glowing red laser perimeter along the balcony deck framing the AV bay.
  const deckX = leftSide ? (gun.x + gun.width) * GRID + 10 : gun.x * GRID - 10;
  const lineTop = Math.max(topPx, bayTop - GRID * 0.65);
  const lineBottom = Math.min(bottomPx, bayBottom + GRID * 0.65);
  const lineBack = deckX - dir * GRID * 1.45;
  const laserPoints = [[lineBack, lineTop], [deckX, lineTop], [deckX, lineBottom], [lineBack, lineBottom]];
  const drawPolyline = () => {
    graphic.moveTo(laserPoints[0][0], laserPoints[0][1]);
    for (let i = 1; i < laserPoints.length; i++) graphic.lineTo(laserPoints[i][0], laserPoints[i][1]);
  };
  graphic.lineStyle(12, 0xff2210, 0.22);
  drawPolyline();
  graphic.lineStyle(3.5, 0xff4620, 0.94);
  drawPolyline();
  graphic.lineStyle(1.2, 0xffd0a6, 0.85);
  drawPolyline();

  // Dashed holographic red-orange caution strip flanking the open bay edge.
  const dashX = deckX - dir * 16;
  graphic.lineStyle(0);
  for (let y = lineTop + 8; y < lineBottom - 8; y += 16) {
    graphic.beginFill(0xff3d18, 0.82)
      .drawPolygon([dashX - 4, y, dashX + 4, y - 3, dashX + 4, y + 5, dashX - 4, y + 8])
      .endFill();
  }
}

const TRAFFIC_NAVI_SRC = "systems/trauma-team/solo/assets/navi-civile.png";

const TRAFFIC_TINTS = [
  0x5ef2ff, // cyan
  0xff6b5a, // coral red
  0xffe484, // amber gold
  0xb894ff, // violet
  0x7dff9e, // emerald
  0xff7ec3, // neon pink
  0x78aaff, // electric blue
  0xffa352, // orange
  0xffffff, // natural
  0xc4ecff  // ice blue
];

const TRAFFIC_TRAIL_COLORS = [
  0x4ee8ff, // cyan
  0xff4a36, // red
  0xffc966, // amber
  0xb080ff, // violet
  0x55ffaa, // mint
  0xff5ca8, // magenta
  0x5a9eff, // electric blue
  0xff7e36, // orange
  0xff3f2e, // crimson
  0xdcf6ff  // ice white
];

const GOLDEN_ANGLE = 2.399963229728653;
const FLIGHT_TRAFFIC = Array.from({ length: 3 }, (_, i) => ({
  angle: (i * GOLDEN_ANGLE + 0.4) % (Math.PI * 2),
  offset: (((i * 0.61803398875 + 0.17) % 1) * 2 - 1) * 0.78,
  speed: (0.045 + (i % 4) * 0.022) / 2.5,
  phase: (i / 3 + 0.12) % 1,
  tail: 58 + (i % 4) * 28,
  height: 30 + (i % 4) * 8,
  alpha: 0.56 + (i % 4) * 0.1,
  tint: TRAFFIC_TINTS[(i * 3) % TRAFFIC_TINTS.length],
  color: TRAFFIC_TRAIL_COLORS[(i * 3) % TRAFFIC_TRAIL_COLORS.length]
}));

export const NAVI_IMG_RATIO = 725 / 1564;
const NAVI_PODS = [
  { u: -0.39, v: -0.295, phase: 0.0 },
  { u:  0.39, v: -0.295, phase: 1.7 },
  { u: -0.43, v:  0.34,  phase: 3.1 },
  { u:  0.43, v:  0.34,  phase: 4.5 }
];

const DUST_SEEDS = Array.from({ length: 42 }, (_, i) => ({
  angle: (i / 42) * Math.PI * 2,
  jitter: (((i * 0.61803398875) % 1) - 0.5) * 0.22,
  speed: 0.40 + (i % 5) * 0.10,
  phase: (i * 0.37) % 1,
  reach: 96 + (i % 4) * 38,
  size: 52 + (i % 3) * 26,
  spin: (i % 2 === 0 ? 1 : -1) * (0.30 + (i % 3) * 0.18),
  tint: i % 3 === 0 ? 0xbedee9 : 0xacb9c3
}));

function naviSpriteRect(gun) {
  const b = naviBounds(gun);
  const boxW = b.width * GRID * NAVI_SCALE;
  const boxH = b.height * GRID * NAVI_SCALE;
  const cx = b.x + (b.width * GRID) / 2;
  const cy = b.y + (b.height * GRID) / 2;
  const width = Math.min(boxW, boxH * NAVI_IMG_RATIO);
  const height = width / NAVI_IMG_RATIO;
  return { cx, cy, x: cx - width / 2, y: cy - height / 2, width, height };
}

function makeRadialTexture(size, stops) {
  const surface = document.createElement("canvas");
  surface.width = surface.height = size;
  const ctx = surface.getContext("2d");
  const r = size / 2;
  const grad = ctx.createRadialGradient(r, r, 0, r, r, r);
  for (const [offset, color] of stops) grad.addColorStop(offset, color);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return PIXI.Texture.from(surface);
}

function makeDustTexture(size = 128) {
  const surface = document.createElement("canvas");
  surface.width = surface.height = size;
  const ctx = surface.getContext("2d");
  const blobs = [
    [0.50, 0.50, 0.44, 0.28],
    [0.34, 0.44, 0.28, 0.22],
    [0.64, 0.56, 0.30, 0.20],
    [0.46, 0.66, 0.26, 0.18],
    [0.58, 0.36, 0.24, 0.16]
  ];
  for (const [bx, by, br, alpha] of blobs) {
    const x = bx * size, y = by * size, r = br * size;
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, "rgba(220,234,242," + alpha + ")");
    grad.addColorStop(0.55, "rgba(175,196,210," + (alpha * 0.55) + ")");
    grad.addColorStop(1, "rgba(150,175,190,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  return PIXI.Texture.from(surface);
}

class FlightFx {
  constructor() {
    this.textures = {
      cyan: makeRadialTexture(128, [
        [0.0, "rgba(235,255,255,0.95)"],
        [0.2, "rgba(95,240,255,0.78)"],
        [0.52, "rgba(20,165,255,0.28)"],
        [1.0, "rgba(8,90,190,0)"]
      ]),
      red: makeRadialTexture(128, [
        [0.0, "rgba(255,220,200,0.95)"],
        [0.28, "rgba(255,68,36,0.72)"],
        [0.65, "rgba(255,30,12,0.22)"],
        [1.0, "rgba(180,10,0,0)"]
      ]),
      amber: makeRadialTexture(64, [
        [0.0, "rgba(255,246,205,0.95)"],
        [0.35, "rgba(255,175,40,0.68)"],
        [1.0, "rgba(255,120,0,0)"]
      ]),
      shadow: makeRadialTexture(128, [
        [0.0, "rgba(0,3,8,0.68)"],
        [0.55, "rgba(0,3,8,0.34)"],
        [1.0, "rgba(0,3,8,0)"]
      ]),
      dust: makeDustTexture(128)
    };
    const add = PIXI.BLEND_MODES?.ADD ?? "add";
    const sprite = (tex, blend) => {
      const s = new PIXI.Sprite(tex);
      s.anchor.set(0.5);
      if (blend != null) s.blendMode = blend;
      return s;
    };

    this.root = new PIXI.Container();
    this.root.eventMode = "none";

    // Distant night-city air traffic (masked to the abyss: multi-angle navi-civile + layered light trails)
    this.trafficContainer = new PIXI.Container();
    this.trafficContainer.eventMode = "none";
    this.trafficMask = new PIXI.Graphics();
    this.trafficContainer.mask = this.trafficMask;
    this.trafficGfx = new PIXI.Graphics();
    this.trafficGfx.blendMode = add;
    this.trafficLayer = new PIXI.Container();
    this.trafficLayer.eventMode = "none";
    this.trafficNaviTexture = PIXI.Texture.from(TRAFFIC_NAVI_SRC);
    this.trafficSprites = FLIGHT_TRAFFIC.map(lane => {
      const s = new PIXI.Sprite(this.trafficNaviTexture);
      s.anchor.set(0.5);
      s.tint = lane.tint;
      s.alpha = lane.alpha;
      s.rotation = lane.angle + Math.PI / 2;
      this.trafficLayer.addChild(s);
      return s;
    });
    this.trafficContainer.addChild(this.trafficGfx, this.trafficLayer);
    this.root.addChild(this.trafficMask, this.trafficContainer);

    // Dynamic hover shadow beneath the Navi
    this.shadow = sprite(this.textures.shadow);
    this.root.addChild(this.shadow);

    // Outward-blown dust / wind mist puffs
    this.dust = DUST_SEEDS.map(() => {
      const s = sprite(this.textures.dust);
      this.root.addChild(s);
      return s;
    });

    // Four corner VTOL reactor light glows spilling out from beneath the 4 square pods
    this.pods = NAVI_PODS.map(() => {
      const halo = sprite(this.textures.cyan, add);
      const glow = sprite(this.textures.cyan, add);
      this.root.addChild(halo, glow);
      return { halo, glow };
    });

    // Trauma Team red roof beacon bar and rear amber marker lights
    this.beacon = sprite(this.textures.red, add);
    this.markers = [sprite(this.textures.amber, add), sprite(this.textures.amber, add)];
    this.root.addChild(this.beacon, ...this.markers);
  }

  update(t, balcony, elapsedMs = 0) {
    if (!balcony || !t.navi) {
      this.root.visible = false;
      return;
    }
    this.root.visible = true;
    const gun = t.navi;
    const width = mapWidth(t), height = mapHeight(t);
    const leftSide = balcony.side === "left";
    const dir = leftSide ? -1 : 1;
    const zoneLeft = leftSide ? 0 : gun.x * GRID;
    const zoneRight = leftSide ? balcony.ledgeX * GRID : width * GRID;
    const zoneW = Math.max(GRID, zoneRight - zoneLeft);
    const zoneH = height * GRID;
    const sec = elapsedMs / 1000;
    const rect = naviSpriteRect(gun);
    const { width: nw, height: nh } = rect;
    const hoverX = Math.sin(sec * 1.15) * 3.5;
    const hoverY = Math.cos(sec * 0.92) * 4.5 + Math.sin(sec * 1.85) * 1.2;
    const hoverRot = Math.sin(sec * 0.78) * 0.012;
    const cx = rect.cx + hoverX;
    const cy = rect.cy + hoverY;
    const cosR = Math.cos(hoverRot);
    const sinR = Math.sin(hoverRot);
    const hullPoint = (u, v) => {
      const lx = nw * u;
      const ly = nh * v;
      return [cx + lx * cosR - ly * sinR, cy + lx * sinR + ly * cosR];
    };

    // Keep distant traffic strictly clipped inside the precipice abyss rectangle.
    if (this.lastTrafficZone !== `${zoneLeft}:${zoneW}:${zoneH}`) {
      this.lastTrafficZone = `${zoneLeft}:${zoneW}:${zoneH}`;
      this.trafficMask.clear().beginFill(0xffffff).drawRect(zoneLeft, 0, zoneW, zoneH).endFill();
    }

    // Distant Night City air-traffic: tinted navi-civile flying at varied angles with layered thruster trails.
    const g = this.trafficGfx.clear();
    const midX = zoneLeft + zoneW / 2;
    const midY = zoneH / 2;
    const halfDiag = Math.hypot(zoneW, zoneH) / 2;
    const trailSteps = 7;

    for (const [i, lane] of FLIGHT_TRAFFIC.entries()) {
      const dx = Math.cos(lane.angle);
      const dy = Math.sin(lane.angle);
      const px = -dy;
      const py = dx;
      const halfSpan = (Math.abs(px) * zoneW + Math.abs(py) * zoneH) * 0.42;
      const baseX = midX + px * lane.offset * halfSpan;
      const baseY = midY + py * lane.offset * halfSpan;
      const margin = lane.height + lane.tail + 24;
      const travelSpan = (halfDiag + margin) * 2 * 2.5;
      const travel = (lane.phase + sec * lane.speed) % 1;
      const dist = (travel - 0.5) * travelSpan;
      const x = baseX + dx * dist;
      const y = baseY + dy * dist;

      const sprite = this.trafficSprites[i];
      const tex = sprite.texture;
      const valid = tex?.height > 0 && (!tex.baseTexture || tex.baseTexture.valid);
      const shipW = valid ? lane.height * (tex.width / tex.height) : lane.height * 0.4;
      if (valid) {
        sprite.visible = true;
        sprite.position.set(x, y);
        sprite.height = lane.height;
        sprite.width = shipW;
        sprite.rotation = lane.angle + Math.PI / 2;
      } else {
        sprite.visible = false;
      }

      const rearOffset = lane.height * 0.45;
      const frontOffset = lane.height * 0.47;
      const rearX = x - dx * rearOffset;
      const rearY = y - dy * rearOffset;
      const depthAlpha = lane.alpha;
      const sideSep = shipW * 0.28;

      // Dual tapered glowing thruster streams (wide soft bloom + crisp inner core)
      for (const side of [-1, 1]) {
        const sx = rearX + px * sideSep * side;
        const sy = rearY + py * sideSep * side;
        for (let step = 0; step < trailSteps; step++) {
          const t0 = step / trailSteps;
          const t1 = (step + 1) / trailSteps;
          const fade = (1 - t0) ** 1.55;
          const x0 = sx - dx * (t0 * lane.tail);
          const y0 = sy - dy * (t0 * lane.tail);
          const x1 = sx - dx * (t1 * lane.tail);
          const y1 = sy - dy * (t1 * lane.tail);
          g.lineStyle(5.5 * (1 - t0 * 0.65), lane.color, 0.22 * fade * depthAlpha)
            .moveTo(x0, y0).lineTo(x1, y1);
          g.lineStyle(2.0 * (1 - t0 * 0.55), lane.color, 0.58 * fade * depthAlpha)
            .moveTo(x0, y0).lineTo(x1, y1);
          if (step < 3) {
            g.lineStyle(1.0, 0xfff6ea, 0.45 * (1 - step / 3) * depthAlpha)
              .moveTo(x0, y0).lineTo(x1, y1);
          }
        }
        g.lineStyle(0)
          .beginFill(lane.color, 0.34 * depthAlpha).drawCircle(sx, sy, 3.6).endFill()
          .beginFill(0xfff5ea, 0.85 * depthAlpha).drawCircle(sx, sy, 1.3).endFill();
      }

      // Rear horizontal light bar halo connecting the twin thrusters
      g.lineStyle(3.2, lane.color, 0.42 * depthAlpha)
        .moveTo(rearX - px * sideSep, rearY - py * sideSep)
        .lineTo(rearX + px * sideSep, rearY + py * sideSep);
      g.lineStyle(1.1, 0xfff2e8, 0.72 * depthAlpha)
        .moveTo(rearX - px * sideSep * 0.85, rearY - py * sideSep * 0.85)
        .lineTo(rearX + px * sideSep * 0.85, rearY + py * sideSep * 0.85);

      // Subtle warm twin headlights and soft forward sheen at the nose
      const frontX = x + dx * frontOffset;
      const frontY = y + dy * frontOffset;
      const noseSep = shipW * 0.2;
      for (const side of [-1, 1]) {
        const hx = frontX + px * noseSep * side;
        const hy = frontY + py * noseSep * side;
        g.lineStyle(2.2, 0xffe9c2, 0.14 * depthAlpha)
          .moveTo(hx, hy).lineTo(hx + dx * (lane.height * 0.32), hy + dy * (lane.height * 0.32));
        g.lineStyle(0)
          .beginFill(0xffe6b8, 0.26 * depthAlpha).drawCircle(hx, hy, 2.8).endFill()
          .beginFill(0xfffaf0, 0.82 * depthAlpha).drawCircle(hx, hy, 1.1).endFill();
      }
    }

    // Dynamic soft drop shadow projected into the abyss beneath the hull (subtly delayed for altitude parallax).
    this.shadow.position.set(rect.cx + dir * 32 + hoverX * 1.45, rect.cy + 28 + hoverY * 1.45);
    this.shadow.rotation = hoverRot * 0.6;
    this.shadow.width = nw * (1.42 + hoverY * 0.004);
    this.shadow.height = nh * (1.06 + hoverY * 0.004);
    this.shadow.alpha = 0.72 + Math.sin(sec * 1.15) * 0.07;

    // Balanced dust / wind wash pushed outward 360° around the entire Navi hull.
    for (const [i, cfg] of DUST_SEEDS.entries()) {
      const angle = cfg.angle + cfg.jitter;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const baseX = cx + cos * (nw * 0.42);
      const baseY = cy + sin * (nh * 0.42);
      const life = (cfg.phase + sec * cfg.speed) % 1;
      const burst = 1 - (1 - life) ** 1.55;
      const dist = burst * cfg.reach * (1 + 0.12 * Math.sin(sec * 3.2 + i));
      const puff = this.dust[i];
      puff.position.set(baseX + cos * dist, baseY + sin * dist);
      const scale = (cfg.size / 128) * (0.52 + life * 1.8);
      puff.scale.set(scale);
      puff.rotation = cfg.spin * sec + i;
      puff.tint = cfg.tint;
      const fadeIn = Math.min(1, life / 0.15);
      const fadeOut = (1 - life) ** 1.4;
      puff.alpha = 0.44 * fadeIn * fadeOut;
    }

    // Soft cyan reactor light spilling out from directly beneath the 4 square thruster pods.
    for (const [i, pod] of NAVI_PODS.entries()) {
      const [px, py] = hullPoint(pod.u, pod.v);
      const flicker = 0.82 + 0.12 * Math.sin(sec * 12.5 + pod.phase) + 0.06 * Math.sin(sec * 24.7 + i * 2.1);
      const { halo, glow } = this.pods[i];

      halo.position.set(px, py);
      halo.width = 112 * flicker;
      halo.height = 112 * flicker;
      halo.alpha = 0.46 * flicker;

      glow.position.set(px, py);
      glow.width = 58 * flicker;
      glow.height = 58 * flicker;
      glow.alpha = 0.38 * flicker;
    }

    // Trauma Team red-orange roof beacon strip behind the cockpit.
    const beaconPulse = 0.5 + 0.5 * Math.sin(sec * 5.2);
    const [bx, by] = hullPoint(0, -0.255);
    this.beacon.position.set(bx, by);
    this.beacon.rotation = hoverRot;
    this.beacon.width = nw * (0.58 + beaconPulse * 0.18);
    this.beacon.height = 38 + beaconPulse * 14;
    this.beacon.alpha = 0.28 + beaconPulse * 0.48;

    // Built-in amber rear corner navigation lights.
    const markerPulse = 0.5 + 0.5 * Math.sin(sec * 4.1 + 1.2);
    for (const [i, side] of [-1, 1].entries()) {
      const m = this.markers[i];
      const [mx, my] = hullPoint(side * 0.41, 0.375);
      m.position.set(mx, my);
      m.width = m.height = 22 + markerPulse * 10;
      m.alpha = 0.35 + markerPulse * 0.55;
    }
    return { x: hoverX, y: hoverY, rot: hoverRot };
  }

  destroy() {
    if (!this.root.destroyed) this.root.destroy({ children: true });
    for (const tex of Object.values(this.textures)) {
      if (!tex.destroyed) tex.destroy(true);
    }
  }
}

function makeCanvasSprite(size, paint) {
  const surface = document.createElement("canvas");
  surface.width = surface.height = size;
  paint(surface.getContext("2d"), size);
  return surface;
}

function makeRadialCanvas(size, stops) {
  return makeCanvasSprite(size, (ctx, s) => {
    const r = s / 2;
    const grad = ctx.createRadialGradient(r, r, 0, r, r, r);
    for (const [offset, color] of stops) grad.addColorStop(offset, color);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, s, s);
  });
}

function makeDustCanvas(size = 128) {
  return makeCanvasSprite(size, (ctx, s) => {
    const blobs = [
      [0.50, 0.50, 0.44, 0.28],
      [0.34, 0.44, 0.28, 0.22],
      [0.64, 0.56, 0.30, 0.20],
      [0.46, 0.66, 0.26, 0.18],
      [0.58, 0.36, 0.24, 0.16]
    ];
    for (const [bx, by, br, alpha] of blobs) {
      const x = bx * s, y = by * s, r = br * s;
      const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, "rgba(220,234,242," + alpha + ")");
      grad.addColorStop(0.55, "rgba(175,196,210," + (alpha * 0.55) + ")");
      grad.addColorStop(1, "rgba(150,175,190,0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, s, s);
    }
  });
}

export function startLandingNaviFx(backCanvas, frontCanvas) {
  const backCtx = backCanvas?.getContext?.("2d");
  const frontCtx = frontCanvas?.getContext?.("2d");
  if (!backCtx || !frontCtx) return () => {};

  const sprites = {
    cyan: makeRadialCanvas(128, [
      [0.0, "rgba(235,255,255,0.95)"],
      [0.2, "rgba(95,240,255,0.78)"],
      [0.52, "rgba(20,165,255,0.28)"],
      [1.0, "rgba(8,90,190,0)"]
    ]),
    red: makeRadialCanvas(128, [
      [0.0, "rgba(255,220,200,0.95)"],
      [0.28, "rgba(255,68,36,0.72)"],
      [0.65, "rgba(255,30,12,0.22)"],
      [1.0, "rgba(180,10,0,0)"]
    ]),
    amber: makeRadialCanvas(64, [
      [0.0, "rgba(255,246,205,0.95)"],
      [0.35, "rgba(255,175,40,0.68)"],
      [1.0, "rgba(255,120,0,0)"]
    ]),
    shadow: makeRadialCanvas(128, [
      [0.0, "rgba(0,3,8,0.68)"],
      [0.55, "rgba(0,3,8,0.34)"],
      [1.0, "rgba(0,3,8,0)"]
    ]),
    dust: makeDustCanvas(128)
  };

  const backScaleW = 3.4, backScaleH = 2.2;
  const frontScaleW = 1.6, frontScaleH = 1.4;
  const syncSize = (canvas, ctx) => {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
    const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    return { w, h };
  };

  const started = performance.now();
  const drawCentered = (ctx, img, x, y, w, h, alpha = 1, rot = 0) => {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    if (rot) ctx.rotate(rot);
    ctx.drawImage(img, -w / 2, -h / 2, w, h);
    ctx.restore();
  };

  const drawFrame = now => {
    const sec = (now - started) / 1000;
    const hoverX = Math.sin(sec * 1.15) * 0.012;
    const hoverY = Math.cos(sec * 0.92) * 0.014;
    const { w: bw, h: bh } = syncSize(backCanvas, backCtx);
    const nw = bw / backScaleW;
    const nh = bh / backScaleH;
    const bcx = bw / 2;
    const bcy = bh / 2;
    const unit = nh / 400;

    // Dynamic hover shadow beneath the Navi.
    drawCentered(
      backCtx,
      sprites.shadow,
      bcx + nw * (-0.1 + hoverX),
      bcy + nh * (0.07 + hoverY),
      nw * 1.42,
      nh * 1.06,
      0.72 + Math.sin(sec * 1.15) * 0.07
    );

    // Outward-blown dust / wind wash 360° around the hull.
    for (const [i, cfg] of DUST_SEEDS.entries()) {
      const angle = cfg.angle + cfg.jitter;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const baseX = bcx + cos * (nw * 0.42);
      const baseY = bcy + sin * (nh * 0.42);
      const life = (cfg.phase + sec * cfg.speed) % 1;
      const burst = 1 - (1 - life) ** 1.55;
      const dist = burst * cfg.reach * unit * (1 + 0.12 * Math.sin(sec * 3.2 + i));
      const size = cfg.size * unit * (0.52 + life * 1.8);
      const fadeIn = Math.min(1, life / 0.15);
      const fadeOut = (1 - life) ** 1.4;
      drawCentered(
        backCtx,
        sprites.dust,
        baseX + cos * dist,
        baseY + sin * dist,
        size,
        size,
        0.44 * fadeIn * fadeOut,
        cfg.spin * sec + i
      );
    }

    // Four corner VTOL cyan reactor light glows spilling beneath the 4 square pods.
    backCtx.globalCompositeOperation = "lighter";
    for (const [i, pod] of NAVI_PODS.entries()) {
      const px = bcx + nw * pod.u;
      const py = bcy + nh * pod.v;
      const flicker = 0.82 + 0.12 * Math.sin(sec * 12.5 + pod.phase) + 0.06 * Math.sin(sec * 24.7 + i * 2.1);
      const haloSize = 112 * unit * flicker;
      const glowSize = 58 * unit * flicker;
      drawCentered(backCtx, sprites.cyan, px, py, haloSize, haloSize, 0.48 * flicker);
      drawCentered(backCtx, sprites.cyan, px, py, glowSize, glowSize, 0.42 * flicker);
    }
    backCtx.globalCompositeOperation = "source-over";

    // Front layer: roof beacon strip, amber rear corner lights & subtle pod spill.
    const { w: fw, h: fh } = syncSize(frontCanvas, frontCtx);
    const fnw = fw / frontScaleW;
    const fnh = fh / frontScaleH;
    const fcx = fw / 2;
    const fcy = fh / 2;
    const funit = fnh / 400;
    frontCtx.globalCompositeOperation = "lighter";

    const beaconPulse = 0.5 + 0.5 * Math.sin(sec * 5.2);
    drawCentered(
      frontCtx,
      sprites.red,
      fcx,
      fcy + fnh * -0.255,
      fnw * (0.58 + beaconPulse * 0.18),
      (38 + beaconPulse * 14) * funit,
      0.28 + beaconPulse * 0.48
    );

    const markerPulse = 0.5 + 0.5 * Math.sin(sec * 4.1 + 1.2);
    const markerSize = (22 + markerPulse * 10) * funit;
    for (const side of [-1, 1]) {
      drawCentered(
        frontCtx,
        sprites.amber,
        fcx + fnw * side * 0.41,
        fcy + fnh * 0.375,
        markerSize,
        markerSize,
        0.35 + markerPulse * 0.55
      );
    }
    frontCtx.globalCompositeOperation = "source-over";
  };

  drawFrame(started);
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return () => {};

  let frameId = null;
  let stopped = false;
  const tick = now => {
    if (stopped || !backCanvas.isConnected) return;
    if (!document.hidden) drawFrame(now);
    frameId = requestAnimationFrame(tick);
  };
  frameId = requestAnimationFrame(tick);
  return () => {
    stopped = true;
    if (frameId != null) cancelAnimationFrame(frameId);
  };
}

function mapTiles(tactical, theme) {
  const tiles = [];
  const balcony = balconyZone(tactical);
  if (balcony && tactical.navi) {
    const gun = tactical.navi;
    const leftSide = balcony.side === "left";
    const bx = leftSide ? 0 : gun.x * GRID;
    const bw = leftSide ? (gun.x + gun.width) * GRID : (mapWidth(tactical) - gun.x) * GRID;
    const by = 0;
    const bh = mapHeight(tactical) * GRID;
    const wide = bw / bh > CITYSCAPE_RATIO;
    const width = wide ? bw : Math.round(bh * CITYSCAPE_RATIO);
    const height = wide ? Math.round(bw / CITYSCAPE_RATIO) : bh;
    const x = leftSide ? bx + bw - width : bx;
    const y = by + Math.round((bh - height) / 2);
    tiles.push({
      x, y, width, height, sort: -10, locked: true,
      texture: { src: CITYSCAPE_SRC, anchorX: 0, anchorY: 0 },
      flags: { [ID]: { terrain: true, balcony: true } }
    });
  }
  const tileAt = (name, x, y, sort) => ({
    x: x * GRID, y: y * GRID, width: GRID, height: GRID, sort, locked: true,
    texture: { src: "systems/trauma-team/solo/assets/terrain/" + theme + "-" + name + ".png", anchorX: 0, anchorY: 0 },
    flags: { [ID]: { terrain: true } }
  });
  const t = tactical;
  for (const [pos, kind] of tactical.cells.entries()) {
    if (kind === "#" || balcony?.abyssCells.has(pos)) continue;
    const { x, y } = point(pos,t);
    const mask = wallMask(t, x, y);
    tiles.push(tileAt(mask.toString(16), x, y, 0));
    if (kind === "c" || kind === "b") tiles.push(tileAt("obstacle", x, y, 1));
  }
  return tiles;
}

function topTexture(src, unitId) {
  if (CREW.some(unit => unit.id === unitId)) return "systems/trauma-team/solo/assets/" + unitId + "-secours-top.png";
  if (src?.includes("/solo/assets/gangs/")) return src;
  const match = /^systems\/trauma-team\/solo\/assets\/(rook|suture|echo|hostile|security|client)(?:-2070)?\.png$/.exec(src);
  if (!match) return src;
  const key = match[1] === "hostile" && /^hostile-[23]$/.test(unitId) ? "security" : match[1];
  return "systems/trauma-team/solo/assets/" + key + "-top.png";
}

function formation(t, unit) {
  if (!unit || unit.enemy || unit.hp <= 0) return { x: 0.5, y: 0.5 };
  const party = t.team.filter(member => member.hp > 0 && member.pos === unit.pos);
  const index = party.findIndex(member => member.id === unit.id);
  if (party.length === 2) return { x: index === 0 ? 0.94 : 0.06, y: 0.5 };
  if (party.length === 3) return [
    { x: 0.5, y: 0.96 }, { x: 0.94, y: 0.08 }, { x: 0.06, y: 0.08 }
  ][index];
  return { x: 0.5, y: 0.5 };
}

const VICTIM_ICON = "systems/trauma-team/solo/assets/victim.png";

function isGenericVictim(unit, tactical) {
  return unit?.number != null && !(unit.id === "client" && tactical.found);
}

function tokenNameMode(unit, tactical) {
  return unit.enemy || isGenericVictim(unit, tactical) ? CONST.TOKEN_DISPLAY_MODES.NONE : CONST.TOKEN_DISPLAY_MODES.ALWAYS;
}

function tokenSort(isVictim) {
  return isVictim ? 0 : 10;
}

function anchors(t, unit, rotation) {
  const slot = formation(t, unit);
  const radians = -rotation * Math.PI / 180;
  const dx = slot.x - 0.5, dy = slot.y - 0.5;
  return { x: 0.5 + dx * Math.cos(radians) - dy * Math.sin(radians), y: 0.5 + dx * Math.sin(radians) + dy * Math.cos(radians) };
}

function spriteCenter(unit, token, t) {
  const p = center(unit.pos,t), radians = token.rotation * Math.PI / 180;
  const dx = (0.5 - token.texture.anchorX) * GRID * SCALE, dy = (0.5 - token.texture.anchorY) * GRID * SCALE;
  return { x: p.x + dx * Math.cos(radians) - dy * Math.sin(radians), y: p.y + dx * Math.sin(radians) + dy * Math.cos(radians) };
}

function paintFacing() {
  if (document.hidden) return;
  return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}

// The grid reserves whole cells around the 1.5 × 3.5 token.
const NAVI_SCALE = 1.5;

export function naviBounds(gun) {
  return { x:(gun.x+0.25)*GRID, y:(gun.y+0.25)*GRID, width:1.5, height:3.5 };
}

export class NativeScene {
  constructor({ step, shot }) {
    this.step = step;
    this.shot = shot;
    this.previous = canvas.scene?.id;
    this.originalViewKnown = Boolean(this.previous);
  }

  get parked() {
    return game.scenes.find(doc => doc.getFlag(ID, "owner") === game.user.id);
  }

  token(unitId) {
    return this.scene?.tokens.find(doc => doc.getFlag(ID, "unit") === unitId);
  }

  async prepare(run, contract) {
    const current = this.parked;
    const tactical = run.tactical;
    resizeNavi(tactical);
    this.tactical = tactical;
    if (!tactical.terrainVersion) {
      for (const unit of units(tactical)) if (tactical.cells[unit.pos] === "c") tactical.cells[unit.pos] = ".";
      tactical.terrainVersion = 1;
    }
    const clients = tactical.victims ?? [{ id: "client", pos: tactical.client }];
    const members = [...units(tactical), ...(tactical.navi ? [tactical.navi] : []), ...clients];
    if (current?.getFlag(ID, "operation") === run.operation && current.getFlag(ID, "actorSheets") &&
        members.every(unit => current.tokens.some(token => token.getFlag(ID, "unit") === unit.id && token.actor))) {
      if (current.getFlag(ID, "terrainVersion") !== ART_VERSION) await this.upgradeTerrain(current, tactical, contract);
      const tokenUpdates = [];
      for (const token of current.tokens) {
        const unit = members.find(member => member.id === token.getFlag(ID, "unit"));
        if (!unit) continue;
        const displayName = tokenNameMode(unit, tactical);
        const update = {};
        if (token.displayName !== displayName) update.displayName = displayName;
        if (unit !== tactical.navi) {
          const sort = tokenSort(clients.includes(unit));
          if (token.sort !== sort) update.sort = sort;
        }
        if (Object.keys(update).length) tokenUpdates.push({ _id: token.id, ...update });
      }
      if (tokenUpdates.length) await current.updateEmbeddedDocuments("Token", tokenUpdates);
      return current;
    }
    const actors = await roster(tactical, contract);
    const tokens = members.map(unit => {
      const client = clients.includes(unit);
      const generic = isGenericVictim(unit, tactical);
      const actor = actors.get(client ? "client-" + contract.id : unit.profileId ? "enemy-" + unit.profileId : unit.id);
      if (unit === tactical.navi) return {
        name: actor.name, actorId: actor.id, actorLink: false, disposition: 1,
        ...naviBounds(unit),
        lockRotation: true, texture: { src: actor.img, fit: "contain", scaleX: NAVI_SCALE, scaleY: NAVI_SCALE },
        flags: { [ID]: { unit: unit.id } }, displayName: CONST.TOKEN_DISPLAY_MODES.ALWAYS
      };
      const { x, y } = point(unit.pos,tactical);
      const tokenSrc = generic ? VICTIM_ICON
        : client ? clientPortrait(contract)
        : unit.enemy && unit.sprite ? gangSprite(unit)
        : topTexture(actor.img, unit.id);
      return {
        name: generic ? "Victime " + unit.number : actor.name, actorId: actor.id, actorLink: false, x: x * GRID, y: y * GRID,
        rotation: unit.rotation ?? 0, lockRotation: false,
        texture: { src: tokenSrc, scaleX: SCALE, scaleY: SCALE }, bar1: { attribute: "derivedStats.hp" },
        disposition: unit.enemy ? -1 : client ? 0 : 1,
        sort: tokenSort(client),
        flags: { [ID]: { unit: unit.id } },
        displayBars: CONST.TOKEN_DISPLAY_MODES.NONE,
        displayName: tokenNameMode(unit, tactical),
        hidden: Boolean(unit.enemy || client)
      };
    });
    const data = {
      name: "Ligne rouge · " + contract.area, active: false, navigation: false, width: mapWidth(tactical) * GRID,
      height: mapHeight(tactical) * GRID, padding: 0, initialLevel: "defaultLevel0000",
      levels: [{ _id: "defaultLevel0000", name: "Étage opérationnel", background: { color: "#09131b" } }],
      grid: { type: CONST.GRID_TYPES.SQUARE, size: GRID, distance: 2, units: "m", alpha: 0.11, color: "#50676a" },
      tokenVision: false, fog: { mode: CONST.FOG_EXPLORATION_MODES.DISABLED },
      tokens, tiles: mapTiles(tactical, contract.theme), walls: mapWalls(tactical),
      flags: { [ID]: { owner: game.user.id, operation: run.operation, actorSheets: true, terrainVersion: ART_VERSION } }
    };
    const [scene] = await CONFIG.Scene.documentClass.createDocuments([data]);
    try {
      await this.initializeSheets(run, scene);
    } catch (error) {
      await scene.delete().catch(cleanup => console.warn(ID, cleanup));
      throw error;
    }
    if (current) {
      if (canvas.scene?.id === current.id) await this.restore();
      const combat = game.combats.find(doc => doc.scene?.id === current.id && doc.getFlag(ID, "operation"));
      if (combat) await combat.delete();
      await current.delete();
    }
    return scene;
  }

  async upgradeTerrain(scene, t, contract) {
    const tiles = scene.tiles.filter(tile => tile.getFlag(ID, "terrain")).map(tile => tile.id);
    if ([3, 4].includes(scene.getFlag(ID, "terrainVersion")) && tiles.length) {
      const transparent = new Set(mapWalls(t, scene.grid.size).filter(w => w.sight === 0).map(w => w.c.join(",")));
      const updates = scene.walls.filter(w => w.getFlag(ID, "terrain") && transparent.has(w.c.join(",")))
        .map(w => ({ _id: w.id, sight: 0, light: 0 }));
      if (updates.length) await scene.updateEmbeddedDocuments("Wall", updates);
      if (scene.getFlag(ID, "terrainVersion") === 3) await scene.updateEmbeddedDocuments("Tile", tiles.map(_id => ({ _id, "texture.anchorX": 0, "texture.anchorY": 0 })));
      await scene.setFlag(ID, "terrainVersion", ART_VERSION);
      return;
    }
    const oldWallKeys = new Set(mapWalls(t, scene.grid.size).map(wall => wall.c.join(",")));
    const walls = scene.walls.filter(wall => wall.getFlag(ID, "terrain") || oldWallKeys.has(wall.c.join(","))).map(wall => wall.id);
    const drawings = scene.drawings.filter(drawing => drawing.shape.type === "r" && drawing.strokeAlpha === 0 && drawing.fillAlpha === 0.65);
    const tileData = mapTiles(t, contract.theme);
    const wallData = mapWalls(t);
    await scene.update({ width: mapWidth(t) * GRID, height: mapHeight(t) * GRID, "grid.size": GRID, "grid.alpha": 0.11, "grid.color": "#50676a" });
    if (tiles.length) await scene.deleteEmbeddedDocuments("Tile", tiles);
    if (walls.length) await scene.deleteEmbeddedDocuments("Wall", walls);
    if (drawings.length) await scene.deleteEmbeddedDocuments("Drawing", drawings.map(item => item.id));
    await scene.createEmbeddedDocuments("Wall", wallData);
    await scene.createEmbeddedDocuments("Tile", tileData);
    await scene.updateEmbeddedDocuments("Token", scene.tokens.filter(token => token.getFlag(ID, "unit") !== "navi").map(token => ({
      _id: token.id, "texture.src": topTexture(token.texture.src, token.getFlag(ID, "unit")),
      "texture.scaleX": SCALE, "texture.scaleY": SCALE, lockRotation: false
    })));
    for (const token of scene.tokens) if (token.actor) await alignWeaponTable(weaponOf(token.actor));
    await scene.setFlag(ID, "terrainVersion", ART_VERSION);
  }

  async initializeSheets(run, scene) {
    const t = run.tactical;
    for (const token of scene.tokens) {
      const unit = units(t).find(entry => entry.id === token.getFlag(ID, "unit"));
      if (!unit) continue;
      const actor = token.actor;
      if (unit.kit && !token.actorLink) await applyKit(actor, unit.kit);
      const hp = actor.system.derivedStats.hp;
      const item = weaponOf(actor);
      if ((unit.supply ?? t.supply) === "ammo" && t.team.includes(unit) && item && !token.actorLink) {
        const rounds = item.getInstalledItems("ammo")[0];
        const capacity = item.system.magazine.value + item.getUpgradedMagazine();
        if (rounds) await rounds.update({ "system.amount": unit.reserve ?? (rounds.system.amount + capacity) });
      }
      if (t.sheetModel === 1) {
        await actor.update({ [HP]: Math.min(unit.hp, hp.max) });
        if (item) await item.update({ "system.magazine.value": Math.min(unit.ammo, item.system.magazine.max) });
      } else if (t.team.includes(unit) && unit.maxHp > 1 && t.round === 1 && unit.ammo == null) {
        const value = unit.hp === unit.maxHp ? hp.max : Math.min(unit.hp, hp.max);
        if (hp.value !== value) await actor.update({ [HP]: value });
      } else if (t.round > 1 || unit.hp < unit.maxHp || unit.ammo < unit.maxAmmo) {
        if (unit.hp < unit.maxHp) await actor.update({ [HP]: Math.round(hp.max * Math.max(0, unit.hp) / unit.maxHp) });
        if (item && unit.ammo < unit.maxAmmo) {
          await item.update({ "system.magazine.value": Math.round(item.system.magazine.max * unit.ammo / unit.maxAmmo) });
        }
      }
    }
  }

  read(tactical) {
    for (const unit of units(tactical)) {
      const actor = this.token(unit.id)?.actor;
      if (actor) readSheet(unit, actor);
    }
    if (tactical.navi) {
      const actor = this.token(tactical.navi.id)?.actor;
      if (actor) readSheet(tactical.navi, actor);
    }
    tactical.sheetModel = 1;
  }

  async pushObstacle(t, from, to) {
    const scene = this.scene;
    const start = point(from, t), end = point(to, t);
    const tile = scene.tiles.find(item => item.getFlag(ID, "terrain") && item.sort === 1
      && item.x === start.x * GRID && item.y === start.y * GRID);
    if (!tile) throw new Error("Obstacle introuvable sur la scène.");
    // Keep unchanged walls and any manually added walls intact.
    const wanted = new Map(mapWalls(t).map(wall => [wall.c.join(","), wall]));
    const remove = [];
    for (const wall of scene.walls) {
      if (!wall.getFlag(ID, "terrain")) continue;
      if (!wanted.delete(wall.c.join(","))) remove.push(wall.id);
    }
    if (remove.length) await scene.deleteEmbeddedDocuments("Wall", remove);
    if (wanted.size) await scene.createEmbeddedDocuments("Wall", [...wanted.values()]);
    await tile.update({ x: end.x * GRID, y: end.y * GRID });
  }

  async sync(run, contract) {
    const t = run.tactical;
    this.scene = await this.prepare(run, contract);
    this.read(t);
    const visible = visibleCells(t);
    await this.syncClientHealth(t.integrity);
    const carrier = t.team.find(member => member.id === t.carrier);
    const update = [];
    for (const token of this.scene.tokens) {
      const id = token.getFlag(ID, "unit");
      if (!id) continue;
      if (id === t.navi?.id) {
        const bounds = naviBounds(t.navi);
        if (Object.keys(bounds).some(key => token[key] !== bounds[key]) ||
            token.texture.scaleX !== NAVI_SCALE || token.texture.scaleY !== NAVI_SCALE) {
          update.push({ _id:token.id, ...bounds, "texture.scaleX": NAVI_SCALE, "texture.scaleY": NAVI_SCALE });
        }
        continue;
      }
      const unit = units(t).find(item => item.id === id);
      const victim = t.victims?.find(v => v.id === id);
      const pos = unit?.pos ?? (id === "client" ? carrier?.pos ?? t.client : victim?.pos ?? t.client);
      const { x, y } = point(pos,t);
      // Walking already ran through move(). Reconcile the saved square directly
      // after a vault or when reopening a scene with a token stuck against cover.
      if (unit && !unit.enemy && (token.x !== x * GRID || token.y !== y * GRID)) {
        const arrived = await token.move([{ x: x * GRID, y: y * GRID, action: "displace" }],
          { animate: false, autoRotate: false, showRuler: false });
        if (!arrived || token.x !== x * GRID || token.y !== y * GRID) {
          throw new Error("Impossible de replacer " + unit.name + " sur sa case.");
        }
      }
      const generic = isGenericVictim(victim, t);
      const displayName = victim ? tokenNameMode(victim, t) : token.displayName;
      const name = !victim ? token.name : id === "client" && t.found ? contract.client :
        "Victime " + victim.number + (victim.stabilized === null ? "" : victim.stabilized ? " · Stabilisée" : " · Sans soins");
      const hidden = unit ? unit.hp <= 0 || unit.fled || (unit.enemy && !visible.has(unit.pos)) :
        generic ? !t.seen.includes(pos) : !t.found || Boolean(carrier);
      const rotation = unit?.rotation ?? token.rotation;
      const anchor = anchors(t, unit, rotation);
      const src = generic ? VICTIM_ICON : id === "client" ? clientPortrait(contract)
        : unit && !unit.enemy ? topTexture(token.texture.src, id) : token.texture.src;
      if (token.name !== name || token.displayName !== displayName || token.x !== x * GRID || token.y !== y * GRID || token.hidden !== hidden ||
          Math.abs(token.texture.anchorX - anchor.x) > 0.0001 || Math.abs(token.texture.anchorY - anchor.y) > 0.0001 ||
          token.rotation !== rotation || token.texture.src !== src) {
        update.push({ _id: token.id, name, displayName, x: x * GRID, y: y * GRID, hidden, rotation,
          "texture.anchorX": anchor.x, "texture.anchorY": anchor.y, "texture.src": src });
      }
    }
    if (update.length) await this.scene.updateEmbeddedDocuments("Token", update, { showRuler: false });
    return this.scene;
  }

  async syncClientHealth(integrity) {
    const actor = this.token("client")?.actor;
    if (!actor) return;
    const hp = actor.system.derivedStats.hp;
    const value = Math.ceil(hp.max * integrity / 100);
    if (hp.value !== value) await actor.update({ [HP]: value });
  }

  async updateCombat(run) {
    const t = run.tactical;
    const combatForScene = doc => doc.scene?.id === this.scene.id && doc.getFlag(ID, "operation") === run.operation;
    let combat = game.combats.find(combatForScene);
    if (!t.order) {
      if (combat) await combat.delete();
      return;
    }
    if (combat && !combat.getFlag(ID, "ruleOrder")) {
      await combat.delete();
      combat = null;
    }
    if (!combat) {
      const combatants = t.order.map(entry => {
        const token = this.token(entry.id);
        return { tokenId: token.id, actorId: token.actorId, sceneId: this.scene.id, initiative: entry.score, hidden: token.hidden };
      });
      combat = await CONFIG.Combat.documentClass.create({
        name: "Ligne rouge", scene: this.scene.id, active: false, round: 0, turn: null,
        flags: { [ID]: { operation: run.operation, ruleOrder: true } }
      });
      if (!combat) return;
      try {
        await combat.createEmbeddedDocuments("Combatant", combatants, { turnEvents: false });
      } catch (error) {
        await combat.delete().catch(cleanup => console.warn(ID, cleanup));
        throw error;
      }
    }
    if (!combat.current) combat.setupTurns();
    if (combat.round !== t.round || combat.turn !== t.turn) {
      await combat.update({ round: t.round, turn: t.turn }, { render: false });
    }
    const changes = combat.combatants.contents.flatMap(entry => {
      const hidden = this.scene.tokens.get(entry.tokenId)?.hidden ?? true;
      return entry.hidden === hidden ? [] : [{ _id: entry.id, hidden }];
    });
    if (changes.length) await combat.updateEmbeddedDocuments("Combatant", changes);
  }

  async open(run, contract) {
    if (!canvas.initialized || game.settings.get("core", "noCanvas")) throw new Error("Active le canevas de Foundry pour jouer la mission.");
    const scene = await this.sync(run, contract);
    if (canvas.scene?.id !== scene.id && !canvas.scene?.getFlag(ID, "owner")) {
      this.previous = canvas.scene?.id;
      this.originalViewKnown = true;
    }
    if (canvas.scene?.id !== scene.id) {
      await scene.view();
    }
    const deadline = performance.now() + 30000;
    while (!canvas.ready || canvas.scene?.id !== scene.id) {
      if (performance.now() >= deadline) throw new Error("La scène de mission n’a pas pu être affichée.");
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    canvas.tokens.releaseAll();
    this.mark(run.tactical, [], [], []);
  }

  fit(t, { immediate = false, force = false, keepZoom = false, unit = null } = {}) {
    if (!t || !this.scene || canvas.scene?.id !== this.scene.id) return;
    const party = t.team.filter(member => member.hp > 0);
    if (!party.length) return;
    const selected = unit?.enemy
      ? (unit.hp > 0 && !unit.fled && visibleCells(t).has(unit.pos) ? unit : null)
      : (unit?.hp > 0 ? party.find(member => member.id === unit.id) : null)
        ?? party.find(member => member.id === this.camera?.unitId)
        ?? party[0];
    if (!selected) return;
    const { x, y } = center(selected.pos, t);
    const fov = [...visibleCells(t, false)].map(pos => center(pos, t));
    const spanX = Math.max(...fov.map(p => Math.abs(p.x - x)), GRID) + GRID;
    const spanY = Math.max(...fov.map(p => Math.abs(p.y - y)), GRID) + GRID;
    const panel = panelWidth();
    const horizontal = window.innerWidth - panel;
    const vertical = Math.max(100, window.innerHeight - 80);
    const current = this.camera;
    const currentScale = current?.scene === this.scene.id ? canvas.stage?.scale?.x : undefined;
    const scale = keepZoom && currentScale > 0
      ? currentScale
      : Math.max(canvas.dimensions.scale.min, 0.055, Math.min(1.48, horizontal / (2 * spanX), vertical / (2 * spanY)));
    if (!force && current?.scene === this.scene.id && current.x === x && current.y === y && current.scale === scale) return;
    this.stopScroll();
    this.camera = { scene: this.scene.id, x, y, scale, unitId: selected.enemy ? (current?.unitId ?? party[0].id) : selected.id };
    const position = { x: x + panel / (2 * scale), y: y - 31 / scale, scale };
    if (immediate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) canvas.pan(position);
    else {
      const camera = this.camera;
      camera.moving = true;
      void canvas.animatePan({ ...position, duration: 230 }).finally(() => { camera.moving = false; });
    }
  }

  focusAction(t) {
    this.stopScroll();
    if (this.camera?.manual) this.fit(t, { immediate: true, force: true });
  }

  async frameAction(t, from, to, action, padding = 3) {
    const view = this.camera;
    if (!view || !canvas.ready || view.scene !== canvas.scene?.id ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches) return action();

    const a = center(from, t), b = center(to, t);
    const panel = panelWidth();
    const scale = Math.max(canvas.dimensions.scale.min, Math.min(1.85,
      (window.innerWidth - panel) / (Math.abs(a.x - b.x) + padding * GRID),
      (window.innerHeight - 80) / (Math.abs(a.y - b.y) + padding * GRID)));
    const current = () => this.camera === view && canvas.ready && canvas.scene?.id === view.scene;
    const previous = view.manual ? {
      x: canvas.stage.pivot.x, y: canvas.stage.pivot.y, scale: canvas.stage.scale.x
    } : {
      x: view.x + panel / (2 * view.scale), y: view.y - 31 / view.scale, scale: view.scale
    };
    this.stopScroll();
    view.moving = true;
    try {
      await canvas.animatePan({
        x: (a.x + b.x) / 2 + panel / (2 * scale),
        y: (a.y + b.y) / 2 - 31 / scale,
        scale, duration: 250
      });
      const result = await action();
      if (current()) await new Promise(resolve => setTimeout(resolve, 220));
      return result;
    } finally {
      try {
        if (current()) await canvas.animatePan({ ...previous, duration: 280 });
      } finally {
        view.moving = false;
      }
    }
  }

  browse(dx, dy, zoom = 1) {
    const view = this.camera;
    if (!view || view.moving || view.scene !== canvas.scene?.id || !canvas.ready) return false;
    const { pivot, scale: current } = canvas.stage;
    const panel = panelWidth();
    const width = mapWidth(this.tactical) * GRID, height = mapHeight(this.tactical) * GRID;
    const minimum = Math.max(canvas.dimensions.scale.min,
      Math.min((window.innerWidth - panel) / width, (window.innerHeight - 62) / height));
    const maximum = Math.max(view.scale, canvas.dimensions.scale.max ?? 3);
    const scale = Math.min(maximum, Math.max(minimum, current.x * zoom));
    // Keep the center of the unobstructed map fixed while zooming.
    const x = Math.max(0, Math.min(width, pivot.x + (dx - panel / 2) / current.x)) + panel / (2 * scale);
    const y = Math.max(0, Math.min(height, pivot.y + (dy + 31) / current.x)) - 31 / scale;
    if (Math.abs(x - pivot.x) < 0.001 && Math.abs(y - pivot.y) < 0.001 && scale === current.x) return false;
    view.manual = true;
    canvas.pan({ x, y, scale });
    return true;
  }

  cameraKeys = new Set();

  cameraKey(key, down) {
    const keys = this.cameraKeys;
    if (down) keys.add(key);
    else if (!keys.delete(key)) return;
    this.scrollDirection(Number(keys.has("d")) - Number(keys.has("q")),
      Number(keys.has("s")) - Number(keys.has("z")));
  }

  stopScroll() {
    this.cameraKeys.clear();
    this.cancelScrollFrame();
  }

  cancelScrollFrame() {
    if (this.scrollFrame != null) cancelAnimationFrame(this.scrollFrame);
    this.scrollFrame = null;
  }

  scrollAt(clientX, clientY, overPanel = false, rightStartY = 62) {
    if (this.cameraKeys.size) return;
    if (overPanel) return this.cancelScrollFrame();
    const edgeWidth = 72;
    const edge = (pos, size) => Math.max(0, 1 - (size - pos) / edgeWidth) - Math.max(0, 1 - pos / edgeWidth);
    const right = clientY > rightStartY ? Math.max(0, 1 - (window.innerWidth - clientX) / edgeWidth) : 0;
    const left = Math.max(0, 1 - clientX / edgeWidth);
    const dx = right - left;
    const dy = edge(clientY - 62, window.innerHeight - 62);
    this.scrollDirection(dx, dy);
  }

  scrollDirection(dx, dy) {
    if (!dx && !dy) return this.cancelScrollFrame();
    const speed = 600 / Math.max(1, Math.hypot(dx, dy));
    this.velocity = { x: dx * speed, y: dy * speed };
    if (this.scrollFrame != null) return;
    let last = performance.now();
    const tick = now => {
      const dt = Math.max(0, Math.min(50, now - last)) / 1000;
      last = now;
      this.scrollFrame = null;
      if (!document.hasFocus() || document.hidden) return;
      if (!dt || this.browse(this.velocity.x * dt, this.velocity.y * dt)) {
        this.scrollFrame = requestAnimationFrame(tick);
      }
    };
    this.scrollFrame = requestAnimationFrame(tick);
  }

  agentsInBox(t, start, end) {
    const a = canvas.canvasCoordinatesFromClient(start);
    const b = canvas.canvasCoordinatesFromClient(end);
    return t.team.filter(unit => {
      const token = this.token(unit.id);
      const { x, y } = token ? spriteCenter(unit, token, t) : center(unit.pos, t);
      return unit.hp > 0 && x >= Math.min(a.x, b.x) && x <= Math.max(a.x, b.x)
        && y >= Math.min(a.y, b.y) && y <= Math.max(a.y, b.y);
    });
  }

  cellAnchor(pos, t) {
    return { ...canvas.stage.toGlobal(center(pos, t)), size: GRID * canvas.stage.scale.x };
  }

  coverAnchor(pos, t, collapsed) {
    const p = center(pos, t);
    return canvas.stage.toGlobal({ x: p.x, y: collapsed ? p.y : p.y - GRID / 2 });
  }

  cellAt(clientX, clientY) {
    if (!this.scene || canvas.scene?.id !== this.scene.id) return null;
    const scene = canvas.canvasCoordinatesFromClient({ x: clientX, y: clientY });
    const x = Math.floor(scene.x / GRID), y = Math.floor(scene.y / GRID);
    return x >= 0 && x < mapWidth(this.tactical) && y >= 0 && y < mapHeight(this.tactical) ? indexOf(x,y,this.tactical) : null;
  }

  canStep = (unit, from, to) => !this.token(unit.id)?.object?.checkCollision(center(to,this.tactical), { origin: center(from,this.tactical), type: "move" });

  clearShot(attacker, target) {
    const line = shotLine(this.tactical, attacker, target);
    return !!line && !this.token(attacker.id)?.object?.checkCollision(center(line.end,this.tactical), { origin: center(line.start,this.tactical), type: "sight" });
  }

  clearLayer(key) {
    let layer = this[key];
    if (!layer || layer.destroyed) {
      layer = this[key] = new PIXI.Graphics();
      layer.eventMode = "none";
    }
    if (layer.parent !== canvas.interface) canvas.interface.addChild(layer);
    return layer.clear();
  }

  resetNaviMesh() {
    const obj = this.naviObj;
    const mesh = obj?.mesh;
    if (mesh && !mesh.destroyed && obj.document) {
      const w = obj.w ?? obj.document.width * GRID;
      const h = obj.h ?? obj.document.height * GRID;
      mesh.position.set(obj.document.x + w / 2, obj.document.y + h / 2);
      mesh.rotation = (obj.document.rotation ?? 0) * Math.PI / 180;
    }
    this.naviObj = null;
  }

  applyNaviHover(t, hover) {
    const obj = t?.navi ? this.token(t.navi.id)?.object : null;
    const mesh = obj?.mesh;
    if (!obj?.document || !mesh || mesh.destroyed) {
      this.naviObj = null;
      return;
    }
    this.naviObj = obj;
    const w = obj.w ?? obj.document.width * GRID;
    const h = obj.h ?? obj.document.height * GRID;
    mesh.position.set(obj.document.x + w / 2 + hover.x, obj.document.y + h / 2 + hover.y);
    mesh.rotation = ((obj.document.rotation ?? 0) * Math.PI / 180) + hover.rot;
  }

  stopFlight() {
    if (this.flightFrame != null) {
      cancelAnimationFrame(this.flightFrame);
      this.flightFrame = null;
    }
    this.flightState = null;
    this.resetNaviMesh();
  }

  startFlight(t, balcony) {
    this.flightState = { t, balcony };
    if (!this.flightStarted) this.flightStarted = performance.now();
    if (!this.flightFx || this.flightFx.root.destroyed) this.flightFx = new FlightFx();
    if (this.flightFx.root.parent !== canvas.interface) canvas.interface.addChildAt(this.flightFx.root, 0);
    const drawFrame = now => {
      if (!this.flightFx || this.flightFx.root.destroyed) return;
      const hover = this.flightFx.update(this.flightState.t, this.flightState.balcony, now - this.flightStarted);
      if (hover) this.applyNaviHover(this.flightState.t, hover);
    };
    drawFrame(performance.now());
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) {
      this.stopFlight();
      return;
    }
    if (this.flightFrame != null) return;
    const tick = now => {
      if (!this.scene || canvas.scene?.id !== this.scene.id || !canvas.ready || !this.flightState) {
        this.stopFlight();
        return;
      }
      if (!document.hidden) drawFrame(now);
      this.flightFrame = requestAnimationFrame(tick);
    };
    this.flightFrame = requestAnimationFrame(tick);
  }

  mark(t, party, movement, targets, visible = visibleCells(t), obstacles = [], recommendationCells = movement, grenadeCells = []) {
    this.visible = visible;
    this.recommendedCell = undefined;
    this.positionTip?.remove();
    if (!this.scene || canvas.scene?.id !== this.scene.id || !canvas.ready) return;
    const fog = this.clearLayer("fogGraphics");
    const terrain = this.clearLayer("graphics");
    const graphic = this.clearLayer("actionGraphics");
    const seen = new Set([...t.seen, ...visible]);
    const balcony = balconyZone(t);
    const balconySeen = Boolean(balcony && t.navi?.footprint.some(pos => seen.has(pos)));
    if (balconySeen) this.startFlight(t, balcony);
    else {
      this.stopFlight();
      if (this.flightFx && !this.flightFx.root.destroyed) this.flightFx.root.visible = false;
    }
    // Draw one rectangle per horizontal fog run, independently of action markers.
    const width = mapWidth(t);
    const opacity = pos => balconySeen && balcony.abyssCells.has(pos) ? 0 : t.cells[pos] === "#" || !seen.has(pos) ? 1 : visible.has(pos) ? 0 : 0.54;
    for (let pos = 0; pos < t.cells.length;) {
      const { x, y } = point(pos, t);
      const alpha = opacity(pos);
      const end = Math.min(pos + width - x, t.cells.length);
      const start = pos++;
      while (pos < end && opacity(pos) === alpha) pos++;
      if (alpha) fog.beginFill(0x09131b, alpha).drawRect(x * GRID, y * GRID, (pos - start) * GRID, GRID).endFill();
    }
    if (balconySeen) {
      if (!this.facadeFx || this.facadeFx.root.destroyed) this.facadeFx = new BalconyFacade();
      if (this.facadeFx.root.parent !== canvas.interface) {
        const fogIndex = canvas.interface.children.indexOf(fog);
        canvas.interface.addChildAt(this.facadeFx.root, Math.max(0, fogIndex + 1));
      }
      this.facadeFx.update(t, balcony);
    } else if (this.facadeFx && !this.facadeFx.root.destroyed) {
      this.facadeFx.root.visible = false;
    }
    if (canvas.interface.children.indexOf(terrain) < canvas.interface.children.indexOf(this.facadeFx?.root ?? fog)) {
      canvas.interface.addChild(terrain);
    }
    if (canvas.interface.children.indexOf(graphic) < canvas.interface.children.indexOf(terrain)) {
      canvas.interface.addChild(graphic);
    }
    for (const pos of t.stains ?? []) if (visible.has(pos)) stain(terrain, center(pos,t));
    drawWalls(terrain, t, seen, visible, balcony);
    if (balconySeen) drawBalcony(terrain, t, seen, balcony);
    const fill = (pos, color, alpha, inset = 0, target = graphic) => {
      const { x, y } = point(pos,t);
      target.beginFill(color, alpha).drawRect(x * GRID + inset, y * GRID + inset, GRID - inset * 2, GRID - inset * 2).endFill();
    };
    drawMovement(graphic, t, movement);
    for (const pos of grenadeCells) fill(pos, 0xffb347, 0.22, 3);
    if (t.smokes?.length) {
      for (const pos of t.cells.keys()) {
        if (t.cells[pos] !== "#" && inSmoke(t, pos)) fill(pos, 0x8ea3ad, 0.42, 1, terrain);
      }
    }
    for (const pos of obstacles) fill(pos, 0xffd344, 0.4, 3);
    if (t.grenade) {
      const grenadeLayer = this.clearLayer("grenadeGraphics");
      for (const pos of t.cells.keys()) {
        if (inBlast(t, t.grenade.pos, pos)) fill(pos, 0xff2415, 0.42, 2, grenadeLayer);
      }
      const ringLayer = this.clearLayer("grenadeRingGraphics");
      const { x, y } = center(t.grenade.pos, t);
      ringLayer.lineStyle(5, 0xff321e).drawCircle(x, y, GRID * 0.45).lineStyle(0);
    } else {
      if (this.grenadeGraphics && !this.grenadeGraphics.destroyed) this.grenadeGraphics.clear();
      if (this.grenadeRingGraphics && !this.grenadeRingGraphics.destroyed) this.grenadeRingGraphics.clear();
    }
    if (t.navi) {
      const naviLayer = this.clearLayer("naviGraphics");
      const {x,y} = center(t.navi.pos,t);
      const angle = (t.navi.rotation ?? 90) * Math.PI / 180;
      const tipX = x + Math.sin(angle) * GRID * 0.48;
      const tipY = y - Math.cos(angle) * GRID * 0.48;
      naviLayer.lineStyle(12, 0x101c24).moveTo(x,y).lineTo(tipX,tipY);
      naviLayer.lineStyle(5, 0xb5c6cf).moveTo(x,y).lineTo(tipX,tipY);
      naviLayer.lineStyle(3, 0x101c24).beginFill(0x536571).drawCircle(x,y,16).endFill();
      naviLayer.lineStyle(0).beginFill(0x45dc9d).drawCircle(x,y,6).endFill();
    } else if (this.naviGraphics && !this.naviGraphics.destroyed) {
      this.naviGraphics.clear();
    }
    for (const agent of party) {
      const p = center(agent.pos,t);
      if (t.order || t.pendingTriage) {
        graphic.lineStyle(2, 0x80eaf7, 0.65).drawRect(p.x - GRID / 2 + 3, p.y - GRID / 2 + 3, GRID - 6, GRID - 6).lineStyle(0);
        continue;
      }
      const left = p.x - GRID / 2 + 6, top = p.y - GRID / 2 + 6, size = GRID - 12;
      graphic.lineStyle(10, 0x07141c).drawRect(left, top, size, size);
      graphic.lineStyle(5, 0x48ffb5).drawRect(left, top, size, size);
      graphic.lineStyle(7, 0xffffff);
      for (const dx of [-1, 1]) for (const dy of [-1, 1]) {
        const x = p.x + dx * size / 2, y = p.y + dy * size / 2;
        graphic.moveTo(x - dx * 16, y).lineTo(x, y).lineTo(x, y - dy * 16);
      }
      graphic.lineStyle(0);
    }
    for (const unit of targets) fill(unit.pos, coverBonus(t, party[0], unit) ? 0xff932d : 0xfa5276, 0.38, 3);
    for (const unit of units(t)) {
      if (unit.hp <= 0 || unit.fled || !visible.has(unit.pos)) continue;
      if (!hasCoverShield(t, unit, visible)) continue;
      const p = center(unit.pos, t), x = p.x + 29, y = p.y - 28;
      graphic.lineStyle(3, 0x09131b).beginFill(unit.enemy ? 0xff932d : 0x80eaf7)
        .drawPolygon([x,y-14, x+13,y-9, x+11,y+6, x,y+16, x-11,y+6, x-13,y-9]).endFill().lineStyle(0);
    }
    for (const enemy of t.enemies) {
      if (enemy.hp <= 0 || enemy.fled || !visible.has(enemy.pos)) continue;
      const status = enemyHealthStatus(enemy);
      const p = center(enemy.pos, t);
      const barW = 64, barH = 7;
      const bx = p.x - barW / 2, by = p.y - GRID / 2 - 6;
      graphic.lineStyle(2, enemy.fleeing ? 0xffa73b : 0x09131b)
        .beginFill(0x0b141c, 0.92).drawRect(bx, by, barW, barH).endFill();
      if (status.ratio > 0) {
        graphic.lineStyle(0).beginFill(status.hex, 0.98)
          .drawRect(bx + 1, by + 1, Math.max(2, (barW - 2) * status.ratio), barH - 2).endFill();
      }
      graphic.lineStyle(0);
    }
    if (t.order && !t.grenade && party.length === 1 && recommendationCells.length && shotsAvailable(party[0])) {
      const enemies = t.enemies.filter(enemy => enemy.hp > 0 && !enemy.fled && visible.has(enemy.pos));
      const pos = enemies.length ? firingPosition(party[0], recommendationCells, enemies, unit => {
        const actor = this.token(unit.id)?.actor;
        return actor && weaponOf(actor)?.system.weaponType;
      }, (from, to) => this.scene.grid.measurePath([center(from,t), center(to,t)]).distance,
      (from, to) => canShoot(t, from, to) && this.clearShot(from, to), (from, to) => coverBonus(t, from, to)) : undefined;
      if (pos !== undefined) {
        this.recommendedCell = pos;
        const { x, y } = center(pos,t);
        for (const [width, color] of [[9, 0x101c24], [5, 0xffd452]]) {
          graphic.lineStyle(width, color);
          for (const dx of [-1, 1]) for (const dy of [-1, 1]) {
            graphic.moveTo(x + dx*20, y + dy*39).lineTo(x + dx*39, y + dy*39)
              .lineTo(x + dx*39, y + dy*20);
          }
        }
        graphic.lineStyle(0);
      }
    }
    this.stackNames(t);
    // During travel the documents still hold the visibility from the last stop.
    const shown = new Map(t.enemies.map(enemy => [enemy.id, enemy.hp > 0 && !enemy.fled && visible.has(enemy.pos)]));
    for (const v of t.victims ?? []) shown.set(v.id, seen.has(v.pos) || visible.has(v.pos));
    if (!t.victims || t.found) shown.set("client", t.found && !t.carrier);
    for (const token of this.scene.tokens) this.showToken(token, shown.get(token.getFlag(ID, "unit")) ?? !token.hidden);
  }

  stackNames(t) {
    // Foundry resets the nameplate position on refresh. Its pivot stays local to the text.
    const offsets = new Map();
    const ids = t.team.map(unit => unit.id);
    ids.push(...(t.victims?.map(v => v.id) ?? ["client"]));
    for (const id of ids) {
      const token = this.token(id);
      const label = token?.object?.nameplate;
      if (!label) continue;
      label.pivot.y = 0;
      if (token.hidden) continue;
      const cell = token.x + "," + token.y;
      const offset = offsets.get(cell) ?? 0;
      label.pivot.y = -offset / label.scale.y;
      offsets.set(cell, offset + label.height + 3);
    }
  }

  showToken(token, shown) {
    const object = token?.object;
    if (!object?.mesh || canvas.scene?.id !== this.scene.id) return;
    object.renderable = shown;
    // Foundry renders the sprite on the primary canvas, outside the Token container.
    object.mesh.visible = shown && object.visible;
    object.mesh.hidden = !shown;
  }

  async syncEnemyVisibility(t) {
    const visible = visibleCells(t);
    const updates = [];
    for (const enemy of t.enemies) {
      const token = this.token(enemy.id);
      const shown = enemy.hp > 0 && !enemy.fled && visible.has(enemy.pos);
      this.showToken(token, shown);
      if (token.hidden === shown) updates.push({ _id: token.id, hidden: !shown });
    }
    if (updates.length) await this.scene.updateEmbeddedDocuments("Token", updates, { animate: false });
  }

  async restore() {
    this.stopScroll();
    this.stopFlight();
    this.camera = null;
    if (this.flightFx) {
      this.flightFx.destroy();
      this.flightFx = null;
    }
    if (this.facadeFx) {
      this.facadeFx.destroy();
      this.facadeFx = null;
    }
    for (const key of ["fogGraphics", "graphics", "actionGraphics", "grenadeGraphics", "grenadeRingGraphics", "naviGraphics"]) {
      if (this[key] && !this[key].destroyed) this[key].destroy();
      this[key] = null;
    }
    if (!canvas.scene?.getFlag(ID, "owner")) return;
    const original = game.scenes.get(this.previous) ?? game.scenes.active;
    if (original && original.id !== canvas.scene.id) await original.view();
    else if (this.originalViewKnown) await canvas.scene.unview();
    else return;
  }

  async applyCare(unit) {
    const actor = this.token(unit.id).actor;
    await actor.update({ [HP]: unit.hp });
    readSheet(unit, actor);
  }

  async reload(unit) {
    const loaded = await reloadWeapon(this.token(unit.id).actor);
    readSheet(unit, this.token(unit.id).actor);
    return loaded;
  }

  async move(t, unit, route) {
    if (!route.length) return;
    const token = this.token(unit.id);
    const final = route.at(-1);
    const facings = routeFacings(unit.pos, route, t);
    const rotation = facings.at(-1);
    const points = route.map(pos => {
      const { x, y } = point(pos,t);
      return { x: x * GRID, y: y * GRID };
    });
    const { anchorX, anchorY } = token.texture;
    const startRotation = facingBetween(unit.pos,route[0],t);
    await token.update({ rotation: startRotation, "texture.anchorX": 0.5, "texture.anchorY": 0.5 }, { animate: false });
    await paintFacing();
    const crewVision = unit.enemy ? visibleCells(t) : null;
    const origin = unit.pos;
    let next = 0;
    const advance = (cell, redraw) => {
      if (crewVision || cell === unit.pos) return;
      const end = route.indexOf(cell, next);
      if (end < 0) return;
      // Keep every glimpse along the path, even if a frame spans several cells.
      let visible;
      while (next <= end) {
        unit.pos = route[next++];
        visible = scout(t);
      }
      if (redraw) this.mark(t, [], [], [], visible);
    };
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      this.step();
      await token.update({ ...points.at(-1), rotation }, { animate: false, showRuler: false });
      advance(final, false);
      unit.rotation = rotation;
      return;
    }
    let frame;
    let last = token.object?.mesh?.position.clone();
    let traveled = 0;
    let facingIndex = -1;
    this.step();
    const listen = () => {
      const current = token.object?.mesh?.position;
      if (current) {
        const cell = indexOf(Math.floor(current.x / GRID), Math.floor(current.y / GRID), t);
        if (cell !== (route[facingIndex] ?? origin)) {
          const index = route.indexOf(cell, facingIndex + 1);
          if (index >= 0) facingIndex = index;
        }
        token.object.mesh.angle = facings[facingIndex] ?? startRotation;
        if (crewVision) this.showToken(token, crewVision.has(cell));
        else advance(cell, true);
      }
      if (last && current) {
        traveled += Math.hypot(current.x - last.x, current.y - last.y);
        if (traveled >= GRID / 2) {
          this.step();
          traveled %= GRID / 2;
        }
      }
      last = current?.clone();
      frame = requestAnimationFrame(listen);
    };
    frame = requestAnimationFrame(listen);
    try {
      const moved = await token.move(points, { showRuler: false, autoRotate: false });
      if (!moved && (token.x !== points.at(-1).x || token.y !== points.at(-1).y)) {
        const { x, y } = point(origin,t);
        await token.update({ x: x * GRID, y: y * GRID,
          rotation: unit.rotation ?? 0, "texture.anchorX": anchorX, "texture.anchorY": anchorY }, { animate: false });
        throw new Error("Le trajet est bloqué.");
      }
      await token.object?.movementAnimationPromise;
      advance(final, true);
      if (token.rotation !== rotation) await token.update({ rotation }, { animate: false });
      unit.rotation = rotation;
    } finally {
      cancelAnimationFrame(frame);
      if (token.object?.mesh) token.object.mesh.angle = token.rotation;
    }
  }

  stabilize(medic) {
    return stabilizeClient(this.token(medic.id).actor, this.token("client").actor, medic.kit?.bonus.care);
  }

  animateGrenade(t, from, to) {
    if (!visibleCells(t).has(from)) return;
    return this.frameAction(t, from, to, () => grenadeFlight(center(from, t), center(to, t)));
  }

  animateExplosion(t, pos, sound) {
    return this.frameAction(t, pos, pos, () => {
      sound();
      return grenadeExplosion(center(pos, t));
    }, 5);
  }

  async blastDamage(source, target, total) {
    const victim = this.token(target.id);
    const before = target.hp;
    await applyDamage(this.token(source.id), victim, "explosive", {
      total, bonus: 0, location: "body", ablation: 1, lethal: true,
      ignoreArmorPercent: 0, ignoreBelowSP: 0, isCritical: false
    });
    readSheet(target, victim.actor);
    return Math.max(0, before - target.hp);
  }

  async strike(t, attacker, target, aimed, accuracy = 0, preferMelee = false) {
    const fire = () => this.performStrike(t, attacker, target, aimed, accuracy, preferMelee);
    const visible = visibleCells(t);
    if ((attacker.enemy && !visible.has(attacker.pos)) || (target.enemy && !visible.has(target.pos))) return fire();
    return this.frameAction(t, attacker.pos, target.pos, fire);
  }

  async faceUnit(t, unit, rotation, position = {}) {
    const token = this.token(unit.id);
    const anchor = anchors(t, unit, rotation);
    const changedFacing = token.rotation !== rotation;
    await token.update({ ...position, rotation,
      "texture.anchorX": anchor.x, "texture.anchorY": anchor.y }, { animate: false });
    if (changedFacing) await paintFacing();
    unit.rotation = rotation;
  }

  isMelee(unit) {
    const actor = this.token(unit?.id)?.actor;
    return Boolean(unit?.melee || (actor && meleeWeaponOf(actor)));
  }

  async performStrike(t, attacker, target, aimed, accuracy = 0, preferMelee = false) {
    const source = this.token(attacker.id), victim = this.token(target.id);
    const turret = attacker === t.navi;
    if (!turret) {
      const { x, y } = point(attacker.pos,t);
      const rotation = facingBetween(attacker.pos,target.pos,t);
      await this.faceUnit(t, attacker, rotation, { x: x * GRID, y: y * GRID });
    }
    if (turret) {
      attacker.rotation = facingBetween(attacker.pos,target.pos,t);
      this.mark(t, [], [], []);
    }
    const meters = this.scene.grid.measurePath([
      center(attacker.pos,t), { x: victim.x + GRID / 2, y: victim.y + GRID / 2 }
    ]).distance;
    const useMelee = Boolean(preferMelee && this.isMelee(attacker));
    const result = await buildAttack(source, victim, meters, aimed, attacker.enemy, target.enemy, attacker.kit, coverBonus(t, attacker, target), attacker.inCover ? COVER_PENALTY : 0, accuracy, useMelee);
    if (!result) return null;
    const shown = canvas.scene?.id === this.scene.id;
    const from = turret ? center(attacker.pos,t) : spriteCenter(attacker,source,t);
    const to = spriteCenter(target,victim,t);
    if (shown) {
      if (result.melee) await meleeSlash(from, to, Boolean(result.damage), () => this.audio?.pain?.(target));
      else await tracer(from, to, Boolean(result.damage), result.burst,
        () => this.shot(result.burst, turret ? "turret" : weaponOf(source.actor)?.system.weaponType));
    }
    if (result.damage) await applyDamage(source, victim, result.attackType, result.damage);
    const before = target.hp;
    readSheet(attacker, source.actor);
    readSheet(target, victim.actor);
    const hpLoss = Math.max(0, before - target.hp);
    if (shown && result.damage && canvas.scene?.id === this.scene.id) showAttackResult(spriteCenter(target,victim,t), hpLoss);
    if (shown && hpLoss > 0) wound(center(target.pos,t));
    return { ...result, hpLoss };
  }
}








