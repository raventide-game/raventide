import { useEffect, useMemo, useRef, useState } from "react";
import { BattleBoard, describeUnit, type BoardInteractionMode, type BoardMarker } from "./BattleBoard";
import { Tooltip } from "./Tooltip";
import { onBackdropClose, trapTabFocus } from "./modalShared";
import { RegimentSummary } from "./UnitSummary";
import { buildRegimentStats } from "./summaries";
import { rememberDeployment } from "./deployMemory";
import { sfxPlayer } from "../audio/sfxPlayer";
import { UnitGlyph } from "./battleIcons";
import {
  REACTION_LABELS,
  battleHeadline,
  concealHidden,
  frontLines,
  lineGap,
  outcomePreview,
  percent
} from "./battleView";
import {
  BATTLE_DOCTRINES,
  BOARD_UNIT_STATS,
  GROUP_ORDERS,
  MAX_WAYPOINTS,
  NAVAL_TACTICS,
  REGIMENT_SPECS,
  UNIT_REACTIONS,
  cellAt,
  cellPassable,
  deployLandBattle,
  describeCellFeature,
  generateBattleMap,
  inDeployZone,
  isAmbushing,
  startsHidden,
  visibleBoardUnits,
  withDefaultOrders,
  type BattleDoctrine,
  type CombatRegimentInput,
  type CombatTerrainKind,
  type DistanceBand,
  type GroupOrder,
  type ISimEngine,
  type LandBattleInput,
  type LandBattleResult,
  type NavalBattleInput,
  type NavalBattleResult,
  type NavalEnvironment,
  type NavalShipInput,
  type NavalTactic,
  type Season,
  type UnitReaction,
  type UnlockedShipClass,
  type Warband,
  describeRankProgress
} from "@raventide/engine";

export interface LiveSiegeBattleMeta {
  readonly label: string;
  readonly river?: boolean | undefined;
}

export interface BattleModalProps {
  readonly sim: ISimEngine;
  readonly season: Season;
  readonly seed: number;
  readonly initialLandInput?: LandBattleInput | null | undefined;
  readonly liveSiegeMeta?: LiveSiegeBattleMeta | null | undefined;
  readonly initialTab?: "land" | "naval" | undefined;
  readonly playerGearTier?: number | undefined;
  readonly playerShipClass?: UnlockedShipClass | undefined;
  readonly playerWarband?: Warband | null | undefined;
  readonly onLockChange?: ((locked: boolean) => void) | undefined;
  readonly onCommitLandBattle?:
    | ((result: LandBattleResult) => { readonly ok: boolean; readonly message?: string } | void)
    | undefined;
  readonly onClose: () => void;
}

const DOCTRINE_LABELS: Readonly<Record<BattleDoctrine, { readonly name: string; readonly hint: string }>> = {
  SHIELD_WALL: {
    name: "Shield Wall",
    hint: "Higher morale that drops slower, fewer losses to arrows and melee. Moves 22% slower."
  },
  HIT_AND_RUN: {
    name: "Hit-and-Run Skirmish",
    hint: "Bows hit 20% harder. Archers and scouts back away when an enemy comes within 3 cells."
  },
  WEDGE_CHARGE: {
    name: "Wedge Charge",
    hint: "Moves 15% faster. The first melee blow of each regiment hits 35% harder."
  },
  FOREST_AMBUSH: {
    name: "Forest Ambush",
    hint: "Dense forest (or Light Forest / Hills from Ambush stance): deploy forward, stay hidden from foes without scouts, skip the opening volley, strike 45% harder."
  },
  FEIGNED_RETREAT: {
    name: "Feigned Retreat",
    hint: "Fall back 4 steps to lure the enemy, bows hit 10% harder, then the first melee blow hits 22% harder."
  }
};

const ORDER_LABELS: Readonly<Record<GroupOrder, { readonly name: string; readonly hint: string }>> = {
  SKIRMISH: { name: "Skirmish", hint: "Shoot 8% harder and take fewer arrow losses while out of melee. Backs away faster." },
  FOCUS_RANGED: { name: "Focus Ranged", hint: "Attacks enemy archers and scouts first." },
  HOLD: { name: "Hold", hint: "Stays in place until hit by arrows it cannot answer. Takes fewer losses, moves slower." },
  FLANK: { name: "Engage", hint: "Advances on the nearest enemy and hits 16% harder in melee." }
};

const PHASE_HELP: Readonly<Record<string, string>> = {
  Advance: "Both sides march toward each other.",
  OpeningVolley: "The first arrows fly before the lines meet.",
  SkirmishKite: "Bowmen shoot and back away to keep their distance.",
  Charge: "Regiments crash into melee. Charging doctrines hit hardest now.",
  MeleeClash: "Lines fight hand to hand. Morale breaks routed regiments.",
  ForestAmbush: "Hidden troops strike from the trees with no warning volley.",
  Pursuit: "The winners cut down fleeing enemies close to them."
};

function unpinned(r: CombatRegimentInput): CombatRegimentInput {
  const { x: _x, y: _y, ...rest } = r;
  return rest;
}

const NAVAL_TACTIC_LABELS: Readonly<Record<NavalTactic, { readonly name: string; readonly hint: string }>> = {
  ARROW_EXCHANGE: { name: "Arrow Exchange", hint: "Extended ranged volleys across water" },
  RAM: { name: "Ramming Run", hint: "High-speed prow impact; Drakkar excels" },
  GRAPPLE_AND_BOARD: { name: "Grapple & Board", hint: "Locks hulls for fierce melee deck boarding" }
};

const DISTANCE_BANDS: readonly DistanceBand[] = ["FAR", "MID", "SKIRMISH", "MELEE"];

interface LandPreset {
  readonly id: string;
  readonly label: string;
  readonly terrain: CombatTerrainKind;
  readonly fortificationPct: number;
  readonly defenderRationPenaltyPct: number;
  readonly attackerDoctrine: BattleDoctrine;
  readonly defenderDoctrine: BattleDoctrine;
  readonly attackers: readonly CombatRegimentInput[];
  readonly defenders: readonly CombatRegimentInput[];
}

const LAND_PRESETS: readonly LandPreset[] = [
  {
    id: "kiting-skirmish",
    label: "Skirmish: Archers vs Huskarls",
    terrain: "FARMLAND",
    fortificationPct: 0,
    defenderRationPenaltyPct: 0,
    attackerDoctrine: "HIT_AND_RUN",
    defenderDoctrine: "SHIELD_WALL",
    attackers: [
      { id: "atk-arch-1", kind: "ARCHERS", count: 60, maxCount: 60, xp: 60, gearTier: 1, order: "SKIRMISH" },
      { id: "atk-arch-2", kind: "ARCHERS", count: 60, maxCount: 60, xp: 60, gearTier: 1, order: "SKIRMISH" }
    ],
    defenders: [
      { id: "def-husk-1", kind: "HUSKARLS", count: 60, maxCount: 60, xp: 100, gearTier: 1, order: "HOLD" }
    ]
  },
  {
    id: "forest-ambush",
    label: "Forest Ambush: Hird vs Archers",
    terrain: "DENSE_FOREST",
    fortificationPct: 0,
    defenderRationPenaltyPct: 0,
    attackerDoctrine: "FOREST_AMBUSH",
    defenderDoctrine: "SHIELD_WALL",
    attackers: [
      { id: "atk-hird-1", kind: "HIRD_WARRIORS", count: 80, maxCount: 80, xp: 100, gearTier: 1, order: "FLANK" },
      { id: "atk-scout-1", kind: "SCOUTS", count: 40, maxCount: 40, xp: 80, gearTier: 0, order: "FLANK" }
    ],
    defenders: [
      { id: "def-arch-1", kind: "ARCHERS", count: 60, maxCount: 60, xp: 50, gearTier: 0, order: "HOLD" },
      { id: "def-spear-1", kind: "SPEARMEN", count: 50, maxCount: 50, xp: 50, gearTier: 0, order: "HOLD" }
    ]
  },
  {
    id: "siege-assault",
    label: "Wall Assault: Starving Hold",
    terrain: "SETTLEMENT",
    fortificationPct: 20,
    defenderRationPenaltyPct: 45,
    attackerDoctrine: "WEDGE_CHARGE",
    defenderDoctrine: "SHIELD_WALL",
    attackers: [
      { id: "atk-hird-s1", kind: "HIRD_WARRIORS", count: 80, maxCount: 80, xp: 120, gearTier: 1, order: "FLANK" },
      { id: "atk-hird-s2", kind: "HIRD_WARRIORS", count: 80, maxCount: 80, xp: 80, gearTier: 1, order: "HOLD" },
      { id: "atk-arch-s3", kind: "ARCHERS", count: 60, maxCount: 60, xp: 60, gearTier: 0, order: "FOCUS_RANGED" }
    ],
    defenders: [
      { id: "def-garr-1", kind: "SPEARMEN", count: 70, maxCount: 80, xp: 40, gearTier: 0, order: "HOLD", x: 20, y: 3, reaction: "HOLD_GROUND" },
      { id: "def-garr-2", kind: "ARCHERS", count: 45, maxCount: 60, xp: 40, gearTier: 0, order: "HOLD", x: 20, y: 5, reaction: "HOLD_GROUND" }
    ]
  }
];

