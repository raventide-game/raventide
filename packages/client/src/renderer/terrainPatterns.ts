import * as THREE from "three";

export interface TerrainPatternSet {
  readonly meadow: THREE.CanvasTexture;
  readonly woodland: THREE.CanvasTexture;
  readonly highland: THREE.CanvasTexture;
  readonly cliffStrata: THREE.CanvasTexture;
  readonly earthCoast: THREE.CanvasTexture;
  readonly macroWash: THREE.CanvasTexture;
  readonly toonGradient: THREE.DataTexture;
  dispose(): void;
}

function createSeededRng(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Draws a callback at all 9 toroidal wraparound offsets so canvas textures
 * tile seamlessly across world-space UVs with zero visible borders.
 */
function drawWrapped(
  ctx: CanvasRenderingContext2D,
  size: number,
  x: number,
  y: number,
  draw: (ox: number, oy: number) => void
): void {
  for (let dx = -size; dx <= size; dx += size) {
    for (let dy = -size; dy <= size; dy += size) {
      draw(x + dx, y + dy);
    }
  }
}

function createSeamlessCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Unable to acquire 2D context for procedural terrain pattern");
  }
  return [canvas, ctx];
}

function finalizeTileTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Painterly Nordic meadow & farmland pattern (Humankind / Total War inspired):
 * soft olive-emerald grass brushstrokes, golden-ochre tilled plots, and delicate ink tufts.
 */
