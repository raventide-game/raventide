import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { emblemPathData, EMBLEM_KINDS } from "../renderer/factionEmblems";
import { BUILDING_SYMBOL_KINDS, BuildingSymbol } from "../ui/buildingSymbols";
import { ICON_NAMES, Icon } from "../ui/icons";

function expectDrawings(markups: Record<string, string>): void {
  const entries = Object.entries(markups);
  for (const [key, markup] of entries) {
    expect(markup, key).toMatch(/^<svg[^>]*>/);
    expect(markup, key).toMatch(/<(path|circle|ellipse|rect)\b/);
  }
  expect(new Set(entries.map(([, markup]) => markup)).size).toBe(entries.length);
}

describe("symbol set", () => {
  it("renders a non-empty SVG for every icon and no two icons share drawing data", () => {
    expectDrawings(Object.fromEntries(ICON_NAMES.map((name) => [name, renderToStaticMarkup(createElement(Icon, { name }))])));
  });

  it("renders a non-empty SVG for every building symbol and no two share drawing data", () => {
    expectDrawings(
      Object.fromEntries(
        BUILDING_SYMBOL_KINDS.map((kind) => [kind, renderToStaticMarkup(createElement(BuildingSymbol, { kind }))])
      )
    );
  });

  it("gives every faction emblem a closed outline that no other emblem shares", () => {
    const paths = EMBLEM_KINDS.map((kind) => emblemPathData(kind));
    expect(new Set(paths).size).toBe(EMBLEM_KINDS.length);
    for (const path of paths) expect(path).toMatch(/^M[^Z]*Z$/);
  });
});
