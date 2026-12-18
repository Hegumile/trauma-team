import { CREW, mapWidth, mapHeight, point, indexOf, units, visibleCells, blocks, neighbors, facingBetween, clientPortrait } from "./game.mjs";
import { ID, HP, roster, weaponOf, alignWeaponTable, readSheet, reloadWeapon, buildAttack, applyDamage, stabilizePatient } from "./cpr.mjs";

import { tracer, wound, stain } from "./effects.mjs";

export { ID };
const GRID = 96;
const ART_VERSION = 4;
const SCALE = 0.56;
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
        if (nx < 0 || nx >= mapWidth(tactical) || ny < 0 || ny >= mapHeight(tactical) || blocks(tactical.cells[indexOf(nx,ny,tactical)])) edges.push({ c, flags: { [ID]: { terrain: true } } });
      }
    }
  }
  return edges;
}

function mapTiles(tactical, theme) {
  const tiles = [];
  const tileAt = (name, x, y, sort) => ({
    x: x * GRID, y: y * GRID, width: GRID, height: GRID, sort, locked: true,
    texture: { src: "systems/trauma-team/solo/assets/terrain/" + theme + "-" + name + ".png", anchorX: 0, anchorY: 0 },
    flags: { [ID]: { terrain: true } }
  });
  const partition = (x, y) => x < 0 || y < 0 || x >= mapWidth(tactical) || y >= mapHeight(tactical) || tactical.cells[indexOf(x,y,tactical)] === "#";
  const t = tactical;
  for (const [pos, kind] of tactical.cells.entries()) {
    if (kind === "#") continue;
    const { x, y } = point(pos,t);
    const mask = Number(partition(x, y - 1)) + 2 * Number(partition(x + 1, y))
      + 4 * Number(partition(x, y + 1)) + 8 * Number(partition(x - 1, y));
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
    this.tactical = tactical;
    if (!tactical.terrainVersion) {
      for (const unit of units(tactical)) if (tactical.cells[unit.pos] === "c") tactical.cells[unit.pos] = ".";
      tactical.terrainVersion = 1;
    }
    const members = [...units(tactical), { id: "client", name: contract.client, pos: tactical.patient }];
    if (current?.getFlag(ID, "operation") === run.operation && current.getFlag(ID, "actorSheets") &&
        members.every(unit => current.tokens.some(token => token.getFlag(ID, "unit") === unit.id && token.actor))) {
      if (current.getFlag(ID, "terrainVersion") !== ART_VERSION) await this.upgradeTerrain(current, tactical, contract);
      return current;
    }
    const actors = await roster(tactical, contract);
    const tokens = members.map(unit => {
      const actor = actors.get(unit.id === "client" ? "client-" + contract.id : unit.id);
      const { x, y } = point(unit.pos,tactical);
      return {
        name: actor.name, actorId: actor.id, actorLink: false, x: x * GRID, y: y * GRID,
        rotation: unit.rotation ?? 0, lockRotation: false,
        texture: { src: unit.id === "client" ? clientPortrait(contract) : topTexture(actor.img, unit.id), scaleX: SCALE, scaleY: SCALE }, bar1: { attribute: "derivedStats.hp" },
        disposition: unit.enemy ? -1 : unit.id === "client" ? 0 : 1,
        flags: { [ID]: { unit: unit.id } },
        displayBars: CONST.TOKEN_DISPLAY_MODES.HOVER, displayName: CONST.TOKEN_DISPLAY_MODES.HOVER,
        hidden: Boolean(unit.enemy || unit.id === "client")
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
    if (scene.getFlag(ID, "terrainVersion") === 3 && tiles.length) {
      await scene.updateEmbeddedDocuments("Tile", tiles.map(_id => ({ _id, "texture.anchorX": 0, "texture.anchorY": 0 })));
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
    await scene.updateEmbeddedDocuments("Token", scene.tokens.map(token => ({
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
      const hp = actor.system.derivedStats.hp;
      const item = weaponOf(actor);
      if (t.sheetModel === 1) {
        await actor.update({ [HP]: Math.min(unit.hp, hp.max) });
        if (item) await item.update({ "system.magazine.value": Math.min(unit.ammo, item.system.magazine.max) });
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
    tactical.sheetModel = 1;
  }

  async sync(run, contract) {
    const t = run.tactical;
    this.scene = await this.prepare(run, contract);
    this.read(t);
    const visible = visibleCells(t);
    await this.syncPatientHealth(t.integrity);
    const carrier = t.team.find(member => member.id === t.carrier);
    const update = [];
    for (const token of this.scene.tokens) {
      const id = token.getFlag(ID, "unit");
      if (!id) continue;
      const unit = units(t).find(item => item.id === id);
      const { x, y } = point(unit?.pos ?? carrier?.pos ?? t.patient,t);
      const hidden = unit ? unit.hp <= 0 || (unit.enemy && !visible.has(unit.pos)) : !t.found || Boolean(carrier);
      const rotation = unit?.rotation ?? token.rotation;
      const anchor = anchors(t, unit, rotation);
      const src = id === "client" ? clientPortrait(contract)
        : unit && !unit.enemy ? topTexture(token.texture.src, id) : token.texture.src;
      if (token.x !== x * GRID || token.y !== y * GRID || token.hidden !== hidden ||
          Math.abs(token.texture.anchorX - anchor.x) > 0.0001 || Math.abs(token.texture.anchorY - anchor.y) > 0.0001 ||
          token.rotation !== rotation || token.texture.src !== src) {
        update.push({ _id: token.id, x: x * GRID, y: y * GRID, hidden, rotation,
          "texture.anchorX": anchor.x, "texture.anchorY": anchor.y, "texture.src": src });
      }
    }
    if (update.length) await this.scene.updateEmbeddedDocuments("Token", update);
    return this.scene;
  }

  async syncPatientHealth(integrity) {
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
    if (!t.order) return;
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
      canvas.tokens.releaseAll();
      if (canvas.scene?.id !== scene.id) throw new Error("La scène de mission n’a pas pu être affichée.");
    }
  }

  fit(t, { immediate = false, force = false } = {}) {
    if (!t || !this.scene || canvas.scene?.id !== this.scene.id) return;
    const party = t.team.filter(unit => unit.hp > 0);
    if (!party.length) return;
    const centers = party.map(unit => center(unit.pos,t));
    const x = (Math.min(...centers.map(p => p.x)) + Math.max(...centers.map(p => p.x))) / 2;
    const y = (Math.min(...centers.map(p => p.y)) + Math.max(...centers.map(p => p.y))) / 2;
    const fov = [...visibleCells(t)].map(pos => center(pos,t));
    const spanX = Math.max(...fov.map(p => Math.abs(p.x - x)), GRID) + GRID;
    const spanY = Math.max(...fov.map(p => Math.abs(p.y - y)), GRID) + GRID;
    const panel = Math.min(350, window.innerWidth * 0.42);
    const horizontal = window.innerWidth - panel;
    const vertical = Math.max(100, window.innerHeight - 80);
    const scale = Math.max(0.055, Math.min(1.48, horizontal / (2 * spanX), vertical / (2 * spanY)));
    const current = this.camera;
    if (!force && current?.scene === this.scene.id && current.x === x && current.y === y && current.scale === scale) return;
    this.camera = { scene: this.scene.id, x, y, scale };
    const position = { x: x + panel / (2 * scale), y: y - 31 / scale, scale };
    if (immediate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) canvas.pan(position);
    else void canvas.animatePan({ ...position, duration: 230 });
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

  mark(t, member, movement, targets) {
    if (!this.scene || canvas.scene?.id !== this.scene.id || !canvas.ready) return;
    if (!this.graphics || this.graphics.destroyed || !this.graphics.parent) {
      this.graphics = new PIXI.Graphics();
      this.graphics.eventMode = "none";
      canvas.interface.addChild(this.graphics);
    }
    const graphic = this.graphics.clear();
    const seen = new Set(t.seen), visible = visibleCells(t);
    const fill = (pos, color, alpha, inset = 0) => {
      const { x, y } = point(pos,t);
      graphic.beginFill(color, alpha).drawRect(x * GRID + inset, y * GRID + inset, GRID - inset * 2, GRID - inset * 2).endFill();
    };
    for (const [pos, tile] of t.cells.entries()) {
      if (tile === "#") fill(pos, 0x09131b, 1);
      else if (!seen.has(pos)) fill(pos, 0x09131b, 0.84);
      else if (!visible.has(pos)) fill(pos, 0x09131b, 0.54);
    }
    for (const pos of t.stains ?? []) if (visible.has(pos)) stain(graphic, center(pos,t));
    for (const pos of movement) fill(pos, 0x67d9f0, 0.09, 1);
    fill(t.exit, 0x45dc9d, 0.43, 3);
    for (const pos of neighbors(t.exit,t)) if (!blocks(t.cells[pos])) fill(pos, 0x45dc9d, 0.24, 3);
    if (member) {
      const p = center(member.pos,t);
      graphic.lineStyle(2, 0x80eaf7, 0.65).drawRect(p.x - GRID / 2 + 3, p.y - GRID / 2 + 3, GRID - 6, GRID - 6).lineStyle(0);
    }
    for (const unit of targets) fill(unit.pos, 0xfa5276, 0.38, 3);
    for (const token of this.scene.tokens) this.showToken(token, !token.hidden);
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
    this.camera = null;
    if (this.graphics && !this.graphics.destroyed) this.graphics.destroy();
    this.graphics = null;
    if (!canvas.scene?.getFlag(ID, "owner")) return;
    const original = game.scenes.get(this.previous) ?? game.scenes.active;
    if (original && original.id !== canvas.scene.id) await original.view();
    else if (this.originalViewKnown) await canvas.scene.unview();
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
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      this.step();
      await token.update({ ...points.at(-1), rotation }, { animate: false });
      unit.rotation = rotation;
      return;
    }
    let frame;
    let last = token.object?.mesh?.position.clone();
    let traveled = 0;
    this.step();
    const listen = () => {
      const current = token.object?.mesh?.position;
      const shown = !crewVision || (current && crewVision.has(indexOf(Math.floor(current.x / GRID),Math.floor(current.y / GRID),t)));
      if (crewVision) this.showToken(token, Boolean(shown));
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
        const { x, y } = point(unit.pos,t);
        await token.update({ x: x * GRID, y: y * GRID,
          rotation: unit.rotation ?? 0, "texture.anchorX": anchorX, "texture.anchorY": anchorY }, { animate: false });
        throw new Error("Le trajet est bloqué.");
      }
      await token.object?.movementAnimationPromise;
      if (token.rotation !== rotation) await token.update({ rotation }, { animate: false });
      unit.rotation = rotation;
    } finally { cancelAnimationFrame(frame); }
  }

  stabilize(medic) {
    return stabilizePatient(this.token(medic.id).actor, this.token("client").actor);
  }

  async strike(t, attacker, target, aimed, evade) {
    const source = this.token(attacker.id), victim = this.token(target.id);
    const { x, y } = point(attacker.pos,t);
    const rotation = facingBetween(attacker.pos,target.pos,t);
    const anchor = anchors(t, attacker, rotation);
    const changedFacing = source.rotation !== rotation;
    await source.update({ x: x * GRID, y: y * GRID, rotation,
      "texture.anchorX": anchor.x, "texture.anchorY": anchor.y }, { animate: false });
    if (changedFacing) await paintFacing();
    attacker.rotation = rotation;
    const meters = this.scene.grid.measurePath([
      { x: source.x + GRID / 2, y: source.y + GRID / 2 }, { x: victim.x + GRID / 2, y: victim.y + GRID / 2 }
    ]).distance;
    const result = await buildAttack(source, victim, meters, aimed, evade, attacker.enemy, target.enemy);
    if (!result) return null;
    const shown = canvas.scene?.id === this.scene.id;
    if (shown) await tracer(spriteCenter(attacker,source,t), spriteCenter(target,victim,t), Boolean(result.damage), result.burst,
      () => this.shot(result.burst));
    if (result.damage) await applyDamage(source, victim, result.attackType, result.damage);
    const before = target.hp;
    readSheet(attacker, source.actor);
    readSheet(target, victim.actor);
    const hpLoss = Math.max(0, before - target.hp);
    if (shown && hpLoss > 0) wound(center(target.pos,t));
    return { ...result, hpLoss };
  }
}








