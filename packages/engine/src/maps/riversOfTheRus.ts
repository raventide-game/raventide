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
 * Handcrafted Map #3: Rivers of the Rus & Baltic (34 x 24, 816 hexes, 2-8 factions).
 * Odd-r offset layout converted to pointy-top axial coordinates (q = col - floor(row / 2), r = row).
 *
 * Legend:
 *   ~ = DEEP_SEA (0)      c = COAST / FJORD (0)
 *   . = FARMLAND (1)      f = LIGHT_FOREST (1)     F = DENSE_FOREST (1)
 *   h = HILLS (2)         M = MOUNTAINS (3)        P = MOUNTAIN PASS (3)
 *   t = TUNDRA (1)        S = SETTLEMENT (1)
 */
const RIVERS_OF_THE_RUS_ROWS: readonly string[] = [
  "ttthhc~~~cctttttthhFtFtFtttthhhMMt", // row 0
  "tthhfc~~~~ccttttfFFtFFttFFtthhhPhh", // row 1  <- Northern Ural Pass
  "thh.fc~~~~~ccctff..fFFhFFhFhhFhMM.", // row 2
  "th..cc~~c~~~cccS.hfFFhFFfFhfhfhMM.", // row 3  <- Aldeigjuborg (col 15)
  "hfScc~~ccc~~ccc.hfFFFhhFFfF.FfhMM.", // row 4  <- Birka (col 2)
  "hf.cc~~~ccc~~ccc.fFFfhhfFFfF..hMM.", // row 5
  "hf.cc~~~ccc~~cc.ffFFfhF.fFf..FhM..", // row 6
  "f..fc~~~cc~~~cc.fFFfF.hF.f.S..hM..", // row 7  <- Rostov (col 27)
  "f.ffc~~cc~~~~cc.fFFff.S.ffF..hhPh.", // row 8  <- Holmgard (col 22), Central Ural Pass
  "f.fc~~~cc~~~cc.ffFFfF..hFFf..fhM..", // row 9
  "ff.c~cccccccc..S.fFFfF..fFf..fhM..", // row 10 <- Polotsk (col 15)
  "f.ccc..fc.cc..f..fFFff..fFF..fhM..", // row 11
  "f.cc~cSh.ccc..fh.fFffF..fFF.ffhM..", // row 12 <- Gotland (col 6)
  "f.cc~c..c.cc.ff..fF..Fh.fFF..fhM..", // row 13
  "h.cc~~cccc.S.fh.S.f..fF.fF..ffhM..", // row 14 <- Riga (col 11), Smolensk (col 16)
  "h.cc~~~ccc..ffF..ff..fF.ffF.S.hM..", // row 15 <- Bulgar (col 28)
  "h..cc~~ccc.ffF...ffF.ff.ff..fhhPh.", // row 16 <- Southern Ural Pass
  "hf.cc~~ccc.fFF..fFF..ff.ffF..fhM..", // row 17
  "hf.cc~ccc..fFF..fFfF..f.ff..ffhM..", // row 18
  "h..ccccc..ffFF.Fff...S.fff..ffhM..", // row 19 <- Chernigov (col 21)
  "h.hccc...ffFFF.hff...f..fF..ffhhM.", // row 20
  "h..fS...ffFF..S.hf..ff..f..ffhhMM.", // row 21 <- Truso (col 4), Koenugard (col 14)
  "hf.hf..fFFf..f...ff.ff..f..fhhhMM.", // row 22
  "hff...ffFFf......ff.f...f..fhhMMMM"  // row 23
];

const SETTLEMENT_METADATA: Readonly<
  Record<string, { readonly name: string; readonly hasHarbor: boolean }>
> = {
  "2,4": { name: "Birka", hasHarbor: true },
  "6,12": { name: "Gotland", hasHarbor: true },
  "4,21": { name: "Truso", hasHarbor: true },
  "15,3": { name: "Aldeigjuborg", hasHarbor: true },
  "22,8": { name: "Holmgard", hasHarbor: false },
  "16,14": { name: "Smolensk", hasHarbor: false },
  "14,21": { name: "Koenugard", hasHarbor: false },
  "28,15": { name: "Bulgar", hasHarbor: false },
  "11,14": { name: "Riga", hasHarbor: true },
  "15,10": { name: "Polotsk", hasHarbor: false },
  "27,7": { name: "Rostov", hasHarbor: false },
  "21,19": { name: "Chernigov", hasHarbor: false }
};

/**
 * Hex-edge rivers specified as pairs of adjacent land offset (col, row) coordinates.
 * Consecutive pairs pivot around a shared vertex to form continuous vertex-to-vertex
 * rivers across the eastern Rus riverlands (Volkhov, Dnieper, Volga).
 */
const RIVER_OFFSET_PAIRS: ReadonlyArray<
  readonly [readonly [number, number], readonly [number, number]]
