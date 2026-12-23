import {
  axialKey,
  hexNeighbor,
  oppositeDirection,
  setRiverOnEdge,
  type AxialCoord,
  type HexDirection
} from "../../hex/coords.js";
import type { TerrainType } from "../../hex/terrain.js";
import {
  MAP_SCHEMA_VERSION,
  type ElevationTier,
  type MapDefinition,
  type MapTile,
  type StartPosition
} from "../../maps/schema.js";

/**
 * Test fixture: the original small Twin Fjords, whose coordinates the mechanics tests rely on (24 x 18, 432 hexes, 2-4 factions).
 * Odd-r offset layout converted to pointy-top axial coordinates (q = col - floor(row / 2), r = row).
 *
 * Legend:
 *   ~ = DEEP_SEA (0)      c = COAST / FJORD (0)
 *   . = FARMLAND (1)      f = LIGHT_FOREST (1)     F = DENSE_FOREST (1)
 *   h = HILLS (2)         M = MOUNTAINS (3)        P = MOUNTAIN PASS (3)
 *   t = TUNDRA (1)        S = SETTLEMENT (1)
 */
const TWIN_FJORDS_ROWS: readonly string[] = [
  "ttthMMttthMMMhhtttMMhttt", // row 0
  "tthhMht.fhMMhff.thMhhttt", // row 1
  "thhff...fhMMhff...ffhhtt", // row 2
  "thf....fFhPPhFf....ffhtt", // row 3  <- Valkyr Pass through Jotunridge
  "hf..Sc.fFhMMhFf..cS..fht", // row 4  <- Hrafnsvik (col 4) & Ulfheim (col 18)
  "hf..cc.fFhhMhhFf.cc..fht", // row 5
  "hf..cc..fFhhhFf..cc..fhh", // row 6
  "f..cc..f.fFhFf.f..cc..fh", // row 7
  "f..cc..fF.fhf.Ff..cc..ff", // row 8
  "f.cc..fFF.....FFf..cc..f", // row 9
  "c.cc..fF...S...Ff..cc.cc", // row 10 <- Midgard Crossing (col 11)
  "c..S..f.........f..S..cc", // row 11 <- Skagahold (col 3) & Kaldurstrand (col 19)
  "cc.cc..f.h..h..f..cc.cc~", // row 12 <- Valley river corridor flanked by southern hills
  "~ccccc..fh.fh.f..ccccc~~", // row 13
  "~~ccccc.........ccccc~~~", // row 14
  "~~~cccccc.ccc.cccccc~~~~", // row 15
  "~~~~~cccccc~cccccc~~~~~~", // row 16
  "~~~~~~~cc~~~~~cc~~~~~~~~"  // row 17
];

const SETTLEMENT_METADATA: Readonly<
  Record<string, { readonly name: string; readonly hasHarbor: boolean }>
> = {
  "4,4": { name: "Hrafnsvik", hasHarbor: true },
  "18,4": { name: "Ulfheim", hasHarbor: true },
  "3,11": { name: "Skagahold", hasHarbor: true },
  "18,11": { name: "Kaldurstrand", hasHarbor: true },
  "11,10": { name: "Midgard Crossing", hasHarbor: false }
};

/**
 * Hex-edge rivers specified as pairs of adjacent offset (col, row) coordinates.
 * Alternating vertical + diagonal shared hex edges form continuous vertex-to-vertex
 * rivers flowing from the northern highlands into the fjords and southern bay.
 * Both sides of each edge receive the symmetric river bit.
 */
const RIVER_OFFSET_PAIRS: ReadonlyArray<
  readonly [readonly [number, number], readonly [number, number]]
> = [
  // Western glacial river flowing continuously into Skagafjord
  [
    [5, 1],
    [6, 1]
  ],
  [
    [5, 1],
    [6, 2]
  ],
  [
    [5, 2],
    [6, 2]
  ],
  [
    [6, 2],
    [5, 3]
  ],
  [
    [5, 3],
    [6, 3]
  ],
  // Eastern glacial river flowing continuously into Hrafnsfjord
  [
    [16, 1],
    [17, 1]
  ],
  [
    [16, 1],
    [17, 2]
  ],
  [
    [16, 2],
    [17, 2]
  ],
  [
    [17, 2],
    [16, 3]
  ],
  [
    [16, 3],
    [17, 3]
  ],
  // Central valley river winding continuously past Midgard Crossing to the southern bay
  [
    [10, 8],
    [11, 8]
  ],
  [
    [11, 8],
    [10, 9]
  ],
  [
    [10, 9],
    [11, 9]
  ],
  [
    [10, 9],
    [11, 10]
  ],
  [
    [10, 10],
    [11, 10]
  ],
  [
    [11, 10],
    [10, 11]
  ],
  [
    [10, 11],
    [11, 11]
  ],
  [
    [10, 11],
    [11, 12]
  ],
  [
    [10, 12],
    [11, 12]
  ],
  [
    [11, 12],
    [10, 13]
  ],
  [
    [10, 13],
    [11, 13]
  ],
  [
    [10, 13],
    [11, 14]
  ],
  [
    [10, 14],
    [11, 14]
  ]
];

function mirrorOffsetColumn(col: number, row: number): number {
  return row % 2 === 0 ? 22 - col : 21 - col;
}

const MIRROR_SPLIT_COLUMN = 10;

const SYMMETRIC_ROWS: readonly string[] = TWIN_FJORDS_ROWS.map((line, row) => {
  const cells = line.split("");
  for (let col = 0; col <= MIRROR_SPLIT_COLUMN; col++) {
    cells[mirrorOffsetColumn(col, row)] = cells[col]!;
  }
  return cells.join("");
});

