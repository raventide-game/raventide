import {
  canAfford,
  getRecruitmentLock,
  HALF_TURNS_PER_TURN,
  isRecruitmentStarted,
  MAX_RECRUIT_QUEUE,
  RECRUITABLE_REGIMENT_KINDS,
  REGIMENT_RECRUIT_SPECS,
  REGIMENT_SPECS,
  type FactionState,
  type FactionTreasury,
  type RecruitableRegimentKind,
  type ResourceBundle,
  type Settlement
} from "@raventide/engine";
import { CostList } from "./CostList";
import { describeRecruitGear } from "./recruitGear";
import { buildRegimentTypeSummary } from "./summaries";
import { Tooltip } from "./Tooltip";
import { UnitStatsTip } from "./UnitStatsTip";

interface RecruitTabProps {
  readonly settlement: Settlement;
  readonly treasury: FactionTreasury;
  readonly faction?: FactionState | undefined;
  readonly onRecruit: (regimentType: RecruitableRegimentKind) => void;
  readonly onCancelRecruitment: (orderId: string) => void;
}

export function RecruitTab({
  settlement,
  treasury,
  faction,
  onRecruit,
  onCancelRecruitment
}: RecruitTabProps) {
  return (
    <div className="settlement-section" data-testid="recruitment-section">
      <div className="hud-section-label">Recruit Regiments</div>
      <div className="building-grid">
        {RECRUITABLE_REGIMENT_KINDS.map((kind) => {
          const spec = REGIMENT_RECRUIT_SPECS[kind];
          const buildingLabel = buildRegimentTypeSummary(kind).building;
          const lock = getRecruitmentLock(settlement, kind);
          const cost: ResourceBundle = { timber: 0, iron: spec.iron, stone: 0, silver: spec.silver };
          const disabledReasons: string[] = [];
          if (lock !== null) disabledReasons.push(`Requires ${lock}`);
          if (settlement.recruitments.length >= MAX_RECRUIT_QUEUE) disabledReasons.push("Recruit queue is full");
          if (settlement.karls < spec.karls) disabledReasons.push("Insufficient Karls");
          if (settlement.food < spec.food) disabledReasons.push("Insufficient food");
          if (!canAfford(treasury, cost)) disabledReasons.push("Insufficient resources");
          return (
            <div key={kind} className="building-card" data-testid={`recruit-card-${kind}`}>
              <Tooltip content={<UnitStatsTip kind={kind} />}>
                <button type="button" className="building-name unit-name-btn" data-testid={`unit-stats-${kind}`}>
                  {REGIMENT_SPECS[kind].label}
                </button>
              </Tooltip>
              <div className="building-meta">
                {buildingLabel} · {spec.halfTurns / HALF_TURNS_PER_TURN}t
              </div>
              <CostList
                cost={{ karls: spec.karls, food: spec.food, iron: spec.iron, silver: spec.silver }}
                have={{
                  karls: settlement.karls,
                  food: settlement.food,
                  iron: treasury.iron,
                  silver: treasury.silver
                }}
              />
              <div className="building-meta" data-testid={`recruit-gear-${kind}`}>
                {describeRecruitGear(settlement, faction, kind).text}
              </div>
              {lock !== null && (
                <div className="building-requirement" data-testid={`recruit-locked-${kind}`}>
                  Requires {lock}
                </div>
              )}
              <button
                type="button"
                className="hud-btn-secondary"
                data-testid={`recruit-${kind}`}
                disabled={disabledReasons.length > 0}
                title={disabledReasons.length > 0 ? disabledReasons.join(" · ") : undefined}
                onClick={() => onRecruit(kind)}
              >
                Recruit
              </button>
            </div>
          );
        })}
      </div>
      {settlement.recruitments.map((order) => (
        <div
          key={order.id}
          className="construction-banner"
          data-testid={`recruitment-banner-${order.regimentKind}`}
        >
          <div>
            <strong>Training:</strong> {REGIMENT_SPECS[order.regimentKind].label} ({order.halfTurnsLeft / HALF_TURNS_PER_TURN}{" "}
            turn(s) remaining)
          </div>
          <button
            type="button"
            className="cam-btn"
            data-testid={`cancel-recruit-${order.regimentKind}`}
            onClick={() => onCancelRecruitment(order.id)}
          >
            Cancel ({isRecruitmentStarted(order) ? "50% Refund" : "Full Refund"})
          </button>
        </div>
      ))}
    </div>
  );
}
