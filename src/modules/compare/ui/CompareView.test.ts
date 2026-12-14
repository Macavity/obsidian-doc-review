import { TFile, type Component } from "obsidian";
import { MarkdownRenderer, Notice, Scope } from "../../../../test/__mocks__/obsidian";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Commit } from "../domain/commits";
import type { WriteOutcome } from "../services/NoteWriter";
import type { Comparison, EditTarget, Loaded, VersionRead } from "../services/VersionReader";
import { CompareView, statText } from "./CompareView";

const file = Object.assign(new TFile(), { path: "note.md", basename: "note" });
const commit = (hash: string, subject: string): Commit => ({ hash, date: "2026-03-02 09:00", author: "A", subject, path: "note.md" });

function comparison(before: string, after: string, editable = true): Comparison {
    return {
        title: "note",
        before,
        after,
        left: { kind: "commit", hash: "c1" },
        right: editable ? { kind: "file" } : { kind: "commit", hash: "c2" },
        leftLabel: "2026-03-02 09:00 · first",
        rightLabel: editable ? "Current file" : "main",
        sourcePath: "note.md",
        target: editable ? { kind: "vault", file } : null,
        history: { file },
        cssClasses: ["wide"],
    };
}

const BEFORE = ["# Title", "one", "two", "three", "four", "five", "six", "Old line here.", "| a | b |\n| --- | --- |\n| 1 | 2 |"].join("\n\n");
const AFTER = ["# Title", "one", "two", "three", "four", "five", "six", "New line here.", "| a | b |\n| --- | --- |\n| 1 | 3 |"].join("\n\n");

const sourcePaths: string[] = [];
const renderer = {
    render: (md: string, el: HTMLElement, src: string, _c: Component): Promise<void> => {
        sourcePaths.push(src);
        return MarkdownRenderer.render(null, md, el);
    },
};

interface Setup {
    view: CompareView;
    root: HTMLElement;
    scope: Scope;
    writes: string[];
    targets: EditTarget[];
    versions: VersionRead;
    /** Texts of the confirmation dialogs shown. */
    asked: string[];
}

function setup(c: Comparison, options: { outcome?: WriteOutcome | Error; confirm?: boolean; commits?: Commit[]; load?: Loaded } = {}): Setup {
    const root = document.body.createDiv();
    const scope = new Scope();
    const writes: string[] = [];
    const targets: EditTarget[] = [];
    const writer = {
        replace: (target: EditTarget, _expected: string, text: string): Promise<WriteOutcome> => {
            if (options.outcome instanceof Error) return Promise.reject(options.outcome);
            targets.push(target);
            writes.push(text);
            return Promise.resolve(options.outcome ?? "written");
        },
    };
    const versions: VersionRead = {
        history: () => (options.commits ? { repo: "/r", rel: "note.md", commits: options.commits } : null),
        load: () => Promise.resolve(options.load ?? { ok: false, failure: { code: "identical" } }),
        resolve: () => Promise.resolve({ ok: false, failure: { code: "identical" } }),
        counterparts: () => null,
        review: () => Promise.resolve({ ok: false, failure: { code: "identical" } }),
        changedNotes: () => Promise.resolve({ ok: false, failure: { code: "no-changed-notes" } }),
    };
    const asked: string[] = [];
    const confirm = { ask: (_title: string, text: string): Promise<boolean> => (asked.push(text), Promise.resolve(options.confirm ?? true)) };
    const actions = [{ label: "Extra", run: vi.fn() }];
    const view = new CompareView(root, c, scope as never, actions, renderer, versions, writer, confirm);
    return { view, root, scope, writes, targets, versions, asked };
}

const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 0));
const buttonNamed = (root: HTMLElement, text: string): HTMLButtonElement => {
    const b = Array.from(root.querySelectorAll("button")).find((x) => x.textContent === text);
    if (!b) throw new Error(`no button ${text}`);
    return b;
};
const toggle = (root: HTMLElement, label: string): HTMLInputElement => {
    const l = Array.from(root.querySelectorAll("label")).find((x) => x.textContent === label);
    const box = l?.querySelector("input");
    if (!box) throw new Error(`no toggle ${label}`);
    return box;
};

