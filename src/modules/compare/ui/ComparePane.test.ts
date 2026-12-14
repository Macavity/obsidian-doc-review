import { TFile } from "obsidian";
import type { WorkspaceLeaf } from "obsidian";
import { describe, expect, it, vi } from "vitest";
import type { Comparison } from "../services/VersionReader";
import { ComparePane, COMPARE_VIEW_TYPE } from "./ComparePane";
import type { CompareView, CompareViews } from "./CompareView";

const leaf = {} as WorkspaceLeaf;
const start = { title: "note", history: { file: new TFile() } } as Comparison;

describe("ComparePane", () => {
    it("shows the comparison it was opened with", async () => {
        const destroy = vi.fn();
        const views: CompareViews = { open: (_r, comparison) => ({ comparison, destroy }) as unknown as CompareView };
        const pane = new ComparePane(leaf, views, start);
        expect(pane.getViewType()).toBe(COMPARE_VIEW_TYPE);
        expect(pane.getIcon()).toBe("diff");
        await pane.onOpen();
        expect(pane.getDisplayText()).toBe("Compare: note");
        expect(pane.contentEl.classList.contains("doc-review-pane")).toBe(true);
        await pane.onClose();
        expect(destroy).toHaveBeenCalled();
    });

    it("explains itself when restored without a comparison", async () => {
        const pane = new ComparePane(leaf, { open: vi.fn() }, null);
        expect(pane.getDisplayText()).toBe("Rendered note diff");
        await pane.onOpen();
        expect(pane.contentEl.textContent).toContain("Close this window and run the compare command again.");
        await pane.onClose();
    });
});
