import { resizeNavi, CREW, mapWidth, mapHeight, point, indexOf, units, visibleCells, blocks, facingBetween, clientPortrait } from "./game.mjs";
import { applyKit, ID, HP, roster, weaponOf, alignWeaponTable, readSheet, reloadWeapon, buildAttack, applyDamage, stabilizeClient } from "./cpr.mjs";

import { tracer, grenadeFlight, grenadeExplosion, showAttackResult, wound, stain } from "./effects.mjs";
import { inBlast, canShoot, scout, coverBonus, isObstacle, COVER_PENALTY } from "./game.mjs";
import { firingPosition, shotsAvailable } from "./rules.mjs";

export { ID };
const GRID = 96;
const ART_VERSION = 5;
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

function drawWalls(graphic, t, seen, visible) {
  const edges = [], joints = new Map();
  function endpoint(x, y, axis, lit) {
    const key = y * (mapWidth(t) + 1) + x;
    const joint = joints.get(key) ?? { axes: 0, lit: false };
    joint.axes |= axis;
    joint.lit ||= lit;
    joints.set(key, joint);
    return joint;
  }
  for (const pos of seen) {
    if (t.cells[pos] === "#") continue;
    const { x, y } = point(pos, t);
    const mask = wallMask(t, x, y), lit = visible.has(pos);
    for (const side of [1, 2, 4, 8]) {
      if (!(mask & side)) continue;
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

function mapTiles(tactical, theme) {
  const tiles = [];
  const tileAt = (name, x, y, sort) => ({
    x: x * GRID, y: y * GRID, width: GRID, height: GRID, sort, locked: true,
    texture: { src: "systems/trauma-team/solo/assets/terrain/" + theme + "-" + name + ".png", anchorX: 0, anchorY: 0 },
    flags: { [ID]: { terrain: true } }
  });
  const t = tactical;
  for (const [pos, kind] of tactical.cells.entries()) {
    if (kind === "#") continue;
    const { x, y } = point(pos,t);
    const mask = wallMask(t, x, y);
    tiles.push(tileAt(mask.toString(16), x, y, 0));
    if (kind === "c" || kind === "b") tiles.push(tileAt("obstacle", x, y, 1));
  }
  return tiles;
}

function topTexture(src, unitId) {
  if (CREW.some(unit => unit.id === unitId)) return "systems/trauma-team/solo/assets/" + unitId + "-secours-top.png";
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
      const labels = [];
      for (const token of current.tokens) {
        const unit = members.find(member => member.id === token.getFlag(ID, "unit"));
        if (!unit) continue;
        const displayName = tokenNameMode(unit, tactical);
        if (token.displayName !== displayName) labels.push({ _id: token.id, displayName });
      }
      if (labels.length) await current.updateEmbeddedDocuments("Token", labels);
      return current;
    }
    const actors = await roster(tactical, contract);
    const tokens = members.map(unit => {
      const client = clients.includes(unit);
      const generic = isGenericVictim(unit, tactical);
      const actor = actors.get(client ? "client-" + contract.id : unit.id);
      if (unit === tactical.navi) return {
        name: actor.name, actorId: actor.id, actorLink: false, disposition: 1,
        ...naviBounds(unit),
        lockRotation: true, texture: { src: actor.img, fit: "contain", scaleX: NAVI_SCALE, scaleY: NAVI_SCALE },
        flags: { [ID]: { unit: unit.id } }, displayName: CONST.TOKEN_DISPLAY_MODES.ALWAYS
      };
      const { x, y } = point(unit.pos,tactical);
      return {
        name: generic ? "Victime " + unit.number : actor.name, actorId: actor.id, actorLink: false, x: x * GRID, y: y * GRID,
        rotation: unit.rotation ?? 0, lockRotation: false,
        texture: { src: generic ? VICTIM_ICON : client ? clientPortrait(contract) : topTexture(actor.img, unit.id), scaleX: SCALE, scaleY: SCALE }, bar1: { attribute: "derivedStats.hp" },
        disposition: unit.enemy ? -1 : client ? 0 : 1,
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
      const hidden = unit ? unit.hp <= 0 || (unit.enemy && !visible.has(unit.pos)) :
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

  fit(t, { immediate = false, force = false } = {}) {
    if (!t || !this.scene || canvas.scene?.id !== this.scene.id) return;
    const party = t.team.filter(unit => unit.hp > 0);
    if (!party.length) return;
    const centers = party.map(unit => center(unit.pos,t));
    const x = (Math.min(...centers.map(p => p.x)) + Math.max(...centers.map(p => p.x))) / 2;
    const y = (Math.min(...centers.map(p => p.y)) + Math.max(...centers.map(p => p.y))) / 2;
    const fov = [...visibleCells(t, false)].map(pos => center(pos,t));
    const spanX = Math.max(...fov.map(p => Math.abs(p.x - x)), GRID) + GRID;
    const spanY = Math.max(...fov.map(p => Math.abs(p.y - y)), GRID) + GRID;
    const panel = panelWidth();
    const horizontal = window.innerWidth - panel;
    const vertical = Math.max(100, window.innerHeight - 80);
    const scale = Math.max(canvas.dimensions.scale.min, 0.055, Math.min(1.48, horizontal / (2 * spanX), vertical / (2 * spanY)));
    const current = this.camera;
    if (!force && current?.scene === this.scene.id && current.x === x && current.y === y && current.scale === scale) return;
    this.stopScroll();
    this.camera = { scene: this.scene.id, x, y, scale };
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
        if (current()) await canvas.animatePan({
          x: view.x + panel / (2 * view.scale), y: view.y - 31 / view.scale,
          scale: view.scale, duration: 280
        });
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
    const scale = Math.min(view.scale, Math.max(minimum, current.x * zoom));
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

  scrollAt(clientX, clientY) {
    if (this.cameraKeys.size) return;
    const edgeWidth = 72;
    const edge = (pos, size) => Math.max(0, 1 - (size - pos) / edgeWidth) - Math.max(0, 1 - pos / edgeWidth);
    const dx = edge(clientX, window.innerWidth);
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
    return !this.token(attacker.id)?.object?.checkCollision(center(target.pos,this.tactical), { origin: center(attacker.pos,this.tactical), type: "sight" });
  }

  mark(t, party, movement, targets, visible = visibleCells(t), obstacles = []) {
    this.recommendedCell = undefined;
    this.positionTip?.remove();
    if (!this.scene || canvas.scene?.id !== this.scene.id || !canvas.ready) return;
    if (!this.graphics || this.graphics.destroyed || !this.graphics.parent) {
      this.graphics = new PIXI.Graphics();
      this.graphics.eventMode = "none";
      canvas.interface.addChild(this.graphics);
    }
    const graphic = this.graphics.clear();
    const seen = new Set(t.seen);
    const fill = (pos, color, alpha, inset = 0) => {
      const { x, y } = point(pos,t);
      graphic.beginFill(color, alpha).drawRect(x * GRID + inset, y * GRID + inset, GRID - inset * 2, GRID - inset * 2).endFill();
    };
    for (const [pos, tile] of t.cells.entries()) {
      if (tile === "#" || !seen.has(pos)) fill(pos, 0x09131b, 1);
      else if (!visible.has(pos)) fill(pos, 0x09131b, 0.54);
    }
    for (const pos of t.stains ?? []) if (visible.has(pos)) stain(graphic, center(pos,t));
    for (const pos of movement) fill(pos, 0x67d9f0, 0.09, 1);
    drawWalls(graphic, t, seen, visible);
    for (const pos of obstacles) fill(pos, 0xffd344, 0.4, 3);
    if (t.grenade) {
      for (const pos of t.cells.keys()) {
        if (inBlast(t, t.grenade.pos, pos)) fill(pos, 0xff2415, 0.42, 2);
      }
      const { x, y } = center(t.grenade.pos, t);
      graphic.lineStyle(5, 0xff321e).drawCircle(x, y, GRID * 0.45).lineStyle(0);
    }
    if (t.navi) {
      const {x,y} = center(t.navi.pos,t);
      const angle = (t.navi.rotation ?? 90) * Math.PI / 180;
      const tipX = x + Math.sin(angle) * GRID * 0.48;
      const tipY = y - Math.cos(angle) * GRID * 0.48;
      graphic.lineStyle(12, 0x101c24).moveTo(x,y).lineTo(tipX,tipY);
      graphic.lineStyle(5, 0xb5c6cf).moveTo(x,y).lineTo(tipX,tipY);
      graphic.lineStyle(3, 0x101c24).beginFill(0x536571).drawCircle(x,y,16).endFill();
      graphic.lineStyle(0).beginFill(0x45dc9d).drawCircle(x,y,6).endFill();
    }
    for (const agent of party) {
      const p = center(agent.pos,t);
      graphic.lineStyle(2, 0x80eaf7, 0.65).drawRect(p.x - GRID / 2 + 3, p.y - GRID / 2 + 3, GRID - 6, GRID - 6).lineStyle(0);
    }
    for (const unit of targets) fill(unit.pos, coverBonus(t, party[0], unit) ? 0xff932d : 0xfa5276, 0.38, 3);
    for (const unit of units(t)) {
      if (!unit.inCover || unit.hp <= 0 || !visible.has(unit.pos)) continue;
      const p = center(unit.pos, t), x = p.x + 29, y = p.y - 28;
      graphic.lineStyle(3, 0x09131b).beginFill(unit.enemy ? 0xff932d : 0x80eaf7)
        .drawPolygon([x,y-14, x+13,y-9, x+11,y+6, x,y+16, x-11,y+6, x-13,y-9]).endFill().lineStyle(0);
    }
    if (t.order && !t.grenade && party.length === 1 && movement.length && shotsAvailable(party[0])) {
      const enemies = t.enemies.filter(enemy => enemy.hp > 0 && visible.has(enemy.pos));
      const pos = enemies.length ? firingPosition(party[0], movement, enemies, unit => {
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
    const shown = new Map(t.enemies.map(enemy => [enemy.id, enemy.hp > 0 && visible.has(enemy.pos)]));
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
      const shown = enemy.hp > 0 && visible.has(enemy.pos);
      this.showToken(token, shown);
      if (token.hidden === shown) updates.push({ _id: token.id, hidden: !shown });
    }
    if (updates.length) await this.scene.updateEmbeddedDocuments("Token", updates, { animate: false });
  }

  async restore() {
    this.stopScroll();
    this.camera = null;
    if (!canvas.scene?.getFlag(ID, "owner")) return;
    const original = game.scenes.get(this.previous) ?? game.scenes.active;
    if (original && original.id !== canvas.scene.id) await original.view();
    else if (this.originalViewKnown) await canvas.scene.unview();
    else return;
    if (this.graphics && !this.graphics.destroyed) this.graphics.destroy();
    this.graphics = null;
  }

  async reload(unit) {
    const loaded = await reloadWeapon(this.token(unit.id).actor);
    readSheet(unit, this.token(unit.id).actor);
    return loaded;
  }

  async move(t, unit, route) {
    if (!route.length) return;
    const token = this.token(unit.id);
    const final = route.at(-1), previous = route.at(-2) ?? unit.pos;
    const rotation = facingBetween(previous,final,t);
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
    this.step();
    const listen = () => {
      const current = token.object?.mesh?.position;
      if (current) {
        const cell = indexOf(Math.floor(current.x / GRID), Math.floor(current.y / GRID), t);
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
    } finally { cancelAnimationFrame(frame); }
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

  async strike(t, attacker, target, aimed, accuracy = 0) {
    const fire = () => this.performStrike(t, attacker, target, aimed, accuracy);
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

  async performStrike(t, attacker, target, aimed, accuracy = 0) {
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
    const result = await buildAttack(source, victim, meters, aimed, attacker.enemy, target.enemy, attacker.kit, coverBonus(t, attacker, target), attacker.inCover ? COVER_PENALTY : 0, accuracy);
    if (!result) return null;
    const shown = canvas.scene?.id === this.scene.id;
    if (shown) await tracer(turret ? center(attacker.pos,t) : spriteCenter(attacker,source,t), spriteCenter(target,victim,t), Boolean(result.damage), result.burst,
      () => this.shot(result.burst, turret ? "turret" : weaponOf(source.actor)?.system.weaponType));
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








