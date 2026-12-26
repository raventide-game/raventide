import { compareCodeUnits } from "../hash.js";
import type { FactionId, TurnEvent } from "../state/types.js";
import { seasonalShare } from "../state/calendar.js";

export const ACTIVE_TREATY_KINDS = [
  "NAP",
  "TRADE_PACT",
  "DEFENSIVE_PACT",
  "ALLIANCE"
] as const;
export type ActiveTreatyKind = (typeof ACTIVE_TREATY_KINDS)[number];

export const TREATY_KINDS = [
  "NAP",
  "TRADE_PACT",
  "DEFENSIVE_PACT",
  "ALLIANCE",
  "VASSALAGE",
  "WAR",
  "PEACE_TREATY"
] as const;
export type TreatyKind = (typeof TREATY_KINDS)[number];

export type ProposalTreatyKind = Exclude<TreatyKind, "WAR">;
export type BreakableTreatyKind = ActiveTreatyKind | "VASSALAGE";

export const PROPOSAL_TREATY_KINDS: readonly ProposalTreatyKind[] = [
  "NAP",
  "TRADE_PACT",
  "DEFENSIVE_PACT",
  "ALLIANCE",
  "VASSALAGE",
  "PEACE_TREATY"
];

export const BREAKABLE_TREATY_KINDS: readonly BreakableTreatyKind[] = [
  "NAP",
  "TRADE_PACT",
  "DEFENSIVE_PACT",
  "ALLIANCE",
  "VASSALAGE"
];

export const DIPLOMATIC_STATUSES = ["NEUTRAL", "WAR", "PEACE"] as const;
export type DiplomaticStatus = (typeof DIPLOMATIC_STATUSES)[number];

export const PEACE_TRUCE_TURNS = 45;
export const PROPOSAL_TTL_TURNS = 9;
export const TRADE_PACT_BONUS_PCT = 8;
export const MAX_TRADE_PACT_BONUS_PCT = 24;
export const ALLIANCE_TRADE_BONUS_PCT = 5;
export const MAX_ALLIANCE_TRADE_BONUS_PCT = 10;
export const VASSAL_TRIBUTE_PCT = 15;

export interface TreatySpec {
  readonly kind: TreatyKind;
  readonly label: string;
  readonly description: string;
}

export const TREATY_SPECS: Readonly<Record<TreatyKind, TreatySpec>> = {
  NAP: {
    kind: "NAP",
    label: "Non-Aggression Pact",
    description:
      "Forbids raids, sieges, and battles between both realms while active. Grants +1 trust per season."
  },
  TRADE_PACT: {
    kind: "TRADE_PACT",
    label: "Trade Pact",
    description:
      "Grants +8% silver trade output per active pact (up to +24%). Grants +2 trust per season."
  },
  DEFENSIVE_PACT: {
    kind: "DEFENSIVE_PACT",
    label: "Defensive Pact",
    description:
      "Automatically calls the partner to war if either realm is attacked. Grants +2 trust per season."
  },
  ALLIANCE: {
    kind: "ALLIANCE",
    label: "Alliance",
    description:
      "Binds both realms in mutual defense and non-aggression, granting +5% silver trade (up to +10%) and +3 trust per season."
  },
  VASSALAGE: {
    kind: "VASSALAGE",
    label: "Vassalage",
    description:
      "Binds the vassal to pay 15% silver tribute (min 5) each season while the overlord defends them from attack."
  },
  WAR: {
    kind: "WAR",
    label: "Declaration of War",
    description:
      "Terminates all active treaties between the realms, enables open warfare, and triggers defensive allies."
  },
  PEACE_TREATY: {
    kind: "PEACE_TREATY",
    label: "Peace Treaty",
    description:
      "Ends an active war and enforces a 15-turn truce forbidding hostile actions between both realms."
  }
};

export const DIPLOMACY_EVENT_KINDS = [
  "TREATY_PROPOSED",
  "TREATY_REJECTED",
  "TREATY_ACCEPTED",
  "PEACE_SIGNED",
  "WAR_DECLARED",
  "TREATY_TRIGGERED",
  "TREATY_BROKEN",
  "TRIBUTE_PAID"
] as const;
export type DiplomacyEventKind = (typeof DIPLOMACY_EVENT_KINDS)[number];

export interface DiplomacyEvent {
  readonly turn: number;
  readonly kind: DiplomacyEventKind;
  readonly message: string;
}

export type DiplomacyEventSink = { push(event: DiplomacyEvent): number } | TurnEvent[];

export interface DiplomacyFactionInfo {
  readonly id: FactionId;
  readonly name: string;
  readonly renown: number;
  readonly treasury: {
    readonly silver: number;
  };
}

export type FactionSilverLookup =
  | ReadonlyMap<FactionId, number>
  | Readonly<Record<FactionId, number>>;

export interface DiplomaticRelation {
  readonly pairKey: string;
  readonly factionA: FactionId;
  readonly factionB: FactionId;
  readonly status: DiplomaticStatus;
  readonly trust: number;
  readonly treaties: readonly ActiveTreatyKind[];
  readonly vassalId: FactionId | null;
  readonly overlordId: FactionId | null;
  readonly peaceUntilTurn: number;
  readonly warStartedTurn: number;
  readonly lastActionTurn: number;
}

