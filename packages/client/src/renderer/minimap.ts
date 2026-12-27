import type { FactionVisibility, HexMap, Settlement, TerrainType, Warband } from "@raventide/engine";
import { isWarbandVisibleToFaction, isWaterTerrain } from "@raventide/engine";
import { computeTerritoryOwners, seatsVisibleTo } from "./territory";
import type { TerrainField } from "./terrainMath";
import type { KnownSite } from "../ui/villageView";
import { factionPalette } from "./warbandRenderer";

export interface MinimapExtent {
  readonly minX: number;
  readonly minZ: number;
  readonly maxX: number;
  readonly maxZ: number;
}

export interface MinimapBundle {
  readonly canvas: HTMLCanvasElement;
  update(
    settlements: readonly Settlement[],
    tiers: Uint8Array | null,
    sites: readonly KnownSite[],
    viewerFactionId: string | null
  ): void;
  setViewport(corners: readonly { x: number; z: number }[]): void;
  dispose(): void;
}

export const MINIMAP_PIXELS = 336;

const VILLAGE_MINIMAP_COLOUR = 0xb8bcc2;

const TERRAIN_COLOURS: Readonly<Record<TerrainType, number>> = {
  DEEP_SEA: 0x2f6f96,
  COAST: 0x2f6f96,
  FARMLAND: 0x7da35a,
  LIGHT_FOREST: 0x4f7a43,
  DENSE_FOREST: 0x2f5a35,
  HILLS: 0x7d7a66,
  MOUNTAINS: 0x8a8f96,
  TUNDRA: 0xa9b4b8,
  SETTLEMENT: 0xe0b865
};
const PARCHMENT_SHADES = [0xcbb587, 0xc4ad7f, 0xd2bd90, 0xbfa77a, 0xc8b184] as const;
export const MINIMAP_WARBANDS_EVENT = "minimap-warbands";

export interface MinimapMarker {
  readonly factionId: string;
  readonly coord: { readonly q: number; readonly r: number };
}

export function minimapUnexploredColor(tileIndex: number): number {
  return PARCHMENT_SHADES[(Math.imul(tileIndex + 1, 2654435761) >>> 16) % PARCHMENT_SHADES.length]!;
}

export function minimapWarbandMarkers(
  warbands: readonly Warband[],
  hexMap: HexMap,
  visibility: FactionVisibility | null,
  viewerFactionId: string
): MinimapMarker[] {
  return warbands
    .filter((w) => visibility === null || isWarbandVisibleToFaction(hexMap, w, viewerFactionId, visibility))
    .map((w) => ({ factionId: w.factionId, coord: w.coord }));
}

function ownersForSeats(
  hexMap: HexMap,
  seats: readonly Settlement[],
  tiers: Uint8Array | null
): Array<string | null> {
  return computeTerritoryOwners(hexMap, seats).map((owner, idx) =>
    tiers === null || (tiers[idx] ?? 0) > 0 ? owner : null
  );
}

export function minimapTileOwners(
  hexMap: HexMap,
  settlements: readonly Settlement[],
  tiers: Uint8Array | null,
  viewerFactionId: string
): Array<string | null> {
  return ownersForSeats(hexMap, seatsVisibleTo(hexMap, settlements, viewerFactionId, tiers), tiers);
}

export function minimapTerrainColor(terrain: TerrainType): number {
  return isWaterTerrain(terrain) ? TERRAIN_COLOURS.DEEP_SEA : TERRAIN_COLOURS[terrain];
}

function layout(extent: MinimapExtent, size: number) {
  const spanX = extent.maxX - extent.minX;
  const spanZ = extent.maxZ - extent.minZ;
  const scale = size / Math.max(spanX, spanZ);
  return {
    scale,
    offsetX: (size - spanX * scale) / 2,
    offsetY: (size - spanZ * scale) / 2
  };
}

