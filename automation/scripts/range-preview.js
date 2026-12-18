import { setting, t, warn } from "./constants.js";
import { lookupDV, measureDistance } from "./geometry.js";

export function registerRangePreview() {
  let hovered = null;
  let tooltip = null;
  let frame = null;
  let revision = 0;

  function hide() {
    tooltip?.remove();
    tooltip = null;
  }

  function position() {
    if (!tooltip || !hovered) return;
    const gap = 8;
    const bounds = hovered.bounds;
    const right = canvas.clientCoordinatesFromCanvas({ x: bounds.right, y: bounds.y + bounds.height / 2 });
    const left = canvas.clientCoordinatesFromCanvas({ x: bounds.left, y: bounds.y });
    const { clientWidth, clientHeight } = document.documentElement;
    const { offsetWidth, offsetHeight } = tooltip;
    const x = right.x + gap + offsetWidth <= clientWidth - gap ? right.x + gap : left.x - gap - offsetWidth;
    tooltip.style.left = `${Math.max(gap, Math.min(x, clientWidth - offsetWidth - gap))}px`;
    tooltip.style.top = `${Math.max(gap, Math.min(right.y - offsetHeight / 2, clientHeight - offsetHeight - gap))}px`;
  }

  async function render(currentRevision) {
    if (!hovered?.isVisible || !canvas.ready || !setting("enabled")) return hide();
    const [source, ...others] = canvas.tokens.controlled;
    if (!source?.actor?.isOwner || others.length || source === hovered) return hide();

    const distance = measureDistance(source, hovered);
    if (distance === null) return hide();
    const weapons = source.actor.items.filter(({ type, system }) =>
      system?.isRanged && (type === "weapon" ||
        (type === "cyberware" && system.isWeapon && system.isInstalledInActor)));
    if (!weapons.length) return hide();

    const results = await Promise.all(weapons.map((weapon) => lookupDV(weapon, "attack", distance)));
    if (currentRevision !== revision) return;

    const range = document.createElement("div");
    range.className = "cca-range-preview-distance";
    range.textContent = t("rangePreview.distance", {
      distance: new Intl.NumberFormat(game.i18n.lang).format(distance),
      units: canvas.scene.grid.units || "m",
    });

    const rows = weapons.map((weapon, index) => {
      const { dv, outOfRange, maxRange } = results[index];
      const row = document.createElement("div");
      row.className = "cca-range-preview-row";
      const name = document.createElement("span");
      name.textContent = weapon.name;
      const value = document.createElement("strong");
      if (dv !== null) value.textContent = t("rangePreview.dv", { dv });
      else if (outOfRange && maxRange != null) value.textContent = t("rangePreview.outOfRange");
      else value.textContent = t("rangePreview.unavailable");
      row.append(name, value);
      return row;
    });

    if (!tooltip) {
      tooltip = document.createElement("div");
      tooltip.className = "cca-range-preview";
      document.body.append(tooltip);
    }
    tooltip.replaceChildren(range, ...rows);
    position();
  }

  function refresh() {
    revision++;
    if (!hovered || frame !== null) return;
    frame = requestAnimationFrame(() => {
      frame = null;
      const currentRevision = revision;
      render(currentRevision).catch((error) => {
        if (currentRevision !== revision) return;
        hide();
        warn("Impossible d’afficher les SD au survol.", error);
      });
    });
  }

  function clear() {
    hovered = null;
    revision++;
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    hide();
  }

  Hooks.on("hoverToken", (token, active) => {
    if (!active) {
      if (token === hovered) clear();
      return;
    }
    if (token !== hovered) hide();
    hovered = token;
    refresh();
  });
  Hooks.on("controlToken", () => {
    hide();
    refresh();
  });
  Hooks.on("refreshToken", (token, flags) => {
    if (!hovered || (token !== hovered && !token.controlled)) return;
    if (flags.refreshPosition || flags.refreshSize || flags.refreshVisibility || flags.refreshElevation) refresh();
  });
  Hooks.on("destroyToken", (token) => {
    if (token === hovered) clear();
    else if (hovered) refresh();
  });
  Hooks.on("canvasTearDown", clear);
  Hooks.on("canvasPan", position);
  window.addEventListener("resize", position);

  const refreshActor = (actor) => {
    if (hovered && canvas.tokens.controlled.some((token) => token.actor === actor)) refresh();
  };
  Hooks.on("updateActor", refreshActor);
  for (const hook of ["createItem", "updateItem", "deleteItem"]) {
    Hooks.on(hook, (item) => refreshActor(item.actor));
  }
  Hooks.on("updateRollTable", refresh);
}
