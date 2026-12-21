import {
  axialKey,
  hexNeighbor,
  oppositeDirection,
  setRiverOnEdge,
  type AxialCoord,
  type HexDirection
} from "../hex/coords.js";
import type { TerrainType } from "../hex/terrain.js";
import {
  MAP_SCHEMA_VERSION,
  type ElevationTier,
  type MapDefinition,
  type MapTile,
  type StartPosition
} from "./schema.js";

/**
 * Handcrafted Map #2: The North Sea Rim (30 x 22, 660 hexes, 2-6 factions).
 * Odd-r offset layout converted to pointy-top axial coordinates (q = col - floor(row / 2), r = row).
 *
 * Legend:
 *   ~ = DEEP_SEA (0)      c = COAST / FJORD (0)
 *   . = FARMLAND (1)      f = LIGHT_FOREST (1)     F = DENSE_FOREST (1)
 *   h = HILLS (2)         M = MOUNTAINS (3)        P = MOUNTAIN PASS (3)
 *   t = TUNDRA (1)        S = SETTLEMENT (1)
 */
const NORTH_SEA_RIM_ROWS: readonly string[] = [
  // 012345678901234567890123456789
  "tthMMhtt~~cc~~~tttMMhtttMMhttt", // row 0  <- Scottish Highlands & Scandinavian tundra
  "thhPfhcc~ccc~~ttthhMhhffMhhttt", // row 1  <- Highland Pass (3,1)
  "thfF.fccc~cc~cctfhhPPhffMMhttt", // row 2  <- Dovre Pass (19,2-20,2)
  "hf.Ff..cc~ccc..ScfhMMhfhhMhfht", // row 3  <- Hordaland (15,3) fjord harbor
  "hf..fSccc~cc..fccfhMMfFffhfhht", // row 4  <- Lindisness (5,4)
  "f..FF.cc~~ccc..ccfhPfhFF..fhht", // row 5  <- Hardanger Pass (19,5)
  "f.fF..cc~cc.c..cc.fM.fFF..FFhf", // row 6  <- Orkney/Shetland coastal shoals
  "f..f.fccc~cSfcc~cc..ffFF.hFFht", // row 7  <- Orkneyjar (11,7) neutral island harbor
  "f.F...cc~~cccc~~~cc~~ccccS.Ffh", // row 8  <- Kaupang (25,8) Oslofjord/Skagerrak harbor
  "f.Sf..cc~~c~~~c~~ccc~ccc.hFFhh", // row 9  <- Jorvik (2,9) neutral inland hold
  "h.Ff..cc~~~~~~cc~~cc~cc..FFhMh", // row 10 <- Open North Sea basin & Dogger shoals
  "h.f..fcc~~~~~~cc~~~cccc.fFFhhh", // row 11
  "hf...cc~~~ccc~ccc~~cc~~~cc.Fhh", // row 12 <- Dogger Bank shallow stepping stones
  "f....Sccc~ccc~cc~~~cc~~cc.FFhh", // row 13 <- Eoforwic (5,13)
  "f.fF..cc~~cc~~ccc~~cc~~cc..fhh", // row 14
  "f..F..cc~~c~~~ccc~~ccc~cc..fFh", // row 15
  "f..f..cc~~cc~~ccc~~~cccccccffh", // row 16 <- Kattegat/Schlei fjord reaching Hedeby
  "f..f..cc~~ccc~ccc~~~cc.ff.Schh", // row 17 <- Hedeby (26,17) neutral Schlei fjord harbor
  "f..ff.cc~~~cccccc~~ccS.fF.ffhh", // row 18 <- Ribe (21,18) Jutland coast harbor
  "cc.fF.ccc~cS..f.ccc.f..fF.fhhh", // row 19 <- Dorestad (11,19) Frisian harbor
  "~cc.f..cc.f...fF..ff..f..fhhht", // row 20
  "~~cc...fff..h..fFFff..hh..fhhh"  // row 21
];

const SETTLEMENT_METADATA: Readonly<
  Record<string, { readonly name: string; readonly hasHarbor: boolean }>
> = {
  "15,3": { name: "Hordaland", hasHarbor: true },
  "25,8": { name: "Kaupang", hasHarbor: true },
  "21,18": { name: "Ribe", hasHarbor: true },
  "11,19": { name: "Dorestad", hasHarbor: true },
  "5,13": { name: "Eoforwic", hasHarbor: true },
  "5,4": { name: "Lindisness", hasHarbor: true },
  "11,7": { name: "Orkneyjar", hasHarbor: true },
  "2,9": { name: "Jorvik", hasHarbor: false },
  "26,17": { name: "Hedeby", hasHarbor: true }
};