const DEFAULT_NAVAL_ATTACKERS: readonly NavalShipInput[] = [
  { id: "bjorn-drakkar", shipClass: "DRAKKAR", hullHp: 140, maxHullHp: 140, crewCount: 60, crewMax: 60, crewXp: 120, gearTier: 1 },
  { id: "bjorn-karve", shipClass: "KARVE", hullHp: 85, maxHullHp: 85, crewCount: 30, crewMax: 30, crewXp: 80, gearTier: 0 }
];

const DEFAULT_NAVAL_DEFENDERS: readonly NavalShipInput[] = [
  { id: "astrid-knarr", shipClass: "KNARR", hullHp: 110, maxHullHp: 110, crewCount: 35, crewMax: 35, crewXp: 60, gearTier: 0 },
  { id: "astrid-karve", shipClass: "KARVE", hullHp: 85, maxHullHp: 85, crewCount: 30, crewMax: 30, crewXp: 60, gearTier: 0 }
];

function applyPlayerGearTier(
  regiments: readonly CombatRegimentInput[],
  playerGearTier: number
): readonly CombatRegimentInput[] {
  if (playerGearTier <= 0) return regiments;
  return regiments.map((r) => ({
    ...r,
    gearTier: Math.max(r.gearTier, playerGearTier)
  }));
}

function buildSandboxNavalAttackers(
  playerGearTier: number,
  playerShipClass: UnlockedShipClass
): readonly NavalShipInput[] {
  const flagship = DEFAULT_NAVAL_ATTACKERS[0]!;
  const escortBase = DEFAULT_NAVAL_ATTACKERS[1]!;
  const upgradedFlagship: NavalShipInput = {
    ...flagship,
    gearTier: Math.max(flagship.gearTier, playerGearTier)
  };
  let upgradedEscort: NavalShipInput;
  if (playerShipClass === "DRAKKAR") {
    upgradedEscort = {
      id: "bjorn-escort-drakkar",
      shipClass: "DRAKKAR",
      hullHp: 140,
      maxHullHp: 140,
      crewCount: 60,
      crewMax: 60,
      crewXp: 80,
      gearTier: playerGearTier
    };
  } else if (playerShipClass === "KNARR") {
    upgradedEscort = {
      id: "bjorn-escort-knarr",
      shipClass: "KNARR",
      hullHp: 110,
      maxHullHp: 110,
      crewCount: 35,
      crewMax: 35,
      crewXp: 80,
      gearTier: Math.max(0, playerGearTier)
    };
  } else {
    upgradedEscort = {
      ...escortBase,
      gearTier: Math.max(escortBase.gearTier, playerGearTier)
    };
  }
  return [upgradedFlagship, upgradedEscort];
}

interface LandBattleContext {
  readonly seed: number;
  readonly attackerElevation: number;
  readonly defenderElevation: number;
  readonly riverCrossing: boolean;
  readonly attackerTerrain?: CombatTerrainKind | undefined;
  readonly hasRoad?: boolean | undefined;
  readonly riverBehindDefender?: boolean | undefined;
  readonly isLiveSiege: boolean;
  readonly defenderExhausted: boolean;
  readonly attackerAmbushStance: boolean;
}

function contextFromLandInput(input: LandBattleInput | null, fallbackSeed: number): LandBattleContext {
  if (input) {
    return {
      seed: input.seed >>> 0,
      attackerElevation: input.attackerElevation,
      defenderElevation: input.defenderElevation,
      riverCrossing: input.riverCrossing,
      attackerTerrain: input.attackerTerrain,
      hasRoad: input.hasRoad,
      riverBehindDefender: input.riverBehindDefender,
      isLiveSiege: true,
      defenderExhausted: input.defenderExhausted === true,
      attackerAmbushStance: input.attackerAmbushStance === true
    };
  }
  return {
    seed: fallbackSeed >>> 0,
    attackerElevation: 1,
    defenderElevation: 1,
    riverCrossing: false,
    attackerTerrain: undefined,
    hasRoad: false,
    riverBehindDefender: false,
    isLiveSiege: false,
    defenderExhausted: false,
    attackerAmbushStance: false
  };
}

