import { buildScaledMap } from "./scaledMap.js";
import type { MapDefinition } from "./schema.js";

/**
 * Handcrafted Map #2: The North Sea Rim (2-6 factions; 30x22 source layout, upscaled).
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
  "tthMMhttc~cc~~ctttMMhtttMMhttt", // row 0  <- Scottish Highlands & Scandinavian tundra
  "thhPfhcc~ccc~cttthhMhhffMhhttt", // row 1  <- Highland Pass (3,1)
  "thfF.fccc~cc~cctfhhPPhffMMhttt", // row 2  <- Dovre Pass (19,2-20,2)
  "hf.Ff..cc~ccc..ScfhMMhfhhMhfht", // row 3  <- Hordaland (15,3) fjord harbor
  "hf..fSccc~cc..fccfhMMfFffhfhht", // row 4  <- Lindisness (5,4)
  "f..FF.cc~~ccc..ccfhPfhFF..fhht", // row 5  <- Hardanger Pass (19,5)
  "f.fF..cc~cc.c..cc.fM.fFF..FFhf", // row 6  <- Orkney/Shetland coastal shoals
  "f..f.fccc~cSfcc~cc..ffFF.hFFht", // row 7  <- Orkneyjar (11,7) neutral island harbor
  "f.F...cc~~cccc~~~ccccccccS.Ffh", // row 8  <- Kaupang (25,8) Oslofjord/Skagerrak harbor
  "f.Sf..cc~~c~~~c~~ccc~ccc.hFFhh", // row 9  <- Jorvik (2,9) neutral inland hold
  "h.Ff..cc~~~~~~cc~~cc~cc..FFhMh", // row 10 <- Open North Sea basin & Dogger shoals
  "h.f..fcc~~~~~~cc~~~cccc.fFFhhh", // row 11
  "hf...cc~~~ccc~ccc~~cc~~ccc.Fhh", // row 12 <- Dogger Bank shallow stepping stones
  "f....Sccc~ccc~cc~~~cc~~cc.FFhh", // row 13 <- Eoforwic (5,13)
  "f.fF..cc~~cc~~ccc~~cc~~cc..fhh", // row 14
  "f..F..cc~~c~~~ccc~~ccc~cc..fFh", // row 15
  "f..f..cc~~cc~~ccc~~~cccccccffh", // row 16 <- Kattegat/Schlei fjord reaching Hedeby
  "f..f..cc~~ccc~ccc~~~cc.ff.Schh", // row 17 <- Hedeby (26,17) neutral Schlei fjord harbor
  "f..ff.cc~~~cccccc~~ccS.fF.ffhh", // row 18 <- Ribe (21,18) Jutland coast harbor
  "cc.fF.cccccS..f.ccc.f..fF.fhhh", // row 19 <- Dorestad (11,19) Frisian harbor
  "~cc.f..cc.f...fF..ff..f..fhhht", // row 20
  "~~cc...fff..h..fFFff..hh..fhhh"  // row 21
];

export const NORTH_SEA_RIM_MAP: MapDefinition = buildScaledMap({
  id: "north-sea-rim",
  name: "The North Sea Rim",
  description:
    "Storm-lashed fjords of Scandinavia, the open North Sea bridged by Shetland and Orkney stepping stones, and the fertile British and Frisian coasts ringed by longship lanes.",
  minPlayers: 2,
  maxPlayers: 6,
  rows: NORTH_SEA_RIM_ROWS,
  width: 60,
  height: 44,
  seed: 5133138,
  rivers: [
    [[44, 6], [45, 10], [46, 14]],
    [[4, 20], [7, 22], [8, 24]],
    [[23, 42], [24, 40], [22, 37]],
    [[45, 42], [44, 38], [42, 36]],
    [[8, 2], [5, 7], [8, 12]],
    [[3, 32], [7, 34], [12, 33]],
    [[54, 3], [52, 10], [50, 15]],
    [[30, 43], [32, 39], [29, 36]]
  ],
  starts: [
    { name: "Hordaland", at: [31, 12], harbor: true },
    { name: "Kaupang", at: [49, 15], harbor: true },
    { name: "Ribe", at: [37, 42], harbor: true },
    { name: "Dorestad", at: [15, 38], harbor: true },
    { name: "Eoforwic", at: [10, 26], harbor: true },
    { name: "Lindisness", at: [10, 8], harbor: true }
  ],
  holds: [
    { name: "Orkneyjar", at: [22, 14], harbor: true },
    { name: "Jorvik", at: [4, 18] },
    { name: "Hedeby", at: [52, 34], harbor: true },
    { name: "Hjaltland", at: [26, 11], harbor: true },
    { name: "Katanes", at: [10, 4], harbor: true },
    { name: "Dunholm", at: [9, 20] },
    { name: "Snotingaham", at: [4, 28] },
    { name: "Lundenwic", at: [9, 36], harbor: true },
    { name: "Thetford", at: [10, 31] },
    { name: "Hamwic", at: [4, 39], harbor: true },
    { name: "Quentovic", at: [16, 40], harbor: true },
    { name: "Aachen", at: [30, 40] },
    { name: "Stavoren", at: [26, 35], harbor: true },
    { name: "Jever", at: [36, 39], harbor: true },
    { name: "Aros", at: [49, 29], harbor: true },
    { name: "Viborg", at: [45, 27] },
    { name: "Lindholm", at: [46, 22], harbor: true },
    { name: "Skiringssal", at: [45, 15], harbor: true },
    { name: "Vestfold", at: [47, 9] },
    { name: "Hamar", at: [49, 3] },
    { name: "Nidaros", at: [32, 2], harbor: true },
    { name: "Sogn", at: [33, 10], harbor: true },
    { name: "Agder", at: [40, 19], harbor: true },
    { name: "Uppsala", at: [56, 11] },
    { name: "Skara", at: [56, 24] },
    { name: "Lund", at: [55, 31] },
    { name: "Bremen", at: [40, 42] },
    { name: "Dumbarton", at: [3, 8] },
    { name: "Iona", at: [3, 13], harbor: true }
  ]
});
