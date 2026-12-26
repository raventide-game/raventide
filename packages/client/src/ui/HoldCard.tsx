import type { Settlement } from "@raventide/engine";
import { Icon } from "./icons";
import { SETTLEMENT_KIND_LABEL } from "./SettlementDrawer";
import { garrisonStrength } from "./summaries";

interface HoldCardProps {
  readonly settlement: Settlement;
  readonly disabled: boolean;
  readonly onOpen: () => void;
}

export function HoldCard({ settlement: s, disabled, onOpen }: HoldCardProps) {
  const buildTurns = s.constructions.length > 0 ? Math.min(...s.constructions.map((c) => c.turnsRemaining)) : null;
  return (
    <button
      type="button"
      className="hud-warband-btn hold-card"
      data-testid={s.isCapital ? "open-settlement-btn" : `open-settlement-${s.id}`}
      disabled={disabled}
      onClick={onOpen}
    >
      <span className="hud-wb-name">
        Manage {s.name} (Hall tier {s.hallTier}){s.kind !== undefined && ` · ${SETTLEMENT_KIND_LABEL[s.kind]}`}
      </span>
      <span className="hold-card-stats">
        <span className="hold-card-stat" title="Food">
          <Icon name="food" />
          <span className="visually-hidden">Food </span>
          {s.food}
        </span>
        <span className="hold-card-stat" title="Garrison">
          <Icon name="army" />
          <span className="visually-hidden">Garrison </span>
          {garrisonStrength(s)}
        </span>
        <span className="hold-card-stat" title="Build queue">
          <Icon name="build" />
          <span className="visually-hidden">Build queue </span>
          {buildTurns === null ? "Idle" : `${buildTurns}t`}
        </span>
      </span>
    </button>
  );
}