export function BattleModal({
  sim,
  season,
  seed,
  initialLandInput = null,
  liveSiegeMeta = null,
  initialTab = "land",
  playerGearTier = 0,
  playerShipClass = "COASTAL",
  playerWarband = null,
  onLockChange,
  onCommitLandBattle,
  onClose
}: BattleModalProps) {
  const [tab, setTab] = useState<"land" | "naval">(initialTab);
  const [presetId, setPresetId] = useState<string>(initialLandInput ? "custom-siege" : LAND_PRESETS[0]!.id);
  const [battleContext, setBattleContext] = useState<LandBattleContext>(() =>
    contextFromLandInput(initialLandInput, seed)
  );
  const [terrain, setTerrain] = useState<CombatTerrainKind>(
    initialLandInput?.terrain ?? LAND_PRESETS[0]!.terrain
  );
  const [fortificationPct, setFortificationPct] = useState<number>(
    initialLandInput?.fortificationPct ?? LAND_PRESETS[0]!.fortificationPct
  );
  const [defenderRationPenaltyPct, setDefenderRationPenaltyPct] = useState<number>(
    initialLandInput?.defenderRationPenaltyPct ?? LAND_PRESETS[0]!.defenderRationPenaltyPct
  );
  const [attackerDoctrine, setAttackerDoctrine] = useState<BattleDoctrine>(
    initialLandInput?.attackerDoctrine ?? LAND_PRESETS[0]!.attackerDoctrine
  );
  const [defenderDoctrine, setDefenderDoctrine] = useState<BattleDoctrine>(
    initialLandInput?.defenderDoctrine ?? LAND_PRESETS[0]!.defenderDoctrine
  );
  const [attackers, setAttackers] = useState<readonly CombatRegimentInput[]>(() =>
    initialLandInput
      ? initialLandInput.attackers
      : applyPlayerGearTier(LAND_PRESETS[0]!.attackers, playerGearTier)
  );
  const [defenders, setDefenders] = useState<readonly CombatRegimentInput[]>(
    initialLandInput?.defenders ?? LAND_PRESETS[0]!.defenders
  );
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);
  const [boardMode, setBoardMode] = useState<BoardInteractionMode>("deploy");
  const [routeLimitNotice, setRouteLimitNotice] = useState<string>("");
  const [replaySelectedId, setReplaySelectedId] = useState<string | null>(null);

  // Naval state
  const [navalEnv, setNavalEnv] = useState<NavalEnvironment>("COASTAL_FJORD");
  const [attackerTactic, setAttackerTactic] = useState<NavalTactic>("RAM");
  const [defenderTactic, setDefenderTactic] = useState<NavalTactic>("ARROW_EXCHANGE");
  const navalAttackers = buildSandboxNavalAttackers(playerGearTier, playerShipClass);

  // Results & Replay state
  const [landResult, setLandResult] = useState<LandBattleResult | null>(null);
  const [navalResult, setNavalResult] = useState<NavalBattleResult | null>(null);
  const [committedOutcome, setCommittedOutcome] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [frameIndex, setFrameIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [replaySpeed, setReplaySpeed] = useState<1 | 2 | 4>(1);

  const activeResult = tab === "land" ? landResult : navalResult;
  const activeFrames = activeResult?.frames ?? [];
  const currentFrame = activeFrames[Math.min(frameIndex, Math.max(0, activeFrames.length - 1))] ?? null;
  const activeSeedDisplay =
    tab === "land" ? (battleContext.seed >>> 0) : ((seed ^ 0x51a9) >>> 0);
  const mustCommitLiveResult =
    battleContext.isLiveSiege && landResult !== null && !committedOutcome;
  const uncommittedLiveResultRef = useRef<boolean>(false);
  uncommittedLiveResultRef.current = mustCommitLiveResult;
  const dialogRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previousFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialogRef.current?.focus();
    return () => {
      if (previousFocus && previousFocus.isConnected) {
        previousFocus.focus();
      }
    };
  }, []);

  // Sync modal state whenever initialLandInput or initialTab props change
  useEffect(() => {
    if (uncommittedLiveResultRef.current) return;
    setTab(initialTab);
    setLandResult(null);
    setNavalResult(null);
    setCommittedOutcome(false);
    setFrameIndex(0);
    setIsPlaying(false);
    setErrorMsg("");
    setSelectedUnitId(null);
    setBoardMode("deploy");
    setRouteLimitNotice("");
    setReplaySelectedId(null);
    if (initialLandInput) {
      setPresetId("custom-siege");
      setBattleContext(contextFromLandInput(initialLandInput, seed));
      setTerrain(initialLandInput.terrain);
      setFortificationPct(initialLandInput.fortificationPct);
      setDefenderRationPenaltyPct(initialLandInput.defenderRationPenaltyPct);
      setAttackerDoctrine(initialLandInput.attackerDoctrine);
      setDefenderDoctrine(initialLandInput.defenderDoctrine);
      setAttackers(initialLandInput.attackers);
      setDefenders(initialLandInput.defenders);
    } else {
      const defPreset = LAND_PRESETS[0]!;
      setPresetId(defPreset.id);
      setBattleContext(contextFromLandInput(null, seed));
      setTerrain(defPreset.terrain);
      setFortificationPct(defPreset.fortificationPct);
      setDefenderRationPenaltyPct(defPreset.defenderRationPenaltyPct);
      setAttackerDoctrine(defPreset.attackerDoctrine);
      setDefenderDoctrine(defPreset.defenderDoctrine);
      setAttackers(applyPlayerGearTier(defPreset.attackers, playerGearTier));
      setDefenders(defPreset.defenders);
    }
  }, [initialLandInput, initialTab, seed, playerGearTier]);

  useEffect(() => {
    onLockChange?.(mustCommitLiveResult);
    return () => {
      onLockChange?.(false);
    };
  }, [mustCommitLiveResult, onLockChange]);

  const battleKeyRef = useRef<(ev: KeyboardEvent) => void>(() => {});
  battleKeyRef.current = (ev: KeyboardEvent): void => {
    if (ev.key === "Escape") {
      if (mustCommitLiveResult) return;
      onClose();
      return;
    }
    if (activeResult && activeFrames.length > 0) {
      const tag = ev.target instanceof HTMLElement ? ev.target.tagName : "";
      const inControl = tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA" || tag === "BUTTON";
      if (!inControl && ev.key === " ") {
        ev.preventDefault();
        if (!isPlaying && frameIndex >= activeFrames.length - 1) {
          setFrameIndex(0);
          setIsPlaying(true);
        } else {
          setIsPlaying((p) => !p);
        }
        return;
      }
      if (!inControl && ev.key === "ArrowLeft") {
        ev.preventDefault();
        setIsPlaying(false);
        setFrameIndex((i) => Math.max(0, i - 1));
        return;
      }
      if (!inControl && ev.key === "ArrowRight") {
        ev.preventDefault();
        setIsPlaying(false);
        setFrameIndex((i) => Math.min(activeFrames.length - 1, i + 1));
        return;
      }
    }
    trapTabFocus(ev, dialogRef.current);
  };

  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent): void => battleKeyRef.current(ev);
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!isPlaying || activeFrames.length === 0) return undefined;
    if (frameIndex >= activeFrames.length - 1) {
      setIsPlaying(false);
      return undefined;
    }
    const id = window.setTimeout(() => {
      setFrameIndex((prev) => Math.min(activeFrames.length - 1, prev + 1));
    }, Math.max(120, Math.round(650 / replaySpeed)));
    return () => window.clearTimeout(id);
  }, [isPlaying, frameIndex, activeFrames.length, replaySpeed]);

  const applyLiveSiegeScenario = (): void => {
    if (!initialLandInput || mustCommitLiveResult) return;
    setPresetId("custom-siege");
    setBattleContext(contextFromLandInput(initialLandInput, seed));
    setTerrain(initialLandInput.terrain);
    setFortificationPct(initialLandInput.fortificationPct);
    setDefenderRationPenaltyPct(initialLandInput.defenderRationPenaltyPct);
    setAttackerDoctrine(initialLandInput.attackerDoctrine);
    setDefenderDoctrine(initialLandInput.defenderDoctrine);
    setAttackers(initialLandInput.attackers);
    setDefenders(initialLandInput.defenders);
    setSelectedUnitId(null);
    setBoardMode("deploy");
    setRouteLimitNotice("");
    setReplaySelectedId(null);
    setLandResult(null);
    setCommittedOutcome(false);
    setFrameIndex(0);
    setIsPlaying(false);
    setErrorMsg("");
  };

  const applyPreset = (preset: LandPreset): void => {
    if (mustCommitLiveResult) return;
    setPresetId(preset.id);
    setBattleContext({
      seed: seed >>> 0,
      attackerElevation: 1,
      defenderElevation: 1,
      riverCrossing: false,
      attackerTerrain: undefined,
      hasRoad: false,
      riverBehindDefender: false,
      isLiveSiege: false,
      defenderExhausted: false,
      attackerAmbushStance: false
    });
    setTerrain(preset.terrain);
    setFortificationPct(preset.fortificationPct);
    setDefenderRationPenaltyPct(preset.defenderRationPenaltyPct);
    setAttackerDoctrine(preset.attackerDoctrine);
    setDefenderDoctrine(preset.defenderDoctrine);
    setAttackers(applyPlayerGearTier(preset.attackers, playerGearTier));
    setDefenders(preset.defenders);
    setSelectedUnitId(null);
    setBoardMode("deploy");
    setRouteLimitNotice("");
    setReplaySelectedId(null);
    setLandResult(null);
    setCommittedOutcome(false);
    setFrameIndex(0);
    setIsPlaying(false);
    setErrorMsg("");
  };

  const applyPlayerWarbandPreset = (): void => {
    if (
      !playerWarband ||
      !playerWarband.regiments.some((r) => r.count > 0) ||
      mustCommitLiveResult
    ) {
      return;
    }
    const activeRegiments = playerWarband.regiments.filter((r) => r.count > 0).slice(0, 12);
    setPresetId("player-warband");
    setBattleContext({
      seed: seed >>> 0,
      attackerElevation: 1,
      defenderElevation: 1,
      riverCrossing: false,
      attackerTerrain: undefined,
      hasRoad: false,
      riverBehindDefender: false,
      isLiveSiege: false,
      defenderExhausted: false,
      attackerAmbushStance: false
    });
    setTerrain("FARMLAND");
    setFortificationPct(0);
    setDefenderRationPenaltyPct(0);
    setAttackerDoctrine("WEDGE_CHARGE");
    setDefenderDoctrine("SHIELD_WALL");
    setAttackers(
      withDefaultOrders(activeRegiments.map((r) => ({
        id: r.id,
        kind: r.kind,
        count: r.count,
        maxCount: r.maxCount,
        xp: r.xp,
        gearTier: Math.max(r.gearTier, playerGearTier),
        order: "HOLD"
      })))
    );
    setDefenders(LAND_PRESETS[1]!.defenders);
    setSelectedUnitId(null);
    setBoardMode("deploy");
    setRouteLimitNotice("");
    setReplaySelectedId(null);
    setLandResult(null);
    setCommittedOutcome(false);
    setFrameIndex(0);
    setIsPlaying(false);
    setErrorMsg("");
  };

  const attackerRegimentTip = (regId: string) => {
    const regiment = playerWarband?.regiments.find((r) => r.id === regId);
    return regiment ? <RegimentSummary summary={buildRegimentStats(regiment)} /> : null;
  };

  const updateRegimentOrder = (regId: string, order: GroupOrder): void => {
    setAttackers((prev) => prev.map((r) => (r.id === regId ? { ...r, order } : r)));
  };

  const updateRegimentReaction = (regId: string, reaction: UnitReaction | undefined): void => {
    setAttackers((prev) =>
      prev.map((r) => {
        if (r.id !== regId) return r;
        if (reaction === undefined) {
          const { reaction: _old, ...rest } = r;
          return rest;
        }
        return { ...r, reaction };
      })
    );
  };

  const selectUnit = (id: string | null): void => {
    setSelectedUnitId(id);
    setRouteLimitNotice("");
  };

  const toggleSelectedWaypoint = (x: number, y: number): void => {
    if (!selectedUnitId || mustCommitLiveResult) return;
    const active = attackers.find((r) => r.id === selectedUnitId);
    if (!active) return;
    const current = active.waypoints ?? [];
    const idx = current.findIndex((p) => p.x === x && p.y === y);
    if (idx < 0 && current.length >= MAX_WAYPOINTS) {
      setRouteLimitNotice("Max 4 waypoints reached — click an existing waypoint to remove it.");
      return;
    }
    setRouteLimitNotice("");
    setAttackers((prev) =>
      prev.map((r) => {
        if (r.id !== selectedUnitId) return r;
        const cur = r.waypoints ?? [];
        const existing = cur.findIndex((p) => p.x === x && p.y === y);
        const next =
          existing >= 0
            ? [...cur.slice(0, existing), ...cur.slice(existing + 1)]
            : [...cur, { x, y }];
        if (next.length === 0) {
          const { waypoints: _w, ...rest } = r;
          return rest;
        }
        return { ...r, waypoints: next };
      })
    );
  };

  const clearSelectedRoute = (): void => {
    if (!selectedUnitId || mustCommitLiveResult) return;
    setRouteLimitNotice("");
    setAttackers((prev) =>
      prev.map((r) => {
        if (r.id !== selectedUnitId) return r;
        const { waypoints: _w, ...rest } = r;
        return rest;
      })
    );
  };

  const toggleSelectedTarget = (enemyId: string): void => {
    if (!selectedUnitId || mustCommitLiveResult) return;
    setAttackers((prev) =>
      prev.map((r) => {
        if (r.id !== selectedUnitId) return r;
        if (r.targetId === enemyId) {
          const { targetId: _t, ...rest } = r;
          return rest;
        }
        return { ...r, targetId: enemyId };
      })
    );
  };

  const clearSelectedTarget = (): void => {
    if (!selectedUnitId || mustCommitLiveResult) return;
    setAttackers((prev) =>
      prev.map((r) => {
        if (r.id !== selectedUnitId) return r;
        const { targetId: _t, ...rest } = r;
        return rest;
      })
    );
  };

  const riverBehindDefender = Boolean(
    battleContext.riverBehindDefender ||
      (battleContext.isLiveSiege && !battleContext.riverCrossing && liveSiegeMeta?.river === true)
  );
  const plannedInput: LandBattleInput = {
    seed: battleContext.seed >>> 0,
    terrain,
    season,
    attackerElevation: battleContext.attackerElevation,
    defenderElevation: battleContext.defenderElevation,
    riverCrossing: battleContext.riverCrossing,
    fortificationPct,
    defenderRationPenaltyPct,
    attackerDoctrine,
    defenderDoctrine,
    attackers,
    defenders,
    ...(battleContext.defenderExhausted ? { defenderExhausted: true } : {}),
    ...(battleContext.attackerAmbushStance ? { attackerAmbushStance: true } : {}),
    ...(battleContext.attackerTerrain ? { attackerTerrain: battleContext.attackerTerrain } : {}),
    ...(battleContext.hasRoad ? { hasRoad: true } : {}),
    ...(riverBehindDefender ? { riverBehindDefender: true } : {})
  };
  const battleMap = useMemo(
    () =>
      generateBattleMap({
        seed: battleContext.seed >>> 0,
        terrain,
        attackerElevation: battleContext.attackerElevation,
        defenderElevation: battleContext.defenderElevation,
        riverCrossing: battleContext.riverCrossing,
        fortificationPct,
        ...(battleContext.attackerTerrain ? { attackerTerrain: battleContext.attackerTerrain } : {}),
        ...(battleContext.hasRoad ? { hasRoad: true } : {}),
        ...(riverBehindDefender ? { riverBehindDefender: true } : {})
      }),
    [
      battleContext.seed,
      terrain,
      battleContext.attackerElevation,
      battleContext.defenderElevation,
      battleContext.riverCrossing,
      fortificationPct,
      battleContext.attackerTerrain,
      battleContext.hasRoad,
      riverBehindDefender
    ]
  );
  const enemyHidden = battleContext.isLiveSiege && startsHidden(plannedInput, 1);
  const landInput: LandBattleInput = enemyHidden
    ? { ...plannedInput, defenders: defenders.map(({ x: _x, y: _y, ...r }) => r) }
    : plannedInput;
  let deployed: LandBattleInput | null = null;
  let deployError = "";
  try {
    deployed = deployLandBattle(landInput);
  } catch (err) {
    deployError = err instanceof Error ? err.message : String(err);
  }
  const attackerAmbush = isAmbushing(terrain, attackerDoctrine, battleContext.attackerAmbushStance);
  const kindById = new Map<string, Pick<BoardMarker, "side" | "kind" | "maxCount">>([
    ...attackers.map((r) => [r.id, { side: 0, kind: r.kind, maxCount: r.maxCount }] as const),
    ...defenders.map((r) => [r.id, { side: 1, kind: r.kind, maxCount: r.maxCount }] as const)
  ]);
  const deployMarkers: readonly BoardMarker[] = deployed
    ? [
        ...deployed.attackers.map((r) => ({
          id: r.id,
          side: 0 as const,
          kind: r.kind,
          x: r.x ?? 0,
          y: r.y ?? 0,
          count: r.count,
          maxCount: r.maxCount,
          waypoints: r.waypoints,
          targetId: enemyHidden ? undefined : r.targetId,
          reaction: r.reaction
        })),
        ...(enemyHidden
          ? []
          : deployed.defenders.map((r) => ({
              id: r.id,
              side: 1 as const,
              kind: r.kind,
              x: r.x ?? 0,
              y: r.y ?? 0,
              count: r.count,
              maxCount: r.maxCount
            })))
      ]
    : [];
  const hiddenEnemyIds = new Set(
    (tab === "land" ? currentFrame?.units ?? [] : [])
      .filter((u) => u.hidden && !attackers.some((r) => r.id === u.id))
      .map((u) => u.id)
  );
  const defendersHiddenNow = hiddenEnemyIds.size > 0;
  const replayMarkers: readonly BoardMarker[] = visibleBoardUnits(
    currentFrame && tab === "land" ? currentFrame.units ?? [] : [],
    new Set(attackers.map((r) => r.id))
  ).flatMap((u) => {
    const info = kindById.get(u.id);
    return info
      ? [
          {
            id: u.id,
            side: info.side,
            kind: info.kind,
            x: u.x,
            y: u.y,
            count: u.count,
            maxCount: info.maxCount,
            action: u.action,
            target: u.target,
            routed: u.routed,
            concealed: u.concealed,
            charging: u.charging
          }
        ]
      : [];
  });
  const selectedMarker = deployMarkers.find((m) => m.id === selectedUnitId) ?? null;
  const selectedAttacker = attackers.find((r) => r.id === selectedUnitId) ?? null;
  const selectedTargetInfo =
    selectedAttacker?.targetId && !enemyHidden ? kindById.get(selectedAttacker.targetId) : undefined;
  const selectedAnchor =
    selectedAttacker?.waypoints && selectedAttacker.waypoints.length > 0
      ? selectedAttacker.waypoints[selectedAttacker.waypoints.length - 1]!
      : selectedMarker
        ? { x: selectedMarker.x, y: selectedMarker.y }
        : null;
  const selectedAnchorFeat = selectedAnchor ? cellAt(battleMap, selectedAnchor.x, selectedAnchor.y) : null;
  const gap = lineGap(deployMarkers);
  const preview = outcomePreview(landInput, enemyHidden);

  const chooseAttackerDoctrine = (doc: BattleDoctrine): void => {
    setAttackerDoctrine(doc);
    const ambush = isAmbushing(terrain, doc, battleContext.attackerAmbushStance);
    setAttackers((prev) =>
      prev.map((r) =>
        r.x !== undefined && r.y !== undefined && !inDeployZone(0, ambush, r.x, r.y) ? unpinned(r) : r
      )
    );
  };

  const placeSelectedUnit = (x: number, y: number): void => {
    if (!deployed || !selectedUnitId || mustCommitLiveResult) return;
    const from = deployed.attackers.find((r) => r.id === selectedUnitId);
    if (from?.x === undefined || from.y === undefined) return;
    const back = { x: from.x, y: from.y };
    const occupant = deployed.attackers.find((r) => r.id !== selectedUnitId && r.x === x && r.y === y);
    setAttackers((prev) =>
      prev.map((r) =>
        r.id === selectedUnitId
          ? { ...r, x, y }
          : r.id === occupant?.id
            ? { ...r, ...back }
            : r
      )
    );
  };

  const handleFightLandBattle = (): void => {
    setErrorMsg("");
    try {
      const res = sim.simulateLandBattle(landInput);
      sfxPlayer.play("warHorn");
      setLandResult(res);
      setReplaySelectedId(null);
      setCommittedOutcome(false);
      setFrameIndex(0);
      setIsPlaying(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  };

  const handleFightNavalBattle = (): void => {
    setErrorMsg("");
    try {
      const req: NavalBattleInput = {
        seed: (seed ^ 0x51a9) >>> 0,
        environment: navalEnv,
        season,
        attackerTactic,
        defenderTactic,
        attackers: navalAttackers,
        defenders: DEFAULT_NAVAL_DEFENDERS
      };
      const res = sim.simulateNavalBattle(req);
      sfxPlayer.play("warHorn");
      setNavalResult(res);
      setFrameIndex(0);
      setIsPlaying(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  };

  const maxAttackerStart =
    tab === "land"
      ? attackers.reduce((sum, r) => sum + r.count, 0)
      : navalAttackers.reduce((sum, s) => sum + s.crewCount, 0);
  const maxDefenderStart =
    tab === "land"
      ? defenders.reduce((sum, r) => sum + r.count, 0)
      : DEFAULT_NAVAL_DEFENDERS.reduce((sum, s) => sum + s.crewCount, 0);

  const headline = activeResult ? battleHeadline(activeResult.winner) : null;
  const casualtyBars = [
    {
      side: "atk",
      label: "Your side",
      lost: tab === "land" ? landResult?.attackerCasualties ?? 0 : navalResult?.attackerCrewLost ?? 0,
      total: maxAttackerStart
    },
    ...(defendersHiddenNow
      ? []
      : [
          {
            side: "def",
            label: "Enemy side",
            lost: tab === "land" ? landResult?.defenderCasualties ?? 0 : navalResult?.defenderCrewLost ?? 0,
            total: maxDefenderStart
          }
        ])
  ];
  const startCountById = new Map<string, number>([
    ...attackers.map((r) => [r.id, r.count] as const),
    ...defenders.map((r) => [r.id, r.count] as const)
  ]);
  const regimentReport = (outcomes: LandBattleResult["attackers"]) => {
    const { shown, concealed } = concealHidden(outcomes, hiddenEnemyIds);
    return (
      <>
        {shown.map((r) => {
          const info = kindById.get(r.id);
          const started = startCountById.get(r.id);
          const lost = started !== undefined ? Math.max(0, started - r.remainingCount) : null;
          const moralePct = Math.round((r.remainingMoraleBp ?? 0) / 100);
          const staminaPct = Math.round((r.remainingStaminaBp ?? 0) / 100);
          return (
            <div key={r.id} className="regiment-order-row">
              <span className="building-name">
                {info ? (
                  <>
                    <UnitGlyph kind={info.kind} /> {REGIMENT_SPECS[info.kind].label}
                  </>
                ) : (
                  "Unknown regiment"
                )}
              </span>
              <span className="building-meta">
                Left {r.remainingCount}
                {lost !== null ? ` (-${lost})` : ""} · Kills {r.kills} · Morale {moralePct}% · Stam {staminaPct}% · +{r.xpGained} XP
                {r.routed ? " · ROUTED" : ""}
              </span>
            </div>
          );
        })}
        {concealed && (
          <div className="regiment-order-row">
            <span className="building-name">Unknown forces</span>
          </div>
        )}
      </>
    );
  };

  return (
    <div
      className="settlement-overlay"
      data-testid="battle-modal"
      onClick={onBackdropClose(onClose, !mustCommitLiveResult)}
    >
      <div
        className="settlement-modal battle-modal-box"
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="battle-modal-title"
        tabIndex={-1}
      >
        <div className="settlement-header">
          <div>
            <div className="hud-title" id="battle-modal-title" data-testid="battle-modal-title">
              War Council · Tactical Combat Simulator
            </div>
            <div className="hud-subtitle" data-testid="battle-modal-seed">
              Same orders and seed, same result · {season} · Seed #{activeSeedDisplay}
            </div>
          </div>
          <div className="battle-header-actions">
            <div className="hud-chip-row" role="tablist" aria-label="Battle domain">
              <button
                type="button"
                role="tab"
                aria-selected={tab === "land"}
                className={`hud-chip ${tab === "land" ? "active" : ""}`}
                data-testid="battle-tab-land"
                onClick={() => {
                  setTab("land");
                  setFrameIndex(0);
                  setIsPlaying(false);
                }}
              >
                Land &amp; Siege
              </button>
              {!battleContext.isLiveSiege && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === "naval"}
                  className={`hud-chip ${tab === "naval" ? "active" : ""}`}
                  data-testid="battle-tab-naval"
                  onClick={() => {
                    setTab("naval");
                    setFrameIndex(0);
                    setIsPlaying(false);
                  }}
                >
                  Naval Engagement
                </button>
              )}
            </div>
            <button
              type="button"
              className="cam-btn"
              data-testid="close-battle-btn"
              disabled={mustCommitLiveResult}
              title={
                mustCommitLiveResult
                  ? "Commit battle outcome to campaign before closing"
                  : undefined
              }
              onClick={() => {
                if (mustCommitLiveResult) return;
                onClose();
              }}
            >
              Close
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="hud-save-status err" data-testid="battle-error">
            {errorMsg}
          </div>
        )}

        {!activeResult ? (
          tab === "land" ? (
            <div className="battle-config-body" data-testid="prebattle-land-panel">
              <div className="settlement-section">
                <div className="hud-section-label">Battlefield Scenario</div>
                <div className="hud-chip-row">
                  {battleContext.isLiveSiege ? (
                    <span className="hud-chip active" data-testid="live-battle-label">
                      {liveSiegeMeta?.label ?? "Live Siege Battle"}
                    </span>
                  ) : (
                    <>
                  {initialLandInput && (
                    <button
                      type="button"
                      className={`hud-chip ${presetId === "custom-siege" ? "active" : ""}`}
                      data-testid="preset-live-siege"
                      onClick={applyLiveSiegeScenario}
                    >
                      {liveSiegeMeta?.label ?? "Live Siege Battle"}
                    </button>
                  )}
                  {LAND_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className={`hud-chip ${presetId === p.id ? "active" : ""}`}
                      data-testid={`preset-${p.id}`}
                      disabled={mustCommitLiveResult}
                      onClick={() => applyPreset(p)}
                    >
                      {p.label}
                    </button>
                  ))}
                  {!initialLandInput &&
                    playerWarband &&
                    playerWarband.regiments.some((r) => r.count > 0) && (
                      <button
                        type="button"
                        className={`hud-chip ${presetId === "player-warband" ? "active" : ""}`}
                        data-testid="preset-player-warband"
                        disabled={mustCommitLiveResult}
                        onClick={applyPlayerWarbandPreset}
                      >
                        Your Warband: {playerWarband.name}
                      </button>
                    )}
                    </>
                  )}
                </div>
                <div className="battle-env-strip">
                  <span>Terrain: <strong>{terrain}</strong></span>
                  {battleContext.attackerTerrain && battleContext.attackerTerrain !== terrain && (
                    <span>Approach: <strong>{battleContext.attackerTerrain}</strong></span>
                  )}
                  <span>Fortification: <strong>+{fortificationPct}%</strong></span>
                  <span>Defender Ration Penalty: <strong>-{defenderRationPenaltyPct}%</strong></span>
                  {!battleContext.isLiveSiege && (
                    <span data-testid="battle-clan-gear">
                      Clan Gear: <strong>T{playerGearTier}</strong>
                    </span>
                  )}
                  {battleContext.riverCrossing && <span><strong>River Crossing (Fords -18% Atk)</strong></span>}
                  {battleContext.hasRoad && <span><strong>Road / Bridge</strong></span>}
                  {battleContext.attackerAmbushStance && (
                    <span className="ambush-pill" data-testid="env-ambush-stance">
                      Ambush Stance
                    </span>
                  )}
                  {battleContext.defenderExhausted && (
                    <span className="ambush-pill" data-testid="env-defender-exhausted">
                      Defender Exhausted
                    </span>
                  )}
                  {battleContext.attackerElevation !== battleContext.defenderElevation && (
                    <span>
                      Elevation:{" "}
                      <strong>
                        {battleContext.attackerElevation > battleContext.defenderElevation
                          ? "Attacker High Ground"
                          : "Defender High Ground"}
                      </strong>
                    </span>
                  )}
                </div>
              </div>

              <div className="battle-two-col">
                <div className="battle-side-card">
                  <div className="hud-section-label">Attacker Doctrine (Your Hird)</div>
                  <div className="doctrine-grid">
                    {BATTLE_DOCTRINES.map((doc) => (
                      <button
                        key={doc}
                        type="button"
                        className={`doctrine-btn ${attackerDoctrine === doc ? "active" : ""}`}
                        data-testid={`atk-doctrine-${doc}`}
                        onClick={() => chooseAttackerDoctrine(doc)}
                      >
                        <div className="doctrine-name">{DOCTRINE_LABELS[doc].name}</div>
                        <div className="doctrine-hint">{DOCTRINE_LABELS[doc].hint}</div>
                      </button>
                    ))}
                  </div>

                  <div className="hud-section-label">Attacker Regiments &amp; Group Orders</div>
                  <div className="regiment-order-list">
                    {attackers.map((reg) => {
                      const planTags = [
                        reg.reaction ? REACTION_LABELS[reg.reaction].short : "",
                        reg.waypoints && reg.waypoints.length > 0 ? `Route (${reg.waypoints.length})` : "",
                        reg.targetId && !enemyHidden && kindById.get(reg.targetId)
                          ? `Target: ${REGIMENT_SPECS[kindById.get(reg.targetId)!.kind].label}`
                          : ""
                      ].filter(Boolean);
                      return (
                      <div
                        key={reg.id}
                        className={`regiment-order-row ${selectedUnitId === reg.id ? "selected-row" : ""}`}
                        data-testid={`atk-reg-${reg.id}`}
                        tabIndex={0}
                        onClick={() => selectUnit(reg.id)}
                        onKeyDown={(e) => {
                          if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
                            e.preventDefault();
                            selectUnit(reg.id);
                          }
                        }}
                      >
                        <div>
                          <Tooltip content={attackerRegimentTip(reg.id)}>
                            <div
                              className="building-name"
                              tabIndex={0}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === " ") {
                                  e.preventDefault();
                                  selectUnit(reg.id);
                                }
                              }}
                            >
                              {REGIMENT_SPECS[reg.kind].label} ({reg.count}/{reg.maxCount})
                            </div>
                          </Tooltip>
                          <div className="building-meta">
                            {describeRankProgress(reg.xp).label} · Gear T{reg.gearTier}
                            {planTags.length > 0 ? ` · ${planTags.join(" · ")}` : ""}
                          </div>
                        </div>
                        <div className="hud-chip-row">
                          {GROUP_ORDERS.map((ord) => (
                            <button
                              key={ord}
                              type="button"
                              className={`hud-chip ${reg.order === ord ? "active" : ""}`}
                              data-testid={`order-${reg.id}-${ord}`}
                              title={ORDER_LABELS[ord].hint}
                              onClick={(e) => {
                                e.stopPropagation();
                                updateRegimentOrder(reg.id, ord);
                              }}
                            >
                              {ORDER_LABELS[ord].name}
                            </button>
                          ))}
                        </div>
                        <div className="building-meta" data-testid={`order-hint-${reg.id}`}>
                          {ORDER_LABELS[reg.order].hint}
                        </div>
                      </div>
                      );
                    })}
                  </div>
                </div>

                <div className="battle-side-card">
                  {battleContext.isLiveSiege ? (
                    <>
                      <div className="hud-section-label">Enemy Doctrine (Scouted)</div>
                      <div className="doctrine-btn active" data-testid="enemy-doctrine-card">
                        <div className="doctrine-name">{enemyHidden ? "Unknown" : DOCTRINE_LABELS[defenderDoctrine].name}</div>
                        <div className="doctrine-hint">
                          {enemyHidden ? "The enemy hides in the forest. Its plan shows on contact." : DOCTRINE_LABELS[defenderDoctrine].hint}
                        </div>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="hud-section-label">Enemy Doctrine</div>
                      <div className="doctrine-grid">
                        {BATTLE_DOCTRINES.map((doc) => (
                          <button
                            key={doc}
                            type="button"
                            className={`doctrine-btn ${defenderDoctrine === doc ? "active" : ""}`}
                            data-testid={`def-doctrine-${doc}`}
                            onClick={() => setDefenderDoctrine(doc)}
                          >
                            <div className="doctrine-name">{DOCTRINE_LABELS[doc].name}</div>
                            <div className="doctrine-hint">{DOCTRINE_LABELS[doc].hint}</div>
                          </button>
                        ))}
                      </div>
                    </>
                  )}

                  <div className="hud-section-label">
                    {enemyHidden ? "Unknown Enemy Warband" : "Scouted Enemy Garrison / Warband"}
                  </div>
                  <div className="regiment-order-list">
                    {(enemyHidden ? [] : defenders).map((reg) => (
                      <div key={reg.id} className="regiment-order-row">
                        <div>
                          <div className="building-name">
                            {REGIMENT_SPECS[reg.kind].label} ({reg.count}/{reg.maxCount})
                          </div>
                          <div className="building-meta">
                            Order: {ORDER_LABELS[reg.order].name}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="settlement-section" data-testid="deploy-board-section">
                <div className="hud-section-label">Battlefield · Deploy, Plan Routes &amp; Reactions</div>
                {gap !== null && (
                  <div className="building-meta" data-testid="board-gap">
                    Closest lines are {gap} cells apart.
                  </div>
                )}
                <BattleBoard
                  markers={deployMarkers}
                  battleMap={battleMap}
                  terrain={terrain}
                  season={season}
                  riverBehindDefender={riverBehindDefender}
                  fronts={frontLines(attackerAmbush, isAmbushing(terrain, defenderDoctrine), !enemyHidden)}
                  selectedId={selectedUnitId}
                  mode={boardMode}
                  {...(mustCommitLiveResult
                    ? {}
                    : {
                        canPlace: (x: number, y: number) =>
                          inDeployZone(0, attackerAmbush, x, y) &&
                          cellPassable(cellAt(battleMap, x, y)) &&
                          !deployMarkers.some((m) => m.side === 1 && m.x === x && m.y === y),
                        onSelect: selectUnit,
                        onPlace: placeSelectedUnit,
                        onToggleWaypoint: toggleSelectedWaypoint,
                        ...(enemyHidden ? {} : { onSelectTarget: toggleSelectedTarget })
                      })}
                />
                {!mustCommitLiveResult && (
                  <div className="board-plan-bar" data-testid="board-plan-bar">
                    <div className="board-plan-modes">
                      <button
                        type="button"
                        className={`hud-chip ${boardMode === "deploy" ? "active" : ""}`}
                        data-testid="board-mode-deploy"
                        aria-pressed={boardMode === "deploy"}
                        onClick={() => {
                          setBoardMode("deploy");
                          setRouteLimitNotice("");
                        }}
                      >
                        Deploy
                      </button>
                      <button
                        type="button"
                        className={`hud-chip ${boardMode === "route" ? "active" : ""}`}
                        data-testid="board-mode-route"
                        aria-pressed={boardMode === "route"}
                        disabled={!selectedAttacker}
                        onClick={() => {
                          setBoardMode("route");
                          setRouteLimitNotice("");
                        }}
                      >
                        Route ({selectedAttacker?.waypoints?.length ?? 0}/{MAX_WAYPOINTS})
                      </button>
                      <button
                        type="button"
                        className={`hud-chip ${boardMode === "inspect" ? "active" : ""}`}
                        data-testid="board-mode-inspect"
                        aria-pressed={boardMode === "inspect"}
                        onClick={() => {
                          setBoardMode("inspect");
                          setRouteLimitNotice("");
                        }}
                      >
                        Inspect
                      </button>
                    </div>
                    {selectedAttacker ? (
                      <div className="board-plan-controls">
                        <label className="plan-reaction-label">
                          <span>Reaction:</span>
                          <select
                            className="plan-reaction-select"
                            data-testid="unit-reaction-select"
                            value={selectedAttacker.reaction ?? ""}
                            onChange={(e) =>
                              updateRegimentReaction(
                                selectedAttacker.id,
                                e.target.value ? (e.target.value as UnitReaction) : undefined
                              )
                            }
                          >
                            <option value="">Default (Follow Order)</option>
                            {UNIT_REACTIONS.map((rx) => (
                              <option key={rx} value={rx}>
                                {REACTION_LABELS[rx].name}
                              </option>
                            ))}
                          </select>
                        </label>
                        {!enemyHidden && (
                          <span className="plan-target-chip" data-testid="unit-target-chip">
                            {selectedTargetInfo ? (
                              <>
                                Target: <strong>{REGIMENT_SPECS[selectedTargetInfo.kind].label}</strong>
                                <button
                                  type="button"
                                  className="plan-clear-x"
                                  data-testid="clear-target-btn"
                                  aria-label="Clear target"
                                  onClick={clearSelectedTarget}
                                >
                                  ×
                                </button>
                              </>
                            ) : (
                              "Tap enemy to target"
                            )}
                          </span>
                        )}
                        {(selectedAttacker.waypoints?.length ?? 0) > 0 && (
                          <button
                            type="button"
                            className="hud-chip"
                            data-testid="clear-route-btn"
                            onClick={clearSelectedRoute}
                          >
                            Clear route
                          </button>
                        )}
                      </div>
                    ) : (
                      <span className="building-meta">Select one of your regiments to plot routes, pick a target, or set its reaction.</span>
                    )}
                    {selectedAttacker?.reaction && (
                      <div className="building-meta board-plan-hint" data-testid="unit-reaction-hint">
                        {REACTION_LABELS[selectedAttacker.reaction].hint}
                        {selectedAttacker.reaction === "AMBUSH_WAIT" &&
                          selectedAnchorFeat !== "WOODS" &&
                          selectedAnchorFeat !== "DENSE_WOODS" &&
                          " (Tip: place or route into Woods/Dense Woods for concealment bonus.)"}
                        {selectedAttacker.reaction === "CHARGE_IN_REACH" &&
                          BOARD_UNIT_STATS[selectedAttacker.kind].ranged &&
                          " (Note: ranged units keep shooting and only charge if out of arrows.)"}
                      </div>
                    )}
                    {routeLimitNotice && (
                      <div className="building-meta board-plan-hint" data-testid="route-limit-notice" role="status">
                        {routeLimitNotice}
                      </div>
                    )}
                  </div>
                )}
                <div className="board-legend">
                  <span><i className="legend-swatch own" /> Yours</span>
                  <span><i className="legend-swatch enemy" /> {enemyHidden ? "Enemy (hidden)" : "Enemy (scouted)"}</span>
                  <span><i className="legend-swatch zone" /> Your deploy zone</span>
                  <span><i className="legend-swatch move" /> One tick of movement</span>
                  <span><i className="legend-swatch bow" /> Bow range</span>
                </div>
                <div className="building-meta" data-testid="board-unit-info">
                  {selectedMarker
                    ? describeUnit(deployMarkers, selectedMarker, battleMap)
                    : "Tap or drag one of your regiments, then tap a shaded cell to place it."}
                </div>
                {enemyHidden && (
                  <div className="building-meta" data-testid="enemy-hidden-note">
                    The enemy hides in the forest. Its markers appear on contact.
                  </div>
                )}
                {deployError && (
                  <div className="hud-save-status err" data-testid="deploy-error">
                    {deployError}
                  </div>
                )}
              </div>

              <section className="battle-preview" aria-label="Outcome preview" data-testid="battle-preview">
                <strong data-testid="battle-preview-verdict">{preview.verdict}</strong>
                <span className="building-meta">{preview.why}</span>
              </section>

              <div className="battle-launch-row">
                <button
                  type="button"
                  className="hud-btn"
                  data-testid="fight-land-battle-btn"
                  disabled={!deployed}
                  onClick={handleFightLandBattle}
                >
                  Sound the War Horn · Fight Battle
                </button>
              </div>
            </div>
          ) : (
            <div className="battle-config-body" data-testid="prebattle-naval-panel">
              <div className="settlement-section">
                <div className="hud-section-label">Sea Conditions</div>
                <div className="hud-chip-row">
                  <button
                    type="button"
                    className={`hud-chip ${navalEnv === "COASTAL_FJORD" ? "active" : ""}`}
                    data-testid="naval-env-COASTAL_FJORD"
                    onClick={() => setNavalEnv("COASTAL_FJORD")}
                  >
                    Coastal Fjord (Calm · Karve Agile)
                  </button>
                  <button
                    type="button"
                    className={`hud-chip ${navalEnv === "OPEN_SEA" ? "active" : ""}`}
                    data-testid="naval-env-OPEN_SEA"
                    onClick={() => setNavalEnv("OPEN_SEA")}
                  >
                    Open Sea (Swell · Drakkar Favored)
                  </button>
                </div>
              </div>

              <div className="battle-two-col">
                <div className="battle-side-card">
                  <div className="hud-section-label">Your Fleet Tactic</div>
                  <div className="doctrine-grid">
                    {NAVAL_TACTICS.map((tac) => (
                      <button
                        key={tac}
                        type="button"
                        className={`doctrine-btn ${attackerTactic === tac ? "active" : ""}`}
                        data-testid={`atk-naval-${tac}`}
                        onClick={() => setAttackerTactic(tac)}
                      >
                        <div className="doctrine-name">{NAVAL_TACTIC_LABELS[tac].name}</div>
                        <div className="doctrine-hint">{NAVAL_TACTIC_LABELS[tac].hint}</div>
                      </button>
                    ))}
                  </div>
                  <div className="hud-section-label" data-testid="battle-naval-ship-class">
                    Simulated Raid Fleet (Player Gear T{playerGearTier} · Unlocked Ship:{" "}
                    {playerShipClass})
                  </div>
                  <div className="regiment-order-list">
                    {navalAttackers.map((ship) => (
                      <div key={ship.id} className="regiment-order-row">
                        <div className="building-name">{ship.shipClass} ({ship.id})</div>
                        <div className="building-meta">
                          Hull {ship.hullHp}/{ship.maxHullHp} · Crew {ship.crewCount} · Gear T
                          {ship.gearTier}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="battle-side-card">
                  <div className="hud-section-label">Enemy Fleet Tactic</div>
                  <div className="doctrine-grid">
                    {NAVAL_TACTICS.map((tac) => (
                      <button
                        key={tac}
                        type="button"
                        className={`doctrine-btn ${defenderTactic === tac ? "active" : ""}`}
                        data-testid={`def-naval-${tac}`}
                        onClick={() => setDefenderTactic(tac)}
                      >
                        <div className="doctrine-name">{NAVAL_TACTIC_LABELS[tac].name}</div>
                        <div className="doctrine-hint">{NAVAL_TACTIC_LABELS[tac].hint}</div>
                      </button>
                    ))}
                  </div>
                  <div className="hud-section-label">Enemy Ships</div>
                  <div className="regiment-order-list">
                    {DEFAULT_NAVAL_DEFENDERS.map((ship) => (
                      <div key={ship.id} className="regiment-order-row">
                        <div className="building-name">{ship.shipClass} ({ship.id})</div>
                        <div className="building-meta">
                          Hull {ship.hullHp}/{ship.maxHullHp} · Crew {ship.crewCount}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="battle-launch-row">
                <button
                  type="button"
                  className="hud-btn"
                  data-testid="fight-naval-battle-btn"
                  onClick={handleFightNavalBattle}
                >
                  Engage Enemy Fleet
                </button>
              </div>
            </div>
          )
        ) : (
          <div className="battle-replay-body" data-testid="battle-replay-panel">
            <div className={`replay-outcome-banner tone-${headline?.tone}`}>
              <div>
                <div className="battle-headline" data-testid="battle-headline">{headline?.title}</div>
                <div className="metric-label">Battle Outcome</div>
                <div className="replay-winner-title" data-testid="battle-winner">
                  Winner: {activeResult.winner} ({activeResult.ticks} ticks)
                </div>
              </div>
              <div className="replay-outcome-stats">
                {tab === "land" && landResult ? (
                  <>
                    <span data-testid="battle-atk-casualties">
                      Your Losses: <strong>{landResult.attackerCasualties}</strong>
                    </span>
                    {!defendersHiddenNow && (
                      <span data-testid="battle-def-casualties">
                        Enemy Losses: <strong>{landResult.defenderCasualties}</strong>
                      </span>
                    )}
                    {landResult.skippedOpeningVolley && (
                      <span className="ambush-pill" data-testid="ambush-badge">
                        Ambush · Opening Volley Skipped
                      </span>
                    )}
                  </>
                ) : navalResult ? (
                  <>
                    <span>
                      Ships Lost: <strong>{navalResult.attackerShipsLost}</strong> vs{" "}
                      <strong>{navalResult.defenderShipsLost}</strong>
                    </span>
                    <span>
                      Crew Lost: <strong>{navalResult.attackerCrewLost}</strong> vs{" "}
                      <strong>{navalResult.defenderCrewLost}</strong>
                    </span>
                  </>
                ) : null}
              </div>
              <div className="hud-chip-row">
                {tab === "land" &&
                  landResult &&
                  battleContext.isLiveSiege &&
                  onCommitLandBattle && (
                    <button
                      type="button"
                      className="hud-btn"
                      data-testid="commit-battle-outcome-btn"
                      disabled={committedOutcome}
                      onClick={() => {
                        setErrorMsg("");
                        try {
                          const outcome = onCommitLandBattle(landResult);
                          if (outcome && !outcome.ok) {
                            setErrorMsg(outcome.message ?? "Failed to commit battle outcome");
                            setCommittedOutcome(false);
                            return;
                          }
                          if (deployed) rememberDeployment(deployed.attackers);
                          setCommittedOutcome(true);
                        } catch (err) {
                          setErrorMsg(err instanceof Error ? err.message : String(err));
                          setCommittedOutcome(false);
                        }
                      }}
                    >
                      {committedOutcome ? "Outcome Committed" : "Commit Battle Outcome to Campaign"}
                    </button>
                  )}
                {!(tab === "land" && battleContext.isLiveSiege) && (
                <button
                  type="button"
                  className="hud-btn-secondary"
                  data-testid="refight-battle-btn"
                  onClick={() => {
                    if (tab === "land") setLandResult(null);
                    else setNavalResult(null);
                    setCommittedOutcome(false);
                    setFrameIndex(0);
                    setIsPlaying(false);
                  }}
                >
                  Change Orders &amp; Refight
                </button>
                )}
              </div>
            </div>

            <div className="casualty-bars" data-testid="battle-casualty-bars">
              {casualtyBars.map((c) => (
                <div key={c.side}>
                  <div className="casualty-label">
                    {c.label}: {c.lost} of {c.total} {tab === "land" ? "soldiers" : "crew"} fell ({percent(c.lost, c.total)}%)
                  </div>
                  <div className="bar-track">
                    <div className={`bar-fill ${c.side}`} style={{ width: `${percent(c.lost, c.total)}%` }} />
                  </div>
                </div>
              ))}
            </div>

            {currentFrame && (
              <div className="replay-stage-card">
                {!defendersHiddenNow && (
                <div className="distance-track" data-testid="replay-distance-band">
                  {DISTANCE_BANDS.map((band) => (
                    <div
                      key={band}
                      className={`distance-step ${currentFrame.band === band ? "active" : ""}`}
                    >
                      {band}
                    </div>
                  ))}
                </div>
                )}

                <div className="replay-controls">
                  <button
                    type="button"
                    className="cam-btn"
                    data-testid="replay-prev-btn"
                    disabled={frameIndex <= 0}
                    onClick={() => {
                      setIsPlaying(false);
                      setFrameIndex((i) => Math.max(0, i - 1));
                    }}
                  >
                    ◀ Prev
                  </button>
                  <button
                    type="button"
                    className="cam-btn"
                    data-testid="replay-play-btn"
                    onClick={() => {
                      if (!isPlaying && activeFrames.length > 0 && frameIndex >= activeFrames.length - 1) {
                        setFrameIndex(0);
                        setIsPlaying(true);
                      } else {
                        setIsPlaying((p) => !p);
                      }
                    }}
                  >
                    {isPlaying ? "Pause" : "Play"}
                  </button>
                  <button
                    type="button"
                    className="cam-btn"
                    data-testid="replay-next-btn"
                    disabled={frameIndex >= activeFrames.length - 1}
                    onClick={() => {
                      setIsPlaying(false);
                      setFrameIndex((i) => Math.min(activeFrames.length - 1, i + 1));
                    }}
                  >
                    Next ▶
                  </button>
                  <button
                    type="button"
                    className="cam-btn"
                    data-testid="replay-skip-btn"
                    disabled={frameIndex >= activeFrames.length - 1}
                    onClick={() => {
                      setIsPlaying(false);
                      setFrameIndex(Math.max(0, activeFrames.length - 1));
                    }}
                  >
                    Skip ⏭
                  </button>
                  {([1, 2, 4] as const).map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      className={`hud-chip ${replaySpeed === spd ? "active" : ""}`}
                      data-testid={`replay-speed-${spd}`}
                      aria-pressed={replaySpeed === spd}
                      onClick={() => setReplaySpeed(spd)}
                    >
                      {spd}x
                    </button>
                  ))}
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0, activeFrames.length - 1)}
                    value={frameIndex}
                    onChange={(e) => {
                      setIsPlaying(false);
                      setFrameIndex(Number(e.target.value));
                    }}
                    className="replay-scrubber"
                    aria-label="Replay tick"
                  />
                  <span className="hud-value" data-testid="replay-tick-label">
                    Tick {currentFrame.tick} / {activeFrames.length}
                  </span>
                </div>

                <div className="replay-frame-meta">
                  <span className="phase-pill" data-testid="replay-phase">
                    Phase: {currentFrame.phase}
                  </span>
                  <span className="building-meta">
                    Gap: {defendersHiddenNow ? "unknown" : `${(currentFrame.distanceBp / 100).toFixed(0)}m`}
                  </span>
                  <span className="replay-summary-text" data-testid="replay-summary">
                    {defendersHiddenNow ? `Tick ${currentFrame.tick}: the enemy is still hidden.` : currentFrame.summary}
                  </span>
                </div>

                {PHASE_HELP[currentFrame.phase] && (
                  <div className="building-meta" data-testid="replay-phase-help">
                    {PHASE_HELP[currentFrame.phase]}
                  </div>
                )}

                {tab === "land" && (
                  <>
                    <BattleBoard
                      markers={replayMarkers}
                      battleMap={battleMap}
                      terrain={terrain}
                      season={season}
                      riverBehindDefender={riverBehindDefender}
                      selectedId={null}
                      inspectedUnitId={replaySelectedId}
                      mode="inspect"
                      onInspectUnit={setReplaySelectedId}
                    />
                    {(() => {
                      const inspected = replayMarkers.find((m) => m.id === replaySelectedId);
                      if (!inspected) return null;
                      const feat = describeCellFeature(cellAt(battleMap, inspected.x, inspected.y), terrain);
                      const statusParts = [
                        `${inspected.side === 0 ? "Your" : "Enemy"} ${REGIMENT_SPECS[inspected.kind].label}`,
                        `${inspected.count}/${inspected.maxCount} (${percent(inspected.count, inspected.maxCount)}%)`,
                        inspected.action ? inspected.action.toLowerCase() : "idle",
                        feat.label,
                        inspected.concealed ? "concealed" : "",
                        inspected.charging ? "charging" : "",
                        inspected.routed ? "routed" : ""
                      ].filter(Boolean);
                      return (
                        <div className="board-terrain-readout building-meta" data-testid="replay-unit-readout">
                          {statusParts.join(" · ")}
                        </div>
                      );
                    })()}
                  </>
                )}

                <div className="battle-two-col">
                  <div className="metric-card">
                    <div className="metric-label">Attacker Force</div>
                    <div className="metric-val" data-testid="replay-atk-metrics">
                      Alive: {currentFrame.attackerAlive}/{maxAttackerStart} (-{currentFrame.attackerLosses}) ·{" "}
                      {tab === "naval" ? "Hull" : "Morale"}{" "}
                      {Math.round(currentFrame.attackerMoraleBp / 100)}% · Arrows {currentFrame.attackerArrows}
                    </div>
                    <div className="bar-track">
                      <div
                        className="bar-fill atk"
                        style={{
                          width: `${Math.min(100, Math.round((currentFrame.attackerAlive / Math.max(1, maxAttackerStart)) * 100))}%`
                        }}
                      />
                    </div>
                  </div>
                  <div className="metric-card">
                    <div className="metric-label">Defender Force</div>
                    <div className="metric-val" data-testid="replay-def-metrics">
                      {defendersHiddenNow ? "Hidden until contact" : <>
                      Alive: {currentFrame.defenderAlive}/{maxDefenderStart} (-{currentFrame.defenderLosses}) ·{" "}
                      {tab === "naval" ? "Hull" : "Morale"}{" "}
                      {Math.round(currentFrame.defenderMoraleBp / 100)}% · Arrows {currentFrame.defenderArrows}
                      </>}
                    </div>
                    <div className="bar-track">
                      <div
                        className="bar-fill def"
                        style={{
                          width: defendersHiddenNow ? "0%" : `${Math.min(100, Math.round((currentFrame.defenderAlive / Math.max(1, maxDefenderStart)) * 100))}%`
                        }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="battle-two-col">
              {tab === "land" && landResult ? (
                <>
                  <div className="battle-side-card">
                    <div className="hud-section-label">Attacker Regiment Report</div>
                    {regimentReport(landResult.attackers)}
                  </div>
                  <div className="battle-side-card">
                    <div className="hud-section-label">Defender Regiment Report</div>
                    {regimentReport(landResult.defenders)}
                  </div>
                </>
              ) : navalResult ? (
                <>
                  <div className="battle-side-card">
                    <div className="hud-section-label">Attacker Fleet Report</div>
                    {navalResult.attackers.map((s) => (
                      <div key={s.id} className="regiment-order-row">
                        <span className="building-name">{s.id}</span>
                        <span className="building-meta">
                          Hull {s.remainingHullHp} · Crew {s.remainingCrew} · +{s.xpGained} XP
                          {s.sunk ? " · SUNK" : s.derelict ? " · DERELICT" : ""}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="battle-side-card">
                    <div className="hud-section-label">Defender Fleet Report</div>
                    {navalResult.defenders.map((s) => (
                      <div key={s.id} className="regiment-order-row">
                        <span className="building-name">{s.id}</span>
                        <span className="building-meta">
                          Hull {s.remainingHullHp} · Crew {s.remainingCrew} · +{s.xpGained} XP
                          {s.sunk ? " · SUNK" : s.derelict ? " · DERELICT" : ""}
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              ) : null}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
