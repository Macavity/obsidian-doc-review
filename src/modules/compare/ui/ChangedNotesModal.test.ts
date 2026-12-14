import type { App } from "obsidian";
import { describe, expect, it, vi } from "vitest";
import type { ChangedNote } from "../domain/versions";
import { ChangedNotesModal, changedNoteText } from "./ChangedNotesModal";

const modified: ChangedNote = { path: "a/b.md", status: "modified" };
const added: ChangedNote = { path: "c.md", status: "added" };
const deleted: ChangedNote = { path: "d.md", status: "deleted" };

describe("changedNoteText", () => {
    it("labels changed notes by status", () => {
        expect(changedNoteText(modified)).toBe("Modified · a/b.md");
        expect(changedNoteText(added)).toBe("Added · c.md");
        expect(changedNoteText(deleted)).toBe("Deleted · d.md");
    });
});

describe("ChangedNotesModal", () => {
    it("names the counterpart in the placeholder", () => {
        const modal = new ChangedNotesModal({} as App, "main", [modified], vi.fn());
        expect(modal.getItems()).toEqual([modified]);
        expect(modal.getItemText(modified)).toBe("Modified · a/b.md");
    });

    it("lists the notes in the given order", () => {
        const modal = new ChangedNotesModal({} as App, "main", [modified, added, deleted], vi.fn());
        expect(modal.getItems()).toEqual([modified, added, deleted]);
    });

    it("hands the chosen note on", () => {
        const choose = vi.fn();
        const modal = new ChangedNotesModal({} as App, "main", [modified, added], choose);
        modal.onChooseItem(added);
        expect(choose).toHaveBeenCalledWith(added);
    });
});
