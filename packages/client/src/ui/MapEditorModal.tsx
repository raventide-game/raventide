import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type JSX,
  type PointerEvent as ReactPointerEvent
} from "react";
import {
  HEX_DIRECTIONS,
  MAP_CLIMATES,
  MAP_SCHEMA_VERSION,
  MAP_SIZE_PRESETS,
  TERRAIN_SPECS,
  axialKey,
  axialToWorld,
  evaluateStartBalance,
  generateProceduralMap,
  hasRiverOnEdge,
  hexDistanceCoords,
  hexNeighbor,
  isLandPassable,
  isWaterTerrain,
  listBuiltinMaps,
  normalizeZero,
  oppositeDirection,
  parseMapJson,
  serializeMapJson,
  setRiverOnEdge,
  validateMap,
  type AxialCoord,
  type ElevationTier,
  type HexDirection,
  type MapClimate,
  type MapDefinition,
  type MapSizePreset,
  type MapTile,
  type StartPosition,
  type TerrainType
} from "@raventide/engine";

export interface MapEditorModalProps {
  readonly open: boolean;
  readonly initialMap: MapDefinition;
  readonly onClose: () => void;
  readonly onPlayMap: (definition: MapDefinition, factionCount: number) => void;
}

type EditorToolId =
  | "inspect"
  | TerrainType
  | "MOUNTAIN_PASS"
  | "river"
  | "harbor"
  | "start";

interface StatusMessage {
  readonly kind: "ok" | "err" | "";
  readonly message: string;
}

const HEX_SIZE = 22;
const MAX_STARTS = 8;
const MIN_STARTS = 2;
const MAX_MAP_IMPORT_BYTES = 2 * 1024 * 1024;
const MAX_MAP_ID_LENGTH = 128;
const MAX_MAP_NAME_LENGTH = 128;
const MAX_MAP_DESCRIPTION_LENGTH = 1024;
const FORBIDDEN_PROTOTYPE_KEYS = new Set<string>(["__proto__", "constructor", "prototype"]);
const CONTROL_CHAR_RE = /[\x00-\x1f\x7f]/;

const HEX_CORNERS: ReadonlyArray<readonly [number, number]> = Array.from({ length: 6 }, (_, i) => {
  const angle = (i * Math.PI) / 3 - Math.PI / 6;
  return [Math.cos(angle) * HEX_SIZE, Math.sin(angle) * HEX_SIZE] as const;
});

const DIRECTION_LABELS: Readonly<Record<HexDirection, string>> = {
  0: "E",
  1: "SE",
  2: "SW",
  3: "W",
  4: "NW",
  5: "NE"
};

const ALL_DIRECTIONS: readonly HexDirection[] = [0, 1, 2, 3, 4, 5];

const TERRAIN_COLORS: Readonly<Record<TerrainType, string>> = {
  DEEP_SEA: "#122a42",
  COAST: "#2b6080",
  FARMLAND: "#7a9652",
  LIGHT_FOREST: "#4b7344",
  DENSE_FOREST: "#2a4b34",
  HILLS: "#7e735c",
  MOUNTAINS: "#5c636e",
  TUNDRA: "#8e9896",
  SETTLEMENT: "#b38246"
};

const MOUNTAIN_PASS_COLOR = "#7c7464";

const CLIMATE_LABELS: Readonly<Record<MapClimate, string>> = {
  fjord: "Fjordlands",
  north_sea: "North Sea Rim",
  riverlands: "Riverlands"
};

const SIZE_LABELS: Readonly<Record<MapSizePreset, string>> = {
  small: "Small (22x16)",
  medium: "Medium (28x20)",
  large: "Large (34x24)"
};

const DEFAULT_HOLD_NAMES: readonly string[] = [
  "Hrafnsvik",
  "Ulfheim",
  "Skagahold",
  "Kaldurstrand",
  "Vestergard",
  "Bjornstead",
  "Eikfjord",
  "Solfjell",
  "Drakkarhavn",
  "Stormvik",
  "Jernborg",
  "Frostheim"
];

interface ToolSpec {
  readonly id: EditorToolId;
  readonly label: string;
  readonly shortLabel: string;
  readonly swatch?: string;
}

const UTILITY_TOOLS: readonly ToolSpec[] = [
  { id: "inspect", label: "Inspect", shortLabel: "Inspect" },
  { id: "river", label: "River Edge", shortLabel: "River", swatch: "#4fc3f7" },
  { id: "harbor", label: "Harbor", shortLabel: "Harbor", swatch: "#7ad7f0" },
  { id: "start", label: "Start Slot", shortLabel: "Start", swatch: "#d9a441" }
];

const TERRAIN_BRUSHES: readonly ToolSpec[] = [
  { id: "DEEP_SEA", label: "Deep Sea", shortLabel: "Deep Sea", swatch: TERRAIN_COLORS.DEEP_SEA },
  { id: "COAST", label: "Coast / Fjord", shortLabel: "Coast", swatch: TERRAIN_COLORS.COAST },
  { id: "FARMLAND", label: "Farmland", shortLabel: "Farmland", swatch: TERRAIN_COLORS.FARMLAND },
  {
    id: "LIGHT_FOREST",
    label: "Light Forest",
    shortLabel: "Lt Forest",
    swatch: TERRAIN_COLORS.LIGHT_FOREST
  },
  {
    id: "DENSE_FOREST",
    label: "Dense Forest",
    shortLabel: "Dn Forest",
    swatch: TERRAIN_COLORS.DENSE_FOREST
  },
  { id: "HILLS", label: "Hills", shortLabel: "Hills", swatch: TERRAIN_COLORS.HILLS },
  { id: "MOUNTAINS", label: "Mountains", shortLabel: "Mountains", swatch: TERRAIN_COLORS.MOUNTAINS },
  {
    id: "MOUNTAIN_PASS",
    label: "Mountain Pass",
    shortLabel: "Mtn Pass",
    swatch: MOUNTAIN_PASS_COLOR
  },
  { id: "TUNDRA", label: "Tundra / Bog", shortLabel: "Tundra", swatch: TERRAIN_COLORS.TUNDRA },
  {
    id: "SETTLEMENT",
    label: "Settlement",
    shortLabel: "Settlement",
    swatch: TERRAIN_COLORS.SETTLEMENT
  }
];

const FOCUSABLE_SELECTOR = [
  'button:not([disabled]):not([tabindex="-1"])',
  'a[href]:not([tabindex="-1"])',
  'input:not([disabled]):not([tabindex="-1"])',
  'select:not([disabled]):not([tabindex="-1"])',
  'textarea:not([disabled]):not([tabindex="-1"])',
  '[tabindex]:not([tabindex="-1"]):not([disabled])'
].join(", ");

const CAMERA_BLOCKED_KEYS = new Set([
  "arrowleft",
  "arrowright",
  "arrowup",
  "arrowdown",
  "w",
  "a",
  "s",
  "d",
  "q",
  "e",
  "+",
  "=",
  "-",
  "_",
  "g"
]);

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => el.offsetParent !== null
  );
}

function clearRiverOnEdge(riverEdges: number, dir: HexDirection): number {
  return (riverEdges & ~(1 << dir)) & 0x3f;
}

function makeCleanTile(input: {
  readonly q: number;
  readonly r: number;
  readonly terrain: TerrainType;
  readonly elevation: ElevationTier;
  readonly riverEdges: number;
  readonly isPass?: boolean;
  readonly settlementName?: string;
  readonly hasHarbor?: boolean;
}): MapTile {
  const tile: {
    q: number;
    r: number;
    terrain: TerrainType;
    elevation: ElevationTier;
    riverEdges: number;
    isPass?: boolean;
    settlementName?: string;
    hasHarbor?: boolean;
  } = {
    q: normalizeZero(input.q),
    r: normalizeZero(input.r),
    terrain: input.terrain,
    elevation: input.elevation,
    riverEdges: normalizeZero(input.riverEdges) & 0x3f
  };
  if (input.terrain === "MOUNTAINS" && input.isPass === true) {
    tile.isPass = true;
  }
  if (input.terrain === "SETTLEMENT") {
    if (input.settlementName !== undefined && input.settlementName.trim().length > 0) {
      tile.settlementName = input.settlementName;
    }
    if (input.hasHarbor === true) {
      tile.hasHarbor = true;
    }
  }
  return tile;
}

function cloneMapDefinition(map: MapDefinition): MapDefinition {
  return {
    schemaVersion: MAP_SCHEMA_VERSION,
    id: map.id,
    name: map.name,
    description: map.description,
    minPlayers: map.minPlayers,
    maxPlayers: map.maxPlayers,
    tiles: map.tiles.map((t) =>
      makeCleanTile({
        q: t.q,
        r: t.r,
        terrain: t.terrain,
        elevation: t.elevation,
        riverEdges: t.riverEdges,
        ...(t.isPass === true ? { isPass: true } : {}),
        ...(t.settlementName !== undefined ? { settlementName: t.settlementName } : {}),
        ...(t.hasHarbor === true ? { hasHarbor: true } : {})
      })
    ),
    starts: map.starts.map((s) => ({
      slot: normalizeZero(s.slot),
      q: normalizeZero(s.q),
      r: normalizeZero(s.r),
      name: s.name
    }))
  };
}

function buildTileIndexMap(tiles: readonly MapTile[]): Map<string, number> {
  const map = new Map<string, number>();
  for (let i = 0; i < tiles.length; i++) {
    const t = tiles[i]!;
    map.set(axialKey(t), i);
  }
  return map;
}

function tileHasAdjacentCoast(
  tiles: readonly MapTile[],
  indexByKey: Map<string, number>,
  coord: AxialCoord
): boolean {
  for (const dir of ALL_DIRECTIONS) {
    const nIdx = indexByKey.get(axialKey(hexNeighbor(coord, dir)));
    if (nIdx !== undefined && tiles[nIdx]?.terrain === "COAST") {
      return true;
    }
  }
  return false;
}

function compactStartSlots(starts: readonly StartPosition[]): StartPosition[] {
  return [...starts]
    .sort((a, b) => a.slot - b.slot)
    .map((s, idx) => ({
      slot: idx,
      q: normalizeZero(s.q),
      r: normalizeZero(s.r),
      name: s.name
    }));
}