> = [
  // Volkhov River: from near Aldeigjuborg south-southeast past Holmgard into the Valdai hills
  [[16, 3], [17, 3]],
  [[17, 4], [17, 3]],
  [[17, 4], [18, 4]],
  [[17, 5], [18, 4]],
  [[17, 5], [18, 5]],
  [[18, 6], [18, 5]],
  [[18, 6], [19, 6]],
  [[18, 7], [19, 6]],
  [[19, 7], [19, 6]],
  [[19, 7], [20, 6]],
  [[19, 7], [20, 7]],
  [[20, 8], [20, 7]],
  [[20, 8], [21, 8]],
  [[20, 9], [21, 8]],
  [[20, 9], [21, 9]],
  [[20, 9], [21, 10]],
  [[20, 10], [21, 10]],
  [[20, 11], [21, 10]],

  // Dnieper River: from upper Valdai/Polotsk portage south past Smolensk, bending east toward Chernigov and down past Koenugard
  [[15, 11], [16, 11]],
  [[15, 11], [16, 12]],
  [[15, 12], [16, 12]],
  [[15, 12], [15, 13]],
  [[14, 13], [15, 13]],
  [[15, 14], [15, 13]],
  [[15, 14], [16, 14]],
  [[15, 15], [16, 14]],
  [[15, 15], [16, 15]],
  [[16, 16], [16, 15]],
  [[16, 16], [17, 16]],
  [[16, 17], [17, 16]],
  [[17, 17], [17, 16]],
  [[17, 17], [18, 16]],
  [[17, 17], [18, 17]],
  [[17, 17], [18, 18]],
  [[17, 18], [18, 18]],
  [[17, 18], [17, 19]],
  [[16, 19], [17, 19]],
  [[16, 19], [17, 20]],
  [[16, 20], [17, 20]],
  [[16, 20], [16, 21]],
  [[16, 20], [15, 21]],
  [[16, 21], [15, 21]],
  [[16, 22], [15, 21]],
  [[16, 22], [15, 22]],
  [[15, 23], [15, 22]],

  // Volga River: sweeps from the Valdai forest east past Rostov, then south past Bulgar
  [[22, 5], [22, 6]],
  [[22, 5], [23, 6]],
  [[23, 5], [23, 6]],
  [[23, 5], [24, 6]],
  [[24, 5], [24, 6]],
  [[24, 5], [25, 6]],
  [[25, 5], [25, 6]],
  [[25, 5], [26, 6]],
  [[26, 5], [26, 6]],
  [[26, 5], [27, 6]],
  [[27, 5], [27, 6]],
  [[28, 6], [27, 6]],
  [[28, 6], [27, 7]],
  [[28, 7], [27, 7]],
  [[28, 7], [28, 8]],
  [[29, 8], [28, 8]],
  [[29, 8], [28, 9]],
  [[29, 9], [28, 9]],
  [[29, 10], [28, 9]],
  [[29, 10], [28, 10]],
  [[28, 11], [28, 10]],
  [[28, 11], [27, 11]],
  [[28, 12], [27, 11]],
  [[28, 12], [27, 12]],
  [[28, 12], [27, 13]],
  [[28, 13], [27, 13]],
  [[28, 14], [27, 13]],
  [[28, 14], [27, 14]],
  [[28, 14], [27, 15]],
  [[28, 15], [27, 15]],
  [[28, 15], [28, 16]],
  [[29, 16], [28, 16]],
  [[28, 17], [28, 16]],
  [[28, 17], [27, 17]],
  [[28, 18], [27, 17]],
  [[28, 18], [27, 18]],
  [[28, 18], [27, 19]],
  [[28, 19], [27, 19]],
  [[28, 20], [27, 19]],
  [[28, 20], [27, 20]],
  [[28, 20], [27, 21]],
  [[28, 21], [27, 21]],
  [[28, 22], [27, 21]]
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
      throw new Error(`Unknown Rivers of the Rus terrain char "${ch}"`);
  }
}

function buildRiversOfTheRusMap(): MapDefinition {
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

  for (let row = 0; row < RIVERS_OF_THE_RUS_ROWS.length; row++) {
    const line = RIVERS_OF_THE_RUS_ROWS[row]!;
    if (line.length !== 34) {
      throw new Error(`Row ${row} must have length 34, got ${line.length}`);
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
    Object.freeze({ slot: 0, ...offsetToAxial(2, 4), name: "Birka" }),
    Object.freeze({ slot: 1, ...offsetToAxial(6, 12), name: "Gotland" }),
    Object.freeze({ slot: 2, ...offsetToAxial(4, 21), name: "Truso" }),
    Object.freeze({ slot: 3, ...offsetToAxial(15, 3), name: "Aldeigjuborg" }),
    Object.freeze({ slot: 4, ...offsetToAxial(22, 8), name: "Holmgard" }),
    Object.freeze({ slot: 5, ...offsetToAxial(16, 14), name: "Smolensk" }),
    Object.freeze({ slot: 6, ...offsetToAxial(14, 21), name: "Koenugard" }),
    Object.freeze({ slot: 7, ...offsetToAxial(28, 15), name: "Bulgar" })
  ]);

  const tiles: readonly MapTile[] = Object.freeze(
    [...mutableTiles.values()].map((t) => Object.freeze(t))
  );

  return Object.freeze({
    schemaVersion: MAP_SCHEMA_VERSION,
    id: "rivers-of-the-rus",
    name: "Rivers of the Rus & Baltic",
    description:
      "Varangian trade lanes cross the Baltic Sea toward vast eastern taiga forests and the great river highways of the Volkhov, Dnieper, and Volga linking Sweden to Kiev and Bulgar.",
    minPlayers: 2,
    maxPlayers: 8,
    tiles,
    starts
  });
}

export const RIVERS_OF_THE_RUS_MAP: MapDefinition = buildRiversOfTheRusMap();
