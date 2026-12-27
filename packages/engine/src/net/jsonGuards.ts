export const FORBIDDEN_JSON_KEYS = new Set(["__proto__", "constructor", "prototype"]);

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value) as unknown;
  return proto === Object.prototype || proto === null;
}

export function isSafeInt(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value);
}

export function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

export function hasOnlyAllowedKeys(obj: Record<string, unknown>, allowed: ReadonlySet<string>): boolean {
  for (const key of Object.keys(obj)) {
    if (!allowed.has(key)) return false;
  }
  return true;
}

export function hasForbiddenKeys(value: unknown, maxDepth: number): boolean {
  if (value === null || typeof value !== "object") {
    return false;
  }
  const stack: Array<{ readonly node: unknown; readonly depth: number }> = [
    { node: value, depth: 0 }
  ];
  while (stack.length > 0) {
    const current = stack.pop()!;
    const node = current.node;
    if (node === null || typeof node !== "object") {
      continue;
    }
    if (current.depth > maxDepth) {
      return true;
    }
    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i++) {
        const child = node[i];
        if (child !== null && typeof child === "object") {
          if (current.depth + 1 > maxDepth) return true;
          stack.push({ node: child, depth: current.depth + 1 });
        }
      }
    } else {
      for (const key of FORBIDDEN_JSON_KEYS) {
        if (Object.prototype.hasOwnProperty.call(node, key)) {
          return true;
        }
      }
      const rec = node as Record<string, unknown>;
      for (const key of Object.keys(rec)) {
        const child = rec[key];
        if (child !== null && typeof child === "object") {
          if (current.depth + 1 > maxDepth) return true;
          stack.push({ node: child, depth: current.depth + 1 });
        }
      }
    }
  }
  return false;
}
