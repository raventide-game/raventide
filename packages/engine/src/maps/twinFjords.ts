import { buildScaledMap } from "./scaledMap.js";
import type { MapDefinition } from "./schema.js";

/**
 * Handcrafted Map #1: Twin Fjords (2-4 factions; 24x18 source layout, upscaled).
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

export const TWIN_FJORDS_MAP: MapDefinition = buildScaledMap({
  id: "twin-fjords",
  name: "Twin Fjords",
  description:
    "Two deep navigable fjords split by the snow-crowned Jotunridge mountains, linked by Valkyr Pass and contested river valleys.",
  minPlayers: 2,
  maxPlayers: 4,
  rows: TWIN_FJORDS_ROWS,
  width: 48,
  height: 36,
  seed: 5527366,
  rivers: [
    [[10, 2], [12, 4], [10, 7], [12, 6]],
    [[22, 14], [21, 18], [22, 22], [21, 28]]
  ],
  starts: [
    { name: "Hrafnsvik", at: [21, 17], harbor: true },
    { name: "Skagahold", at: [10, 20], harbor: true }
  ],
  holds: [
    { name: "Midgard Crossing", at: [23, 20] },
    { name: "Jotunheim", at: [12, 3] },
    { name: "Myrkvid", at: [15, 12] },
    { name: "Grimsby Vik", at: [3, 15], harbor: true },
    { name: "Eydalr", at: [15, 23] },
    { name: "Fensalir", at: [10, 28] },
    { name: "Holtby", at: [3, 5] }
  ],
  mirror: {
    column: 46,
    names: {
      Hrafnsvik: "Ulfheim",
      Skagahold: "Kaldurstrand",
      Jotunheim: "Utgard",
      Myrkvid: "Jarnvid",
      "Grimsby Vik": "Sildavik",
      Eydalr: "Vestdalr",
      Fensalir: "Sokkvabekk",
      Holtby: "Austby"
    },
    startOrder: ["Hrafnsvik", "Ulfheim", "Skagahold", "Kaldurstrand"]
  }
});
