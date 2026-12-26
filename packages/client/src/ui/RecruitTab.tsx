import { useState } from "react";
import {
  canAfford,
  getRecruitmentLock,
  HALF_TURNS_PER_TURN,
  MAX_RECRUIT_BATCH,
  MAX_RECRUIT_QUEUE,
  RECRUITABLE_REGIMENT_KINDS,
  REGIMENT_RECRUIT_SPECS,
  REGIMENT_SPECS,
  type FactionState,
  type FactionTreasury,
  type RecruitableRegimentKind,
  type RecruitmentOrder,
  type Settlement
} from "@raventide/engine";
import { CostList } from "./CostList";
import { describeRecruitGear } from "./recruitGear";
import { buildRegimentTypeSummary } from "./summaries";
import { Tooltip } from "./Tooltip";
import { UnitStatsTip } from "./UnitStatsTip";

const QUANTITIES = Array.from({ length: MAX_RECRUIT_BATCH }, (_, i) => i + 1);
const QUICK_SCOUT_COUNTS = [1, 3] as const;

interface RecruitTabProps {
  readonly settlement: Settlement;
  readonly treasury: FactionTreasury;
  readonly faction?: FactionState | undefined;
  readonly currentTurn: number;
  readonly onRecruit: (regimentType: RecruitableRegimentKind, count: number) => void;
  readonly onCancelRecruitment: (orderId: string) => void;
}

function recruitBlockers(
  settlement: Settlement,
  treasury: FactionTreasury,
  kind: RecruitableRegimentKind,
  count: number
): string[] {
  const spec = REGIMENT_RECRUIT_SPECS[kind];
  const lock = getRecruitmentLock(settlement, kind);
  const reasons: string[] = [];
  if (lock !== null) reasons.push(`Requires ${lock}`);
  if (settlement.recruitments.length + count > MAX_RECRUIT_QUEUE) reasons.push("Recruit queue is full");
  if (settlement.karls < spec.karls * count) reasons.push("Insufficient Karls");
  if (settlement.food < spec.food * count) reasons.push("Insufficient food");
  if (!canAfford(treasury, { timber: 0, iron: spec.iron * count, stone: 0, silver: spec.silver * count })) {
    reasons.push("Insufficient resources");
  }
  return reasons;
}

function recruitCost(settlement: Settlement, treasury: FactionTreasury, kind: RecruitableRegimentKind, count: number) {
  const spec = REGIMENT_RECRUIT_SPECS[kind];
  return {
    cost: {
      karls: spec.karls * count,
      food: spec.food * count,
      iron: spec.iron * count,
      silver: spec.silver * count
    },
    have: {
      karls: settlement.karls,
      food: settlement.food,
      iron: treasury.iron,
      silver: treasury.silver
    }
  };
}

function RecruitQueue({
  orders,
  currentTurn,
  onCancel
}: {
  readonly orders: readonly RecruitmentOrder[];
  readonly currentTurn: number;
  readonly onCancel: (orderId: string) => void;
}) {
  const laneHalfTurns = new Map<RecruitmentOrder["buildingKind"], number>();
  return (
    <ol className="recruit-queue" data-testid="recruit-queue" aria-label="Recruit queue">
      {orders.map((order) => {
        const label = REGIMENT_SPECS[order.regimentKind].label;
        const total = REGIMENT_RECRUIT_SPECS[order.regimentKind].halfTurns;
        const training = !laneHalfTurns.has(order.buildingKind);
        const ahead = (laneHalfTurns.get(order.buildingKind) ?? 0) + order.halfTurnsLeft;
        laneHalfTurns.set(order.buildingKind, ahead);
        const turns = ahead / HALF_TURNS_PER_TURN;
        return (
          <li
            key={order.id}
            className="construction-banner"
            data-testid={`recruitment-banner-${order.regimentKind}`}
          >
            <div>
              <strong>{training ? "Training" : "Queued"}:</strong> {label} ({`${turns} ${turns === 1 ? "turn" : "turns"} left`})
              <progress max={total} value={total - order.halfTurnsLeft} aria-label={`${label} training progress`} />
            </div>
            <button
              type="button"
              className="cam-btn"
              data-testid={`cancel-recruit-${order.regimentKind}`}
              onClick={() => onCancel(order.id)}
            >
              Cancel ({order.startedTurn === currentTurn ? "Full Refund" : "50% Refund"})
            </button>
          </li>
        );
      })}
    </ol>
  );
}

export function RecruitTab({
  settlement,
  treasury,
  faction,
  currentTurn,
  onRecruit,
  onCancelRecruitment
}: RecruitTabProps) {
  const [counts, setCounts] = useState<Partial<Record<RecruitableRegimentKind, number>>>({});
  return (
    <div className="settlement-section" data-testid="recruitment-section">
      <div className="hud-section-label">Recruit Regiments</div>
      <div className="recruit-actions">
        {QUICK_SCOUT_COUNTS.map((count) => {
          const reasons = recruitBlockers(settlement, treasury, "SCOUTS", count);
          return (
            <button
              key={count}
              type="button"
              className="hud-btn-secondary"
              data-testid={`hire-scouts-${count}`}
              disabled={reasons.length > 0}
              title={reasons.length > 0 ? reasons.join(" · ") : undefined}
              onClick={() => onRecruit("SCOUTS", count)}
            >
              Hire scouts ×{count} <CostList {...recruitCost(settlement, treasury, "SCOUTS", count)} />
            </button>
          );
        })}
      </div>
      {settlement.recruitments.length > 0 && (
        <RecruitQueue orders={settlement.recruitments} currentTurn={currentTurn} onCancel={onCancelRecruitment} />
      )}
      <div className="building-grid">
        {RECRUITABLE_REGIMENT_KINDS.map((kind) => {
          const spec = REGIMENT_RECRUIT_SPECS[kind];
          const label = REGIMENT_SPECS[kind].label;
          const buildingLabel = buildRegimentTypeSummary(kind).building;
          const lock = getRecruitmentLock(settlement, kind);
          const count = counts[kind] ?? 1;
          const disabledReasons = recruitBlockers(settlement, treasury, kind, count);
          return (
            <div key={kind} className="building-card" data-testid={`recruit-card-${kind}`}>
              <Tooltip content={<UnitStatsTip kind={kind} />}>
                <button type="button" className="building-name unit-name-btn" data-testid={`unit-stats-${kind}`}>
                  {label}
                </button>
              </Tooltip>
              <div className="building-meta">
                {buildingLabel} · {spec.halfTurns / HALF_TURNS_PER_TURN}t
              </div>
              <CostList {...recruitCost(settlement, treasury, kind, count)} />
              <div className="building-meta" data-testid={`recruit-gear-${kind}`}>
                {describeRecruitGear(settlement, faction, kind).text}
              </div>
              {lock !== null && (
                <div className="building-requirement" data-testid={`recruit-locked-${kind}`}>
                  Requires {lock}
                </div>
              )}
              <div className="recruit-actions">
                <select
                  data-testid={`recruit-qty-${kind}`}
                  aria-label={`Quantity of ${label}`}
                  value={count}
                  onChange={(event) => setCounts({ ...counts, [kind]: Number(event.target.value) })}
                >
                  {QUANTITIES.map((n) => (
                    <option key={n} value={n}>
                      ×{n}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="hud-btn-secondary"
                  data-testid={`recruit-${kind}`}
                  disabled={disabledReasons.length > 0}
                  title={disabledReasons.length > 0 ? disabledReasons.join(" · ") : undefined}
                  onClick={() => onRecruit(kind, count)}
                >
                  Recruit
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
