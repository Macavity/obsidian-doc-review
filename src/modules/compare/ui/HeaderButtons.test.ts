import { TFile } from "obsidian";
import { MarkdownView } from "../../../../test/__mocks__/obsidian";
import { describe, expect, it, vi } from "vitest";
import { HeaderButtons } from "./HeaderButtons";

describe("HeaderButtons", () => {
    it("adds one button per note view, removes them when turned off, and reviews the note", () => {
        const view = new MarkdownView({});
        const other = { view: {} };
        const workspace = { getLeavesOfType: () => [{ view }, other] } as never;
        const open = vi.fn();
        const buttons = new HeaderButtons(workspace, open);
        buttons.update({ headerButton: true });
        buttons.update({ headerButton: true });
        expect(view.actions.childElementCount).toBe(1);
        expect(view.actions.querySelector("button")?.getAttribute("aria-label")).toBe("Review changes");
        view.actions.querySelector("button")?.click();
        expect(open).not.toHaveBeenCalled();
        view.file = new TFile();
        view.actions.querySelector("button")?.click();
        expect(open).toHaveBeenCalledWith(view.file);
        buttons.update({ headerButton: false });
        expect(view.actions.childElementCount).toBe(0);
        buttons.update({ headerButton: true });
        buttons.removeAll();
        expect(view.actions.childElementCount).toBe(0);
    });
});
