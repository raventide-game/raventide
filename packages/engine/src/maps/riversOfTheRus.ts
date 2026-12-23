import { buildScaledMap } from "./scaledMap.js";
import type { MapDefinition } from "./schema.js";

/**
 * Handcrafted Map #3: Rivers of the Rus & Baltic (2-8 factions; 34x24 source layout, upscaled).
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

export const RIVERS_OF_THE_RUS_MAP: MapDefinition = buildScaledMap({
  id: "rivers-of-the-rus",
  name: "Rivers of the Rus & Baltic",
  description:
    "Varangian trade lanes cross the Baltic Sea toward vast eastern taiga forests and the great river highways of the Volkhov, Dnieper, and Volga linking Sweden to Kiev and Bulgar.",
  minPlayers: 2,
  maxPlayers: 8,
  rows: RIVERS_OF_THE_RUS_ROWS,
  width: 68,
  height: 48,
  seed: 5395795,
  rivers: [
    [[32, 6], [36, 10], [38, 14], [41, 19], [42, 22]],
    [[30, 22], [31, 28], [35, 34], [33, 40], [30, 46]],
    [[44, 10], [54, 12], [58, 18], [56, 26], [56, 34], [56, 44]],
    [[20, 18], [19, 26], [14, 30]],
    [[50, 4], [50, 14], [48, 24], [54, 28]],
    [[22, 46], [20, 40], [12, 40]]
  ],
  starts: [
    { name: "Birka", at: [9, 8], harbor: true },
    { name: "Gotland", at: [15, 25], harbor: true },
    { name: "Truso", at: [12, 37], harbor: true },
    { name: "Aldeigjuborg", at: [19, 3], harbor: true },
    { name: "Holmgard", at: [44, 16] },
    { name: "Smolensk", at: [33, 28] },
    { name: "Koenugard", at: [28, 42] },
    { name: "Bulgar", at: [56, 30] }
  ],
  holds: [
    { name: "Riga", at: [22, 28], harbor: true },
    { name: "Polotsk", at: [30, 20] },
    { name: "Rostov", at: [54, 14] },
    { name: "Chernigov", at: [42, 38] },
    { name: "Sigtuna", at: [4, 14] },
    { name: "Visby", at: [10, 30], harbor: true },
    { name: "Jumne", at: [8, 36], harbor: true },
    { name: "Wolin", at: [4, 44] },
    { name: "Grobin", at: [18, 33], harbor: true },
    { name: "Daugmale", at: [28, 30] },
    { name: "Izborsk", at: [33, 16] },
    { name: "Pskov", at: [36, 21] },
    { name: "Beloozero", at: [47, 7] },
    { name: "Perm", at: [59, 6] },
    { name: "Suzdal", at: [50, 22] },
    { name: "Murom", at: [55, 23] },
    { name: "Ryazan", at: [47, 29] },
    { name: "Liubech", at: [35, 36] },
    { name: "Pereyaslavl", at: [36, 44] },
    { name: "Turov", at: [23, 38] },
    { name: "Volyn", at: [18, 44] },
    { name: "Sarkel", at: [45, 43] },
    { name: "Atil", at: [57, 42] },
    { name: "Ladoga Isle", at: [24, 4], harbor: true },
    { name: "Kola", at: [5, 2], harbor: true },
    { name: "Torzhok", at: [40, 25] },
    { name: "Gnezdovo", at: [25, 23] },
    { name: "Bolghar Ford", at: [62, 34] },
    { name: "Itil Gate", at: [53, 37] },
    { name: "Kholm", at: [38, 9] },
    { name: "Bryansk", at: [38, 32] },
    { name: "Cherven", at: [12, 46] }
  ]
});