function syncPlayerBoundsAfterStartCount(
  minPlayers: number,
  maxPlayers: number,
  startCount: number,
  expandMax: boolean
): { readonly minPlayers: number; readonly maxPlayers: number } {
  let nextMin = Math.max(MIN_STARTS, minPlayers);
  let nextMax = Math.max(nextMin, maxPlayers);
  if (startCount >= MIN_STARTS) {
    if (nextMax > startCount) {
      nextMax = startCount;
    } else if (expandMax && startCount > nextMax) {
      nextMax = Math.min(MAX_STARTS, startCount);
    }
    if (nextMin > nextMax) {
      nextMin = nextMax;
    }
  }
  return { minPlayers: nextMin, maxPlayers: nextMax };
}

function pickUniqueHoldName(starts: readonly StartPosition[], fallbackIndex: number): string {
  const used = new Set(starts.map((s) => s.name.toLowerCase()));
  for (const name of DEFAULT_HOLD_NAMES) {
    if (!used.has(name.toLowerCase())) {
      return name;
    }
  }
  return `Hold ${fallbackIndex + 1}`;
}

function findDirectionBetween(from: AxialCoord, to: AxialCoord): HexDirection | null {
  const dq = to.q - from.q;
  const dr = to.r - from.r;
  for (const dir of ALL_DIRECTIONS) {
    const offset = HEX_DIRECTIONS[dir]!;
    if (offset.q === dq && offset.r === dr) {
      return dir;
    }
  }
  return null;
}

function applyTerrainPaint(
  map: MapDefinition,
  coord: AxialCoord,
  terrain: TerrainType,
  isPass: boolean
): MapDefinition {
  const indexByKey = buildTileIndexMap(map.tiles);
  const targetKey = axialKey(coord);
  const tileIdx = indexByKey.get(targetKey);
  if (tileIdx === undefined) {
    return map;
  }

  const oldTile = map.tiles[tileIdx]!;
  const nextTiles = [...map.tiles];
  const targetIsWater = isWaterTerrain(terrain);
  const nextElevation = TERRAIN_SPECS[terrain].validElevations[0]!;
  let nextRiverEdges = oldTile.riverEdges;

  if (targetIsWater) {
    nextRiverEdges = 0;
    for (const dir of ALL_DIRECTIONS) {
      const nCoord = hexNeighbor(coord, dir);
      const nIdx = indexByKey.get(axialKey(nCoord));
      if (nIdx === undefined) continue;
      const neighbor = nextTiles[nIdx]!;
      const opp = oppositeDirection(dir);
      if (hasRiverOnEdge(neighbor.riverEdges, opp)) {
        nextTiles[nIdx] = makeCleanTile({
          ...neighbor,
          riverEdges: clearRiverOnEdge(neighbor.riverEdges, opp)
        });
      }
    }
  }

  const existingStart = map.starts.find((s) => s.q === coord.q && s.r === coord.r);

  let nextSettlementName: string | undefined;
  let nextHasHarbor = false;
  if (terrain === "SETTLEMENT") {
    nextSettlementName =
      existingStart?.name ?? oldTile.settlementName ?? `Hold (${coord.q},${coord.r})`;
    nextHasHarbor =
      oldTile.hasHarbor === true && tileHasAdjacentCoast(nextTiles, indexByKey, coord);
  }

  nextTiles[tileIdx] = makeCleanTile({
    q: oldTile.q,
    r: oldTile.r,
    terrain,
    elevation: nextElevation,
    riverEdges: nextRiverEdges,
    ...(terrain === "MOUNTAINS" && isPass ? { isPass: true } : {}),
    ...(nextSettlementName !== undefined ? { settlementName: nextSettlementName } : {}),
    ...(nextHasHarbor ? { hasHarbor: true } : {})
  });

  // If a COAST tile was converted to non-COAST, clean up neighboring harbors that lost their last coast.
  if (oldTile.terrain === "COAST" && terrain !== "COAST") {
    for (const dir of ALL_DIRECTIONS) {
      const nCoord = hexNeighbor(coord, dir);
      const nIdx = indexByKey.get(axialKey(nCoord));
      if (nIdx === undefined) continue;
      const neighbor = nextTiles[nIdx]!;
      if (neighbor.terrain === "SETTLEMENT" && neighbor.hasHarbor === true) {
        if (!tileHasAdjacentCoast(nextTiles, indexByKey, nCoord)) {
          nextTiles[nIdx] = makeCleanTile({
            q: neighbor.q,
            r: neighbor.r,
            terrain: neighbor.terrain,
            elevation: neighbor.elevation,
            riverEdges: neighbor.riverEdges,
            ...(neighbor.settlementName !== undefined
              ? { settlementName: neighbor.settlementName }
              : {})
          });
        }
      }
    }
  }

  let nextStarts = map.starts;
  let nextMinPlayers = map.minPlayers;
  let nextMaxPlayers = map.maxPlayers;

  if (existingStart && terrain !== "SETTLEMENT") {
    nextStarts = compactStartSlots(
      map.starts.filter((s) => !(s.q === coord.q && s.r === coord.r))
    );
    const bounds = syncPlayerBoundsAfterStartCount(
      map.minPlayers,
      map.maxPlayers,
      nextStarts.length,
      false
    );
    nextMinPlayers = bounds.minPlayers;
    nextMaxPlayers = bounds.maxPlayers;
  }

  return {
    ...map,
    minPlayers: nextMinPlayers,
    maxPlayers: nextMaxPlayers,
    tiles: nextTiles,
    starts: nextStarts
  };
}

function toggleSymmetricRiverEdge(
  map: MapDefinition,
  coord: AxialCoord,
  dir: HexDirection
): { readonly map: MapDefinition; readonly status: StatusMessage } {
  const indexByKey = buildTileIndexMap(map.tiles);
  const aIdx = indexByKey.get(axialKey(coord));
  const bCoord = hexNeighbor(coord, dir);
  const bIdx = indexByKey.get(axialKey(bCoord));

  if (aIdx === undefined || bIdx === undefined) {
    return {
      map,
      status: {
        kind: "err",
        message: `No neighbor tile to the ${DIRECTION_LABELS[dir]} of (${coord.q}, ${coord.r}).`
      }
    };
  }

  const tileA = map.tiles[aIdx]!;
  const tileB = map.tiles[bIdx]!;
  if (isWaterTerrain(tileA.terrain) || isWaterTerrain(tileB.terrain)) {
    return {
      map,
      status: {
        kind: "err",
        message: "Rivers can only be placed on shared edges between two land tiles."
      }
    };
  }

  const opp = oppositeDirection(dir);
  const currentlyHas = hasRiverOnEdge(tileA.riverEdges, dir);
  const nextTiles = [...map.tiles];

  nextTiles[aIdx] = makeCleanTile({
    ...tileA,
    riverEdges: currentlyHas
      ? clearRiverOnEdge(tileA.riverEdges, dir)
      : setRiverOnEdge(tileA.riverEdges, dir)
  });
  nextTiles[bIdx] = makeCleanTile({
    ...tileB,
    riverEdges: currentlyHas
      ? clearRiverOnEdge(tileB.riverEdges, opp)
      : setRiverOnEdge(tileB.riverEdges, opp)
  });

  return {
    map: { ...map, tiles: nextTiles },
    status: {
      kind: "ok",
      message: `${currentlyHas ? "Removed" : "Added"} river (${DIRECTION_LABELS[dir]}) between (${tileA.q}, ${tileA.r}) and (${tileB.q}, ${tileB.r}).`
    }
  };
}

function toggleHarborAt(
  map: MapDefinition,
  coord: AxialCoord
): { readonly map: MapDefinition; readonly status: StatusMessage } {
  const indexByKey = buildTileIndexMap(map.tiles);
  const idx = indexByKey.get(axialKey(coord));
  if (idx === undefined) {
    return { map, status: { kind: "err", message: "Selected hex is outside the map." } };
  }

  const tile = map.tiles[idx]!;
  if (tile.terrain !== "SETTLEMENT") {
    return {
      map,
      status: {
        kind: "err",
        message: `Harbors require a Settlement tile; (${tile.q}, ${tile.r}) is ${TERRAIN_SPECS[tile.terrain].label}.`
      }
    };
  }

  const nextTiles = [...map.tiles];
  if (tile.hasHarbor === true) {
    nextTiles[idx] = makeCleanTile({
      q: tile.q,
      r: tile.r,
      terrain: tile.terrain,
      elevation: tile.elevation,
      riverEdges: tile.riverEdges,
      ...(tile.settlementName !== undefined ? { settlementName: tile.settlementName } : {})
    });
    return {
      map: { ...map, tiles: nextTiles },
      status: { kind: "ok", message: `Removed harbor at (${tile.q}, ${tile.r}).` }
    };
  }

  if (!tileHasAdjacentCoast(map.tiles, indexByKey, coord)) {
    return {
      map,
      status: {
        kind: "err",
        message: `Cannot add harbor at (${tile.q}, ${tile.r}): settlement is not adjacent to a Coast tile.`
      }
    };
  }

  nextTiles[idx] = makeCleanTile({
    q: tile.q,
    r: tile.r,
    terrain: tile.terrain,
    elevation: tile.elevation,
    riverEdges: tile.riverEdges,
    ...(tile.settlementName !== undefined ? { settlementName: tile.settlementName } : {}),
    hasHarbor: true
  });
  return {
    map: { ...map, tiles: nextTiles },
    status: { kind: "ok", message: `Added harbor at (${tile.q}, ${tile.r}).` }
  };
}

