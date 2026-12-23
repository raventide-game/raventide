import {
  HexMap,
  MAP_SCHEMA_VERSION,
  setRiverOnEdge,
  type MapDefinition,
  type MapTile,
  type TerrainType
} from "@raventide/engine";

export function buildSyntheticMap(cols: number, rows: number): HexMap {
  const tiles: MapTile[] = [];
  const riverMasks = new Map<string, number>();

  const addRiver = (q: number, r: number, dir: 0 | 1 | 2): void => {
    const key = `${q},${r}`;
    riverMasks.set(key, setRiverOnEdge(riverMasks.get(key) ?? 0, dir));
    const dq = dir === 0 ? 1 : dir === 1 ? 0 : -1;
    const dr = dir === 0 ? 0 : 1;
    const opp = ((dir + 3) % 6) as 3 | 4 | 5;
    const nKey = `${q + dq},${r + dr}`;
    riverMasks.set(nKey, setRiverOnEdge(riverMasks.get(nKey) ?? 0, opp));
  };

  for (let row = 0; row < rows; row++) {
    const qOffset = -Math.floor(row / 2);
    for (let col = 0; col < cols; col++) {
      const q = col + qOffset;
      const r = row;
      if (col === 20 && row > 5 && row < rows - 5) {
        addRiver(q, r, 1);
        addRiver(q, r, 2);
      }
      if (col === 40 && row > 6 && row < rows - 6) {
        addRiver(q, r, 0);
        addRiver(q, r, 1);
      }
    }
  }

  for (let row = 0; row < rows; row++) {
    const qOffset = -Math.floor(row / 2);
    for (let col = 0; col < cols; col++) {
      const q = col + qOffset;
      const r = row;
      let terrain: TerrainType = "FARMLAND";
      let elevation: 0 | 1 | 2 | 3 = 1;
      if (col <= 1 || col >= cols - 2 || row <= 1 || row >= rows - 2) {
        terrain = "DEEP_SEA";
        elevation = 0;
      } else if (col === 2 || col === cols - 3 || row === 2 || row === rows - 3) {
        terrain = "COAST";
        elevation = 0;
      } else if (row >= 15 && row <= 22 && col >= 25 && col <= 34) {
        terrain = "MOUNTAINS";
        elevation = 3;
      } else if ((col + row) % 7 === 0) {
        terrain = "HILLS";
        elevation = 2;
      } else if ((col * 3 + row) % 5 === 0) {
        terrain = "DENSE_FOREST";
        elevation = 1;
      } else if ((col + row * 2) % 4 === 0) {
        terrain = "LIGHT_FOREST";
        elevation = 1;
      }

      tiles.push({
        q,
        r,
        terrain,
        elevation,
        riverEdges: riverMasks.get(`${q},${r}`) ?? 0
      });
    }
  }

  const def: MapDefinition = {
    schemaVersion: MAP_SCHEMA_VERSION,
    id: `synthetic-${cols}x${rows}`,
    name: `Synthetic ${cols}x${rows}`,
    description: `Synthetic ${cols * rows}-tile benchmark map`,
    minPlayers: 2,
    maxPlayers: 2,
    tiles,
    starts: []
  };
  return HexMap.fromDefinition(def);
}