/**
 * Hex-edge rivers specified as pairs of adjacent offset (col, row) coordinates.
 * Alternating vertical + diagonal shared hex edges form continuous vertex-to-vertex
 * rivers flowing from highlands into coastal fjords and estuaries.
 * Both sides of each edge receive the symmetric river bit.
 */
const RIVER_OFFSET_PAIRS: ReadonlyArray<
  readonly [readonly [number, number], readonly [number, number]]
> = [
  // Norwegian highland river flowing south into Skagerrak between Hordaland and Kaupang
  [
    [22, 3],
    [23, 3]
  ],
  [
    [22, 3],
    [23, 4]
  ],
  [
    [22, 4],
    [23, 4]
  ],
  [
    [23, 4],
    [22, 5]
  ],
  [
    [22, 5],
    [23, 5]
  ],
  [
    [22, 5],
    [23, 6]
  ],
  [
    [22, 6],
    [23, 6]
  ],
  [
    [23, 6],
    [22, 7]
  ],
  [
    [22, 7],
    [23, 7]
  ],
  // Northumbrian / Yorkshire river winding past Jorvik to the Humber/North Sea coast north of Eoforwic
  [
    [2, 10],
    [3, 10]
  ],
  [
    [3, 10],
    [2, 11]
  ],
  [
    [3, 10],
    [3, 11]
  ],
  [
    [3, 11],
    [4, 10]
  ],
  [
    [3, 11],
    [4, 11]
  ],
  [
    [4, 11],
    [4, 12]
  ],
  // Frisian / Rhine river flowing north from southern hills past Dorestad to the coast
  [
    [11, 21],
    [12, 21]
  ],
  [
    [11, 21],
    [12, 20]
  ],
  [
    [11, 20],
    [12, 20]
  ],
  [
    [12, 20],
    [11, 19]
  ],
  [
    [11, 19],
    [12, 19]
  ],
  // Jutland river flowing north-northwest from southern hills past Ribe to the Wadden coast
  [
    [22, 21],
    [23, 21]
  ],
  [
    [22, 21],
    [23, 20]
  ],
  [
    [22, 20],
    [23, 20]
  ],
  [
    [22, 20],
    [22, 19]
  ],
  [
    [21, 19],
    [22, 19]
  ],
  [
    [21, 19],
    [22, 18]
  ],
  [
    [21, 18],
    [22, 18]
  ]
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
      throw new Error(`Unknown North Sea Rim terrain char "${ch}"`);
  }
}

function buildNorthSeaRimMap(): MapDefinition {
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

  for (let row = 0; row < NORTH_SEA_RIM_ROWS.length; row++) {
    const line = NORTH_SEA_RIM_ROWS[row]!;
    if (line.length !== 30) {
      throw new Error(`Row ${row} must have length 30, got ${line.length}`);
    }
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

  for (const [fromOff, toOff] of RIVER_OFFSET_PAIRS) {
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
    Object.freeze({ slot: 0, ...offsetToAxial(15, 3), name: "Hordaland" }),
    Object.freeze({ slot: 1, ...offsetToAxial(25, 8), name: "Kaupang" }),
    Object.freeze({ slot: 2, ...offsetToAxial(21, 18), name: "Ribe" }),
    Object.freeze({ slot: 3, ...offsetToAxial(11, 19), name: "Dorestad" }),
    Object.freeze({ slot: 4, ...offsetToAxial(5, 13), name: "Eoforwic" }),
    Object.freeze({ slot: 5, ...offsetToAxial(5, 4), name: "Lindisness" })
  ]);

  const tiles: readonly MapTile[] = Object.freeze(
    [...mutableTiles.values()].map((t) => Object.freeze(t))
  );

  return Object.freeze({
    schemaVersion: MAP_SCHEMA_VERSION,
    id: "north-sea-rim",
    name: "The North Sea Rim",
    description:
      "Storm-lashed fjords of Scandinavia, the open North Sea bridged by Shetland and Orkney stepping stones, and the fertile British and Frisian coasts ringed by longship lanes.",
    minPlayers: 2,
    maxPlayers: 6,
    tiles,
    starts
  });
}

export const NORTH_SEA_RIM_MAP: MapDefinition = buildNorthSeaRimMap();