function placeStartAt(
  map: MapDefinition,
  coord: AxialCoord,
  requestedSlot: number
): { readonly map: MapDefinition; readonly assignedSlot: number; readonly status: StatusMessage } {
  const indexByKey = buildTileIndexMap(map.tiles);
  const idx = indexByKey.get(axialKey(coord));
  if (idx === undefined) {
    return {
      map,
      assignedSlot: requestedSlot,
      status: { kind: "err", message: "Selected hex is outside the map." }
    };
  }

  const tile = map.tiles[idx]!;
  if (!isLandPassable(tile)) {
    return {
      map,
      assignedSlot: requestedSlot,
      status: {
        kind: "err",
        message: `Start positions must be placed on land-passable terrain (cannot place on ${TERRAIN_SPECS[tile.terrain].label}).`
      }
    };
  }

  const occupant = map.starts.find((s) => s.q === coord.q && s.r === coord.r);
  const existingForSlot = map.starts.find((s) => s.slot === requestedSlot);
  if (occupant && occupant.slot !== requestedSlot) {
    return {
      map,
      assignedSlot: requestedSlot,
      status: {
        kind: "err",
        message: `Start #${occupant.slot + 1} (${occupant.name}) already occupies (${coord.q}, ${coord.r}).`
      }
    };
  }

  let nextStarts: StartPosition[];
  let startName: string;
  let assignedSlot: number;
  let expanded = false;

  if (existingForSlot) {
    assignedSlot = existingForSlot.slot;
    startName = existingForSlot.name;
    nextStarts = map.starts.map((s) =>
      s.slot === existingForSlot.slot
        ? { slot: s.slot, q: normalizeZero(coord.q), r: normalizeZero(coord.r), name: s.name }
        : s
    );
  } else {
    if (map.starts.length >= MAX_STARTS) {
      return {
        map,
        assignedSlot: map.starts.length - 1,
        status: { kind: "err", message: `Maximum of ${MAX_STARTS} start positions reached.` }
      };
    }
    assignedSlot = map.starts.length;
    startName =
      tile.terrain === "SETTLEMENT" && tile.settlementName
        ? tile.settlementName
        : pickUniqueHoldName(map.starts, assignedSlot);
    nextStarts = compactStartSlots([
      ...map.starts,
      { slot: assignedSlot, q: normalizeZero(coord.q), r: normalizeZero(coord.r), name: startName }
    ]);
    expanded = true;
  }

  const nextTiles = [...map.tiles];
  const keepHarbor =
    tile.terrain === "SETTLEMENT" &&
    tile.hasHarbor === true &&
    tileHasAdjacentCoast(map.tiles, indexByKey, coord);

  nextTiles[idx] = makeCleanTile({
    q: tile.q,
    r: tile.r,
    terrain: "SETTLEMENT",
    elevation: TERRAIN_SPECS.SETTLEMENT.validElevations[0]!,
    riverEdges: tile.riverEdges,
    settlementName: startName,
    ...(keepHarbor ? { hasHarbor: true } : {})
  });

  const bounds = syncPlayerBoundsAfterStartCount(
    map.minPlayers,
    map.maxPlayers,
    nextStarts.length,
    expanded
  );

  return {
    map: {
      ...map,
      minPlayers: bounds.minPlayers,
      maxPlayers: bounds.maxPlayers,
      tiles: nextTiles,
      starts: nextStarts
    },
    assignedSlot,
    status: {
      kind: "ok",
      message: `Placed Start #${assignedSlot + 1} (${startName}) at (${coord.q}, ${coord.r}).`
    }
  };
}

function hexPolygonPoints(cx: number, cy: number): string {
  return HEX_CORNERS.map(([dx, dy]) => `${(cx + dx).toFixed(2)},${(cy + dy).toFixed(2)}`).join(" ");
}

function isTerrainBrush(tool: EditorToolId): tool is TerrainType | "MOUNTAIN_PASS" {
  return tool !== "inspect" && tool !== "river" && tool !== "harbor" && tool !== "start";
}

function defaultFactionCountFor(map: MapDefinition): number {
  const clampedMin = Math.max(MIN_STARTS, map.minPlayers);
  const clampedMax = Math.max(clampedMin, map.maxPlayers);
  return Math.max(clampedMin, Math.min(4, clampedMax));
}

