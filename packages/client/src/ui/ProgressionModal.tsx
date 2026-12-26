import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import {
  computeFactionResearchPerTurn,
  seasonalShare,
  computeFactionScholars,
  countUnlockableSciencesInTree,
  countUnlockableTraditionsInTree,
  getSciencePrereqsMet,
  getTraditionPrereqsMet,
  hasScience,
  hasTradition,
  SCIENCE_IDS,
  SCIENCE_SPECS,
  SCIENCE_TREES,
  TRADITION_IDS,
  TRADITION_SPECS,
  TRADITION_TREES,
  type FactionState,
  type ProgressionRow,
  type ProgressionTier,
  type ScienceBranch,
  type ScienceId,
  type Settlement,
  type ShipClass,
  type TraditionBranch,
  type TraditionId
} from "@raventide/engine";
import { Icon, type IconName } from "./icons";
import { CAMERA_BLOCKED_KEYS, getFocusableElements } from "./modalShared";

export interface ProgressionModalProps {
  readonly faction: FactionState;
  readonly settlements: readonly Settlement[];
  readonly monthInSeason: number;
  readonly statusMessage?: { readonly kind: "ok" | "err" | ""; readonly message: string } | undefined;
  readonly onUnlockTradition: (nodeId: TraditionId) => void;
  readonly onUnlockScience: (nodeId: ScienceId) => void;
  readonly onClearStatus?: (() => void) | undefined;
  readonly onClose: () => void;
}

const CARD_W = 194;
const MIN_CARD_H = 122;
const COL_GAP = 40;
const ROW_GAP = 10;
const PAD_X = 12;
const PAD_Y = 8;
const COLS = 5;
const ROWS = 3;

const CANVAS_W = PAD_X * 2 + COLS * CARD_W + (COLS - 1) * COL_GAP;

const TIER_HEADERS: readonly string[] = [
  "Tier 1 · Root",
  "Tier 2",
  "Tier 3 · Midstone",
  "Tier 4",
  "Tier 5 · Capstone"
];

type EdgeState = "unlocked" | "available" | "locked";

interface NormalizedNode {
  readonly id: string;
  readonly kind: "tradition" | "science";
  readonly x: number;
  readonly y: number;
  readonly label: string;
  readonly description: string;
  readonly cost: number;
  readonly unitShort: "Renown" | "Research";
  readonly isKeystone: boolean;
  readonly prereqs: readonly string[];
  readonly metPrereqCount: number;
  readonly unlocked: boolean;
  readonly prereqsMet: boolean;
  readonly canAfford: boolean;
  readonly isReady: boolean;
  readonly disabledReason?: string | undefined;
  readonly specialTag?: { readonly kind: "gear" | "ship"; readonly text: string } | undefined;
}

interface GraphEdge {
  readonly key: string;
  readonly state: EdgeState;
  readonly d: string;
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
}

interface TreeTabItem {
  readonly id: string;
  readonly label: string;
  readonly nodeCount: number;
  readonly unlockedCount: number;
  readonly readyCount: number;
  readonly isSelected: boolean;
}

const SHIP_LABELS: Readonly<Record<ShipClass, string>> = {
  KARVE: "Karve",
  KNARR: "Knarr",
  DRAKKAR: "Drakkar"
};

const BRANCH_ICONS: Readonly<Record<TraditionBranch | ScienceBranch, IconName>> = {
  SEA: "wave",
  AXE: "axe",
  THING: "diplomacy",
  HEARTH: "flame",
  SHIPBUILDING: "ship",
  METALLURGY: "iron",
  ENGINEERING: "build",
  AGRICULTURE: "food"
};

const STATE_BADGES = {
  ready: { label: "Ready", icon: "renown" },
  available: { label: "Too costly", icon: null },
  locked: { label: "Locked", icon: "lock" }
} as const;

const EDGE_Z_ORDER: Readonly<Record<EdgeState, number>> = {
  locked: 0,
  available: 1,
  unlocked: 2
};

const CATEGORY_TABS: readonly ("tradition" | "science")[] = ["tradition", "science"];

function nodePos(tier: ProgressionTier, row: ProgressionRow, cardH: number): { x: number; y: number } {
  return {
    x: PAD_X + (tier - 1) * (CARD_W + COL_GAP),
    y: PAD_Y + row * (cardH + ROW_GAP)
  };
}

