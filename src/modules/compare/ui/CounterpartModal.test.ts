import type { App } from "obsidian";
import { describe, expect, it, vi } from "vitest";
import type { Counterpart } from "../services/VersionReader";
import { CounterpartModal } from "./CounterpartModal";

const base: Counterpart = { version: { kind: "branch", name: "main" }, label: "main" };
const worktree: Counterpart = { version: { kind: "worktree", path: "/wt/feature", branch: "feature" }, label: "feature (worktree)" };

describe("CounterpartModal", () => {
    it("lists the counterparts in the given order", () => {
        const modal = new CounterpartModal({} as App, [base, worktree], vi.fn());
        expect(modal.getItems()).toEqual([base, worktree]);
    });

    it("shows the label of a counterpart", () => {
        const modal = new CounterpartModal({} as App, [base, worktree], vi.fn());
        expect(modal.getItemText(worktree)).toBe("feature (worktree)");
    });

    it("hands the chosen counterpart on", () => {
        const choose = vi.fn();
        const modal = new CounterpartModal({} as App, [base, worktree], choose);
        modal.onChooseItem(worktree);
        expect(choose).toHaveBeenCalledWith(worktree);
    });
});
