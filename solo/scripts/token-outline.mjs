export const TOKEN_OUTLINE_COLORS = Object.freeze({
  team: 0x48ffb5,    // Vert émeraude Trauma Team (alliés)
  victim: 0xffd452,  // Ambre / or d'urgence (victimes & client)
  hostile: 0xff4048  // Rouge alerte (hostiles)
});

const OUTLINE_THICKNESS = 3.0;
const OUTLINE_ALPHA = 0.95;

const OUTLINE_FRAGMENT = `
varying vec2 vTextureCoord;
uniform sampler2D uSampler;
uniform vec4 inputSize;
uniform vec3 uColor;
uniform float uThickness;
uniform float uAlpha;

void main(void) {
  vec4 own = texture2D(uSampler, vTextureCoord);
  if (own.a > 0.99) {
    gl_FragColor = own;
    return;
  }
  vec2 offset = uThickness * inputSize.zw;
  float outline = 0.0;
  outline = max(outline, texture2D(uSampler, vTextureCoord + vec2( offset.x,  0.0)).a);
  outline = max(outline, texture2D(uSampler, vTextureCoord + vec2(-offset.x,  0.0)).a);
  outline = max(outline, texture2D(uSampler, vTextureCoord + vec2( 0.0,  offset.y)).a);
  outline = max(outline, texture2D(uSampler, vTextureCoord + vec2( 0.0, -offset.y)).a);
  outline = max(outline, texture2D(uSampler, vTextureCoord + vec2( offset.x,  offset.y) * 0.7071).a);
  outline = max(outline, texture2D(uSampler, vTextureCoord + vec2(-offset.x,  offset.y) * 0.7071).a);
  outline = max(outline, texture2D(uSampler, vTextureCoord + vec2( offset.x, -offset.y) * 0.7071).a);
  outline = max(outline, texture2D(uSampler, vTextureCoord + vec2(-offset.x, -offset.y) * 0.7071).a);
  float oA = outline * uAlpha;
  float invA = 1.0 - own.a;
  gl_FragColor = vec4(own.rgb + uColor * oA * invA, own.a + oA * invA);
}
`;

const filterCache = new Map();

function hexToRgb(color) {
  return [
    ((color >> 16) & 0xff) / 255,
    ((color >> 8) & 0xff) / 255,
    (color & 0xff) / 255
  ];
}

function getOutlineFilter(color) {
  let filter = filterCache.get(color);
  if (!filter || filter.destroyed) {
    filter = new PIXI.Filter(undefined, OUTLINE_FRAGMENT, {
      uColor: hexToRgb(color),
      uThickness: OUTLINE_THICKNESS,
      uAlpha: OUTLINE_ALPHA
    });
    filter.padding = Math.ceil(OUTLINE_THICKNESS) + 2;
    filter._lrOutlineColor = color;
    filterCache.set(color, filter);
  }
  return filter;
}

export function outlineColorForToken(token, moduleId) {
  const doc = token?.document;
  if (!doc) return null;
  if (doc.getFlag?.(moduleId, "unit") === "navi") return null;
  if (doc.actor?.type === "container") return null;
  const disposition = doc.disposition;
  if (disposition === 1) return TOKEN_OUTLINE_COLORS.team;
  if (disposition === 0) return TOKEN_OUTLINE_COLORS.victim;
  if (disposition === -1) return TOKEN_OUTLINE_COLORS.hostile;
  return null;
}

export function applyTokenOutline(token, moduleId) {
  const mesh = token?.mesh;
  if (!mesh || mesh.destroyed || typeof PIXI?.Filter !== "function") return false;
  const color = outlineColorForToken(token, moduleId);
  const current = Array.isArray(mesh.filters) ? mesh.filters : [];
  const existing = current.find(f => f && f._lrOutlineColor !== undefined);
  if (color == null) {
    if (!existing) return false;
    const next = current.filter(f => f?._lrOutlineColor === undefined);
    mesh.filters = next.length ? next : null;
    return true;
  }
  if (existing && existing._lrOutlineColor === color) return false;
  const next = current.filter(f => f?._lrOutlineColor === undefined);
  next.push(getOutlineFilter(color));
  mesh.filters = next;
  return true;
}
