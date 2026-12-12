import { describe, expect, it } from "vitest";
import type { Plugin as MockPlugin } from "../../test/__mocks__/obsidian";
import { createFakeApp } from "../../test/helpers/fakeApp";
import DocumentReviewPlugin from "./main";

describe("DocumentReviewPlugin", () => {
    it("wires settings and compare on load and cleans up on unload", async () => {
        const plugin = new DocumentReviewPlugin(createFakeApp("/tmp") as never, {} as never);
        plugin.onunload();
        await plugin.onload();
        const mock = plugin as unknown as MockPlugin;
        expect(mock.settingTabs).toHaveLength(1);
        expect(mock.commands).toHaveLength(4);
        await plugin.saveData({ headerButton: false });
        plugin.onunload();
    });
});
