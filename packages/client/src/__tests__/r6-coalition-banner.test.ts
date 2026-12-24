import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CoalitionBanner } from "../ui/CoalitionBanner";

describe("coalition banner", () => {
  it("names the coalition leader in a status region", () => {
    const markup = renderToStaticMarkup(createElement(CoalitionBanner, { leaderName: "Clan Two" }));
    expect(markup).toContain('data-testid="coalition-banner"');
    expect(markup).toContain('role="status"');
    expect(markup).toContain("Coalition led by Clan Two");
  });
});