export function MapEditorModal({
  open,
  initialMap,
  onClose,
  onPlayMap
}: MapEditorModalProps): JSX.Element | null {
  const [draftMap, setDraftMap] = useState<MapDefinition>(() => cloneMapDefinition(initialMap));
  const [committedStructure, setCommittedStructure] = useState<{
    readonly tiles: readonly MapTile[];
    readonly starts: readonly StartPosition[];
  }>(() => ({ tiles: draftMap.tiles, starts: draftMap.starts }));
  const [activeTool, setActiveTool] = useState<EditorToolId>("FARMLAND");
  const [selectedCoord, setSelectedCoord] = useState<AxialCoord | null>(() =>
    initialMap.starts[0] ? { q: initialMap.starts[0].q, r: initialMap.starts[0].r } : null
  );
  const [activeStartSlot, setActiveStartSlot] = useState<number>(0);
  const [factionCount, setFactionCount] = useState<number>(() => defaultFactionCountFor(initialMap));
  const [statusMessage, setStatusMessage] = useState<StatusMessage>({ kind: "", message: "" });
  const [zoom, setZoom] = useState<number>(1);
  const [genSize, setGenSize] = useState<MapSizePreset>("small");
  const [genClimate, setGenClimate] = useState<MapClimate>("fjord");
  const [genSeedInput, setGenSeedInput] = useState<string>("1337");
  const [minPlayersInput, setMinPlayersInput] = useState<string>(String(initialMap.minPlayers));
  const [maxPlayersInput, setMaxPlayersInput] = useState<string>(String(initialMap.maxPlayers));

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const openRef = useRef<boolean>(open);
  openRef.current = open;
  const wasOpenRef = useRef<boolean>(open);
  const importSeqRef = useRef<number>(0);
  const isDraggingRef = useRef<boolean>(false);
  const dragDirtyRef = useRef<boolean>(false);
  const lastDragCoordRef = useRef<AxialCoord | null>(null);
  const draftMapRef = useRef<MapDefinition>(draftMap);
  draftMapRef.current = draftMap;

  const commitDraftMap = useCallback((nextMap: MapDefinition): void => {
    const prevMap = draftMapRef.current;
    draftMapRef.current = nextMap;
    setDraftMap(nextMap);
    if (nextMap.starts.length < prevMap.starts.length) {
      const maxSlot = Math.min(MAX_STARTS - 1, nextMap.starts.length);
      setActiveStartSlot((prev) => Math.max(0, Math.min(prev, maxSlot)));
    }
    if (nextMap.tiles !== prevMap.tiles || nextMap.starts !== prevMap.starts) {
      if (isDraggingRef.current) {
        dragDirtyRef.current = true;
      } else {
        setCommittedStructure({ tiles: nextMap.tiles, starts: nextMap.starts });
      }
    }
  }, []);

  const builtinMaps = useMemo(() => listBuiltinMaps(), []);

  useEffect(() => {
    setMinPlayersInput(String(draftMap.minPlayers));
  }, [draftMap.minPlayers]);

  useEffect(() => {
    setMaxPlayersInput(String(draftMap.maxPlayers));
  }, [draftMap.maxPlayers]);

  // Reset editor working draft cleanly whenever modal opens (false -> true).
  useEffect(() => {
    if (!open) {
      importSeqRef.current += 1;
    } else if (!wasOpenRef.current) {
      importSeqRef.current += 1;
      isDraggingRef.current = false;
      dragDirtyRef.current = false;
      lastDragCoordRef.current = null;
      const cloned = cloneMapDefinition(initialMap);
      commitDraftMap(cloned);
      setMinPlayersInput(String(cloned.minPlayers));
      setMaxPlayersInput(String(cloned.maxPlayers));
      setSelectedCoord(
        cloned.starts[0] ? { q: cloned.starts[0].q, r: cloned.starts[0].r } : null
      );
      setActiveStartSlot(0);
      setFactionCount(defaultFactionCountFor(cloned));
      setZoom(1);
      setStatusMessage({ kind: "", message: "" });
    }
    wasOpenRef.current = open;
  }, [open, initialMap, commitDraftMap]);

  // Focus management while open.
  useEffect(() => {
    if (!open) return;
    const previousFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialogRef.current?.focus();
    return () => {
      if (previousFocus && previousFocus.isConnected) {
        previousFocus.focus();
      }
    };
  }, [open]);

  // Escape-to-close and Tab focus trapping.
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (ev: KeyboardEvent): void => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        ev.stopPropagation();
        onClose();
        return;
      }
      if (ev.key === "Tab") {
        const dialog = dialogRef.current;
        if (!dialog) return;
        const focusables = getFocusableElements(dialog);
        if (focusables.length === 0) {
          ev.preventDefault();
          dialog.focus();
          return;
        }
        const first = focusables[0]!;
        const last = focusables[focusables.length - 1]!;
        const active = document.activeElement;
        if (!dialog.contains(active)) {
          ev.preventDefault();
          (ev.shiftKey ? last : first).focus();
        } else if (ev.shiftKey) {
          if (active === first || active === dialog) {
            ev.preventDefault();
            last.focus();
          }
        } else if (active === last) {
          ev.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  // Isolate keyboard events so camera WASD/arrow keys do not pan the 3D scene behind the modal.
  useEffect(() => {
    if (!open) return;
    const onDocumentKeyDown = (ev: KeyboardEvent): void => {
      if (
        !ev.metaKey &&
        !ev.ctrlKey &&
        !ev.altKey &&
        CAMERA_BLOCKED_KEYS.has(ev.key.toLowerCase())
      ) {
        ev.stopPropagation();
      }
    };
    document.addEventListener("keydown", onDocumentKeyDown);
    return () => document.removeEventListener("keydown", onDocumentKeyDown);
  }, [open]);

  const endPointerDrag = useCallback((): void => {
    if (isDraggingRef.current && dragDirtyRef.current) {
      dragDirtyRef.current = false;
      setCommittedStructure({
        tiles: draftMapRef.current.tiles,
        starts: draftMapRef.current.starts
      });
    }
    isDraggingRef.current = false;
    lastDragCoordRef.current = null;
  }, []);

  // End pointer drag globally on pointerup / pointercancel.
  useEffect(() => {
    if (!open) return;
    window.addEventListener("pointerup", endPointerDrag);
    window.addEventListener("pointercancel", endPointerDrag);
    window.addEventListener("blur", endPointerDrag);
    return () => {
      window.removeEventListener("pointerup", endPointerDrag);
      window.removeEventListener("pointercancel", endPointerDrag);
      window.removeEventListener("blur", endPointerDrag);
    };
  }, [open, endPointerDrag]);

  const structuralValidation = useMemo(() => {
    if (!open) {
      return { valid: true, errors: [] as string[] };
    }
    return validateMap({
      schemaVersion: MAP_SCHEMA_VERSION,
      id: "__editor_check__",
      name: "__editor_check__",
      description: "",
      minPlayers: MIN_STARTS,
      maxPlayers: Math.max(MIN_STARTS, committedStructure.starts.length),
      tiles: committedStructure.tiles,
      starts: committedStructure.starts
    });
  }, [open, committedStructure.tiles, committedStructure.starts]);

  const metadataErrors = useMemo(() => {
    const errors: string[] = [];
    if (draftMap.schemaVersion !== MAP_SCHEMA_VERSION) {
      errors.push(`Unsupported schemaVersion: ${String(draftMap.schemaVersion)}`);
    }
    if (typeof draftMap.id !== "string" || draftMap.id.trim().length === 0) {
      errors.push("Map id must be a non-empty string");
    } else {
      const trimmedId = draftMap.id.trim();
      if (draftMap.id.length > MAX_MAP_ID_LENGTH) {
        errors.push(`Map id exceeds maximum length of ${MAX_MAP_ID_LENGTH} characters`);
      }
      if (CONTROL_CHAR_RE.test(draftMap.id)) {
        errors.push("Map id cannot contain control characters");
      }
      if (FORBIDDEN_PROTOTYPE_KEYS.has(trimmedId)) {
        errors.push(`Map id "${trimmedId}" is forbidden`);
      }
    }
    if (typeof draftMap.name !== "string" || draftMap.name.trim().length === 0) {
      errors.push("Map name must be a non-empty string");
    } else {
      if (draftMap.name.length > MAX_MAP_NAME_LENGTH) {
        errors.push(`Map name exceeds maximum length of ${MAX_MAP_NAME_LENGTH} characters`);
      }
      if (CONTROL_CHAR_RE.test(draftMap.name)) {
        errors.push("Map name cannot contain control characters");
      }
    }
    if (typeof draftMap.description !== "string") {
      errors.push("Map description must be a string");
    } else if (draftMap.description.length > MAX_MAP_DESCRIPTION_LENGTH) {
      errors.push(
        `Map description exceeds maximum length of ${MAX_MAP_DESCRIPTION_LENGTH} characters`
      );
    }
    const validMinPlayers =
      Number.isSafeInteger(draftMap.minPlayers) && draftMap.minPlayers >= MIN_STARTS;
    if (!validMinPlayers) {
      errors.push(`minPlayers must be an integer >= 2, got ${String(draftMap.minPlayers)}`);
    }
    const validMaxPlayers =
      Number.isSafeInteger(draftMap.maxPlayers) &&
      draftMap.maxPlayers >= MIN_STARTS &&
      (!validMinPlayers || draftMap.maxPlayers >= draftMap.minPlayers);
    if (!validMaxPlayers) {
      errors.push(
        `maxPlayers must be an integer >= minPlayers, got ${String(draftMap.maxPlayers)}`
      );
    }
    if (validMaxPlayers && draftMap.starts.length < draftMap.maxPlayers) {
      errors.push(
        `Map declares maxPlayers=${draftMap.maxPlayers} but only provides ${draftMap.starts.length} start positions`
      );
    }
    return errors;
  }, [
    draftMap.schemaVersion,
    draftMap.id,
    draftMap.name,
    draftMap.description,
    draftMap.minPlayers,
    draftMap.maxPlayers,
    draftMap.starts.length
  ]);

  const validation = useMemo(
    () => ({
      valid: metadataErrors.length === 0 && structuralValidation.valid,
      errors: [...metadataErrors, ...structuralValidation.errors]
    }),
    [metadataErrors, structuralValidation]
  );

  const balanceReport = useMemo(() => {
    if (!open || !structuralValidation.valid) return null;
    return evaluateStartBalance({
      schemaVersion: MAP_SCHEMA_VERSION,
      id: "__editor_balance__",
      name: "__editor_balance__",
      description: "",
      minPlayers: MIN_STARTS,
      maxPlayers: Math.max(MIN_STARTS, committedStructure.starts.length),
      tiles: committedStructure.tiles,
      starts: committedStructure.starts
    });
  }, [open, committedStructure.tiles, committedStructure.starts, structuralValidation.valid]);

  const tileIndexByKey = useMemo(() => buildTileIndexMap(draftMap.tiles), [draftMap.tiles]);

  const startByKey = useMemo(() => {
    const map = new Map<string, StartPosition>();
    for (const s of draftMap.starts) {
      map.set(axialKey(s), s);
    }
    return map;
  }, [draftMap.starts]);

  const mapStats = useMemo(() => {
    let landTiles = 0;
    let riverEdgeBits = 0;
    let harborCount = 0;
    for (const tile of draftMap.tiles) {
      if (!isWaterTerrain(tile.terrain)) {
        landTiles++;
      }
      if (tile.hasHarbor === true) {
        harborCount++;
      }
      let bits = tile.riverEdges & 0x3f;
      while (bits !== 0) {
        riverEdgeBits += bits & 1;
        bits >>= 1;
      }
    }
    return {
      totalTiles: draftMap.tiles.length,
      landTiles,
      riverEdges: Math.floor(riverEdgeBits / 2),
      harborCount
    };
  }, [draftMap.tiles]);

  const svgGeometry = useMemo(() => {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    const tileRenderItems: Array<{
      readonly key: string;
      readonly tile: MapTile;
      readonly cx: number;
      readonly cy: number;
      readonly points: string;
    }> = [];

    for (const tile of draftMap.tiles) {
      const world = axialToWorld(tile, HEX_SIZE);
      const cx = world.x;
      const cy = world.z;
      if (cx < minX) minX = cx;
      if (cx > maxX) maxX = cx;
      if (cy < minY) minY = cy;
      if (cy > maxY) maxY = cy;
      tileRenderItems.push({
        key: axialKey(tile),
        tile,
        cx,
        cy,
        points: hexPolygonPoints(cx, cy)
      });
    }

    if (!Number.isFinite(minX)) {
      minX = -HEX_SIZE;
      maxX = HEX_SIZE;
      minY = -HEX_SIZE;
      maxY = HEX_SIZE;
    }

    const pad = HEX_SIZE * 1.45;
    const baseMinX = minX - pad;
    const baseMinY = minY - pad;
    const baseWidth = Math.max(HEX_SIZE * 4, maxX - minX + pad * 2);
    const baseHeight = Math.max(HEX_SIZE * 4, maxY - minY + pad * 2);

    const riverSegments: Array<{
      readonly key: string;
      readonly x1: number;
      readonly y1: number;
      readonly x2: number;
      readonly y2: number;
    }> = [];

    for (const item of tileRenderItems) {
      if (item.tile.riverEdges === 0) continue;
      for (const dir of ALL_DIRECTIONS) {
        if (!hasRiverOnEdge(item.tile.riverEdges, dir)) continue;
        // Deduplicate symmetric shared edges: render once on dir 0..2, or always if neighbor lacks opposite bit.
        const nCoord = hexNeighbor(item.tile, dir);
        const nIdx = tileIndexByKey.get(axialKey(nCoord));
        const neighbor = nIdx !== undefined ? draftMap.tiles[nIdx] : undefined;
        const isSymmetricWithNeighbor =
          neighbor !== undefined && hasRiverOnEdge(neighbor.riverEdges, oppositeDirection(dir));
        if (dir >= 3 && isSymmetricWithNeighbor) continue;

        const c0 = HEX_CORNERS[dir]!;
        const c1 = HEX_CORNERS[(dir + 1) % 6]!;
        riverSegments.push({
          key: `${item.key}-r-${dir}`,
          x1: item.cx + c0[0],
          y1: item.cy + c0[1],
          x2: item.cx + c1[0],
          y2: item.cy + c1[1]
        });
      }
    }

    return {
      tileRenderItems,
      riverSegments,
      baseMinX,
      baseMinY,
      baseWidth,
      baseHeight,
      centerX: baseMinX + baseWidth / 2,
      centerY: baseMinY + baseHeight / 2
    };
  }, [draftMap.tiles, tileIndexByKey]);

  const viewBox = useMemo(
    () =>
      `${svgGeometry.baseMinX.toFixed(2)} ${svgGeometry.baseMinY.toFixed(2)} ${svgGeometry.baseWidth.toFixed(2)} ${svgGeometry.baseHeight.toFixed(2)}`,
    [svgGeometry.baseMinX, svgGeometry.baseMinY, svgGeometry.baseWidth, svgGeometry.baseHeight]
  );

  const svgZoomStyle = useMemo(() => {
    const pct = `${Math.round(zoom * 100)}%`;
    return {
      width: pct,
      height: pct,
      minWidth: zoom > 1 ? `${Math.round(svgGeometry.baseWidth * zoom * 0.65)}px` : undefined,
      minHeight: zoom > 1 ? `${Math.round(svgGeometry.baseHeight * zoom * 0.65)}px` : undefined
    };
  }, [zoom, svgGeometry.baseWidth, svgGeometry.baseHeight]);

  const selectedTile = useMemo(() => {
    if (!selectedCoord) return null;
    const idx = tileIndexByKey.get(axialKey(selectedCoord));
    return idx !== undefined ? (draftMap.tiles[idx] ?? null) : null;
  }, [selectedCoord, tileIndexByKey, draftMap.tiles]);

  const selectedTilePos = useMemo(() => {
    if (!selectedTile) return null;
    const world = axialToWorld(selectedTile, HEX_SIZE);
    return {
      cx: world.x,
      cy: world.z,
      points: hexPolygonPoints(world.x, world.z)
    };
  }, [selectedTile]);

  const maxActiveStartSlot = Math.min(MAX_STARTS - 1, draftMap.starts.length);
  const effectiveActiveStartSlot =
    activeStartSlot >= 0 ? Math.min(activeStartSlot, maxActiveStartSlot) : 0;

  const playableMin = Math.max(MIN_STARTS, Math.min(MAX_STARTS, draftMap.minPlayers));
  const playableMax = Math.max(playableMin, Math.min(MAX_STARTS, draftMap.maxPlayers));
  const effectiveFactionCount = Math.max(playableMin, Math.min(playableMax, factionCount));
  const factionCountOptions = useMemo(() => {
    const opts: number[] = [];
    for (let c = playableMin; c <= playableMax; c++) {
      opts.push(c);
    }
    return opts;
  }, [playableMin, playableMax]);

  const paintTileWithActiveBrush = useCallback(
    (tile: MapTile, tool: EditorToolId): void => {
      if (!isTerrainBrush(tool)) return;
      const terrain: TerrainType = tool === "MOUNTAIN_PASS" ? "MOUNTAINS" : tool;
      const isPass = tool === "MOUNTAIN_PASS";
      const next = applyTerrainPaint(draftMapRef.current, tile, terrain, isPass);
      commitDraftMap(next);
    },
    [commitDraftMap]
  );

  const handleHexPointerDown = useCallback(
    (ev: ReactPointerEvent<SVGPolygonElement>, tile: MapTile): void => {
      if (ev.button !== 0) return;
      ev.preventDefault();
      const coord: AxialCoord = { q: tile.q, r: tile.r };
      setSelectedCoord(coord);

      if (activeTool === "inspect") {
        return;
      }

      if (isTerrainBrush(activeTool)) {
        isDraggingRef.current = true;
        lastDragCoordRef.current = coord;
        paintTileWithActiveBrush(tile, activeTool);
        return;
      }

      if (activeTool === "river") {
        isDraggingRef.current = true;
        lastDragCoordRef.current = coord;
        return;
      }

      if (activeTool === "harbor") {
        const res = toggleHarborAt(draftMapRef.current, coord);
        commitDraftMap(res.map);
        setStatusMessage(res.status);
        return;
      }

      if (activeTool === "start") {
        const res = placeStartAt(draftMapRef.current, coord, effectiveActiveStartSlot);
        commitDraftMap(res.map);
        setStatusMessage(res.status);
        setActiveStartSlot(res.assignedSlot);
      }
    },
    [activeTool, commitDraftMap, effectiveActiveStartSlot, paintTileWithActiveBrush]
  );

  const handleHexPointerEnter = useCallback(
    (ev: ReactPointerEvent<SVGPolygonElement>, tile: MapTile): void => {
      if (!isDraggingRef.current) return;
      if ((ev.buttons & 1) === 0) {
        endPointerDrag();
        return;
      }
      const coord: AxialCoord = { q: tile.q, r: tile.r };
      const prevCoord = lastDragCoordRef.current;
      if (prevCoord && prevCoord.q === coord.q && prevCoord.r === coord.r) {
        return;
      }

      if (isTerrainBrush(activeTool)) {
        lastDragCoordRef.current = coord;
        setSelectedCoord(coord);
        paintTileWithActiveBrush(tile, activeTool);
        return;
      }

      if (activeTool === "river" && prevCoord) {
        const dir = findDirectionBetween(prevCoord, coord);
        if (dir !== null) {
          const res = toggleSymmetricRiverEdge(draftMapRef.current, prevCoord, dir);
          commitDraftMap(res.map);
          setStatusMessage(res.status);
        }
        lastDragCoordRef.current = coord;
        setSelectedCoord(coord);
      }
    },
    [activeTool, commitDraftMap, endPointerDrag, paintTileWithActiveBrush]
  );

  const handleToggleRiverDir = (dir: HexDirection): void => {
    if (!selectedTile) return;
    const coord: AxialCoord = { q: selectedTile.q, r: selectedTile.r };
    const res = toggleSymmetricRiverEdge(draftMapRef.current, coord, dir);
    commitDraftMap(res.map);
    setStatusMessage(res.status);
  };

  const handleToggleSelectedPass = (): void => {
    if (!selectedTile || selectedTile.terrain !== "MOUNTAINS") return;
    const coord: AxialCoord = { q: selectedTile.q, r: selectedTile.r };
    commitDraftMap(
      applyTerrainPaint(draftMapRef.current, coord, "MOUNTAINS", selectedTile.isPass !== true)
    );
  };

  const handleSetSelectedElevation = (elevation: ElevationTier): void => {
    if (!selectedTile) return;
    const idx = tileIndexByKey.get(axialKey(selectedTile));
    if (idx === undefined) return;
    const validElevations = TERRAIN_SPECS[selectedTile.terrain].validElevations;
    if (!validElevations.includes(elevation)) return;
    const prev = draftMapRef.current;
    const nextTiles = [...prev.tiles];
    const current = nextTiles[idx];
    if (!current) return;
    nextTiles[idx] = makeCleanTile({
      ...current,
      elevation
    });
    commitDraftMap({ ...prev, tiles: nextTiles });
  };

  const handleRenameSelectedSettlement = (nextName: string): void => {
    if (!selectedTile || selectedTile.terrain !== "SETTLEMENT") return;
    const idx = tileIndexByKey.get(axialKey(selectedTile));
    if (idx === undefined) return;
    const prev = draftMapRef.current;
    const current = prev.tiles[idx];
    if (!current || current.terrain !== "SETTLEMENT") return;
    const isStartTile = prev.starts.some((s) => s.q === current.q && s.r === current.r);
    const nextTiles = [...prev.tiles];
    if (isStartTile) {
      nextTiles[idx] = {
        ...current,
        settlementName: nextName
      };
    } else {
      nextTiles[idx] = makeCleanTile({
        q: current.q,
        r: current.r,
        terrain: current.terrain,
        elevation: current.elevation,
        riverEdges: current.riverEdges,
        ...(nextName.trim().length > 0 ? { settlementName: nextName } : {}),
        ...(current.hasHarbor === true ? { hasHarbor: true } : {})
      });
    }
    const nextStarts = isStartTile
      ? prev.starts.map((s) =>
          s.q === current.q && s.r === current.r ? { ...s, name: nextName } : s
        )
      : prev.starts;
    commitDraftMap({ ...prev, tiles: nextTiles, starts: nextStarts });
  };

  const handleLoadTemplate = (template: MapDefinition): void => {
    importSeqRef.current += 1;
    const cloned = cloneMapDefinition(template);
    commitDraftMap(cloned);
    setSelectedCoord(cloned.starts[0] ? { q: cloned.starts[0].q, r: cloned.starts[0].r } : null);
    setActiveStartSlot(0);
    setFactionCount(defaultFactionCountFor(cloned));
    setZoom(1);
    setStatusMessage({
      kind: "ok",
      message: `Loaded template "${cloned.name}" (${cloned.tiles.length} tiles, ${cloned.starts.length} starts).`
    });
  };

  const handleGenerateProcedural = (): void => {
    importSeqRef.current += 1;
    const trimmed = genSeedInput.trim();
    const parsed = trimmed.length > 0 ? Number(trimmed) : 1337;
    const seedInt = (Number.isFinite(parsed) ? Math.trunc(parsed) : 1337) >>> 0;
    setGenSeedInput(String(seedInt));
    const preset = MAP_SIZE_PRESETS[genSize];
    try {
      const generated = generateProceduralMap({
        seed: seedInt,
        size: genSize,
        climate: genClimate,
        playerCount: preset.maxPlayers
      });
      const cloned = cloneMapDefinition(generated);
      commitDraftMap(cloned);
      setSelectedCoord(
        cloned.starts[0] ? { q: cloned.starts[0].q, r: cloned.starts[0].r } : null
      );
      setActiveStartSlot(0);
      setFactionCount(defaultFactionCountFor(cloned));
      setZoom(1);
      setStatusMessage({
        kind: "ok",
        message: `Generated ${SIZE_LABELS[genSize]} ${CLIMATE_LABELS[genClimate]} map (seed ${seedInt}).`
      });
    } catch (err) {
      setStatusMessage({
        kind: "err",
        message: `Generation failed: ${err instanceof Error ? err.message : String(err)}`
      });
    }
  };

  const handleAddStart = (): void => {
    const currentMap = draftMapRef.current;
    if (currentMap.starts.length >= MAX_STARTS) {
      setStatusMessage({ kind: "err", message: `Maximum of ${MAX_STARTS} start positions reached.` });
      return;
    }

    const occupied = new Set(currentMap.starts.map((s) => axialKey(s)));
    let bestTile: MapTile | null = null;
    let bestDist = -1;

    for (const tile of currentMap.tiles) {
      if (!isLandPassable(tile)) continue;
      if (occupied.has(axialKey(tile))) continue;
      let minDist = Infinity;
      for (const s of currentMap.starts) {
        const d = hexDistanceCoords(tile.q, tile.r, s.q, s.r);
        if (d < minDist) minDist = d;
      }
      const score = currentMap.starts.length === 0 ? 1 : minDist;
      if (score > bestDist) {
        bestDist = score;
        bestTile = tile;
      }
    }

    if (!bestTile) {
      setStatusMessage({
        kind: "err",
        message: "No unoccupied land-passable hex available for a new start position."
      });
      return;
    }

    const res = placeStartAt(currentMap, bestTile, currentMap.starts.length);
    commitDraftMap(res.map);
    setActiveStartSlot(res.assignedSlot);
    setSelectedCoord({ q: bestTile.q, r: bestTile.r });
    setStatusMessage(res.status);
  };

  const handleRenameStart = (slot: number, nextName: string): void => {
    const prev = draftMapRef.current;
    const targetStart = prev.starts.find((s) => s.slot === slot);
    if (!targetStart) return;
    const nextStarts = prev.starts.map((s) =>
      s.slot === slot ? { ...s, name: nextName } : s
    );
    const idx = buildTileIndexMap(prev.tiles).get(axialKey(targetStart));
    if (idx === undefined) {
      commitDraftMap({ ...prev, starts: nextStarts });
      return;
    }
    const nextTiles = [...prev.tiles];
    const tile = nextTiles[idx];
    if (tile && tile.terrain === "SETTLEMENT") {
      nextTiles[idx] = { ...tile, settlementName: nextName };
    }
    commitDraftMap({ ...prev, tiles: nextTiles, starts: nextStarts });
  };

  const handleRemoveStart = (slot: number): void => {
    const currentMap = draftMapRef.current;
    if (currentMap.starts.length <= MIN_STARTS) {
      setStatusMessage({
        kind: "err",
        message: `At least ${MIN_STARTS} start positions are required.`
      });
      return;
    }

    const removedStart = currentMap.starts.find((s) => s.slot === slot);
    let nextTiles = currentMap.tiles;
    if (removedStart) {
      const idx = buildTileIndexMap(currentMap.tiles).get(axialKey(removedStart));
      if (idx !== undefined) {
        const tile = currentMap.tiles[idx];
        if (
          tile &&
          tile.terrain === "SETTLEMENT" &&
          tile.settlementName !== undefined &&
          tile.settlementName.trim().length === 0
        ) {
          const updatedTiles = [...currentMap.tiles];
          updatedTiles[idx] = makeCleanTile({
            q: tile.q,
            r: tile.r,
            terrain: tile.terrain,
            elevation: tile.elevation,
            riverEdges: tile.riverEdges,
            ...(tile.hasHarbor === true ? { hasHarbor: true } : {})
          });
          nextTiles = updatedTiles;
        }
      }
    }

    const nextStarts = compactStartSlots(currentMap.starts.filter((s) => s.slot !== slot));
    const bounds = syncPlayerBoundsAfterStartCount(
      currentMap.minPlayers,
      currentMap.maxPlayers,
      nextStarts.length,
      false
    );
    commitDraftMap({
      ...currentMap,
      minPlayers: bounds.minPlayers,
      maxPlayers: bounds.maxPlayers,
      tiles: nextTiles,
      starts: nextStarts
    });
    setActiveStartSlot((prev) => Math.max(0, Math.min(prev, nextStarts.length - 1)));
    setStatusMessage({
      kind: "ok",
      message: `Removed Start #${slot + 1}. Remaining starts re-indexed 1..${nextStarts.length}.`
    });
  };

  const handleExportJson = (): void => {
    const currentMap = draftMapRef.current;
    const check = validateMap(currentMap);
    if (!check.valid) {
      setStatusMessage({
        kind: "err",
        message: `Cannot export invalid map (${check.errors.length} ${check.errors.length === 1 ? "error" : "errors"}): ${check.errors[0] ?? "Validation failed"}`
      });
      return;
    }

    const json = serializeMapJson(currentMap);
    const safeId =
      currentMap.id
        .trim()
        .replace(/[^a-zA-Z0-9._-]+/g, "-")
        .replace(/^-+|-+$/g, "") || "custom-map";
    const filename = `${safeId}.raventide-map.json`;

    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);

    setStatusMessage({
      kind: "ok",
      message: `Exported ${filename} (${json.length} bytes).`
    });
  };

  const handleImportFileChange = async (ev: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = ev.target.files?.[0];
    ev.target.value = "";
    if (!file) return;

    if (file.size > MAX_MAP_IMPORT_BYTES) {
      setStatusMessage({
        kind: "err",
        message: `Import failed: file exceeds maximum allowed size (${file.size} > ${MAX_MAP_IMPORT_BYTES} bytes).`
      });
      return;
    }

    const seq = ++importSeqRef.current;
    try {
      const text = await file.text();
      if (!openRef.current || importSeqRef.current !== seq) return;
      const imported = parseMapJson(text);
      const cloned = cloneMapDefinition(imported);
      commitDraftMap(cloned);
      setSelectedCoord(
        cloned.starts[0] ? { q: cloned.starts[0].q, r: cloned.starts[0].r } : null
      );
      setActiveStartSlot(0);
      setFactionCount(defaultFactionCountFor(cloned));
      setZoom(1);
      setStatusMessage({
        kind: "ok",
        message: `Imported "${cloned.name}" (${cloned.tiles.length} tiles, ${cloned.starts.length} starts).`
      });
    } catch (err) {
      if (!openRef.current || importSeqRef.current !== seq) return;
      setStatusMessage({
        kind: "err",
        message: `Import failed: ${err instanceof Error ? err.message : String(err)}`
      });
    }
  };

  const handlePlayThisMap = (): void => {
    const currentMap = draftMapRef.current;
    const check = validateMap(currentMap);
    if (!check.valid) {
      setStatusMessage({
        kind: "err",
        message: `Cannot play invalid map (${check.errors.length} ${check.errors.length === 1 ? "error" : "errors"}): ${check.errors[0] ?? "Validation failed"}`
      });
      return;
    }
    onPlayMap(cloneMapDefinition(currentMap), effectiveFactionCount);
  };

  if (!open) {
    return null;
  }

  const selectedTileHasCoast =
    selectedTile !== null && tileHasAdjacentCoast(draftMap.tiles, tileIndexByKey, selectedTile);
  const selectedTileStart =
    selectedTile !== null ? startByKey.get(axialKey(selectedTile)) : undefined;
  const selectedValidElevations =
    selectedTile !== null ? TERRAIN_SPECS[selectedTile.terrain].validElevations : [];

  const validationLabel = validation.valid
    ? "Valid"
    : `Invalid (${validation.errors.length} ${validation.errors.length === 1 ? "error" : "errors"})`;

  return (
    <div className="settlement-overlay modal-backdrop map-editor-overlay" data-testid="map-editor-modal">
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="settlement-modal modal-card map-editor-modal-box"
        role="dialog"
        aria-modal="true"
        aria-labelledby="map-editor-modal-title"
      >
        <div className="settlement-header map-editor-header">
          <div>
            <div
              id="map-editor-modal-title"
              className="hud-title"
              data-testid="map-editor-title"
            >
              Map Editor · {draftMap.name || "Untitled Realm"}
            </div>
            <div className="hud-subtitle" data-testid="map-editor-subtitle">
              {mapStats.totalTiles} Tiles ({mapStats.landTiles} Land) · {draftMap.starts.length}{" "}
              Starts · {mapStats.riverEdges} River Edges · {mapStats.harborCount} Harbors
            </div>
          </div>

          <div className="battle-header-actions map-editor-header-actions">
            <span
              className={`map-editor-validation-pill ${validation.valid ? "valid" : "invalid"}`}
              data-testid="editor-validation-status"
            >
              {validationLabel}
            </span>

            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="map-editor-hidden-input"
              data-testid="editor-import-json-input"
              style={{ display: "none" }}
              onChange={(ev) => {
                void handleImportFileChange(ev);
              }}
            />

            <button
              type="button"
              className="hud-btn-secondary"
              data-testid="editor-import-json-btn"
              onClick={() => fileInputRef.current?.click()}
            >
              Import JSON
            </button>

            <button
              type="button"
              className="hud-btn-secondary"
              data-testid="editor-export-json-btn"
              onClick={handleExportJson}
            >
              Export JSON
            </button>

            <label className="map-editor-play-select-wrap">
              <span className="metric-label">Factions</span>
              <select
                className="dip-select map-editor-select-compact"
                data-testid="editor-play-factions"
                value={effectiveFactionCount}
                onChange={(ev) => setFactionCount(Number(ev.target.value))}
              >
                {factionCountOptions.map((count) => (
                  <option key={count} value={count}>
                    {count} Players
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              className="hud-btn map-editor-play-btn"
              data-testid="editor-play-map-btn"
              disabled={!validation.valid}
              title={
                validation.valid
                  ? `Start a new ${effectiveFactionCount}-faction game on this map`
                  : "Fix validation errors before playing this map"
              }
              onClick={handlePlayThisMap}
            >
              Play This Map
            </button>

            <button
              type="button"
              className="cam-btn"
              data-testid="close-map-editor-btn"
              onClick={onClose}
            >
              Close
            </button>
          </div>
        </div>

        {statusMessage.message && (
          <div
            className={`hud-save-status ${statusMessage.kind}`}
            role={statusMessage.kind === "err" ? "alert" : "status"}
            data-testid="editor-status"
          >
            {statusMessage.message}
          </div>
        )}

        <div className="map-editor-workspace">
          {/* Left Panel: Tools, Brushes, Templates & Generator */}
          <aside className="map-editor-sidebar map-editor-sidebar-left">
            <section className="map-editor-section">
              <div className="hud-section-title">Tools</div>
              <div className="map-editor-tool-grid">
                {UTILITY_TOOLS.map((tool) => (
                  <button
                    key={tool.id}
                    type="button"
                    aria-pressed={activeTool === tool.id}
                    className={`hud-chip map-editor-tool-btn ${activeTool === tool.id ? "active" : ""}`}
                    data-testid={`editor-tool-${tool.id}`}
                    onClick={() => setActiveTool(tool.id)}
                  >
                    {tool.swatch && (
                      <span
                        className="map-editor-swatch"
                        style={{ backgroundColor: tool.swatch }}
                        aria-hidden="true"
                      />
                    )}
                    <span>{tool.shortLabel}</span>
                  </button>
                ))}
              </div>

              {activeTool === "start" && (
                <div className="map-editor-subpanel">
                  <label className="map-editor-field">
                    <span className="metric-label">Active Start Slot</span>
                    <select
                      className="dip-select"
                      data-testid="editor-active-start-slot"
                      value={effectiveActiveStartSlot}
                      onChange={(ev) => setActiveStartSlot(Number(ev.target.value))}
                    >
                      {Array.from(
                        { length: Math.min(MAX_STARTS, draftMap.starts.length + 1) },
                        (_, slot) => {
                          const existing = draftMap.starts.find((s) => s.slot === slot);
                          return (
                            <option key={slot} value={slot}>
                              {existing
                                ? `#${slot + 1} · ${existing.name} (${existing.q},${existing.r})`
                                : `#${slot + 1} · (Add New Start)`}
                            </option>
                          );
                        }
                      )}
                    </select>
                  </label>
                </div>
              )}
            </section>

            <section className="map-editor-section">
              <div className="hud-section-title">Terrain Brushes</div>
              <div className="map-editor-tool-grid">
                {TERRAIN_BRUSHES.map((brush) => (
                  <button
                    key={brush.id}
                    type="button"
                    aria-pressed={activeTool === brush.id}
                    className={`hud-chip map-editor-tool-btn ${activeTool === brush.id ? "active" : ""}`}
                    data-testid={`editor-tool-${brush.id}`}
                    onClick={() => setActiveTool(brush.id)}
                  >
                    {brush.swatch && (
                      <span
                        className="map-editor-swatch"
                        style={{ backgroundColor: brush.swatch }}
                        aria-hidden="true"
                      />
                    )}
                    <span>{brush.shortLabel}</span>
                  </button>
                ))}
              </div>
            </section>

            <section className="map-editor-section">
              <div className="hud-section-title">Built-In Templates</div>
              <div className="map-editor-template-list">
                {builtinMaps.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    className="hud-chip map-editor-template-btn"
                    data-testid={`editor-template-${tpl.id}`}
                    onClick={() => handleLoadTemplate(tpl)}
                  >
                    {tpl.name}
                  </button>
                ))}
              </div>
            </section>

            <section className="map-editor-section">
              <div className="hud-section-title">Procedural Base</div>
              <div className="map-editor-gen-form">
                <label className="map-editor-field">
                  <span className="metric-label">Size</span>
                  <select
                    className="dip-select"
                    data-testid="editor-gen-size"
                    value={genSize}
                    onChange={(ev) => setGenSize(ev.target.value as MapSizePreset)}
                  >
                    {(Object.keys(MAP_SIZE_PRESETS) as MapSizePreset[]).map((preset) => (
                      <option key={preset} value={preset}>
                        {SIZE_LABELS[preset]}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="map-editor-field">
                  <span className="metric-label">Climate</span>
                  <select
                    className="dip-select"
                    data-testid="editor-gen-climate"
                    value={genClimate}
                    onChange={(ev) => setGenClimate(ev.target.value as MapClimate)}
                  >
                    {MAP_CLIMATES.map((climate) => (
                      <option key={climate} value={climate}>
                        {CLIMATE_LABELS[climate]}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="map-editor-field">
                  <span className="metric-label">Seed</span>
                  <input
                    type="number"
                    className="map-editor-input"
                    data-testid="editor-gen-seed"
                    value={genSeedInput}
                    min={0}
                    max={4294967295}
                    step={1}
                    onChange={(ev) => setGenSeedInput(ev.target.value)}
                  />
                </label>

                <button
                  type="button"
                  className="hud-btn-secondary"
                  data-testid="editor-gen-btn"
                  onClick={handleGenerateProcedural}
                >
                  Generate Base Map
                </button>
              </div>
            </section>
          </aside>

          {/* Center Panel: Interactive Pointy-Top Hex SVG Canvas */}
          <main className="map-editor-canvas-pane">
            <div className="map-editor-canvas-toolbar">
              <span className="hud-muted">
                {activeTool === "inspect"
                  ? "Click a hex to inspect properties."
                  : activeTool === "river"
                    ? "Click a land hex to toggle edges, or drag across two adjacent land hexes."
                    : activeTool === "harbor"
                      ? "Click a coastal Settlement to toggle its Harbor."
                      : activeTool === "start"
                        ? `Click a land-passable hex to place Start #${effectiveActiveStartSlot + 1}.`
                        : "Click or drag across hexes to paint terrain."}
              </span>
              <div className="map-editor-zoom-controls">
                <button
                  type="button"
                  className="cam-btn"
                  aria-label="Zoom out"
                  data-testid="editor-zoom-out-btn"
                  onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.2).toFixed(2))))}
                >
                  -
                </button>
                <span className="camera-readout">{Math.round(zoom * 100)}%</span>
                <button
                  type="button"
                  className="cam-btn"
                  aria-label="Zoom in"
                  data-testid="editor-zoom-in-btn"
                  onClick={() => setZoom((z) => Math.min(2.6, Number((z + 0.2).toFixed(2))))}
                >
                  +
                </button>
                <button
                  type="button"
                  className="cam-btn"
                  data-testid="editor-zoom-fit-btn"
                  onClick={() => setZoom(1)}
                >
                  Fit
                </button>
              </div>
            </div>

            <div className="map-editor-svg-wrap">
              <svg
                className="map-editor-svg"
                data-testid="editor-hex-svg"
                viewBox={viewBox}
                style={svgZoomStyle}
                preserveAspectRatio="xMidYMid meet"
                role="img"
                aria-label="Interactive Hex Map Editor Canvas"
              >
                {/* Layer 1: Interactive Hex Polygons */}
                <g className="map-editor-layer-hexes">
                  {svgGeometry.tileRenderItems.map((item) => {
                    const fillColor =
                      item.tile.terrain === "MOUNTAINS" && item.tile.isPass === true
                        ? MOUNTAIN_PASS_COLOR
                        : TERRAIN_COLORS[item.tile.terrain];
                    return (
                      <polygon
                        key={item.key}
                        className="map-editor-hex-poly"
                        data-testid={`editor-hex-${item.tile.q}-${item.tile.r}`}
                        data-terrain={item.tile.terrain}
                        points={item.points}
                        fill={fillColor}
                        stroke="rgba(8, 14, 22, 0.58)"
                        strokeWidth={0.9}
                        onPointerDown={(ev) => handleHexPointerDown(ev, item.tile)}
                        onPointerEnter={(ev) => handleHexPointerEnter(ev, item.tile)}
                      />
                    );
                  })}
                </g>

                {/* Layer 2: Elevation, Mountains, Pass, Settlements & Harbors */}
                <g className="map-editor-layer-features" pointerEvents="none">
                  {svgGeometry.tileRenderItems.map((item) => {
                    const { tile, cx, cy } = item;
                    const hasStart = startByKey.has(item.key);

                    if (tile.terrain === "MOUNTAINS") {
                      return (
                        <g key={`feat-${item.key}`}>
                          <polygon
                            points={`${cx},${cy - 9} ${cx - 8},${cy + 6} ${cx + 8},${cy + 6}`}
                            fill={tile.isPass ? "#b7a688" : "#c7d1dc"}
                            fillOpacity={0.72}
                            stroke="#1c222b"
                            strokeWidth={0.9}
                          />
                          {tile.isPass ? (
                            <text
                              x={cx}
                              y={cy + 4}
                              textAnchor="middle"
                              fontSize="9"
                              fontWeight="800"
                              fill="#14181f"
                            >
                              P
                            </text>
                          ) : (
                            <text
                              x={cx}
                              y={cy + 4}
                              textAnchor="middle"
                              fontSize="7"
                              fontWeight="700"
                              fill="#18202a"
                            >
                              E3
                            </text>
                          )}
                        </g>
                      );
                    }

                    if (tile.terrain === "HILLS") {
                      return (
                        <text
                          key={`feat-${item.key}`}
                          x={cx}
                          y={cy + 3}
                          textAnchor="middle"
                          fontSize="7.5"
                          fontWeight="700"
                          fill="#f0e6d2"
                          fillOpacity={0.78}
                        >
                          E2
                        </text>
                      );
                    }

                    if (tile.terrain === "SETTLEMENT") {
                      return (
                        <g key={`feat-${item.key}`}>
                          {!hasStart && (
                            <circle
                              cx={cx}
                              cy={cy}
                              r={6.5}
                              fill="#f2d294"
                              fillOpacity={0.9}
                              stroke="#2b1c0b"
                              strokeWidth={1.3}
                            />
                          )}
                          {tile.hasHarbor === true && (
                            <g transform={`translate(${cx + 8}, ${cy + 8})`}>
                              <circle
                                cx={0}
                                cy={0}
                                r={4.4}
                                fill="#56ccf2"
                                stroke="#082436"
                                strokeWidth={1.1}
                              />
                              <text
                                x={0}
                                y={2.5}
                                textAnchor="middle"
                                fontSize="6.5"
                                fontWeight="800"
                                fill="#061926"
                              >
                                H
                              </text>
                            </g>
                          )}
                        </g>
                      );
                    }

                    return null;
                  })}
                </g>

                {/* Layer 3: Symmetric River Edges */}
                <g className="map-editor-layer-rivers" pointerEvents="none">
                  {svgGeometry.riverSegments.map((seg) => (
                    <g key={seg.key}>
                      <line
                        x1={seg.x1}
                        y1={seg.y1}
                        x2={seg.x2}
                        y2={seg.y2}
                        stroke="#0c344f"
                        strokeWidth={5.2}
                        strokeLinecap="round"
                      />
                      <line
                        x1={seg.x1}
                        y1={seg.y1}
                        x2={seg.x2}
                        y2={seg.y2}
                        stroke="#58ccf8"
                        strokeWidth={3.1}
                        strokeLinecap="round"
                      />
                    </g>
                  ))}
                </g>

                {/* Layer 4: Start Position Badges (1..8) */}
                <g className="map-editor-layer-starts" pointerEvents="none">
                  {draftMap.starts.map((start) => {
                    const world = axialToWorld(start, HEX_SIZE);
                    const isActiveSlot =
                      activeTool === "start" && start.slot === effectiveActiveStartSlot;
                    return (
                      <g
                        key={`start-${start.slot}-${start.q}-${start.r}`}
                        transform={`translate(${world.x}, ${world.z})`}
                      >
                        {isActiveSlot && (
                          <circle
                            cx={0}
                            cy={0}
                            r={12}
                            fill="none"
                            stroke="#ffe89c"
                            strokeWidth={1.8}
                            strokeDasharray="3 2"
                          />
                        )}
                        <circle
                          cx={0}
                          cy={0}
                          r={8.6}
                          fill="#e0aa43"
                          stroke="#1e1508"
                          strokeWidth={1.6}
                        />
                        <text
                          x={0}
                          y={3.4}
                          textAnchor="middle"
                          fontSize="10"
                          fontWeight="800"
                          fill="#1a1206"
                        >
                          {start.slot + 1}
                        </text>
                      </g>
                    );
                  })}
                </g>

                {/* Layer 5: Selected Hex Outline */}
                {selectedTilePos && (
                  <polygon
                    className="map-editor-selected-outline"
                    points={selectedTilePos.points}
                    fill="none"
                    stroke="#ffe082"
                    strokeWidth={2.6}
                    pointerEvents="none"
                  />
                )}
              </svg>
            </div>
          </main>

          {/* Right Panel: Selected Hex Inspector, Metadata, Starts & Validation/Balance */}
          <aside className="map-editor-sidebar map-editor-sidebar-right">
            <section className="map-editor-section">
              <div className="hud-section-title">Selected Hex</div>
              {selectedTile ? (
                <div className="building-card map-editor-inspector-card">
                  <div className="hud-row">
                    <span>Coords</span>
                    <span className="hud-value">
                      ({selectedTile.q}, {selectedTile.r})
                    </span>
                  </div>
                  <div className="hud-row">
                    <span>Terrain</span>
                    <span className="hud-value">{TERRAIN_SPECS[selectedTile.terrain].label}</span>
                  </div>
                  <div className="hud-row">
                    <span>Elevation</span>
                    {selectedValidElevations.length > 1 ? (
                      <div className="hud-chip-row">
                        {selectedValidElevations.map((el) => (
                          <button
                            key={el}
                            type="button"
                            aria-pressed={selectedTile.elevation === el}
                            className={`hud-chip ${selectedTile.elevation === el ? "active" : ""}`}
                            onClick={() => handleSetSelectedElevation(el)}
                          >
                            E{el}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <span className="hud-value">E{selectedTile.elevation}</span>
                    )}
                  </div>

                  {selectedTile.terrain === "MOUNTAINS" && (
                    <div className="hud-row">
                      <span>Mountain Pass</span>
                      <button
                        type="button"
                        aria-pressed={selectedTile.isPass === true}
                        className={`hud-chip ${selectedTile.isPass ? "active" : ""}`}
                        data-testid="editor-toggle-pass-btn"
                        onClick={handleToggleSelectedPass}
                      >
                        {selectedTile.isPass ? "Pass Enabled" : "Impassable"}
                      </button>
                    </div>
                  )}

                  {selectedTile.terrain === "SETTLEMENT" && (
                    <>
                      <label className="map-editor-field">
                        <span className="metric-label">Settlement Name</span>
                        <input
                          type="text"
                          className="map-editor-input"
                          data-testid="editor-settlement-name"
                          value={selectedTile.settlementName ?? ""}
                          onChange={(ev) => handleRenameSelectedSettlement(ev.target.value)}
                        />
                      </label>
                      <div className="hud-row">
                        <span>Harbor</span>
                        <button
                          type="button"
                          aria-pressed={selectedTile.hasHarbor === true}
                          className={`hud-chip ${selectedTile.hasHarbor ? "active" : ""}`}
                          data-testid="editor-toggle-harbor-btn"
                          disabled={!selectedTile.hasHarbor && !selectedTileHasCoast}
                          title={
                            !selectedTile.hasHarbor && !selectedTileHasCoast
                              ? "Settlement must be adjacent to a Coast tile"
                              : "Toggle harbor"
                          }
                          onClick={() => {
                            const res = toggleHarborAt(draftMapRef.current, selectedTile);
                            commitDraftMap(res.map);
                            setStatusMessage(res.status);
                          }}
                        >
                          {selectedTile.hasHarbor ? "Harbor Active" : "Add Harbor"}
                        </button>
                      </div>
                    </>
                  )}

                  {selectedTileStart && (
                    <div className="hud-row">
                      <span>Start Slot</span>
                      <span className="hud-value ok">
                        #{selectedTileStart.slot + 1} · {selectedTileStart.name}
                      </span>
                    </div>
                  )}

                  {!isWaterTerrain(selectedTile.terrain) && (
                    <div className="map-editor-river-controls">
                      <span className="metric-label">River Edges (Symmetric)</span>
                      <div className="map-editor-river-grid">
                        {ALL_DIRECTIONS.map((dir) => {
                          const nCoord = hexNeighbor(selectedTile, dir);
                          const nIdx = tileIndexByKey.get(axialKey(nCoord));
                          const neighbor = nIdx !== undefined ? draftMap.tiles[nIdx] : undefined;
                          const canToggle =
                            neighbor !== undefined && !isWaterTerrain(neighbor.terrain);
                          const isRiver = hasRiverOnEdge(selectedTile.riverEdges, dir);
                          return (
                            <button
                              key={dir}
                              type="button"
                              aria-pressed={isRiver}
                              className={`hud-chip map-editor-river-btn ${isRiver ? "active" : ""}`}
                              data-testid={`editor-river-dir-${dir}`}
                              disabled={!canToggle}
                              title={
                                canToggle
                                  ? `Toggle ${DIRECTION_LABELS[dir]} river edge with (${nCoord.q}, ${nCoord.r})`
                                  : `No adjacent land tile to the ${DIRECTION_LABELS[dir]}`
                              }
                              onClick={() => handleToggleRiverDir(dir)}
                            >
                              {DIRECTION_LABELS[dir]}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="hud-muted">Click any hex on the canvas to inspect or edit it.</div>
              )}
            </section>

            <section className="map-editor-section">
              <div className="hud-section-title">Map Metadata</div>
              <div className="map-editor-meta-grid">
                <label className="map-editor-field">
                  <span className="metric-label">Map Name</span>
                  <input
                    type="text"
                    className="map-editor-input"
                    data-testid="editor-map-name"
                    value={draftMap.name}
                    onChange={(ev) =>
                      commitDraftMap({ ...draftMapRef.current, name: ev.target.value })
                    }
                  />
                </label>

                <label className="map-editor-field">
                  <span className="metric-label">Map ID</span>
                  <input
                    type="text"
                    className="map-editor-input"
                    data-testid="editor-map-id"
                    value={draftMap.id}
                    onChange={(ev) =>
                      commitDraftMap({ ...draftMapRef.current, id: ev.target.value })
                    }
                  />
                </label>

                <label className="map-editor-field">
                  <span className="metric-label">Description</span>
                  <textarea
                    rows={2}
                    className="map-editor-textarea"
                    data-testid="editor-map-description"
                    value={draftMap.description}
                    onChange={(ev) =>
                      commitDraftMap({ ...draftMapRef.current, description: ev.target.value })
                    }
                  />
                </label>

                <div className="map-editor-two-col">
                  <label className="map-editor-field">
                    <span className="metric-label">Min Players</span>
                    <input
                      type="number"
                      min={MIN_STARTS}
                      max={MAX_STARTS}
                      className="map-editor-input"
                      data-testid="editor-min-players"
                      value={minPlayersInput}
                      onChange={(ev) => {
                        const raw = ev.target.value;
                        setMinPlayersInput(raw);
                        if (raw.trim() === "") return;
                        const val = Math.trunc(Number(raw));
                        if (Number.isFinite(val)) {
                          commitDraftMap({ ...draftMapRef.current, minPlayers: val });
                        }
                      }}
                      onBlur={() => {
                        const current = draftMapRef.current;
                        const maxLimit = Math.max(
                          MIN_STARTS,
                          Math.min(MAX_STARTS, current.starts.length || MAX_STARTS)
                        );
                        const parsed =
                          minPlayersInput.trim() === "" ? NaN : Math.trunc(Number(minPlayersInput));
                        const clamped = Number.isFinite(parsed)
                          ? Math.max(MIN_STARTS, Math.min(maxLimit, parsed))
                          : current.minPlayers;
                        setMinPlayersInput(String(clamped));
                        if (clamped !== current.minPlayers) {
                          commitDraftMap({ ...current, minPlayers: clamped });
                        }
                      }}
                    />
                  </label>
                  <label className="map-editor-field">
                    <span className="metric-label">Max Players</span>
                    <input
                      type="number"
                      min={MIN_STARTS}
                      max={MAX_STARTS}
                      className="map-editor-input"
                      data-testid="editor-max-players"
                      value={maxPlayersInput}
                      onChange={(ev) => {
                        const raw = ev.target.value;
                        setMaxPlayersInput(raw);
                        if (raw.trim() === "") return;
                        const val = Math.trunc(Number(raw));
                        if (Number.isFinite(val)) {
                          commitDraftMap({ ...draftMapRef.current, maxPlayers: val });
                        }
                      }}
                      onBlur={() => {
                        const current = draftMapRef.current;
                        const maxLimit = Math.max(
                          MIN_STARTS,
                          Math.min(MAX_STARTS, current.starts.length || MAX_STARTS)
                        );
                        const parsed =
                          maxPlayersInput.trim() === "" ? NaN : Math.trunc(Number(maxPlayersInput));
                        const clamped = Number.isFinite(parsed)
                          ? Math.max(MIN_STARTS, Math.min(maxLimit, parsed))
                          : current.maxPlayers;
                        setMaxPlayersInput(String(clamped));
                        if (clamped !== current.maxPlayers) {
                          commitDraftMap({ ...current, maxPlayers: clamped });
                        }
                      }}
                    />
                  </label>
                </div>
              </div>
            </section>

            <section className="map-editor-section">
              <div className="map-editor-section-head">
                <span className="hud-section-title">
                  Start Positions ({draftMap.starts.length}/{MAX_STARTS})
                </span>
                <button
                  type="button"
                  className="hud-chip"
                  data-testid="editor-add-start-btn"
                  disabled={draftMap.starts.length >= MAX_STARTS}
                  onClick={handleAddStart}
                >
                  + Add Start
                </button>
              </div>
              <div className="map-editor-starts-list" data-testid="editor-starts-list">
                {draftMap.starts.map((start) => (
                  <div
                    key={start.slot}
                    className={`map-editor-start-row ${activeStartSlot === start.slot ? "active" : ""}`}
                    data-testid={`editor-start-slot-${start.slot}`}
                  >
                    <button
                      type="button"
                      className="hud-chip map-editor-start-badge-btn"
                      title={`Select Start #${start.slot + 1} at (${start.q}, ${start.r})`}
                      onClick={() => {
                        setActiveStartSlot(start.slot);
                        setSelectedCoord({ q: start.q, r: start.r });
                      }}
                    >
                      #{start.slot + 1}
                    </button>
                    <input
                      type="text"
                      className="map-editor-input map-editor-start-name-input"
                      data-testid={`editor-start-name-${start.slot}`}
                      value={start.name}
                      onChange={(ev) => handleRenameStart(start.slot, ev.target.value)}
                    />
                    <span className="map-editor-start-coord">
                      ({start.q},{start.r})
                    </span>
                    <button
                      type="button"
                      className="cam-btn map-editor-start-remove-btn"
                      aria-label={`Remove Start #${start.slot + 1}`}
                      data-testid={`editor-remove-start-${start.slot}`}
                      disabled={draftMap.starts.length <= MIN_STARTS}
                      title={
                        draftMap.starts.length <= MIN_STARTS
                          ? `At least ${MIN_STARTS} starts required`
                          : `Remove Start #${start.slot + 1}`
                      }
                      onClick={() => handleRemoveStart(start.slot)}
                    >
                      x
                    </button>
                  </div>
                ))}
              </div>
            </section>

            <section className="map-editor-section">
              <div className="hud-section-title">Validation &amp; Balance</div>
              {validation.valid ? (
                <div className="building-card map-editor-balance-card" data-testid="editor-balance-summary">
                  <div className="hud-row">
                    <span>Map Schema</span>
                    <span className="hud-value ok">Valid</span>
                  </div>
                  {balanceReport && (
                    <>
                      <div className="hud-row">
                        <span>Balance Check</span>
                        <span className={`hud-value ${balanceReport.balanced ? "ok" : "err"}`}>
                          {balanceReport.balanced ? "Balanced" : "Skewed"}
                        </span>
                      </div>
                      <div className="hud-row">
                        <span>Min Start Distance</span>
                        <span className="hud-value">{balanceReport.minPairwiseDistance} hexes</span>
                      </div>
                      <div className="hud-row">
                        <span>Score Ratio (Max/Min)</span>
                        <span className="hud-value">
                          {Number.isFinite(balanceReport.scoreRatio)
                            ? `${balanceReport.scoreRatio.toFixed(2)}x`
                            : "Inf"}
                        </span>
                      </div>
                      <div className="hud-row">
                        <span>Start Scores</span>
                        <span className="hud-value">
                          {balanceReport.minScore}–{balanceReport.maxScore}
                        </span>
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <div className="building-card map-editor-errors-card" data-testid="editor-validation-errors">
                  <div className="hud-value err">{validationLabel}</div>
                  <ul className="map-editor-error-list">
                    {validation.errors.map((err, idx) => (
                      <li key={`${idx}-${err}`}>{err}</li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}
