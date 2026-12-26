import { useState, type KeyboardEvent, type ReactNode } from "react";

export const SETTLEMENT_TABS = [
  { id: "overview", label: "Overview" },
  { id: "build", label: "Build" },
  { id: "recruit", label: "Recruit" },
  { id: "population", label: "Population" },
  { id: "defense", label: "Defense" }
] as const;

export type SettlementTabId = (typeof SETTLEMENT_TABS)[number]["id"];

let lastTab: SettlementTabId = "overview";

export function resetSettlementTab(): void {
  lastTab = "overview";
}

export function SettlementTabs({ panels }: { readonly panels: Readonly<Record<SettlementTabId, ReactNode>> }) {
  const [active, setActive] = useState<SettlementTabId>(lastTab);
  const select = (id: SettlementTabId): void => {
    lastTab = id;
    setActive(id);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const index = SETTLEMENT_TABS.findIndex((t) => t.id === active);
    const count = SETTLEMENT_TABS.length;
    const target =
      event.key === "ArrowRight"
        ? (index + 1) % count
        : event.key === "ArrowLeft"
          ? (index + count - 1) % count
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? count - 1
              : null;
    if (target === null) return;
    event.preventDefault();
    event.stopPropagation();
    const id = SETTLEMENT_TABS[target]!.id;
    select(id);
    event.currentTarget.querySelector<HTMLElement>(`[data-testid="settlement-tab-${id}"]`)?.focus();
  };
  return (
    <>
      <div className="settlement-tabs" role="tablist" aria-label="Settlement sections" onKeyDown={onKeyDown}>
        {SETTLEMENT_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`settlement-tab-${tab.id}`}
            className="hud-chip"
            data-testid={`settlement-tab-${tab.id}`}
            aria-selected={tab.id === active}
            aria-controls={`settlement-panel-${tab.id}`}
            tabIndex={tab.id === active ? 0 : -1}
            onClick={() => select(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {SETTLEMENT_TABS.map((tab) => (
        <div
          key={tab.id}
          className="settlement-panel"
          role="tabpanel"
          id={`settlement-panel-${tab.id}`}
          aria-labelledby={`settlement-tab-${tab.id}`}
          hidden={tab.id !== active}
        >
          {panels[tab.id]}
        </div>
      ))}
    </>
  );
}