function buildMeadowPattern(size = 256): THREE.CanvasTexture {
  const [canvas, ctx] = createSeamlessCanvas(size);
  const rand = createSeededRng(104729);

  ctx.fillStyle = "#6c8c4a";
  ctx.fillRect(0, 0, size, size);

  // Soft painterly field & pasture patches
  const patchColors = ["#7c9a52", "#5f8143", "#8ba157", "#768d49", "#989e58"];
  for (let i = 0; i < 48; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 20 + rand() * 38;
    const ry = 14 + rand() * 28;
    const rot = rand() * Math.PI;
    ctx.fillStyle = patchColors[Math.floor(rand() * patchColors.length)]!;
    ctx.globalAlpha = 0.34;
    drawWrapped(ctx, size, x, y, (ox, oy) => {
      ctx.save();
      ctx.translate(ox, oy);
      ctx.rotate(rot);
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
  }

  // Stylized repeating furrow / wheat-row patches (Humankind / Warhammer countryside patchwork)
  for (let p = 0; p < 8; p++) {
    const px = rand() * size;
    const py = rand() * size;
    const w = 42 + rand() * 52;
    const h = 28 + rand() * 38;
    const angle = (Math.floor(rand() * 4) * Math.PI) / 4 + (rand() - 0.5) * 0.16;
    drawWrapped(ctx, size, px, py, (ox, oy) => {
      ctx.save();
      ctx.translate(ox, oy);
      ctx.rotate(angle);
      ctx.fillStyle = p % 2 === 0 ? "#a9a659" : "#899a50";
      ctx.globalAlpha = 0.38;
      ctx.fillRect(-w * 0.5, -h * 0.5, w, h);

      ctx.strokeStyle = "#4d6131";
      ctx.lineWidth = 1.3;
      ctx.globalAlpha = 0.42;
      for (let ly = -h * 0.42; ly <= h * 0.42; ly += 5.0) {
        ctx.beginPath();
        ctx.moveTo(-w * 0.46, ly);
        ctx.lineTo(w * 0.46, ly);
        ctx.stroke();
      }
      // Subtle rustic hedgerow border along one edge
      ctx.strokeStyle = "#3c542b";
      ctx.lineWidth = 2.0;
      ctx.globalAlpha = 0.35;
      ctx.strokeRect(-w * 0.5, -h * 0.5, w, h);
      ctx.restore();
    });
  }

  // Subtle hand-drawn grass strokes & warm dry-brush highlights
  for (let i = 0; i < 240; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 5 + rand() * 9;
    const tilt = (rand() - 0.5) * 0.55;
    ctx.strokeStyle = rand() > 0.45 ? "#4a6633" : "#a8b86a";
    ctx.lineWidth = 1.1;
    ctx.globalAlpha = 0.32;
    drawWrapped(ctx, size, x, y, (ox, oy) => {
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(ox + tilt * len, oy - len);
      ctx.stroke();
    });
  }

  ctx.globalAlpha = 1;
  return finalizeTileTexture(canvas);
}

/**
 * Deep Nordic woodland floor: mossy humus, fallen pine needles, dappled shadow patches.
 */
function buildWoodlandPattern(size = 256): THREE.CanvasTexture {
  const [canvas, ctx] = createSeamlessCanvas(size);
  const rand = createSeededRng(203941);

  ctx.fillStyle = "#3a5b3b";
  ctx.fillRect(0, 0, size, size);

  const blotches = ["#2f4e34", "#476a42", "#28412d", "#516b40", "#3a4a33"];
  for (let i = 0; i < 72; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 12 + rand() * 32;
    ctx.fillStyle = blotches[Math.floor(rand() * blotches.length)]!;
    ctx.globalAlpha = 0.36;
    drawWrapped(ctx, size, x, y, (ox, oy) => {
      ctx.beginPath();
      ctx.arc(ox, oy, r, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  // Stippled fern & pine-needle brushwork
  for (let i = 0; i < 260; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const angle = rand() * Math.PI * 2;
    const len = 4 + rand() * 8;
    ctx.strokeStyle = rand() > 0.38 ? "#203624" : "#62824d";
    ctx.lineWidth = 1.25;
    ctx.globalAlpha = 0.38;
    drawWrapped(ctx, size, x, y, (ox, oy) => {
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(ox + Math.cos(angle) * len, oy + Math.sin(angle) * len);
      ctx.stroke();
    });
  }

  ctx.globalAlpha = 1;
  return finalizeTileTexture(canvas);
}

/**
 * Highland heather, lichen, scree pebbles & dry-brush contour hatching (Hills & Tundra).
 */
function buildHighlandPattern(size = 256): THREE.CanvasTexture {
  const [canvas, ctx] = createSeamlessCanvas(size);
  const rand = createSeededRng(309123);

  ctx.fillStyle = "#767b5f";
  ctx.fillRect(0, 0, size, size);

  const patches = ["#8a8b68", "#656b54", "#8b7f5d", "#6e7966", "#9a9576"];
  for (let i = 0; i < 60; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 16 + rand() * 34;
    const ry = 10 + rand() * 24;
    const rot = rand() * Math.PI;
    ctx.fillStyle = patches[Math.floor(rand() * patches.length)]!;
    ctx.globalAlpha = 0.36;
    drawWrapped(ctx, size, x, y, (ox, oy) => {
      ctx.save();
      ctx.translate(ox, oy);
      ctx.rotate(rot);
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
  }

  // Scattered scree rocks with subtle comic ink underside
  for (let i = 0; i < 75; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 2.5 + rand() * 5.5;
    const ry = 1.8 + rand() * 3.8;
    const rot = rand() * Math.PI;
    drawWrapped(ctx, size, x, y, (ox, oy) => {
      ctx.save();
      ctx.translate(ox, oy);
      ctx.rotate(rot);
      ctx.fillStyle = "#525852";
      ctx.globalAlpha = 0.42;
      ctx.beginPath();
      ctx.ellipse(1, 1.2, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#9da193";
      ctx.globalAlpha = 0.45;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 0.85, ry * 0.85, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
  }

  // Restrained illustrated hatching strokes
  for (let i = 0; i < 120; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 7 + rand() * 11;
    ctx.strokeStyle = "#3f463d";
    ctx.lineWidth = 1.0;
    ctx.globalAlpha = 0.26;
    drawWrapped(ctx, size, x, y, (ox, oy) => {
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(ox + len, oy + len * 0.35);
      ctx.stroke();
    });
  }

  ctx.globalAlpha = 1;
  return finalizeTileTexture(canvas);
}

/**
 * Stratified Nordic basalt cliff rock with crisp illustrated fissure lines & cross-hatching.
 * Used on mountains AND automatically projected on all Humankind-style cliff terraces.
 */
function buildCliffStrataPattern(size = 256): THREE.CanvasTexture {
  const [canvas, ctx] = createSeamlessCanvas(size);
  const rand = createSeededRng(408217);

  ctx.fillStyle = "#5c646c";
  ctx.fillRect(0, 0, size, size);

  // Horizontal sedimentary / basalt strata bands
  const bands = ["#4d555e", "#6b737a", "#555d66", "#787f84", "#474f58"];
  for (let y = 0; y < size; y += 16) {
    ctx.fillStyle = bands[Math.floor(rand() * bands.length)]!;
    ctx.globalAlpha = 0.5;
    ctx.fillRect(0, y, size, 12 + rand() * 10);
  }

  // Faceted rock slabs
  for (let i = 0; i < 55; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 18 + rand() * 34;
    const h = 8 + rand() * 16;
    ctx.fillStyle = rand() > 0.5 ? "#7a8289" : "#444c54";
    ctx.globalAlpha = 0.36;
    drawWrapped(ctx, size, x, y, (ox, oy) => {
      ctx.fillRect(ox, oy, w, h);
    });
  }

  // Crisp subtle comic ink strata cracks & vertical fissures
  ctx.strokeStyle = "#20262e";
  for (let i = 0; i < 95; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const horiz = rand() > 0.3;
    const len = horiz ? 16 + rand() * 38 : 8 + rand() * 20;
    ctx.lineWidth = horiz ? 1.5 : 1.1;
    ctx.globalAlpha = 0.42;
    drawWrapped(ctx, size, x, y, (ox, oy) => {
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      if (horiz) {
        ctx.lineTo(ox + len * 0.5, oy + (rand() - 0.5) * 4);
        ctx.lineTo(ox + len, oy + (rand() - 0.5) * 3);
      } else {
        ctx.lineTo(ox + (rand() - 0.5) * 4, oy + len);
      }
      ctx.stroke();
    });
  }

  ctx.globalAlpha = 1;
  return finalizeTileTexture(canvas);
}

/**
 * Packed earth, cobble & shingle grain (tinted for settlements, trails, and coastal beaches).
 */
function buildEarthCoastPattern(size = 256): THREE.CanvasTexture {
  const [canvas, ctx] = createSeamlessCanvas(size);
  const rand = createSeededRng(519337);

  ctx.fillStyle = "#9b8768";
  ctx.fillRect(0, 0, size, size);

  const washes = ["#a99675", "#8a7659", "#b3a181", "#7f6e54"];
  for (let i = 0; i < 64; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 10 + rand() * 28;
    ctx.fillStyle = washes[Math.floor(rand() * washes.length)]!;
    ctx.globalAlpha = 0.36;
    drawWrapped(ctx, size, x, y, (ox, oy) => {
      ctx.beginPath();
      ctx.arc(ox, oy, r, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  // Cobble / pebble stones with fine dark borders
  for (let i = 0; i < 140; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 2.2 + rand() * 4.5;
    const ry = 1.6 + rand() * 3.5;
    const rot = rand() * Math.PI;
    drawWrapped(ctx, size, x, y, (ox, oy) => {
      ctx.save();
      ctx.translate(ox, oy);
      ctx.rotate(rot);
      ctx.fillStyle = rand() > 0.45 ? "#b5a589" : "#7e6f58";
      ctx.strokeStyle = "#483f31";
      ctx.lineWidth = 0.75;
      ctx.globalAlpha = 0.45;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    });
  }

  ctx.globalAlpha = 1;
  return finalizeTileTexture(canvas);
}

/**
 * Low-frequency painterly watercolor/parchment wash overlaid across large world regions
 * so repeated biome patterns combine seamlessly like a hand-painted Warhammer/Humankind map.
 */
function buildMacroWashPattern(size = 256): THREE.CanvasTexture {
  const [canvas, ctx] = createSeamlessCanvas(size);
  const rand = createSeededRng(627491);

  ctx.fillStyle = "#808080";
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 70; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 24 + rand() * 54;
    const light = rand() > 0.5;
    ctx.fillStyle = light ? "#9e9888" : "#626a74";
    ctx.globalAlpha = 0.18;
    drawWrapped(ctx, size, x, y, (ox, oy) => {
      ctx.beginPath();
      ctx.arc(ox, oy, r, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  // Subtle canvas/brush paper tooth
  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 8 + rand() * 18;
    ctx.strokeStyle = rand() > 0.5 ? "#929292" : "#6d6d6d";
    ctx.lineWidth = 1.0;
    ctx.globalAlpha = 0.14;
    drawWrapped(ctx, size, x, y, (ox, oy) => {
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(ox + len, oy + (rand() - 0.5) * 5);
      ctx.stroke();
    });
  }

  ctx.globalAlpha = 1;
  const tex = finalizeTileTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}

/**
 * Soft 4-step painterly gradient ramp for subtle comic cel-shading on stylized props.
 */
function buildToonGradientTexture(): THREE.DataTexture {
  const colors = new Uint8Array([
    86, 92, 108, 255,
    144, 148, 156, 255,
    208, 206, 200, 255,
    250, 246, 236, 255
  ]);
  const tex = new THREE.DataTexture(colors, 4, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

export function createTerrainPatternSet(): TerrainPatternSet {
  const meadow = buildMeadowPattern();
  const woodland = buildWoodlandPattern();
  const highland = buildHighlandPattern();
  const cliffStrata = buildCliffStrataPattern();
  const earthCoast = buildEarthCoastPattern();
  const macroWash = buildMacroWashPattern();
  const toonGradient = buildToonGradientTexture();

  return {
    meadow,
    woodland,
    highland,
    cliffStrata,
    earthCoast,
    macroWash,
    toonGradient,
    dispose(): void {
      meadow.dispose();
      woodland.dispose();
      highland.dispose();
      cliffStrata.dispose();
      earthCoast.dispose();
      macroWash.dispose();
      toonGradient.dispose();
    }
  };
}