const LEFT_RIVER_OFFSET_PAIRS = RIVER_OFFSET_PAIRS.filter(
  ([a, b]) => a[0] <= MIRROR_SPLIT_COLUMN + 1 && b[0] <= MIRROR_SPLIT_COLUMN + 1
);

const SYMMETRIC_RIVER_OFFSET_PAIRS: ReadonlyArray<
  readonly [readonly [number, number], readonly [number, number]]
> = [
  ...LEFT_RIVER_OFFSET_PAIRS,
  ...LEFT_RIVER_OFFSET_PAIRS.map(
    ([a, b]) =>
      [
        [mirrorOffsetColumn(a[0], a[1]), a[1]],
        [mirrorOffsetColumn(b[0], b[1]), b[1]]
      ] as const
  )
];

function offsetToAxial(col: number, row: number): AxialCoord {
  return {
    q: col - Math.floor(row / 2),
    r: row
  };
}

function charToTerrain(ch: string): {
  terrain: TerrainType;
  elevation: ElevationTier;
  isPass?: boolean;
} {
  switch (ch) {
    case "~":
      return { terrain: "DEEP_SEA", elevation: 0 };
    case "c":
      return { terrain: "COAST", elevation: 0 };
    case ".":
      return { terrain: "FARMLAND", elevation: 1 };
    case "f":
      return { terrain: "LIGHT_FOREST", elevation: 1 };
    case "F":
      return { terrain: "DENSE_FOREST", elevation: 1 };
    case "h":
      return { terrain: "HILLS", elevation: 2 };
    case "M":
      return { terrain: "MOUNTAINS", elevation: 3 };
    case "P":
      return { terrain: "MOUNTAINS", elevation: 3, isPass: true };
    case "t":
      return { terrain: "TUNDRA", elevation: 1 };
    case "S":
      return { terrain: "SETTLEMENT", elevation: 1 };
    default:
      throw new Error(`Unknown Twin Fjords terrain char "${ch}"`);
  }
}

function buildTwinFjordsMap(): MapDefinition {
  const mutableTiles = new Map<
    string,
    {
      q: number;
      r: number;
      terrain: TerrainType;
      elevation: ElevationTier;
      riverEdges: number;
      isPass?: boolean;
      settlementName?: string;
      hasHarbor?: boolean;
    }
  >();

  for (let row = 0; row < SYMMETRIC_ROWS.length; row++) {
    const line = SYMMETRIC_ROWS[row]!;
    for (let col = 0; col < line.length; col++) {
      const ch = line[col]!;
      const coord = offsetToAxial(col, row);
      const spec = charToTerrain(ch);
      const offsetKey = `${col},${row}`;
      const settlement = SETTLEMENT_METADATA[offsetKey];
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
        q: coord.q,
        r: coord.r,
        terrain: spec.terrain,
        elevation: spec.elevation,
        riverEdges: 0
      };
      if (spec.isPass) {
        tile.isPass = true;
      }
      if (settlement) {
        tile.settlementName = settlement.name;
        if (settlement.hasHarbor) {
          tile.hasHarbor = true;
        }
      }
      mutableTiles.set(axialKey(coord), tile);
    }
  }

  for (const [fromOff, toOff] of SYMMETRIC_RIVER_OFFSET_PAIRS) {
    const a = offsetToAxial(fromOff[0], fromOff[1]);
    const b = offsetToAxial(toOff[0], toOff[1]);
    const tileA = mutableTiles.get(axialKey(a));
    const tileB = mutableTiles.get(axialKey(b));
    if (!tileA || !tileB) {
      throw new Error(`Invalid river pair (${fromOff.join(",")})-(${toOff.join(",")})`);
    }
    let matchedDir: HexDirection | null = null;
    for (let d = 0; d < 6; d++) {
      const dir = d as HexDirection;
      const n = hexNeighbor(a, dir);
      if (n.q === b.q && n.r === b.r) {
        matchedDir = dir;
        break;
      }
    }
    if (matchedDir === null) {
      throw new Error(
        `River pair (${fromOff.join(",")}) and (${toOff.join(",")}) are not adjacent hexes`
      );
    }
    tileA.riverEdges = setRiverOnEdge(tileA.riverEdges, matchedDir);
    tileB.riverEdges = setRiverOnEdge(tileB.riverEdges, oppositeDirection(matchedDir));
  }

  const starts: readonly StartPosition[] = Object.freeze([
    Object.freeze({ slot: 0, ...offsetToAxial(4, 4), name: "Hrafnsvik" }),
    Object.freeze({ slot: 1, ...offsetToAxial(18, 4), name: "Ulfheim" }),
    Object.freeze({ slot: 2, ...offsetToAxial(3, 11), name: "Skagahold" }),
    Object.freeze({ slot: 3, ...offsetToAxial(18, 11), name: "Kaldurstrand" })
  ]);

  const tiles: readonly MapTile[] = Object.freeze(
    [...mutableTiles.values()].map((t) => Object.freeze(t))
  );

  return Object.freeze({
    schemaVersion: MAP_SCHEMA_VERSION,
    id: "twin-fjords",
    name: "Twin Fjords",
    description:
      "Two deep navigable fjords split by the snow-crowned Jotunridge mountains, linked by Valkyr Pass and contested river valleys.",
    minPlayers: 2,
    maxPlayers: 4,
    tiles,
    starts
  });
}

export const CLASSIC_TWIN_FJORDS_MAP: MapDefinition = buildTwinFjordsMap();
