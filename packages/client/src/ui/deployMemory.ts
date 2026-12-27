import {
  cellAt,
  cellPassable,
  generateBattleMap,
  inDeployZone,
  isAmbushing,
  type CombatRegimentInput,
  type LandBattleInput
} from "@raventide/engine";

const DEPLOY_MEMORY_KEY = "raventide.deployMemory";
const MAX_REMEMBERED = 500;
const MAX_STORED_CHARS = 64_000;

type StoreLike = Pick<Storage, "getItem" | "setItem">;
type Remembered = Record<string, readonly [number, number]>;

function defaultStore(): StoreLike | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function read(store: StoreLike | null): Remembered {
  try {
    const raw = store?.getItem(DEPLOY_MEMORY_KEY) ?? "{}";
    if (raw.length > MAX_STORED_CHARS) return {};
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Remembered) : {};
  } catch {
    return {};
  }
}

export function rememberDeployment(
  attackers: readonly CombatRegimentInput[],
  store: StoreLike | null = defaultStore()
): void {
  const next: Remembered = { ...read(store) };
  for (const r of attackers) {
    if (r.x === undefined || r.y === undefined) continue;
    delete next[r.id];
    next[r.id] = [r.x, r.y];
  }
  let entries = Object.entries(next).slice(-MAX_REMEMBERED);
  let json = JSON.stringify(Object.fromEntries(entries));
  while (json.length > MAX_STORED_CHARS) {
    entries = entries.slice(Math.ceil(entries.length / 4));
    json = JSON.stringify(Object.fromEntries(entries));
  }
  try {
    store?.setItem(DEPLOY_MEMORY_KEY, json);
  } catch {
    return;
  }
}

export function recallDeployment(input: LandBattleInput, store: StoreLike | null = defaultStore()): LandBattleInput {
  const memory = read(store);
  const ambush = isAmbushing(input.terrain, input.attackerDoctrine, input.attackerAmbushStance === true);
  const map = generateBattleMap(input);
  const used = new Set<string>();
  const attackers = input.attackers.map((r) => {
    const pos = memory[r.id];
    if (!Array.isArray(pos) || pos.length !== 2) return r;
    const [x, y] = pos;
    if (
      !Number.isInteger(x) ||
      !Number.isInteger(y) ||
      !inDeployZone(0, ambush, x, y) ||
      !cellPassable(cellAt(map, x, y))
    ) {
      return r;
    }
    const key = `${x},${y}`;
    if (used.has(key)) return r;
    used.add(key);
    return { ...r, x, y };
  });
  return { ...input, attackers };
}
