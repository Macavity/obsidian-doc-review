import { TFile, type App } from "obsidian";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Comparison } from "../services/VersionReader";
import { CompareModal } from "./CompareModal";
import type { CompareView, CompareViews, ToolbarAction } from "./CompareView";

const app = {} as App;
const start: Comparison = {
    title: "",
    before: "a",
    after: "b",
    left: { kind: "commit", hash: "c1" },
    right: { kind: "file" },
    leftLabel: "HEAD",
    rightLabel: "Current file",
    sourcePath: "",
    target: { kind: "vault", file: new TFile() },
    history: { file: new TFile() },
    cssClasses: [],
};

function views(): { views: CompareViews; actions: ToolbarAction[]; destroy: ReturnType<typeof vi.fn> } {
    const actions: ToolbarAction[] = [];
    const destroy = vi.fn();
    return {
        actions,
        destroy,
        views: {
            open: (_root, comparison, _scope, toolbar) => {
                actions.push(...toolbar);
                return { comparison, destroy } as unknown as CompareView;
            },
        },
    };
}

afterEach(() => document.body.empty());

describe("CompareModal", () => {
    it("opens the view with an 'open in new window' action that closes the dialog", () => {
        const v = views();
        const toWindow = vi.fn();
        const modal = new CompareModal(app, start, v.views, toWindow);
        modal.open();
        expect(modal.titleEl.textContent).toBe("Compare");
        expect(modal.modalEl.classList.contains("doc-review-modal")).toBe(true);
        v.actions[0]?.run();
        expect(toWindow).toHaveBeenCalledWith(start);
        expect(v.destroy).toHaveBeenCalled();
    });

    it("fills the window on double-click and moves with the title bar", () => {
        const modal = new CompareModal(app, { ...start, title: "note" }, views().views, vi.fn());
        modal.open();
        modal.titleEl.dispatchEvent(new MouseEvent("dblclick"));
        expect(modal.modalEl.classList.contains("doc-review-modal--maximized")).toBe(true);
        modal.titleEl.dispatchEvent(new MouseEvent("mousedown", { button: 2 }));
        expect(modal.modalEl.classList.contains("doc-review-modal--moved")).toBe(false);
        modal.titleEl.dispatchEvent(new MouseEvent("mousedown", { button: 0, clientX: 10, clientY: 10 }));
        document.dispatchEvent(new MouseEvent("mousemove", { clientX: 50, clientY: 40 }));
        expect(modal.modalEl.classList.contains("doc-review-modal--moved")).toBe(true);
        expect(modal.modalEl.getAttribute("style")).toContain("--doc-review-modal-top: 30px");
        document.dispatchEvent(new MouseEvent("mouseup"));
        document.dispatchEvent(new MouseEvent("mousemove", { clientX: 90, clientY: 90 }));
        expect(modal.modalEl.getAttribute("style")).toContain("--doc-review-modal-top: 30px");
    });
});