export function ProgressionModal({
  faction,
  settlements,
  monthInSeason,
  statusMessage,
  onUnlockTradition,
  onUnlockScience,
  onClearStatus,
  onClose
}: ProgressionModalProps) {
  const [activeTab, setActiveTab] = useState<"tradition" | "science">("tradition");
  const [selectedTraditionTree, setSelectedTraditionTree] = useState<TraditionBranch>("SEA");
  const [selectedScienceTree, setSelectedScienceTree] = useState<ScienceBranch>("SHIPBUILDING");

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const [cardH, setCardH] = useState(MIN_CARD_H);
  const canvasH = PAD_Y * 2 + ROWS * cardH + (ROWS - 1) * ROW_GAP;

  useLayoutEffect(() => {
    const cards = Array.from(canvasRef.current?.querySelectorAll<HTMLElement>(".tree-node-card") ?? []);
    for (const card of cards) card.style.height = "auto";
    const tallest = Math.max(MIN_CARD_H, ...cards.map((card) => card.offsetHeight));
    for (const card of cards) card.style.height = `${tallest}px`;
    setCardH(tallest);
  });
  const categoryTabRefs = useRef<Record<"tradition" | "science", HTMLButtonElement | null>>({
    tradition: null,
    science: null
  });
  const treeTabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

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

  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent): void => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        ev.stopPropagation();
        onClose();
        return;
      }
      if (ev.key === "Tab") {
        const dialog = dialogRef.current;
        if (!dialog) return;
        const focusables = getFocusableElements(dialog);
        if (focusables.length === 0) {
          ev.preventDefault();
          dialog.focus();
          return;
        }
        const first = focusables[0]!;
        const last = focusables[focusables.length - 1]!;
        const active = document.activeElement;
        if (!dialog.contains(active)) {
          ev.preventDefault();
          (ev.shiftKey ? last : first).focus();
        } else if (ev.shiftKey) {
          if (active === first || active === dialog) {
            ev.preventDefault();
            last.focus();
          }
        } else if (active === last) {
          ev.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  useEffect(() => {
    const onDocumentKeyDown = (ev: KeyboardEvent): void => {
      if (!ev.metaKey && !ev.ctrlKey && !ev.altKey && CAMERA_BLOCKED_KEYS.has(ev.key.toLowerCase())) {
        ev.stopPropagation();
      }
    };
    document.addEventListener("keydown", onDocumentKeyDown);
    return () => document.removeEventListener("keydown", onDocumentKeyDown);
  }, []);

  const scholars = computeFactionScholars(faction, settlements);
  const researchPerTurn = seasonalShare(
    computeFactionResearchPerTurn(faction, settlements),
    monthInSeason
  );

  const traditionSummary = useMemo(() => {
    let readyTotal = 0;
    const perTree = TRADITION_TREES.map((tree) => {
      const unlockedCount = tree.nodeIds.filter((id) => hasTradition(faction, id)).length;
      const readyCount = countUnlockableTraditionsInTree(faction, tree.id);
      readyTotal += readyCount;
      return { tree, unlockedCount, readyCount };
    });
    return { unlockedTotal: faction.unlockedTraditions.length, readyTotal, perTree };
  }, [faction]);

  const scienceSummary = useMemo(() => {
    let readyTotal = 0;
    const perTree = SCIENCE_TREES.map((tree) => {
      const unlockedCount = tree.nodeIds.filter((id) => hasScience(faction, id)).length;
      const readyCount = countUnlockableSciencesInTree(faction, tree.id);
      readyTotal += readyCount;
      return { tree, unlockedCount, readyCount };
    });
    return { unlockedTotal: faction.unlockedSciences.length, readyTotal, perTree };
  }, [faction]);

  const totalUnlocked = traditionSummary.unlockedTotal + scienceSummary.unlockedTotal;
  const totalNodes = TRADITION_IDS.length + SCIENCE_IDS.length;

  useEffect(() => {
    if (dialogRef.current && !dialogRef.current.contains(document.activeElement)) {
      dialogRef.current.focus({ preventScroll: true });
    }
  }, [totalUnlocked]);

  const activeTreeSpec =
    activeTab === "tradition"
      ? (TRADITION_TREES.find((t) => t.id === selectedTraditionTree) ?? TRADITION_TREES[0]!)
      : (SCIENCE_TREES.find((t) => t.id === selectedScienceTree) ?? SCIENCE_TREES[0]!);

  const treeTabs: TreeTabItem[] =
    activeTab === "tradition"
      ? traditionSummary.perTree.map(({ tree, unlockedCount, readyCount }) => ({
          id: tree.id,
          label: tree.label,
          nodeCount: tree.nodeIds.length,
          unlockedCount,
          readyCount,
          isSelected: tree.id === selectedTraditionTree
        }))
      : scienceSummary.perTree.map(({ tree, unlockedCount, readyCount }) => ({
          id: tree.id,
          label: tree.label,
          nodeCount: tree.nodeIds.length,
          unlockedCount,
          readyCount,
          isSelected: tree.id === selectedScienceTree
        }));

  const { nodes, edges } = useMemo(() => {
    const builtNodes: NormalizedNode[] = [];

    for (const rawId of activeTreeSpec.nodeIds) {
      const isTradition = activeTab === "tradition";
      const tSpec = isTradition ? TRADITION_SPECS[rawId as TraditionId] : null;
      const sSpec = isTradition ? null : SCIENCE_SPECS[rawId as ScienceId];
      const spec = (tSpec ?? sSpec)!;
      const pos = nodePos(spec.tier, spec.row, cardH);
      const unlocked = isTradition
        ? hasTradition(faction, rawId as TraditionId)
        : hasScience(faction, rawId as ScienceId);
      const prereqsMet = isTradition
        ? getTraditionPrereqsMet(faction, rawId as TraditionId)
        : getSciencePrereqsMet(faction, rawId as ScienceId);
      const cost = tSpec ? tSpec.renownCost : sSpec!.researchCost;
      const currency = isTradition ? faction.renown : faction.research;
      const canAfford = currency >= cost;
      const missing = isTradition
        ? tSpec!.prereqs
            .filter((p) => !hasTradition(faction, p))
            .map((p) => TRADITION_SPECS[p].label)
        : sSpec!.prereqs
            .filter((p) => !hasScience(faction, p))
            .map((p) => SCIENCE_SPECS[p].label);
      const specialTag =
        sSpec?.unlocksGearTier !== undefined
          ? ({ kind: "gear", text: `Gear T${sSpec.unlocksGearTier}` } as const)
          : sSpec?.unlocksShipClass !== undefined
            ? ({ kind: "ship", text: `Ship: ${SHIP_LABELS[sSpec.unlocksShipClass]}` } as const)
            : undefined;

      const disabledReasons: string[] = [];
      if (!prereqsMet) {
        disabledReasons.push(`Requires ${missing.join(" & ")}`);
      }
      if (!canAfford) {
        disabledReasons.push(
          `Requires ${cost} ${isTradition ? "Renown" : "Research"} (have ${currency})`
        );
      }

      builtNodes.push({
        id: rawId,
        kind: activeTab,
        x: pos.x,
        y: pos.y,
        label: spec.label,
        description: spec.description,
        cost,
        unitShort: isTradition ? "Renown" : "Research",
        isKeystone: spec.isKeystone,
        prereqs: spec.prereqs,
        metPrereqCount: spec.prereqs.length - missing.length,
        unlocked,
        prereqsMet,
        canAfford,
        isReady: !unlocked && prereqsMet && canAfford,
        disabledReason:
          !unlocked && disabledReasons.length > 0 ? disabledReasons.join(" · ") : undefined,
        specialTag
      });
    }

    const byId = new Map<string, NormalizedNode>(builtNodes.map((n) => [n.id, n]));
    const builtEdges: GraphEdge[] = [];

    for (const child of builtNodes) {
      for (const prereqId of child.prereqs) {
        const parent = byId.get(prereqId);
        if (!parent) continue;
        const x1 = parent.x + CARD_W;
        const y1 = parent.y + cardH / 2;
        const x2 = child.x;
        const y2 = child.y + cardH / 2;
        const ctrl = (x2 - x1) * 0.55;
        const state: EdgeState =
          parent.unlocked && child.unlocked
            ? "unlocked"
            : parent.unlocked
              ? "available"
              : "locked";
        builtEdges.push({
          key: `${parent.id}->${child.id}`,
          state,
          d: `M ${x1} ${y1} C ${x1 + ctrl} ${y1}, ${x2 - ctrl} ${y2}, ${x2} ${y2}`,
          x1,
          y1,
          x2,
          y2
        });
      }
    }

    builtEdges.sort((a, b) => EDGE_Z_ORDER[a.state] - EDGE_Z_ORDER[b.state]);
    return { nodes: builtNodes, edges: builtEdges };
  }, [activeTab, activeTreeSpec, faction, cardH]);

  const handleSelectTab = (nextTab: "tradition" | "science"): void => {
    if (nextTab !== activeTab) {
      setActiveTab(nextTab);
      onClearStatus?.();
    }
  };

  const handleSelectTree = (treeId: string): void => {
    if (activeTab === "tradition") {
      if (treeId !== selectedTraditionTree) {
        setSelectedTraditionTree(treeId as TraditionBranch);
        onClearStatus?.();
      }
    } else if (treeId !== selectedScienceTree) {
      setSelectedScienceTree(treeId as ScienceBranch);
      onClearStatus?.();
    }
  };

  const handleCategoryTabKeyDown = (ev: ReactKeyboardEvent<HTMLDivElement>): void => {
    if (ev.altKey || ev.ctrlKey || ev.metaKey) return;
    const currentIdx = CATEGORY_TABS.indexOf(activeTab);
    let nextIdx: number | null = null;
    if (ev.key === "ArrowRight") {
      nextIdx = (currentIdx + 1) % CATEGORY_TABS.length;
    } else if (ev.key === "ArrowLeft") {
      nextIdx = (currentIdx - 1 + CATEGORY_TABS.length) % CATEGORY_TABS.length;
    } else if (ev.key === "Home") {
      nextIdx = 0;
    } else if (ev.key === "End") {
      nextIdx = CATEGORY_TABS.length - 1;
    }
    if (nextIdx !== null) {
      ev.preventDefault();
      ev.stopPropagation();
      ev.nativeEvent.stopPropagation();
      const nextTab = CATEGORY_TABS[nextIdx]!;
      handleSelectTab(nextTab);
      categoryTabRefs.current[nextTab]?.focus();
    }
  };

  const handleTreeTabKeyDown = (ev: ReactKeyboardEvent<HTMLDivElement>): void => {
    if (ev.altKey || ev.ctrlKey || ev.metaKey) return;
    const currentIdx = Math.max(
      0,
      treeTabs.findIndex((t) => t.isSelected)
    );
    let nextIdx: number | null = null;
    if (ev.key === "ArrowRight") {
      nextIdx = (currentIdx + 1) % treeTabs.length;
    } else if (ev.key === "ArrowLeft") {
      nextIdx = (currentIdx - 1 + treeTabs.length) % treeTabs.length;
    } else if (ev.key === "Home") {
      nextIdx = 0;
    } else if (ev.key === "End") {
      nextIdx = treeTabs.length - 1;
    }
    if (nextIdx !== null) {
      ev.preventDefault();
      ev.stopPropagation();
      ev.nativeEvent.stopPropagation();
      const nextTree = treeTabs[nextIdx];
      if (nextTree) {
        handleSelectTree(nextTree.id);
        treeTabRefs.current[nextTree.id]?.focus();
      }
    }
  };

  return (
    <div className="settlement-overlay" data-testid="progression-modal">
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="settlement-modal progression-modal-box"
        role="dialog"
        aria-modal="true"
        aria-labelledby="progression-modal-title"
      >
        <div className="settlement-header progression-header">
          <div>
            <div
              id="progression-modal-title"
              className="hud-title"
              data-testid="progression-modal-title"
            >
              Clan Progression · 8 Trees ({totalNodes} Nodes)
            </div>
            <div className="hud-subtitle" data-testid="progression-subtitle">
              {faction.renown} Renown · {faction.research} Research (+{researchPerTurn}/t · {scholars}{" "}
              {scholars === 1 ? "Scholar" : "Scholars"}) · Gear T{faction.unlockedGearTier} · Ship{" "}
              {faction.unlockedShipClass} · {totalUnlocked}/{totalNodes} Unlocked
            </div>
          </div>
          <div className="battle-header-actions">
            <div
              role="tablist"
              aria-label="Progression Categories"
              className="hud-chip-row"
              onKeyDown={handleCategoryTabKeyDown}
            >
              <button
                ref={(el) => {
                  categoryTabRefs.current.tradition = el;
                }}
                id="prog-cat-tab-tradition"
                type="button"
                role="tab"
                aria-selected={activeTab === "tradition"}
                aria-controls={activeTab === "tradition" ? "prog-cat-panel-tradition" : undefined}
                tabIndex={activeTab === "tradition" ? 0 : -1}
                className={`hud-chip prog-category-tab ${activeTab === "tradition" ? "active" : ""}`}
                data-testid="prog-tab-tradition"
                onClick={() => handleSelectTab("tradition")}
              >
                <span>Tradition &amp; Legacy</span>
                <span className="prog-count-pill">
                  {traditionSummary.unlockedTotal}/{TRADITION_IDS.length}
                </span>
                {traditionSummary.readyTotal > 0 && (
                  <span
                    className="tree-ready-pill"
                    data-testid="prog-tab-tradition-ready"
                    title={`${traditionSummary.readyTotal} tradition node(s) ready to unlock`}
                  >
                    {traditionSummary.readyTotal}
                  </span>
                )}
              </button>
              <button
                ref={(el) => {
                  categoryTabRefs.current.science = el;
                }}
                id="prog-cat-tab-science"
                type="button"
                role="tab"
                aria-selected={activeTab === "science"}
                aria-controls={activeTab === "science" ? "prog-cat-panel-science" : undefined}
                tabIndex={activeTab === "science" ? 0 : -1}
                className={`hud-chip prog-category-tab ${activeTab === "science" ? "active" : ""}`}
                data-testid="prog-tab-science"
                onClick={() => handleSelectTab("science")}
              >
                <span>Craft &amp; Science</span>
                <span className="prog-count-pill">
                  {scienceSummary.unlockedTotal}/{SCIENCE_IDS.length}
                </span>
                {scienceSummary.readyTotal > 0 && (
                  <span
                    className="tree-ready-pill"
                    data-testid="prog-tab-science-ready"
                    title={`${scienceSummary.readyTotal} science node(s) ready to research`}
                  >
                    {scienceSummary.readyTotal}
                  </span>
                )}
              </button>
            </div>
            <button
              type="button"
              className="cam-btn"
              data-testid="close-progression-btn"
              onClick={onClose}
            >
              Close
            </button>
          </div>
        </div>

        {statusMessage?.message && (
          <div
            className={`hud-save-status ${statusMessage.kind}`}
            data-testid="progression-status"
          >
            {statusMessage.message}
          </div>
        )}

        <div
          className="progression-category-panel"
          role="tabpanel"
          id={`prog-cat-panel-${activeTab}`}
          aria-labelledby={`prog-cat-tab-${activeTab}`}
        >
          <div
            className="tree-selector-strip"
            role="tablist"
            aria-label="Tree Selector"
            onKeyDown={handleTreeTabKeyDown}
          >
            {treeTabs.map((tab) => (
              <button
                key={tab.id}
                ref={(el) => {
                  treeTabRefs.current[tab.id] = el;
                }}
                id={`tree-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={tab.isSelected}
                aria-controls={tab.isSelected ? `tree-panel-${tab.id}` : undefined}
                tabIndex={tab.isSelected ? 0 : -1}
                className={`tree-selector-btn ${tab.isSelected ? "active" : ""}`}
                data-testid={`tree-select-${tab.id}`}
                onClick={() => handleSelectTree(tab.id)}
              >
                <span className="tree-selector-name">{tab.label}</span>
                <span className="tree-selector-badges">
                  <span className="prog-count-pill">
                    {tab.unlockedCount}/{tab.nodeCount}
                  </span>
                  {tab.readyCount > 0 && (
                    <span
                      className="tree-ready-pill"
                      data-testid={`tree-ready-${tab.id}`}
                      title={`${tab.readyCount} ready in ${tab.label}`}
                    >
                      {tab.readyCount} Ready
                    </span>
                  )}
                </span>
              </button>
            ))}
          </div>

          <div className="tree-info-bar">
            <div className="tree-info-title-group">
              <span className="tree-active-title" data-testid="active-tree-title">
                {activeTreeSpec.label}
              </span>
              <span className="tree-active-subtitle">{activeTreeSpec.subtitle}</span>
            </div>
            <div className="tree-legend" aria-label="Node Legend">
              <span className="tree-legend-item">
                <span className="tree-legend-swatch regular" />
                Regular Node
              </span>
              <span className="tree-legend-item">
                <span className="tree-legend-swatch keystone" />
                Keystone Milestone
              </span>
              <span className="tree-legend-item">
                <span className="tree-legend-swatch ready" />
                Ready
              </span>
              <span className="tree-legend-item">
                <span className="tree-legend-swatch unlocked" />
                Unlocked
              </span>
            </div>
          </div>

          <div
            className="tree-canvas-scroll"
            role="tabpanel"
            tabIndex={0}
            id={`tree-panel-${activeTreeSpec.id}`}
            aria-labelledby={`tree-tab-${activeTreeSpec.id}`}
            data-testid={activeTab === "tradition" ? "tradition-tree-grid" : "science-tree-grid"}
          >
          <div
            className="tree-tier-headers"
            style={{
              width: `${CANVAS_W}px`,
              paddingLeft: `${PAD_X}px`,
              paddingRight: `${PAD_X}px`,
              gridTemplateColumns: `repeat(${COLS}, ${CARD_W}px)`,
              columnGap: `${COL_GAP}px`
            }}
          >
            {TIER_HEADERS.map((label, idx) => (
              <div
                key={label}
                className={`tree-tier-header ${idx === 2 || idx === 4 ? "milestone" : ""}`}
              >
                {label}
              </div>
            ))}
          </div>

          <div
            className="tree-graph-canvas"
            ref={canvasRef}
            data-testid="tree-graph-canvas"
            style={{ width: `${CANVAS_W}px`, height: `${canvasH}px` }}
          >
            <svg
              className="tree-edges-svg"
              data-testid="tree-edges-svg"
              width={CANVAS_W}
              height={canvasH}
              viewBox={`0 0 ${CANVAS_W} ${canvasH}`}
              aria-hidden="true"
            >
              {edges.map((edge) => (
                <g key={edge.key}>
                  <path className={`tree-edge ${edge.state}`} d={edge.d} />
                  <circle
                    className={`tree-edge-dot ${edge.state}`}
                    cx={edge.x1}
                    cy={edge.y1}
                    r={3.2}
                  />
                  <circle
                    className={`tree-edge-dot ${edge.state}`}
                    cx={edge.x2}
                    cy={edge.y2}
                    r={3.2}
                  />
                </g>
              ))}
            </svg>

            {nodes.map((node) => {
              const stateClass = node.unlocked
                ? "unlocked"
                : node.isReady
                  ? "ready"
                  : !node.prereqsMet
                    ? "locked"
                    : "available";

              return (
                <div
                  key={node.id}
                  className={`tree-node-card ${node.isKeystone ? "keystone" : ""} ${stateClass}`}
                  data-testid={`${node.kind}-node-${node.id}`}
                  style={{
                    left: `${node.x}px`,
                    top: `${node.y}px`,
                    width: `${CARD_W}px`,
                    height: `${cardH}px`
                  }}
                >
                  <div className="tree-node-top">
                    <div className="tree-node-header">
                      <Icon name={BRANCH_ICONS[activeTreeSpec.id]} />
                      <span className="tree-node-name">{node.label}</span>
                      {node.isKeystone ? (
                        <span className="tree-keystone-pill">KEYSTONE</span>
                      ) : (
                        <span className="tree-cost-pill">
                          {node.cost} {node.unitShort}
                        </span>
                      )}
                    </div>

                    {node.specialTag && (
                      <div className="tree-special-row">
                        <span className={`tree-unlock-tag ${node.specialTag.kind}`}>
                          {node.specialTag.text}
                        </span>
                      </div>
                    )}

                    {stateClass !== "unlocked" && (
                      <span className="tree-state-badge">
                        {STATE_BADGES[stateClass].icon && <Icon name={STATE_BADGES[stateClass].icon} />}
                        {STATE_BADGES[stateClass].label}
                      </span>
                    )}
                    <div className="tree-node-desc">{node.description}</div>
                  </div>

                  <div className="tree-node-footer">
                    <span className="tree-node-meta">
                      {node.unlocked
                        ? `${node.cost} ${node.unitShort}`
                        : node.prereqs.length === 0
                          ? `${node.cost} ${node.unitShort} · Root`
                          : `${node.cost} ${node.unitShort} · ${node.metPrereqCount}/${node.prereqs.length} req`}
                    </span>

                    {node.unlocked ? (
                      <span
                        className="tree-unlocked-badge"
                        data-testid={`${node.kind}-unlocked-${node.id}`}
                      >
                        Unlocked
                      </span>
                    ) : (
                      <button
                        type="button"
                        className={`tree-action-btn ${node.isReady ? "ready" : ""}`}
                        data-testid={`unlock-${node.kind}-${node.id}`}
                        aria-disabled={!node.isReady}
                        aria-describedby={node.disabledReason ? `${node.kind}-reason-${node.id}` : undefined}
                        onClick={() => {
                          if (!node.isReady) return;
                          if (node.kind === "tradition") onUnlockTradition(node.id as TraditionId);
                          else onUnlockScience(node.id as ScienceId);
                        }}
                      >
                        {node.kind === "tradition" ? "Unlock" : "Research"}
                      </button>
                    )}
                    {node.disabledReason && (
                      <span className="tree-lock-reason" id={`${node.kind}-reason-${node.id}`}>
                        {node.disabledReason}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        </div>
      </div>
    </div>
  );
}
