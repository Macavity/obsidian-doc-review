import type { App } from "obsidian";
import { describe, expect, it, vi } from "vitest";
import type { Commit } from "../domain/commits";
import { HistoryModal, historyItems } from "./HistoryModal";

const commit = (hash: string, path: string): Commit => ({ hash: `${hash}0000000`, date: "2026-03-02 09:00", author: "A", subject: `s${hash}`, path });

describe("HistoryModal", () => {
    it("lists the commits, marking the newest and earlier names", () => {
        const items = historyItems({ repo: "/r", rel: "notes/b.md", commits: [commit("1", "notes/b.md"), commit("2", "old/a.md")] });
        expect(items.map((i) => i.text)).toEqual([
            "Last commit · 2026-03-02 09:00 · s1  1000000",
            "2026-03-02 09:00 · s2  2000000 (then named a.md)",
        ]);
    });

    it("hands the chosen commit on", () => {
        const choose = vi.fn();
        const items = historyItems({ repo: "/r", rel: "a.md", commits: [commit("1", "a.md")] });
        const modal = new HistoryModal({} as App, "a", items, choose);
        expect(modal.getItems()).toEqual(items);
        expect(modal.getItemText(items[0] ?? { commit: commit("x", ""), text: "" })).toBe(items[0]?.text);
        modal.onChooseItem(items[0] ?? { commit: commit("x", ""), text: "" });
        expect(choose).toHaveBeenCalledWith(items[0]?.commit);
    });
});
