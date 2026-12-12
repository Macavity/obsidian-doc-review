import { describe, expect, it } from "vitest";
import { findNewerObsidianApis } from "./helpers/obsidianSince";

const TIMEOUT = 120_000;

describe("findNewerObsidianApis on overloaded APIs", () => {
    it("judges a call by the overload it resolves to", () => {
        const found = findNewerObsidianApis({
            minAppVersion: "1.15.0",
            rootNames: ["virtual/on.ts"],
            virtualFiles: {
                "virtual/on.ts": [
                    `import type { Workspace } from "obsidian";`,
                    `export const old = (w: Workspace) => w.on("layout-change", () => undefined);`,
                    `export const newer = (w: Workspace) => w.on("property-menu", () => undefined);`,
                ].join("\n"),
            },
        });
        expect(found).toEqual([{ file: "virtual/on.ts", line: 3, symbol: "Workspace.on", since: "1.16.0" }]);
    }, TIMEOUT);
});
