import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent
} from "react";

const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;
import {
  computeFactionResearchPerTurn,
  computeFactionScholars,
  countMetSciencePrereqs,
  countMetTraditionPrereqs,
  countUnlockableSciencesInTree,
  countUnlockableTraditionsInTree,
  formatMissingPrereqsReason,
  getRequiredPrereqCount,
  getSciencePrereqsMet,
  getTraditionPrereqsMet,
  hasScience,
  hasTradition,
  SCIENCE_IDS,
  SCIENCE_SPECS,
  SCIENCE_TREES,
  seasonalShare,
  TRADITION_IDS,
  TRADITION_SPECS,
  TRADITION_TREES,
  type FactionState,
  type ProgressionCol,
  type ProgressionNodeRole,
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

const TIERS: readonly ProgressionTier[] = [1, 2, 3, 4, 5, 6, 7];

const TIER_RAIL_META: Readonly<
  Record<ProgressionTier, { readonly numeral: string; readonly label: string; readonly milestone: boolean }>
> = {
  1: { numeral: "I", label: "Root", milestone: false },
  2: { numeral: "II", label: "Paths", milestone: false },
  3: { numeral: "III", label: "Spec", milestone: false },
  4: { numeral: "IV", label: "Keystone", milestone: true },
  5: { numeral: "V", label: "Mastery", milestone: false },
  6: { numeral: "VI", label: "Capstone", milestone: true },
  7: { numeral: "VII", label: "Apex", milestone: true }
};

type EdgeState = "unlocked" | "available" | "locked";

interface NormalizedNode {
  readonly id: string;
  readonly kind: "tradition" | "science";
  readonly tier: ProgressionTier;
  readonly col: ProgressionCol;
  readonly label: string;
  readonly description: string;
  readonly cost: number;
  readonly unitShort: "Renown" | "Research";
  readonly nodeRole: ProgressionNodeRole;
  readonly isKeystone: boolean;
  readonly prereqs: readonly string[];
  readonly requiredPrereqs: number;
  readonly metPrereqCount: number;
  readonly unlocked: boolean;
  readonly prereqsMet: boolean;
  readonly canAfford: boolean;
  readonly isReady: boolean;
  readonly disabledReason?: string | undefined;
  readonly specialTag?: { readonly kind: "gear" | "ship"; readonly text: string } | undefined;
}

interface NodeBox {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

interface GraphEdge {
  readonly key: string;
  readonly parentId: string;
  readonly childId: string;
  readonly state: EdgeState;
  readonly isReadyTarget: boolean;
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
  RAIDER: "axe",
  THING: "diplomacy",
  HEARTH: "flame",
  SEAFARING: "ship",
  WARCRAFT: "iron",
  STEWARDSHIP: "food"
};

const LANE_ICONS: Readonly<
  Record<TraditionBranch | ScienceBranch, readonly [IconName, IconName, IconName]>
> = {
  RAIDER: ["army", "axe", "ship"],
  THING: ["diplomacy", "holds", "faith"],
  HEARTH: ["flame", "timber", "silver"],
  SEAFARING: ["ship", "silver", "wave"],
  WARCRAFT: ["axe", "iron", "stone"],
  STEWARDSHIP: ["food", "build", "research"]
};

function getNodeIcon(
  branch: TraditionBranch | ScienceBranch,
  col: ProgressionCol,
  role: ProgressionNodeRole
): IconName {
  if (role === "apex_capstone") return "victory";
  return LANE_ICONS[branch][col];
}

const STATE_BADGES = {
  ready: { label: "Ready", icon: "renown" },
  available: { label: "Too costly", icon: null },
  locked: { label: "Locked", icon: "lock" }
} as const;

const ROLE_PILLS: Readonly<
  Record<Exclude<ProgressionNodeRole, "standard">, { readonly text: string; readonly cls: string }>
> = {
  keystone: { text: "KEYSTONE", cls: "tree-keystone-pill" },
  branch_capstone: { text: "CAPSTONE", cls: "tree-capstone-pill" },
  apex_capstone: { text: "SUPREME APEX", cls: "tree-apex-pill" }
};

const EDGE_Z_ORDER: Readonly<Record<EdgeState, number>> = {
  locked: 0,
  available: 1,
  unlocked: 2
};

const CATEGORY_TABS: readonly ("tradition" | "science")[] = ["tradition", "science"];

function fanFractions(count: number, isApexTarget: boolean): readonly number[] {
  if (count <= 1) return [0.5];
  if (count === 2) return [0.36, 0.64];
  if (count === 3) return isApexTarget ? [0.2, 0.5, 0.8] : [0.26, 0.5, 0.74];
  return Array.from({ length: count }, (_, idx) => 0.2 + (0.6 * idx) / (count - 1));
}

function fallbackNodeBox(node: NormalizedNode): NodeBox {
  const railW = 92;
  const colW = 286;
  const colGap = 24;
  const tierH = 148;
  const tierGap = 38;
  const top = 56 + (node.tier - 1) * (tierH + tierGap);
  if (node.nodeRole === "apex_capstone") {
    const totalColsW = colW * 3 + colGap * 2;
    const width = 540;
    return { left: railW + (totalColsW - width) / 2, top, width, height: 152 };
  }
  return {
    left: railW + node.col * (colW + colGap),
    top,
    width: colW,
    height: tierH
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
  const [selectedTraditionTree, setSelectedTraditionTree] = useState<TraditionBranch>("RAIDER");
  const [selectedScienceTree, setSelectedScienceTree] = useState<ScienceBranch>("SEAFARING");
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const categoryTabRefs = useRef<Record<"tradition" | "science", HTMLButtonElement | null>>({
    tradition: null,
    science: null
  });
  const treeTabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [measuredBoxes, setMeasuredBoxes] = useState<{
    readonly width: number;
    readonly height: number;
    readonly boxes: Readonly<Record<string, NodeBox>>;
  } | null>(null);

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
  const totalTrees = TRADITION_TREES.length + SCIENCE_TREES.length;

  useEffect(() => {
    setHoveredNodeId(null);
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

  const nodes = useMemo<readonly NormalizedNode[]>(() => {
    const isTradition = activeTab === "tradition";
    const unlockedSet = new Set<string>(
      isTradition ? faction.unlockedTraditions : faction.unlockedSciences
    );
    const builtNodes: NormalizedNode[] = [];

    for (const rawId of activeTreeSpec.nodeIds) {
      const tSpec = isTradition ? TRADITION_SPECS[rawId as TraditionId] : null;
      const sSpec = isTradition ? null : SCIENCE_SPECS[rawId as ScienceId];
      const spec = (tSpec ?? sSpec)!;
      const unlocked = isTradition
        ? hasTradition(faction, rawId as TraditionId)
        : hasScience(faction, rawId as ScienceId);
      const prereqsMet = isTradition
        ? getTraditionPrereqsMet(faction, rawId as TraditionId)
        : getSciencePrereqsMet(faction, rawId as ScienceId);
      const metPrereqCount = isTradition
        ? countMetTraditionPrereqs(faction, rawId as TraditionId)
        : countMetSciencePrereqs(faction, rawId as ScienceId);
      const requiredPrereqs = getRequiredPrereqCount(spec);
      const cost = tSpec ? tSpec.renownCost : sSpec!.researchCost;
      const currency = isTradition ? faction.renown : faction.research;
      const canAfford = currency >= cost;

      const specialTag =
        sSpec?.unlocksGearTier !== undefined
          ? ({ kind: "gear", text: `Gear T${sSpec.unlocksGearTier}` } as const)
          : sSpec?.unlocksShipClass !== undefined
            ? ({ kind: "ship", text: `Ship: ${SHIP_LABELS[sSpec.unlocksShipClass]}` } as const)
            : undefined;

      const disabledReasons: string[] = [];
      if (!prereqsMet) {
        const prereqText = formatMissingPrereqsReason(
          spec.prereqs,
          spec.minPrereqs,
          unlockedSet,
          (id) =>
            isTradition
              ? TRADITION_SPECS[id as TraditionId].label
              : SCIENCE_SPECS[id as ScienceId].label
        );
        if (prereqText) disabledReasons.push(prereqText);
      }
      if (!canAfford) {
        disabledReasons.push(
          `Requires ${cost} ${isTradition ? "Renown" : "Research"} (have ${currency})`
        );
      }

      builtNodes.push({
        id: rawId,
        kind: activeTab,
        tier: spec.tier,
        col: spec.col,
        label: spec.label,
        description: spec.description,
        cost,
        unitShort: isTradition ? "Renown" : "Research",
        nodeRole: spec.nodeRole,
        isKeystone: spec.isKeystone,
        prereqs: spec.prereqs,
        requiredPrereqs,
        metPrereqCount,
        unlocked,
        prereqsMet,
        canAfford,
        isReady: !unlocked && prereqsMet && canAfford,
        disabledReason:
          !unlocked && disabledReasons.length > 0 ? disabledReasons.join(" · ") : undefined,
        specialTag
      });
    }

    return builtNodes;
  }, [activeTab, activeTreeSpec, faction]);

  const measureGrid = useCallback(() => {
    const grid = gridRef.current;
    if (!grid) return;
    const width = grid.clientWidth;
    const height = grid.clientHeight;
    const boxes: Record<string, NodeBox> = {};
    const cards = grid.querySelectorAll<HTMLElement>("[data-node-id]");
    for (const card of cards) {
      const id = card.dataset.nodeId;
      if (!id) continue;
      boxes[id] = {
        left: card.offsetLeft,
        top: card.offsetTop,
        width: card.offsetWidth,
        height: card.offsetHeight
      };
    }
    setMeasuredBoxes((prev) => {
      if (prev && prev.width === width && prev.height === height) {
        const prevKeys = Object.keys(prev.boxes);
        const nextKeys = Object.keys(boxes);
        if (
          prevKeys.length === nextKeys.length &&
          nextKeys.every((k) => {
            const a = prev.boxes[k];
            const b = boxes[k]!;
            return (
              a !== undefined &&
              a.left === b.left &&
              a.top === b.top &&
              a.width === b.width &&
              a.height === b.height
            );
          })
        ) {
          return prev;
        }
      }
      return { width, height, boxes };
    });
  }, []);

  useIsomorphicLayoutEffect(() => {
    measureGrid();
  }, [activeTab, activeTreeSpec.id, totalUnlocked, measureGrid]);

  useEffect(() => {
    const grid = gridRef.current;
    if (!grid || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => measureGrid());
    observer.observe(grid);
    return () => observer.disconnect();
  }, [measureGrid]);

  const { edges, svgWidth, svgHeight } = useMemo(() => {
    const byId = new Map<string, NormalizedNode>(nodes.map((n) => [n.id, n]));
    const boxOf = (node: NormalizedNode): NodeBox =>
      measuredBoxes?.boxes[node.id] ?? fallbackNodeBox(node);

    // Group outgoing children per parent & incoming parents per child, sorted left-to-right
    const childrenByParent = new Map<string, NormalizedNode[]>();
    const parentsByChild = new Map<string, NormalizedNode[]>();
    for (const child of nodes) {
      for (const pid of child.prereqs) {
        const parent = byId.get(pid);
        if (!parent) continue;
        let kids = childrenByParent.get(pid);
        if (!kids) {
          kids = [];
          childrenByParent.set(pid, kids);
        }
        kids.push(child);

        let pars = parentsByChild.get(child.id);
        if (!pars) {
          pars = [];
          parentsByChild.set(child.id, pars);
        }
        pars.push(parent);
      }
    }
    const sortByCenterX = (list: NormalizedNode[]): void => {
      list.sort((a, b) => {
        const ba = boxOf(a);
        const bb = boxOf(b);
        return ba.left + ba.width / 2 - (bb.left + bb.width / 2);
      });
    };
    for (const list of childrenByParent.values()) sortByCenterX(list);
    for (const list of parentsByChild.values()) sortByCenterX(list);

    const builtEdges: GraphEdge[] = [];
    for (const child of nodes) {
      const parents = parentsByChild.get(child.id) ?? [];
      const inFractions = fanFractions(parents.length, child.nodeRole === "apex_capstone");
      const childBox = boxOf(child);

      for (let pi = 0; pi < parents.length; pi++) {
        const parent = parents[pi]!;
        const parentBox = boxOf(parent);
        const siblings = childrenByParent.get(parent.id) ?? [child];
        const outIdx = Math.max(0, siblings.indexOf(child));
        const outFractions = fanFractions(siblings.length, false);

        const x1 = parentBox.left + parentBox.width * (outFractions[outIdx] ?? 0.5);
        const y1 = parentBox.top + parentBox.height;
        const x2 = childBox.left + childBox.width * (inFractions[pi] ?? 0.5);
        const y2 = childBox.top;
        const yMid = y1 + (y2 - y1) * 0.5;

        const state: EdgeState =
          parent.unlocked && child.unlocked
            ? "unlocked"
            : parent.unlocked
              ? "available"
              : "locked";

        builtEdges.push({
          key: `${parent.id}->${child.id}`,
          parentId: parent.id,
          childId: child.id,
          state,
          isReadyTarget: child.isReady,
          d: `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${x1.toFixed(1)} ${yMid.toFixed(1)}, ${x2.toFixed(1)} ${yMid.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`,
          x1,
          y1,
          x2,
          y2
        });
      }
    }

    builtEdges.sort((a, b) => EDGE_Z_ORDER[a.state] - EDGE_Z_ORDER[b.state]);
    return {
      edges: builtEdges,
      svgWidth: measuredBoxes?.width ?? 1020,
      svgHeight: measuredBoxes?.height ?? 1360
    };
  }, [nodes, measuredBoxes]);

  // Pure CSS highlight set for hovered/focused node (ancestors + direct children) — zero reflows!
  const highlightedPath = useMemo(() => {
    if (!hoveredNodeId) return null;
    const byId = new Map<string, NormalizedNode>(nodes.map((n) => [n.id, n]));
    if (!byId.has(hoveredNodeId)) return null;

    const activeNodes = new Set<string>([hoveredNodeId]);
    const activeEdges = new Set<string>();

    // Walk ancestors up to Tier 1 Root
    const queue: string[] = [hoveredNodeId];
    while (queue.length > 0) {
      const curId = queue.pop()!;
      const cur = byId.get(curId);
      if (!cur) continue;
      for (const pid of cur.prereqs) {
        activeEdges.add(`${pid}->${curId}`);
        if (!activeNodes.has(pid)) {
          activeNodes.add(pid);
          queue.push(pid);
        }
      }
    }

    // Include direct children
    for (const n of nodes) {
      if (n.prereqs.includes(hoveredNodeId)) {
        activeNodes.add(n.id);
        activeEdges.add(`${hoveredNodeId}->${n.id}`);
      }
    }

    return { activeNodes, activeEdges };
  }, [hoveredNodeId, nodes]);

  const handleSelectTab = (nextTab: "tradition" | "science"): void => {
    if (nextTab !== activeTab) {
      setActiveTab(nextTab);
      setHoveredNodeId(null);
      onClearStatus?.();
    }
  };

  const handleSelectTree = (treeId: string): void => {
    if (activeTab === "tradition") {
      if (treeId !== selectedTraditionTree) {
        setSelectedTraditionTree(treeId as TraditionBranch);
        setHoveredNodeId(null);
        onClearStatus?.();
      }
    } else if (treeId !== selectedScienceTree) {
      setSelectedScienceTree(treeId as ScienceBranch);
      setHoveredNodeId(null);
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

  const formatNodeFooterMeta = (node: NormalizedNode): string => {
    if (node.unlocked) return `${node.cost} ${node.unitShort}`;
    if (node.prereqs.length === 0) return `${node.cost} ${node.unitShort} · Root`;
    if (node.requiredPrereqs < node.prereqs.length) {
      return `${node.cost} ${node.unitShort} · Any ${node.metPrereqCount}/${node.requiredPrereqs} req`;
    }
    return `${node.cost} ${node.unitShort} · ${node.metPrereqCount}/${node.prereqs.length} req`;
  };

  return (
    <div
      className="settlement-overlay"
      data-testid="progression-modal"
      onClick={(ev) => {
        if (ev.target === ev.currentTarget) onClose();
      }}
    >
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
              Clan Progression · {totalTrees} Trees ({totalNodes} Nodes)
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
                <span className="tree-selector-title-wrap">
                  <Icon name={BRANCH_ICONS[tab.id as TraditionBranch | ScienceBranch]} />
                  <span className="tree-selector-name">{tab.label}</span>
                </span>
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
              {statusMessage?.message ? (
                <span
                  className={`hud-save-status progression-status-inline ${statusMessage.kind}`}
                  data-testid="progression-status"
                >
                  {statusMessage.message}
                </span>
              ) : (
                <span className="tree-active-subtitle">{activeTreeSpec.subtitle}</span>
              )}
            </div>
            <div className="tree-legend" aria-label="Node Legend">
              <span className="tree-legend-item">
                <span className="tree-legend-swatch regular" />
                Trait
              </span>
              <span className="tree-legend-item">
                <span className="tree-legend-swatch keystone" />
                Keystone
              </span>
              <span className="tree-legend-item">
                <span className="tree-legend-swatch capstone" />
                Capstone
              </span>
              <span className="tree-legend-item">
                <span className="tree-legend-swatch apex" />
                Apex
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
              className={`tree-vertical-grid ${highlightedPath ? "has-hover" : ""}`}
              ref={gridRef}
              data-testid="tree-graph-canvas"
            >
              <svg
                className="tree-edges-svg"
                data-testid="tree-edges-svg"
                width={svgWidth}
                height={svgHeight}
                viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                aria-hidden="true"
              >
                {edges.map((edge) => {
                  const isHighlighted = highlightedPath?.activeEdges.has(edge.key) ?? false;
                  const isDimmed = highlightedPath !== null && !isHighlighted;
                  const availTone =
                    edge.state === "available" ? (edge.isReadyTarget ? " ready" : " costly") : "";
                  const edgeClass = `tree-edge ${edge.state}${availTone}${isHighlighted ? " highlighted" : ""}${isDimmed ? " dimmed" : ""}`;
                  const dotClass = `tree-edge-dot ${edge.state}${availTone}${isHighlighted ? " highlighted" : ""}${isDimmed ? " dimmed" : ""}`;
                  return (
                    <g key={edge.key}>
                      <path className={edgeClass} d={edge.d} />
                      <circle className={dotClass} cx={edge.x1} cy={edge.y1 + 4} r={3} />
                      <circle className={dotClass} cx={edge.x2} cy={edge.y2 - 4} r={3} />
                    </g>
                  );
                })}
              </svg>

              <div className="tree-lane-corner" aria-hidden="true">
                Tier
              </div>
              {activeTreeSpec.lanes.map((lane, laneIdx) => (
                <div
                  key={lane.id}
                  className={`tree-lane-header accent-${lane.accent}`}
                  data-testid={`tree-lane-${laneIdx}`}
                >
                  <span className="tree-lane-index">Path {laneIdx + 1}</span>
                  <span className="tree-lane-label">{lane.label}</span>
                </div>
              ))}

              {TIERS.map((tier) => {
                const railMeta = TIER_RAIL_META[tier];
                const tierNodes = nodes.filter((n) => n.tier === tier);
                const gridRow = tier + 1;
                return (
                  <div key={tier} className="tree-tier-row-contents">
                    <div
                      className={`tree-tier-rail-label ${railMeta.milestone ? "milestone" : ""}`}
                      style={{ gridColumn: 1, gridRow }}
                    >
                      <span className="tree-tier-numeral">Tier {railMeta.numeral}</span>
                      <span className="tree-tier-caption">{railMeta.label}</span>
                    </div>

                    {tierNodes.map((node) => {
                      const stateClass = node.unlocked
                        ? "unlocked"
                        : node.isReady
                          ? "ready"
                          : !node.prereqsMet
                            ? "locked"
                            : "available";
                      const roleClass =
                        node.nodeRole === "apex_capstone"
                          ? "keystone apex-capstone"
                          : node.nodeRole === "branch_capstone"
                            ? "keystone branch-capstone"
                            : node.nodeRole === "keystone"
                              ? "keystone"
                              : "";
                      const isNodeHighlighted = highlightedPath?.activeNodes.has(node.id) ?? false;
                      const isNodeDimmed = highlightedPath !== null && !isNodeHighlighted;
                      const rolePill =
                        node.nodeRole !== "standard" ? ROLE_PILLS[node.nodeRole] : null;
                      const gridColumn =
                        node.nodeRole === "apex_capstone" ? "2 / 5" : String(node.col + 2);

                      return (
                        <div
                          key={node.id}
                          data-node-id={node.id}
                          className={`tree-node-card ${roleClass} ${stateClass}${isNodeHighlighted ? " path-highlight" : ""}${isNodeDimmed ? " path-dimmed" : ""}`}
                          data-testid={`${node.kind}-node-${node.id}`}
                          style={{ gridColumn, gridRow }}
                          onMouseEnter={() => setHoveredNodeId(node.id)}
                          onMouseLeave={() => setHoveredNodeId((cur) => (cur === node.id ? null : cur))}
                          onFocus={() => setHoveredNodeId(node.id)}
                          onBlur={() => setHoveredNodeId((cur) => (cur === node.id ? null : cur))}
                        >
                          <div className="tree-node-top">
                            <div className="tree-node-header">
                              <Icon name={getNodeIcon(activeTreeSpec.id, node.col, node.nodeRole)} />
                              <span className="tree-node-name">{node.label}</span>
                              {rolePill && <span className={rolePill.cls}>{rolePill.text}</span>}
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
                                {STATE_BADGES[stateClass].icon && (
                                  <Icon name={STATE_BADGES[stateClass].icon} />
                                )}
                                {STATE_BADGES[stateClass].label}
                              </span>
                            )}
                            <div className="tree-node-desc">{node.description}</div>
                          </div>

                          <div className="tree-node-footer">
                            <span className="tree-node-meta">{formatNodeFooterMeta(node)}</span>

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
                                aria-describedby={
                                  node.disabledReason ? `${node.kind}-reason-${node.id}` : undefined
                                }
                                onClick={() => {
                                  if (!node.isReady) return;
                                  setHoveredNodeId(null);
                                  if (node.kind === "tradition") {
                                    onUnlockTradition(node.id as TraditionId);
                                  } else {
                                    onUnlockScience(node.id as ScienceId);
                                  }
                                }}
                              >
                                {node.kind === "tradition" ? "Unlock" : "Research"}
                              </button>
                            )}
                            {node.disabledReason && (
                              <span
                                className="tree-lock-reason"
                                id={`${node.kind}-reason-${node.id}`}
                              >
                                {node.disabledReason}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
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
