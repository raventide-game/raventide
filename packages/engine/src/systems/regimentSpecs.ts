export const REGIMENT_FAMILIES = [
  "SHIELD_LINE",
  "HEAVY_INFANTRY",
  "RANGED",
  "MOUNTED",
  "RECON",
  "SEAFARERS"
] as const;

export type RegimentFamily = (typeof REGIMENT_FAMILIES)[number];

export const REGIMENT_FAMILY_LABELS: Readonly<Record<RegimentFamily, string>> = {
  SHIELD_LINE: "Shield Line",
  HEAVY_INFANTRY: "Heavy Infantry",
  RANGED: "Ranged",
  MOUNTED: "Mounted",
  RECON: "Recon",
  SEAFARERS: "Seafarers"
};

export type RegimentKind =
  | "HIRD_WARRIORS"
  | "SPEARMEN"
  | "SHIELDMAIDENS"
  | "VALKYRIE_GUARD"
  | "AXEMEN"
  | "HUSKARLS"
  | "BERSERKERS"
  | "ARCHERS"
  | "HUNTERS"
  | "OUTRIDERS"
  | "HEAVY_CAVALRY"
  | "SLEIPNIR_RIDERS"
  | "SCOUTS"
  | "SHIP_CREW"
  | "DRAKKAR_MARINES";

export interface RegimentSpec {
  readonly kind: RegimentKind;
  readonly label: string;
  readonly family: RegimentFamily;
  readonly evolutionTier: 1 | 2 | 3;
  readonly baseMp: number;
  readonly maxCount: number;
  readonly visionBonus: number;
  readonly detectsStealth: boolean;
  readonly mounted: boolean;
  readonly upkeepSilver: number;
  readonly powerWeight: number;
}

export const REGIMENT_SPECS: Readonly<Record<RegimentKind, RegimentSpec>> = {
  HIRD_WARRIORS: {
    kind: "HIRD_WARRIORS",
    label: "Hird Warriors",
    family: "HEAVY_INFANTRY",
    evolutionTier: 1,
    baseMp: 40,
    maxCount: 80,
    visionBonus: 0,
    detectsStealth: false,
    mounted: false,
    upkeepSilver: 0,
    powerWeight: 100
  },
  SPEARMEN: {
    kind: "SPEARMEN",
    label: "Fyrd Spearmen",
    family: "SHIELD_LINE",
    evolutionTier: 1,
    baseMp: 35,
    maxCount: 80,
    visionBonus: 0,
    detectsStealth: false,
    mounted: false,
    upkeepSilver: 0,
    powerWeight: 100
  },
  SHIELDMAIDENS: {
    kind: "SHIELDMAIDENS",
    label: "Shieldmaidens",
    family: "SHIELD_LINE",
    evolutionTier: 2,
    baseMp: 40,
    maxCount: 70,
    visionBonus: 0,
    detectsStealth: false,
    mounted: false,
    upkeepSilver: 2,
    powerWeight: 135
  },
  VALKYRIE_GUARD: {
    kind: "VALKYRIE_GUARD",
    label: "Valkyrie Chosen",
    family: "SHIELD_LINE",
    evolutionTier: 3,
    baseMp: 42,
    maxCount: 60,
    visionBonus: 0,
    detectsStealth: false,
    mounted: false,
    upkeepSilver: 5,
    powerWeight: 190
  },
  AXEMEN: {
    kind: "AXEMEN",
    label: "Dane-Axe Raiders",
    family: "HEAVY_INFANTRY",
    evolutionTier: 2,
    baseMp: 36,
    maxCount: 70,
    visionBonus: 0,
    detectsStealth: false,
    mounted: false,
    upkeepSilver: 2,
    powerWeight: 130
  },
  HUSKARLS: {
    kind: "HUSKARLS",
    label: "Royal Huskarls",
    family: "HEAVY_INFANTRY",
    evolutionTier: 3,
    baseMp: 36,
    maxCount: 60,
    visionBonus: 0,
    detectsStealth: false,
    mounted: false,
    upkeepSilver: 5,
    powerWeight: 195
  },
  BERSERKERS: {
    kind: "BERSERKERS",
    label: "Ulfhednar Berserkers",
    family: "HEAVY_INFANTRY",
    evolutionTier: 3,
    baseMp: 42,
    maxCount: 60,
    visionBonus: 0,
    detectsStealth: false,
    mounted: false,
    upkeepSilver: 4,
    powerWeight: 185
  },
  ARCHERS: {
    kind: "ARCHERS",
    label: "Norse Archers",
    family: "RANGED",
    evolutionTier: 1,
    baseMp: 45,
    maxCount: 60,
    visionBonus: 0,
    detectsStealth: false,
    mounted: false,
    upkeepSilver: 0,
    powerWeight: 100
  },
  HUNTERS: {
    kind: "HUNTERS",
    label: "Fjord Longbowmen",
    family: "RANGED",
    evolutionTier: 2,
    baseMp: 46,
    maxCount: 60,
    visionBonus: 1,
    detectsStealth: false,
    mounted: false,
    upkeepSilver: 3,
    powerWeight: 145
  },
  OUTRIDERS: {
    kind: "OUTRIDERS",
    label: "Steppe Outriders",
    family: "MOUNTED",
    evolutionTier: 1,
    baseMp: 60,
    maxCount: 45,
    visionBonus: 1,
    detectsStealth: false,
    mounted: true,
    upkeepSilver: 2,
    powerWeight: 130
  },
  HEAVY_CAVALRY: {
    kind: "HEAVY_CAVALRY",
    label: "Jarl's Cataphracts",
    family: "MOUNTED",
    evolutionTier: 2,
    baseMp: 55,
    maxCount: 40,
    visionBonus: 0,
    detectsStealth: false,
    mounted: true,
    upkeepSilver: 4,
    powerWeight: 190
  },
  SLEIPNIR_RIDERS: {
    kind: "SLEIPNIR_RIDERS",
    label: "Valkyrie Lancers",
    family: "MOUNTED",
    evolutionTier: 3,
    baseMp: 62,
    maxCount: 36,
    visionBonus: 1,
    detectsStealth: false,
    mounted: true,
    upkeepSilver: 6,
    powerWeight: 250
  },
  SCOUTS: {
    kind: "SCOUTS",
    label: "Raven Scouts",
    family: "RECON",
    evolutionTier: 1,
    baseMp: 60,
    maxCount: 30,
    visionBonus: 2,
    detectsStealth: true,
    mounted: false,
    upkeepSilver: 0,
    powerWeight: 100
  },
  SHIP_CREW: {
    kind: "SHIP_CREW",
    label: "Ship Crews",
    family: "SEAFARERS",
    evolutionTier: 1,
    baseMp: 40,
    maxCount: 50,
    visionBonus: 0,
    detectsStealth: false,
    mounted: false,
    upkeepSilver: 0,
    powerWeight: 105
  },
  DRAKKAR_MARINES: {
    kind: "DRAKKAR_MARINES",
    label: "Drakkar Reavers",
    family: "SEAFARERS",
    evolutionTier: 2,
    baseMp: 44,
    maxCount: 55,
    visionBonus: 0,
    detectsStealth: false,
    mounted: false,
    upkeepSilver: 3,
    powerWeight: 155
  }
};