export interface DiplomaticProposal {
  readonly id: string;
  readonly fromFactionId: FactionId;
  readonly toFactionId: FactionId;
  readonly treaty: ProposalTreatyKind;
  readonly createdTurn: number;
  readonly expiresTurn: number;
}

export interface HostileActionCheckResult {
  readonly blocked: boolean;
  readonly reason?: string;
}

export interface ProposeTreatyResult {
  readonly proposals: DiplomaticProposal[];
}

export interface RespondToTreatyProposalResult {
  readonly relations: DiplomaticRelation[];
  readonly proposals: DiplomaticProposal[];
  readonly peaceSignedPair?: readonly [FactionId, FactionId];
}

export interface DeclareWarResult {
  readonly relations: DiplomaticRelation[];
  readonly proposals: DiplomaticProposal[];
  readonly treacheryRenownPenalty: number;
  readonly alliesCalledToWar: readonly FactionId[];
}

export interface BreakTreatyResult {
  readonly relations: DiplomaticRelation[];
  readonly renownPenalty: number;
}

export interface TributeTransfer {
  readonly fromId: FactionId;
  readonly toId: FactionId;
  readonly amount: number;
}

export interface ResolveDiplomacyTurnResult {
  readonly relations: DiplomaticRelation[];
  readonly proposals: DiplomaticProposal[];
  readonly tributeTransfers: readonly TributeTransfer[];
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isSafeInt(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

function assertValidTurn(turn: number, label: string): void {
  if (!isSafeInt(turn) || turn < 0) {
    throw new RangeError(`${label} must be a non-negative safe integer, got ${turn}`);
  }
}

function emitDiplomacyEvent(
  events: DiplomacyEventSink,
  turn: number,
  kind: DiplomacyEventKind,
  message: string
): void {
  (events as { push(event: DiplomacyEvent): number }).push({ turn, kind, message });
}

function canonicalizeTreaties(treaties: Iterable<ActiveTreatyKind>): ActiveTreatyKind[] {
  const unique = new Set<ActiveTreatyKind>();
  for (const t of treaties) {
    unique.add(t);
  }
  return [...unique].sort(compareCodeUnits);
}

function isSamePair(
  a1: FactionId,
  b1: FactionId,
  a2: FactionId,
  b2: FactionId
): boolean {
  return (a1 === a2 && b1 === b2) || (a1 === b2 && b1 === a2);
}

function getFactionSilver(lookup: FactionSilverLookup, factionId: FactionId): number {
  const raw =
    lookup instanceof Map
      ? lookup.get(factionId)
      : (lookup as Readonly<Record<string, number>>)[factionId];
  return typeof raw === "number" && Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 0;
}

export function hasExistingOverlord(
  relations: readonly DiplomaticRelation[],
  factionId: FactionId
): boolean {
  for (const rel of relations) {
    if (rel.status !== "WAR" && rel.vassalId === factionId && rel.overlordId !== null) {
      return true;
    }
  }
  return false;
}

export function hasAnyVassals(
  relations: readonly DiplomaticRelation[],
  factionId: FactionId
): boolean {
  for (const rel of relations) {
    if (rel.status !== "WAR" && rel.overlordId === factionId && rel.vassalId !== null) {
      return true;
    }
  }
  return false;
}

function replaceRelation(
  relations: readonly DiplomaticRelation[],
  updated: DiplomaticRelation
): DiplomaticRelation[] {
  const next = relations.map((r) => (r.pairKey === updated.pairKey ? updated : r));
  next.sort((a, b) => compareCodeUnits(a.pairKey, b.pairKey));
  return next;
}

export function canonicalPair(
  a: FactionId,
  b: FactionId
): readonly [FactionId, FactionId] {
  if (!isNonEmptyString(a) || !isNonEmptyString(b)) {
    throw new Error("Faction IDs must be non-empty strings");
  }
  if (a === b) {
    throw new Error(`Cannot form diplomatic relation with self: ${a}`);
  }
  return a < b ? [a, b] : [b, a];
}

export function diplomacyPairKey(a: FactionId, b: FactionId): string {
  const [first, second] = canonicalPair(a, b);
  return `${first}::${second}`;
}

export function clampTrust(val: number): number {
  return Math.max(-100, Math.min(100, val));
}

export function createInitialDiplomaticRelations(
  factionIds: readonly FactionId[]
): DiplomaticRelation[] {
  const seen = new Set<string>();
  const sorted: FactionId[] = [];
  for (const id of factionIds) {
    if (!isNonEmptyString(id)) {
      throw new Error("Faction ID must be a non-empty string");
    }
    if (seen.has(id)) {
      throw new Error(`Duplicate faction ID in diplomatic initialization: ${id}`);
    }
    seen.add(id);
    sorted.push(id);
  }
  sorted.sort(compareCodeUnits);

  const relations: DiplomaticRelation[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const factionA = sorted[i]!;
    for (let j = i + 1; j < sorted.length; j++) {
      const factionB = sorted[j]!;
      relations.push({
        pairKey: `${factionA}::${factionB}`,
        factionA,
        factionB,
        status: "NEUTRAL",
        trust: 0,
        treaties: [],
        vassalId: null,
        overlordId: null,
        peaceUntilTurn: 0,
        warStartedTurn: 0,
        lastActionTurn: 0
      });
    }
  }
  relations.sort((a, b) => compareCodeUnits(a.pairKey, b.pairKey));
  return relations;
}

export function findRelation(
  relations: readonly DiplomaticRelation[],
  a: FactionId,
  b: FactionId
): DiplomaticRelation | undefined {
  if (a === b) return undefined;
  const first = a < b ? a : b;
  const second = a < b ? b : a;
  for (const rel of relations) {
    if (rel.factionA === first && rel.factionB === second) {
      return rel;
    }
  }
  return undefined;
}

export function areAtWar(
  relations: readonly DiplomaticRelation[],
  a: FactionId,
  b: FactionId
): boolean {
  const rel = findRelation(relations, a, b);
  return rel !== undefined && rel.status === "WAR";
}

export function isHostileActionBlockedByTreaty(
  relations: readonly DiplomaticRelation[],
  attackerId: FactionId,
  targetId: FactionId,
  currentTurn: number
): HostileActionCheckResult {
  if (attackerId === targetId) {
    return { blocked: false };
  }
  const rel = findRelation(relations, attackerId, targetId);
  if (!rel || rel.status === "WAR") {
    return { blocked: false };
  }
  if (rel.status === "PEACE" && currentTurn < rel.peaceUntilTurn) {
    return {
      blocked: true,
      reason: `Peace truce active until turn ${rel.peaceUntilTurn}`
    };
  }
  if (rel.treaties.includes("ALLIANCE")) {
    return {
      blocked: true,
      reason: "Active Alliance forbids hostile actions; declare war or break the treaty first"
    };
  }
  if (rel.treaties.includes("NAP")) {
    return {
      blocked: true,
      reason:
        "Active Non-Aggression Pact forbids hostile actions; declare war or break the treaty first"
    };
  }
  if (rel.vassalId !== null) {
    return {
      blocked: true,
      reason:
        "Active Vassalage forbids hostile actions between overlord and vassal; declare war or break vassalage first"
    };
  }
  return { blocked: false };
}

export interface DiplomacyProgressionHooks {
  readonly tradePactBonusPct: number;
  readonly vassalTributeBonusPct: number;
  readonly treatyTrustGainBonus: number;
  readonly treacheryPenaltyScalePct: number;
  readonly raisedTradeCaps: boolean;
}

export function computeFactionDiplomacyTradeBonusPct(
  relations: readonly DiplomaticRelation[],
  factionId: FactionId,
  activeFactionIds?: ReadonlySet<FactionId>,
  bonuses?: Pick<DiplomacyProgressionHooks, "tradePactBonusPct" | "raisedTradeCaps">
): number {
  let tradePactBonus = 0;
  let allianceBonus = 0;
  const maxTradeCap = bonuses?.raisedTradeCaps ? 40 : MAX_TRADE_PACT_BONUS_PCT;
  const maxAllianceCap = bonuses?.raisedTradeCaps ? 20 : MAX_ALLIANCE_TRADE_BONUS_PCT;
  const perPact = TRADE_PACT_BONUS_PCT + (bonuses?.tradePactBonusPct ?? 0);
  const perAlliance = ALLIANCE_TRADE_BONUS_PCT + (bonuses?.tradePactBonusPct ?? 0);

  for (const rel of relations) {
    if (rel.status === "WAR") continue;
    if (rel.factionA !== factionId && rel.factionB !== factionId) continue;
    const partnerId = rel.factionA === factionId ? rel.factionB : rel.factionA;
    if (activeFactionIds && !activeFactionIds.has(partnerId)) continue;

    if (tradePactBonus < maxTradeCap && rel.treaties.includes("TRADE_PACT")) {
      tradePactBonus = Math.min(maxTradeCap, tradePactBonus + perPact);
    }
    if (allianceBonus < maxAllianceCap && rel.treaties.includes("ALLIANCE")) {
      allianceBonus = Math.min(maxAllianceCap, allianceBonus + perAlliance);
    }
    if (tradePactBonus >= maxTradeCap && allianceBonus >= maxAllianceCap) {
      break;
    }
  }

  return tradePactBonus + allianceBonus;
}

export function proposeTreaty(
  relations: readonly DiplomaticRelation[],
  proposals: readonly DiplomaticProposal[],
  fromId: FactionId,
  toId: FactionId,
  treaty: ProposalTreatyKind,
  currentTurn: number,
  events: DiplomacyEventSink
): ProposeTreatyResult {
  assertValidTurn(currentTurn, "currentTurn");
  if (
    typeof treaty !== "string" ||
    !(PROPOSAL_TREATY_KINDS as readonly string[]).includes(treaty)
  ) {
    throw new Error(`Invalid proposal treaty kind: ${String(treaty)}`);
  }
  if (fromId === toId) {
    throw new Error(`Faction ${fromId} cannot propose a treaty to itself`);
  }

  const rel = findRelation(relations, fromId, toId);
  if (!rel) {
    throw new Error(`No diplomatic relation found between ${fromId} and ${toId}`);
  }

  const duplicate = proposals.some(
    (p) => p.fromFactionId === fromId && p.toFactionId === toId && p.treaty === treaty
  );
  if (duplicate) {
    throw new Error(
      `A pending ${TREATY_SPECS[treaty].label} proposal from ${fromId} to ${toId} already exists`
    );
  }

  if (treaty === "PEACE_TREATY") {
    if (rel.status !== "WAR") {
      throw new Error(
        `Peace Treaty can only be proposed while at war (${fromId} and ${toId} are ${rel.status})`
      );
    }
  } else {
    if (rel.status === "WAR") {
      throw new Error(
        `Cannot propose ${TREATY_SPECS[treaty].label} while at war with ${toId}`
      );
    }

    if (treaty === "VASSALAGE") {
      if (rel.vassalId !== null) {
        throw new Error(`Vassalage is already active between ${fromId} and ${toId}`);
      }
      if (hasExistingOverlord(relations, toId)) {
        throw new Error(`${toId} is already a vassal of another realm`);
      }
      if (hasExistingOverlord(relations, fromId)) {
        throw new Error(`${fromId} is already a vassal and cannot take vassals`);
      }
      if (hasAnyVassals(relations, toId)) {
        throw new Error(`${toId} is already an overlord and cannot become a vassal`);
      }
    } else {
      if (rel.treaties.includes(treaty)) {
        throw new Error(
          `${TREATY_SPECS[treaty].label} is already active between ${fromId} and ${toId}`
        );
      }
      if (
        (treaty === "NAP" || treaty === "DEFENSIVE_PACT") &&
        rel.treaties.includes("ALLIANCE")
      ) {
        throw new Error(
          `Active Alliance between ${fromId} and ${toId} already supersedes ${TREATY_SPECS[treaty].label}`
        );
      }
    }
  }

  const proposal: DiplomaticProposal = {
    id: `prop-${currentTurn}-${fromId}-${toId}-${treaty}`,
    fromFactionId: fromId,
    toFactionId: toId,
    treaty,
    createdTurn: currentTurn,
    expiresTurn: currentTurn + PROPOSAL_TTL_TURNS
  };

  const nextProposals = [...proposals, proposal].sort((a, b) =>
    compareCodeUnits(a.id, b.id)
  );

  emitDiplomacyEvent(
    events,
    currentTurn,
    "TREATY_PROPOSED",
    `${fromId} proposed ${TREATY_SPECS[treaty].label} to ${toId}`
  );

  return { proposals: nextProposals };
}

export function respondToTreatyProposal(
  relations: readonly DiplomaticRelation[],
  proposals: readonly DiplomaticProposal[],
  responderId: FactionId,
  proposalId: string,
  accept: boolean,
  currentTurn: number,
  events: DiplomacyEventSink
): RespondToTreatyProposalResult {
  assertValidTurn(currentTurn, "currentTurn");

  const proposal = proposals.find((p) => p.id === proposalId);
  if (!proposal) {
    throw new Error(`Diplomatic proposal '${proposalId}' not found`);
  }
  if (proposal.toFactionId !== responderId) {
    throw new Error(
      `Faction ${responderId} cannot respond to proposal '${proposalId}' addressed to ${proposal.toFactionId}`
    );
  }
  if (currentTurn > proposal.expiresTurn) {
    throw new Error(`Diplomatic proposal '${proposalId}' has expired`);
  }

  const rel = findRelation(relations, proposal.fromFactionId, proposal.toFactionId);
  if (!rel) {
    throw new Error(
      `No diplomatic relation found between ${proposal.fromFactionId} and ${proposal.toFactionId}`
    );
  }

  if (!accept) {
    const nextProposals = proposals
      .filter((p) => p.id !== proposalId)
      .sort((a, b) => compareCodeUnits(a.id, b.id));
    const nextRel: DiplomaticRelation = {
      ...rel,
      trust: clampTrust(rel.trust - 3),
      lastActionTurn: currentTurn
    };
    const nextRelations = replaceRelation(relations, nextRel);

    emitDiplomacyEvent(
      events,
      currentTurn,
      "TREATY_REJECTED",
      `${responderId} rejected ${TREATY_SPECS[proposal.treaty].label} from ${proposal.fromFactionId}`
    );

    return {
      relations: nextRelations,
      proposals: nextProposals
    };
  }

  const fromId = proposal.fromFactionId;
  const toId = proposal.toFactionId;

  if (proposal.treaty === "PEACE_TREATY") {
    if (rel.status !== "WAR") {
      throw new Error(
        `Cannot accept Peace Treaty: ${fromId} and ${toId} are not at war`
      );
    }

    const nextRel: DiplomaticRelation = {
      ...rel,
      status: "PEACE",
      trust: clampTrust(rel.trust + 10),
      peaceUntilTurn: currentTurn + PEACE_TRUCE_TURNS,
      warStartedTurn: 0,
      lastActionTurn: currentTurn
    };
    const nextRelations = replaceRelation(relations, nextRel);
    const nextProposals = proposals
      .filter(
        (p) =>
          p.id !== proposalId &&
          !(isSamePair(p.fromFactionId, p.toFactionId, fromId, toId) && p.treaty === "PEACE_TREATY")
      )
      .sort((a, b) => compareCodeUnits(a.id, b.id));

    emitDiplomacyEvent(
      events,
      currentTurn,
      "PEACE_SIGNED",
      `${fromId} and ${toId} signed a Peace Treaty (truce until turn ${nextRel.peaceUntilTurn})`
    );

    return {
      relations: nextRelations,
      proposals: nextProposals,
      peaceSignedPair: canonicalPair(fromId, toId)
    };
  }

  if (rel.status === "WAR") {
    throw new Error(
      `Cannot accept ${TREATY_SPECS[proposal.treaty].label} while ${fromId} and ${toId} are at war`
    );
  }

  if (proposal.treaty === "VASSALAGE") {
    if (rel.vassalId !== null) {
      throw new Error(`Vassalage is already active between ${fromId} and ${toId}`);
    }
    if (hasExistingOverlord(relations, responderId)) {
      throw new Error(`${responderId} is already a vassal of another realm`);
    }
    if (hasExistingOverlord(relations, fromId)) {
      throw new Error(`${fromId} is already a vassal and cannot take vassals`);
    }
    if (hasAnyVassals(relations, responderId)) {
      throw new Error(`${responderId} is already an overlord and cannot become a vassal`);
    }

    const nextRel: DiplomaticRelation = {
      ...rel,
      trust: clampTrust(rel.trust + 5),
      vassalId: responderId,
      overlordId: fromId,
      lastActionTurn: currentTurn
    };
    const nextRelations = replaceRelation(relations, nextRel);
    const nextProposals = proposals
      .filter(
        (p) =>
          p.id !== proposalId &&
          !(
            p.treaty === "VASSALAGE" &&
            (p.fromFactionId === responderId ||
              p.toFactionId === responderId ||
              p.toFactionId === fromId ||
              isSamePair(p.fromFactionId, p.toFactionId, fromId, toId))
          )
      )
      .sort((a, b) => compareCodeUnits(a.id, b.id));

    emitDiplomacyEvent(
      events,
      currentTurn,
      "TREATY_ACCEPTED",
      `${responderId} swore Vassalage to ${fromId}`
    );

    return {
      relations: nextRelations,
      proposals: nextProposals
    };
  }

  const activeTreaty: ActiveTreatyKind = proposal.treaty;
  if (rel.treaties.includes(activeTreaty)) {
    throw new Error(
      `${TREATY_SPECS[activeTreaty].label} is already active between ${fromId} and ${toId}`
    );
  }
  if (
    (activeTreaty === "NAP" || activeTreaty === "DEFENSIVE_PACT") &&
    rel.treaties.includes("ALLIANCE")
  ) {
    throw new Error(
      `Active Alliance between ${fromId} and ${toId} already supersedes ${TREATY_SPECS[activeTreaty].label}`
    );
  }

  const baseTreaties =
    activeTreaty === "ALLIANCE"
      ? rel.treaties.filter((t) => t !== "NAP" && t !== "DEFENSIVE_PACT")
      : rel.treaties;
  const nextTreaties = canonicalizeTreaties([...baseTreaties, activeTreaty]);
  const trustGain = activeTreaty === "ALLIANCE" ? 15 : 8;

  const nextRel: DiplomaticRelation = {
    ...rel,
    trust: clampTrust(rel.trust + trustGain),
    treaties: nextTreaties,
    lastActionTurn: currentTurn
  };
  const nextRelations = replaceRelation(relations, nextRel);

  const nextProposals = proposals
    .filter((p) => {
      if (p.id === proposalId) return false;
      if (!isSamePair(p.fromFactionId, p.toFactionId, fromId, toId)) return true;
      if (p.treaty === activeTreaty) return false;
      if (
        activeTreaty === "ALLIANCE" &&
        (p.treaty === "NAP" || p.treaty === "DEFENSIVE_PACT")
      ) {
        return false;
      }
      return true;
    })
    .sort((a, b) => compareCodeUnits(a.id, b.id));

  emitDiplomacyEvent(
    events,
    currentTurn,
    "TREATY_ACCEPTED",
    `${responderId} accepted ${TREATY_SPECS[activeTreaty].label} with ${fromId}`
  );

  return {
    relations: nextRelations,
    proposals: nextProposals
  };
}

export function declareWar(
  relations: readonly DiplomaticRelation[],
  proposals: readonly DiplomaticProposal[],
  aggressorId: FactionId,
  targetId: FactionId,
  currentTurn: number,
  events: DiplomacyEventSink,
  treacheryPenaltyScalePct = 100
): DeclareWarResult {
  assertValidTurn(currentTurn, "currentTurn");
  if (aggressorId === targetId) {
    throw new Error(`Faction ${aggressorId} cannot declare war on itself`);
  }

  const rel = findRelation(relations, aggressorId, targetId);
  if (!rel) {
    throw new Error(`No diplomatic relation found between ${aggressorId} and ${targetId}`);
  }
  if (rel.status === "WAR") {
    throw new Error(`${aggressorId} and ${targetId} are already at war`);
  }

  if (rel.status === "PEACE" && currentTurn < rel.peaceUntilTurn) {
    throw new Error(`Peace truce active until turn ${rel.peaceUntilTurn}`);
  }

  const breakingAlliance = rel.treaties.includes("ALLIANCE");
  const breakingPact = rel.treaties.includes("NAP") || rel.vassalId !== null;

  let treacheryRenownPenalty = 0;
  let trustDelta = -20;
  if (breakingAlliance) {
    treacheryRenownPenalty = 15;
    trustDelta = -35;
  } else if (breakingPact) {
    treacheryRenownPenalty = 10;
    trustDelta = -30;
  }
  if (treacheryRenownPenalty > 0 && treacheryPenaltyScalePct !== 100) {
    treacheryRenownPenalty = Math.max(
      1,
      Math.floor((treacheryRenownPenalty * treacheryPenaltyScalePct) / 100)
    );
  }

  const relationMap = new Map<string, DiplomaticRelation>();
  for (const r of relations) {
    relationMap.set(r.pairKey, r);
  }

  const warRel: DiplomaticRelation = {
    ...rel,
    status: "WAR",
    trust: clampTrust(rel.trust + trustDelta),
    treaties: [],
    vassalId: null,
    overlordId: null,
    peaceUntilTurn: 0,
    warStartedTurn: currentTurn,
    lastActionTurn: currentTurn
  };
  relationMap.set(warRel.pairKey, warRel);

  const warPairs = new Set<string>([warRel.pairKey]);

  const treacheryNote =
    treacheryRenownPenalty > 0 ? ` (treachery: -${treacheryRenownPenalty} renown)` : "";
  emitDiplomacyEvent(
    events,
    currentTurn,
    "WAR_DECLARED",
    `${aggressorId} declared war on ${targetId}${treacheryNote}`
  );

  const defenderCandidates: FactionId[] = [];
  for (const r of relations) {
    if (r.status === "WAR") continue;
    if (r.factionA !== targetId && r.factionB !== targetId) continue;
    const otherId = r.factionA === targetId ? r.factionB : r.factionA;
    if (otherId === aggressorId) continue;

    const boundToDefend =
      r.treaties.includes("DEFENSIVE_PACT") ||
      r.treaties.includes("ALLIANCE") ||
      (r.vassalId === targetId && r.overlordId === otherId);

    if (boundToDefend) {
      defenderCandidates.push(otherId);
    }
  }
  defenderCandidates.sort(compareCodeUnits);

  const alliesCalledToWar: FactionId[] = [];
  for (const allyId of defenderCandidates) {
    const allyAggKey = diplomacyPairKey(allyId, aggressorId);
    const allyAggRel = relationMap.get(allyAggKey);
    if (!allyAggRel) continue;
    if (allyAggRel.status === "WAR") continue;
    if (allyAggRel.status === "PEACE" && currentTurn < allyAggRel.peaceUntilTurn) continue;
    if (allyAggRel.treaties.includes("ALLIANCE")) continue;
    if (allyAggRel.vassalId === allyId && allyAggRel.overlordId === aggressorId) continue;

    const triggeredRel: DiplomaticRelation = {
      ...allyAggRel,
      status: "WAR",
      trust: clampTrust(allyAggRel.trust - 20),
      treaties: [],
      vassalId: null,
      overlordId: null,
      peaceUntilTurn: 0,
      warStartedTurn: currentTurn,
      lastActionTurn: currentTurn
    };
    relationMap.set(allyAggKey, triggeredRel);
    warPairs.add(allyAggKey);
    alliesCalledToWar.push(allyId);

    emitDiplomacyEvent(
      events,
      currentTurn,
      "TREATY_TRIGGERED",
      `${allyId} answered the call to arms for ${targetId} and entered war against ${aggressorId}`
    );
  }

  const nextRelations = [...relationMap.values()].sort((a, b) =>
    compareCodeUnits(a.pairKey, b.pairKey)
  );
  const nextProposals = proposals
    .filter((p) => !warPairs.has(diplomacyPairKey(p.fromFactionId, p.toFactionId)))
    .sort((a, b) => compareCodeUnits(a.id, b.id));

  return {
    relations: nextRelations,
    proposals: nextProposals,
    treacheryRenownPenalty,
    alliesCalledToWar
  };
}

export function breakTreaty(
  relations: readonly DiplomaticRelation[],
  actorId: FactionId,
  targetId: FactionId,
  treaty: BreakableTreatyKind,
  currentTurn: number,
  events: DiplomacyEventSink,
  treacheryPenaltyScalePct = 100
): BreakTreatyResult {
  assertValidTurn(currentTurn, "currentTurn");
  if (actorId === targetId) {
    throw new Error(`Faction ${actorId} cannot break a treaty with itself`);
  }
  if (
    typeof treaty !== "string" ||
    !(BREAKABLE_TREATY_KINDS as readonly string[]).includes(treaty)
  ) {
    throw new Error(`Invalid breakable treaty kind: ${String(treaty)}`);
  }

  const rel = findRelation(relations, actorId, targetId);
  if (!rel) {
    throw new Error(`No diplomatic relation found between ${actorId} and ${targetId}`);
  }

  let trustDelta: number;
  let renownPenalty: number;
  let nextRel: DiplomaticRelation;

  if (treaty === "VASSALAGE") {
    if (rel.vassalId === null || rel.overlordId === null) {
      throw new Error(`No active Vassalage exists between ${actorId} and ${targetId}`);
    }
    trustDelta = -15;
    renownPenalty = 5;
    nextRel = {
      ...rel,
      vassalId: null,
      overlordId: null,
      trust: clampTrust(rel.trust + trustDelta),
      lastActionTurn: currentTurn
    };
  } else {
    if (!rel.treaties.includes(treaty)) {
      throw new Error(
        `No active ${TREATY_SPECS[treaty].label} exists between ${actorId} and ${targetId}`
      );
    }
    if (treaty === "ALLIANCE") {
      trustDelta = -20;
      renownPenalty = 10;
    } else if (treaty === "NAP") {
      trustDelta = -15;
      renownPenalty = 5;
    } else {
      trustDelta = -8;
      renownPenalty = 0;
    }
    nextRel = {
      ...rel,
      treaties: rel.treaties.filter((t) => t !== treaty),
      trust: clampTrust(rel.trust + trustDelta),
      lastActionTurn: currentTurn
    };
  }

  if (renownPenalty > 0 && treacheryPenaltyScalePct !== 100) {
    renownPenalty = Math.max(1, Math.floor((renownPenalty * treacheryPenaltyScalePct) / 100));
  }

  const nextRelations = replaceRelation(relations, nextRel);
  const penaltyNote = renownPenalty > 0 ? ` (-${renownPenalty} renown)` : "";

  emitDiplomacyEvent(
    events,
    currentTurn,
    "TREATY_BROKEN",
    `${actorId} broke ${TREATY_SPECS[treaty].label} with ${targetId}${penaltyNote}`
  );

  return {
    relations: nextRelations,
    renownPenalty
  };
}

export function adjustDiplomaticTrust(
  relations: readonly DiplomaticRelation[],
  a: FactionId,
  b: FactionId,
  delta: number,
  currentTurn: number
): DiplomaticRelation[] {
  assertValidTurn(currentTurn, "currentTurn");
  if (!isSafeInt(delta)) {
    throw new RangeError(`trust delta must be a safe integer, got ${delta}`);
  }
  const rel = findRelation(relations, a, b);
  if (!rel) {
    throw new Error(`No diplomatic relation found between ${a} and ${b}`);
  }
  if (delta === 0) {
    return [...relations].sort((r1, r2) => compareCodeUnits(r1.pairKey, r2.pairKey));
  }
  const nextRel: DiplomaticRelation = {
    ...rel,
    trust: clampTrust(rel.trust + delta)
  };
  return replaceRelation(relations, nextRel);
}

export function resolveDiplomacyTurn(
  nextTurn: number,
  relations: readonly DiplomaticRelation[],
  proposals: readonly DiplomaticProposal[],
  factionSilverMap: FactionSilverLookup,
  events: DiplomacyEventSink,
  monthInSeason: number,
  bonusesByFaction?: ReadonlyMap<FactionId, DiplomacyProgressionHooks>
): ResolveDiplomacyTurnResult {
  assertValidTurn(nextTurn, "nextTurn");

  const nextProposals = proposals
    .filter((p) => p.expiresTurn >= nextTurn)
    .sort((a, b) => compareCodeUnits(a.id, b.id));

  const sortedRelations = [...relations].sort((a, b) =>
    compareCodeUnits(a.pairKey, b.pairKey)
  );
  const nextRelations: DiplomaticRelation[] = [];
  const tributeTransfers: TributeTransfer[] = [];

  for (const rel of sortedRelations) {
    const status = rel.status === "PEACE" && nextTurn >= rel.peaceUntilTurn ? "NEUTRAL" : rel.status;

    let trustDelta = 0;
    if (status === "WAR") {
      trustDelta = -1;
    } else if (rel.treaties.length > 0) {
      for (const treaty of rel.treaties) {
        if (treaty === "NAP") trustDelta += 1;
        else if (treaty === "TRADE_PACT") trustDelta += 2;
        else if (treaty === "DEFENSIVE_PACT") trustDelta += 2;
        else if (treaty === "ALLIANCE") trustDelta += 3;
      }
      const bonusA = bonusesByFaction?.get(rel.factionA)?.treatyTrustGainBonus ?? 0;
      const bonusB = bonusesByFaction?.get(rel.factionB)?.treatyTrustGainBonus ?? 0;
      trustDelta += Math.max(bonusA, bonusB);
    } else if (status === "NEUTRAL") {
      if (rel.trust > 0) trustDelta = -1;
      else if (rel.trust < 0) trustDelta = 1;
    }

    const nextTrust = clampTrust(rel.trust + seasonalShare(trustDelta, monthInSeason));

    if (rel.vassalId !== null && rel.overlordId !== null && status !== "WAR") {
      const vassalSilver = getFactionSilver(factionSilverMap, rel.vassalId);
      if (vassalSilver > 0) {
        const overlordBonusPct =
          bonusesByFaction?.get(rel.overlordId)?.vassalTributeBonusPct ?? 0;
        const effectiveTributePct = VASSAL_TRIBUTE_PCT + overlordBonusPct;
        const amount = seasonalShare(
          Math.min(
            vassalSilver,
            Math.max(5, Math.floor((vassalSilver * effectiveTributePct) / 100))
          ),
          monthInSeason
        );
        if (amount > 0) {
          tributeTransfers.push({
            fromId: rel.vassalId,
            toId: rel.overlordId,
            amount
          });
          emitDiplomacyEvent(
            events,
            nextTurn,
            "TRIBUTE_PAID",
            `${rel.vassalId} paid ${amount} silver in vassal tribute to ${rel.overlordId}`
          );
        }
      }
    }

    nextRelations.push({
      ...rel,
      status,
      trust: nextTrust
    });
  }

  return {
    relations: nextRelations,
    proposals: nextProposals,
    tributeTransfers
  };
}

const RELATION_KEYS = new Set([
  "pairKey",
  "factionA",
  "factionB",
  "status",
  "trust",
  "treaties",
  "vassalId",
  "overlordId",
  "peaceUntilTurn",
  "warStartedTurn",
  "lastActionTurn"
]);

const PROPOSAL_KEYS = new Set([
  "id",
  "fromFactionId",
  "toFactionId",
  "treaty",
  "createdTurn",
  "expiresTurn"
]);

export function isValidDiplomaticRelation(
  value: unknown,
  factionIds: ReadonlySet<string>,
  currentTurn: number
): value is DiplomaticRelation {
  if (!isSafeInt(currentTurn) || currentTurn < 0) return false;
  if (!isPlainObject(value)) return false;
  for (const key of Object.keys(value)) {
    if (!RELATION_KEYS.has(key)) return false;
  }

  const {
    pairKey,
    factionA,
    factionB,
    status,
    trust,
    treaties,
    vassalId,
    overlordId,
    peaceUntilTurn,
    warStartedTurn,
    lastActionTurn
  } = value;

  if (!isNonEmptyString(pairKey) || !isNonEmptyString(factionA) || !isNonEmptyString(factionB)) {
    return false;
  }
  if (!factionIds.has(factionA) || !factionIds.has(factionB)) {
    return false;
  }
  if (!(factionA < factionB)) {
    return false;
  }
  if (pairKey !== `${factionA}::${factionB}`) {
    return false;
  }
  if (
    typeof status !== "string" ||
    !(DIPLOMATIC_STATUSES as readonly string[]).includes(status)
  ) {
    return false;
  }
  if (!isSafeInt(trust) || trust < -100 || trust > 100) {
    return false;
  }
  if (!Array.isArray(treaties)) {
    return false;
  }
  const seenTreaties = new Set<string>();
  let prevTreaty: string | null = null;
  for (const t of treaties) {
    if (
      typeof t !== "string" ||
      !(ACTIVE_TREATY_KINDS as readonly string[]).includes(t) ||
      seenTreaties.has(t)
    ) {
      return false;
    }
    if (prevTreaty !== null && !(prevTreaty < t)) {
      return false;
    }
    prevTreaty = t;
    seenTreaties.add(t);
  }
  if (
    seenTreaties.has("ALLIANCE") &&
    (seenTreaties.has("NAP") || seenTreaties.has("DEFENSIVE_PACT"))
  ) {
    return false;
  }

  if (vassalId !== null && typeof vassalId !== "string") return false;
  if (overlordId !== null && typeof overlordId !== "string") return false;
  if ((vassalId === null) !== (overlordId === null)) return false;
  if (vassalId !== null && overlordId !== null) {
    const validPair =
      (vassalId === factionA && overlordId === factionB) ||
      (vassalId === factionB && overlordId === factionA);
    if (!validPair) return false;
  }

  if (!isSafeInt(peaceUntilTurn) || peaceUntilTurn < 0) return false;
  if (!isSafeInt(warStartedTurn) || warStartedTurn < 0) return false;
  if (!isSafeInt(lastActionTurn) || lastActionTurn < 0 || lastActionTurn > currentTurn) {
    return false;
  }

  if (status === "WAR") {
    if (treaties.length !== 0 || vassalId !== null || overlordId !== null) return false;
    if (peaceUntilTurn !== 0) return false;
    if (warStartedTurn < 1 || warStartedTurn > currentTurn) return false;
    if (lastActionTurn < warStartedTurn) return false;
  } else if (status === "PEACE") {
    if (warStartedTurn !== 0) return false;
    if (peaceUntilTurn <= currentTurn || peaceUntilTurn > currentTurn + PEACE_TRUCE_TURNS) {
      return false;
    }
  } else {
    if (warStartedTurn !== 0 || peaceUntilTurn > currentTurn) return false;
  }

  return true;
}

export function isValidDiplomaticProposal(
  value: unknown,
  factionIds: ReadonlySet<string>,
  currentTurn: number
): value is DiplomaticProposal {
  if (!isSafeInt(currentTurn) || currentTurn < 0) return false;
  if (!isPlainObject(value)) return false;
  for (const key of Object.keys(value)) {
    if (!PROPOSAL_KEYS.has(key)) return false;
  }

  const { id, fromFactionId, toFactionId, treaty, createdTurn, expiresTurn } = value;

  if (
    !isNonEmptyString(id) ||
    !isNonEmptyString(fromFactionId) ||
    !isNonEmptyString(toFactionId)
  ) {
    return false;
  }
  if (!factionIds.has(fromFactionId) || !factionIds.has(toFactionId)) {
    return false;
  }
  if (fromFactionId === toFactionId) {
    return false;
  }
  if (
    typeof treaty !== "string" ||
    !(PROPOSAL_TREATY_KINDS as readonly string[]).includes(treaty)
  ) {
    return false;
  }
  if (!isSafeInt(createdTurn) || createdTurn < 1 || createdTurn > currentTurn) {
    return false;
  }
  if (
    !isSafeInt(expiresTurn) ||
    expiresTurn < currentTurn ||
    expiresTurn < createdTurn ||
    expiresTurn > createdTurn + PROPOSAL_TTL_TURNS
  ) {
    return false;
  }

  return true;
}