export function worldToMinimap(
  extent: MinimapExtent,
  size: number,
  x: number,
  z: number
): { x: number; y: number } {
  const l = layout(extent, size);
  return { x: (x - extent.minX) * l.scale + l.offsetX, y: (z - extent.minZ) * l.scale + l.offsetY };
}

export function minimapToWorld(
  extent: MinimapExtent,
  size: number,
  px: number,
  py: number
): { x: number; z: number } {
  const l = layout(extent, size);
  return { x: (px - l.offsetX) / l.scale + extent.minX, z: (py - l.offsetY) / l.scale + extent.minZ };
}

function mixColour(a: number, b: number, t: number): number {
  const channel = (shift: number) => {
    const ca = (a >> shift) & 0xff;
    const cb = (b >> shift) & 0xff;
    return Math.round(ca + (cb - ca) * t);
  };
  return (channel(16) << 16) | (channel(8) << 8) | channel(0);
}

function cssColour(hex: number): string {
  return `#${hex.toString(16).padStart(6, "0")}`;
}

export function createMinimap(
  field: TerrainField,
  container: HTMLElement,
  onJump: (x: number, z: number) => void
): MinimapBundle {
  const extent: MinimapExtent = {
    minX: field.bounds.minX,
    minZ: field.bounds.minZ,
    maxX: field.bounds.maxX,
    maxZ: field.bounds.maxZ
  };
  const canvas = document.createElement("canvas");
  canvas.className = "map-minimap";
  canvas.id = "map-minimap";
  const baseLayout = layout(extent, MINIMAP_PIXELS);
  const { offsetX, offsetY } = baseLayout;
  const cropX = Math.floor(offsetX);
  const cropY = Math.floor(offsetY);
  canvas.width = MINIMAP_PIXELS - 2 * cropX;
  canvas.height = MINIMAP_PIXELS - 2 * cropY;
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "Minimap. Click or tap to move the camera.");
  const ctx = canvas.getContext("2d");
  ctx?.translate(-cropX, -cropY);

  const base = document.createElement("canvas");
  base.width = MINIMAP_PIXELS;
  base.height = MINIMAP_PIXELS;
  const baseCtx = base.getContext("2d");

  let viewport: readonly { x: number; z: number }[] = [];
  let warbandMarkers: readonly MinimapMarker[] = [];
  const tilePx = Math.max(2, Math.ceil(baseLayout.scale * field.hexRadius * 1.8));
  const projectX = (x: number): number => (x - extent.minX) * baseLayout.scale + baseLayout.offsetX;
  const projectY = (z: number): number => (z - extent.minZ) * baseLayout.scale + baseLayout.offsetY;

  const draw = (): void => {
    if (!ctx) return;
    ctx.clearRect(0, 0, MINIMAP_PIXELS, MINIMAP_PIXELS);
    ctx.drawImage(base, 0, 0);
    const radius = tilePx * 0.75;
    for (const marker of warbandMarkers) {
      const idx = field.hexMap.getTileIndex(marker.coord.q, marker.coord.r);
      if (idx === -1) continue;
      const px = projectX(field.tileCenters[idx * 3]!);
      const py = projectY(field.tileCenters[idx * 3 + 2]!);
      ctx.beginPath();
      ctx.moveTo(px, py - radius);
      ctx.lineTo(px + radius, py);
      ctx.lineTo(px, py + radius);
      ctx.lineTo(px - radius, py);
      ctx.closePath();
      ctx.fillStyle = cssColour(factionPalette(marker.factionId).primary);
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = "#14100b";
      ctx.stroke();
    }
    if (viewport.length < 3) return;
    ctx.beginPath();
    viewport.forEach((corner, i) => {
      const px = projectX(corner.x);
      const py = projectY(corner.z);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#fff4d6";
    ctx.stroke();
  };

  const update = (
    settlements: readonly Settlement[],
    tiers: Uint8Array | null,
    sites: readonly KnownSite[],
    viewerFactionId: string | null
  ): void => {
    if (!baseCtx) return;
    const seats = viewerFactionId === null ? [] : seatsVisibleTo(field.hexMap, settlements, viewerFactionId, tiers);
    const owners = viewerFactionId === null ? [] : ownersForSeats(field.hexMap, seats, tiers);
    baseCtx.clearRect(0, 0, MINIMAP_PIXELS, MINIMAP_PIXELS);
    const size = tilePx;
    const half = size / 2;
    for (let i = 0; i < field.hexMap.tiles.length; i++) {
      const tile = field.hexMap.tiles[i]!;
      const px = projectX(field.tileCenters[i * 3]!);
      const py = projectY(field.tileCenters[i * 3 + 2]!);
      const owner = owners[i];
      const unexplored = tiers !== null && (tiers[i] ?? 0) === 0;
      let colour = unexplored ? minimapUnexploredColor(i) : minimapTerrainColor(tile.terrain);
      if (owner) {
        colour = mixColour(colour, factionPalette(owner).primary, 0.6);
      }
      baseCtx.fillStyle = cssColour(colour);
      baseCtx.fillRect(px - half, py - half, size, size);
    }
    for (const s of seats) {
      const idx = field.hexMap.getTileIndex(s.coord.q, s.coord.r);
      if (idx === -1 || (tiers !== null && (tiers[idx] ?? 0) === 0)) continue;
      const px = projectX(field.tileCenters[idx * 3]!);
      const py = projectY(field.tileCenters[idx * 3 + 2]!);
      baseCtx.fillStyle = cssColour(factionPalette(s.factionId).accent);
      baseCtx.fillRect(px - half * 1.4, py - half * 1.4, size * 1.4, size * 1.4);
    }
    for (const site of sites) {
      if (!site.village) continue;
      const idx = field.hexMap.getTileIndex(site.coord.q, site.coord.r);
      if (idx === -1 || (tiers !== null && (tiers[idx] ?? 0) === 0)) continue;
      const px = projectX(field.tileCenters[idx * 3]!);
      const py = projectY(field.tileCenters[idx * 3 + 2]!);
      baseCtx.fillStyle = cssColour(VILLAGE_MINIMAP_COLOUR);
      baseCtx.fillRect(px - half * 0.8, py - half * 0.8, size * 0.8, size * 0.8);
    }
    draw();
  };

  const onPointerDown = (ev: PointerEvent): void => {
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const px = ((ev.clientX - rect.left) / rect.width) * canvas.width + cropX;
    const py = ((ev.clientY - rect.top) / rect.height) * canvas.height + cropY;
    const target = minimapToWorld(extent, MINIMAP_PIXELS, px, py);
    ev.preventDefault();
    ev.stopPropagation();
    onJump(target.x, target.z);
  };
  canvas.addEventListener("pointerdown", onPointerDown);
  const frame = document.createElement("div");
  frame.className = "map-minimap-frame";
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "map-minimap-toggle";
  toggle.dataset["testid"] = "minimap-toggle";
  toggle.setAttribute("aria-controls", canvas.id);
  const setCollapsed = (collapsed: boolean): void => {
    frame.classList.toggle("collapsed", collapsed);
    toggle.textContent = collapsed ? "Show map" : "Hide map";
    toggle.setAttribute("aria-expanded", String(!collapsed));
  };
  setCollapsed(false);
  toggle.addEventListener("click", () => setCollapsed(!frame.classList.contains("collapsed")));
  frame.append(canvas, toggle);
  container.appendChild(frame);

  const onWarbands = (ev: Event): void => {
    warbandMarkers = (ev as CustomEvent<readonly MinimapMarker[]>).detail;
    draw();
  };
  canvas.addEventListener(MINIMAP_WARBANDS_EVENT, onWarbands);

  return {
    canvas,
    update,
    setViewport(corners): void {
      viewport = corners;
      draw();
    },
    dispose(): void {
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener(MINIMAP_WARBANDS_EVENT, onWarbands);
      frame.remove();
    }
  };
}