afterEach(() => {
    document.body.empty();
    Notice.shown.length = 0;
    sourcePaths.length = 0;
});

describe("CompareView", () => {
    it("shows the stats, the legend, the version names and the changed rows with context", () => {
        const { root } = setup(comparison(BEFORE, AFTER));
        expect(root.querySelector(".doc-review-compare__stats")?.textContent).toBe("2 changed · 0 added · 0 removed");
        expect(root.querySelector(".doc-review-compare__legend")?.textContent).toBe("Removed Added");
        expect(root.querySelector(".doc-review-compare__header")?.textContent).toBe("2026-03-02 09:00 · firstCurrent file");
        expect(root.querySelectorAll(".doc-review-row--changed")).toHaveLength(2);
        expect(root.querySelector(".doc-review-fold")?.textContent).toBe("⋯ Show 5 unchanged blocks");
        expect(root.querySelector(".doc-review-row__markdown")?.classList.contains("wide")).toBe(true);
        expect(root.querySelectorAll(".doc-review-row__number")[1]?.textContent).toBe("#2");
    });

    it("expands a fold, and shows every row when collapsing is turned off", () => {
        const { root } = setup(comparison(BEFORE, AFTER));
        root.querySelector<HTMLElement>(".doc-review-fold")?.click();
        expect(root.querySelectorAll(".doc-review-fold")).toHaveLength(0);
        const collapse = toggle(root, "Collapse unchanged");
        collapse.checked = true;
        collapse.dispatchEvent(new Event("change"));
        expect(root.querySelectorAll(".doc-review-fold")).toHaveLength(1);
        collapse.checked = false;
        collapse.dispatchEvent(new Event("change"));
        expect(root.querySelectorAll(".doc-review-row")).toHaveLength(9);
    });

    it("says so when only the formatting differs, and shows formatting changes on request", () => {
        const { root } = setup(comparison("| a |\n| --- |", "|  a  |\n| ----- |"));
        expect(root.querySelector(".doc-review-compare__body")?.lastElementChild?.textContent).toContain("No content changes to show");
        expect(root.querySelector(".doc-review-row--equal")).toBeNull();
        const format = toggle(root, "Show formatting changes");
        format.checked = true;
        format.dispatchEvent(new Event("change"));
        expect(root.querySelectorAll(".doc-review-row--format")).toHaveLength(1);
        expect(root.querySelector(".doc-review-compare__body--wide")).not.toBeNull();
        const fitToggle = toggle(root, "Fit wide content");
        fitToggle.checked = true;
        fitToggle.dispatchEvent(new Event("change"));
        expect(root.querySelector(".doc-review-compare__body--wide")).toBeNull();
    });

    it("marks added and removed blocks with an empty other column", () => {
        const { root } = setup(comparison("# T\n\ngone", "# T\n\nnew\n\n- item"), { outcome: "written" });
        expect(root.querySelectorAll(".doc-review-row__cell--empty")).toHaveLength(3);
        expect(root.querySelectorAll(".doc-review-row--deleted, .doc-review-row--added")).toHaveLength(3);
    });

    it("reverts one block, the checked blocks, a range, or all after confirming", async () => {
        const { root, writes } = setup(comparison(BEFORE, AFTER));
        buttonNamed(root, "↩ Revert selected").click();
        expect(Notice.shown).toEqual(["Select the blocks to revert first."]);
        root.querySelector<HTMLButtonElement>(".doc-review-row__tools button")?.click();
        await settle();
        expect(writes[0]).toContain("Old line here.");
        expect(Notice.shown.at(-1)).toBe("Reverted 1 change.");
        expect(root.querySelector(".doc-review-compare__stats")?.textContent).toBe("1 changed · 0 added · 0 removed");
        const picks = (): HTMLInputElement[] => Array.from(root.querySelectorAll<HTMLInputElement>(".doc-review-row__pick"));
        const box = picks()[0];
        if (!box) throw new Error("no pick box");
        box.checked = true;
        box.dispatchEvent(new MouseEvent("click"));
        box.checked = false;
        box.dispatchEvent(new MouseEvent("click"));
        box.checked = true;
        box.dispatchEvent(new MouseEvent("click"));
        picks()[0]?.dispatchEvent(new MouseEvent("click", { shiftKey: true }));
        buttonNamed(root, "↩ Revert selected").click();
        await settle();
        expect(writes[1]).toBe(BEFORE);
        buttonNamed(root, "↩ Revert all").click();
        await settle();
        expect(Notice.shown.at(-1)).toBe("Reverted the whole note.");
    });

    it("writes nothing when the note changed, the write failed, or revert all was cancelled", async () => {
        const stale = setup(comparison(BEFORE, AFTER), { outcome: "stale" });
        stale.root.querySelector<HTMLButtonElement>(".doc-review-row__tools button")?.click();
        await settle();
        expect(Notice.shown.at(-1)).toBe("Revert failed: the file changed after the comparison was opened; close it and compare again");
        const failing = setup(comparison(BEFORE, AFTER), { outcome: new Error("disk full") });
        failing.root.querySelector<HTMLButtonElement>(".doc-review-row__tools button")?.click();
        await settle();
        expect(Notice.shown.at(-1)).toBe("Revert failed: disk full");
        const cancelled = setup(comparison(BEFORE, AFTER), { confirm: false });
        buttonNamed(cancelled.root, "↩ Revert all").click();
        await settle();
        expect(cancelled.writes).toEqual([]);
    });

    it("names both sides before replacing the whole note", async () => {
        const { root, asked } = setup({ ...comparison(BEFORE, AFTER), leftLabel: "Current file", rightLabel: "Worktree wt [feat/x]" });
        buttonNamed(root, "↩ Revert all").click();
        await settle();
        expect(asked).toEqual(['Replace the whole note in "Worktree wt [feat/x]" with the version "Current file"?']);
    });

    it("offers no revert controls for two commits", () => {
        const { root } = setup(comparison(BEFORE, AFTER, false));
        expect(root.querySelector(".doc-review-row__tools")).toBeNull();
        expect(Array.from(root.querySelectorAll("button")).map((b) => b.textContent)).toEqual(["↑ Previous", "↓ Next", "Extra"]);
    });

    it("offers no revert controls and no edit hint without a target", () => {
        const { root } = setup({ ...comparison(BEFORE, AFTER), target: null }, { commits: [commit("c1", "first")] });
        expect(root.querySelector(".doc-review-row__tools")).toBeNull();
        expect(root.querySelector(".doc-review-row__pick")).toBeNull();
        expect(root.querySelectorAll(".doc-review-version-picker__select")).toHaveLength(2);
        expect(root.querySelector(".doc-review-version-picker__hint")).toBeNull();
    });

    it("shows the labels without pickers when there is no history", () => {
        const c: Comparison = { ...comparison(BEFORE, AFTER), leftLabel: "Branch main", rightLabel: "Worktree wt [feat]", history: null };
        const { root } = setup(c, { commits: [commit("c1", "first")] });
        expect(root.querySelector(".doc-review-version-picker__select")).toBeNull();
        expect(root.querySelector(".doc-review-compare__header")?.textContent).toBe("Branch mainWorktree wt [feat]");
    });

    it("reverts into a file outside the vault through its path target", async () => {
        const target: EditTarget = { kind: "path", fullPath: "/wt/note.md" };
        const { root, targets, writes } = setup({ ...comparison(BEFORE, AFTER), target, history: null });
        root.querySelector<HTMLButtonElement>(".doc-review-row__tools button")?.click();
        await settle();
        expect(targets).toEqual([target]);
        expect(targets[0]).toBe(target);
        expect(writes[0]).toContain("Old line here.");
    });

    it("renders for the comparison's source path", async () => {
        setup({ ...comparison(BEFORE, AFTER), sourcePath: "folder/source.md" });
        await settle();
        expect(sourcePaths.length).toBeGreaterThan(0);
        expect(new Set(sourcePaths)).toEqual(new Set(["folder/source.md"]));
    });

    it("reverts one table row from the hover button", async () => {
        const { root, writes } = setup(comparison(BEFORE, AFTER));
        await settle();
        const cell = root.querySelectorAll(".doc-review-row--changed")[1]?.querySelector(".doc-review-row__cell--right");
        const rows = cell?.querySelectorAll("tr") ?? [];
        const tools = cell?.querySelector<HTMLElement>(".doc-review-row-tools");
        rows[1]?.dispatchEvent(new MouseEvent("mouseenter"));
        expect(tools?.classList.contains("is-on")).toBe(true);
        tools?.querySelector("button")?.click();
        await settle();
        expect(writes[0]).toContain("| 1 | 2 |");
        rows[0]?.dispatchEvent(new MouseEvent("mouseenter"));
        cell?.dispatchEvent(new MouseEvent("mouseleave"));
        expect(tools?.classList.contains("is-on")).toBe(false);
    });

    it("jumps between changes with the buttons and N / P, but not while typing", () => {
        const { root, scope } = setup(comparison(BEFORE, AFTER));
        const body = root.querySelector<HTMLElement>(".doc-review-compare__body");
        if (body) body.scrollTo = vi.fn();
        buttonNamed(root, "↓ Next").click();
        expect(root.querySelector(".doc-review-row--flash")).not.toBeNull();
        expect(scope.keys.get("p")?.()).toBe(false);
        const field = root.createEl("input", { attr: { type: "text" } });
        field.focus();
        expect(scope.keys.get("n")?.()).toBe(true);
        field.setAttribute("type", "checkbox");
        expect(scope.keys.get("n")?.()).toBe(false);
        root.createEl("textarea").focus();
        expect(scope.keys.get("n")?.()).toBe(true);
        const editable = root.createDiv({ attr: { contenteditable: "true", tabindex: "0" } });
        editable.focus();
        expect(scope.keys.get("n")?.()).toBe(!!editable.isContentEditable);
    });

    it("does nothing on a jump without changes", () => {
        const { root } = setup(comparison("same", "same"));
        buttonNamed(root, "↓ Next").click();
        expect(root.querySelector(".doc-review-row--flash")).toBeNull();
    });

    it("switches versions in place, and puts the picker back when that fails", async () => {
        const next = comparison("# Title\n\nother", AFTER);
        const ok = setup(comparison(BEFORE, AFTER), { commits: [commit("c1", "first"), commit("c2", "second")], load: { ok: true, comparison: next } });
        const selects = ok.root.querySelectorAll("select");
        expect(selects).toHaveLength(2);
        expect(ok.root.querySelector(".doc-review-version-picker__hint")?.textContent).toBe("Reverting edits this file");
        const left = selects[0];
        if (!left) throw new Error("no picker");
        left.value = "c2";
        left.dispatchEvent(new Event("change"));
        await settle();
        expect(ok.view.comparison).toBe(next);
        const failing = setup(comparison(BEFORE, AFTER), { commits: [commit("c1", "first")] });
        const right = failing.root.querySelectorAll("select")[1];
        if (!right) throw new Error("no picker");
        right.value = "c1";
        right.dispatchEvent(new Event("change"));
        await settle();
        expect(Notice.shown).toEqual(["The two versions are identical."]);
        expect(right.value).toBe("");
    });

    it("empties its root when destroyed", () => {
        const { view, root } = setup(comparison(BEFORE, AFTER));
        view.destroy();
        expect(root.childElementCount).toBe(0);
    });
});

describe("statText", () => {
    it("mentions formatting changes only when there are some", () => {
        expect(statText({ equal: 0, format: 2, changed: 1, added: 0, deleted: 3 })).toBe("1 changed · 0 added · 3 removed · 2 formatting only");
    });
});
