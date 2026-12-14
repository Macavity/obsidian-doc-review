import type { Plugin as ObsidianPlugin } from "obsidian";
import { FileSystemAdapter, Notice, Plugin } from "../../../test/__mocks__/obsidian";
import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeApp, noteFile, type FakeApp } from "../../../test/helpers/fakeApp";
import { makeRepo, type TestRepo } from "../../../test/helpers/gitRepo";
import { ChangedNotesModal } from "../../modules/compare/ui/ChangedNotesModal";
import { CounterpartModal } from "../../modules/compare/ui/CounterpartModal";
import { wireCompare } from "./compare";

let repo: TestRepo;
let app: FakeApp;
let plugin: Plugin;
let headerButton = true;

const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 0));
const modalOpen = (): boolean => document.querySelector(".doc-review-modal") !== null;
const command = (id: string) => plugin.commands.find((c) => c.id === id)?.checkCallback;
const run = (id: string): void => {
    const c = plugin.commands.find((x) => x.id === id);
    if (c?.callback) c.callback();
    else c?.checkCallback?.(false);
};
let worktrees: string[] = [];

/** The repository on a branch `topic` next to `main`, with an unsaved edit of `committed.md`. */
function onTopicBranch(): void {
    repo.git("branch", "-M", "main");
    repo.git("checkout", "-q", "-b", "topic");
    repo.write("committed.md", "# One changed\n");
}

function addWorktree(branch: string): void {
    const dir = join(realpathSync(mkdtempSync(join(tmpdir(), "doc-review-wt-"))), "wt");
    repo.git("worktree", "add", "-q", "-b", branch, dir);
    worktrees.push(dir);
}

/** Catches the modal a command opens, instead of rendering it. */
function captured<T>(modal: { prototype: { open(): void } }): { opened: () => T | undefined } {
    let last: T | undefined;
    vi.spyOn(modal.prototype, "open").mockImplementation(function (this: unknown) {
        last = this as T;
    });
    return { opened: () => last };
}

beforeEach(() => {
    repo = makeRepo();
    app = createFakeApp(repo.dir);
    plugin = new Plugin(app);
    headerButton = true;
});

afterEach(() => {
    for (const dir of worktrees) rmSync(join(dir, ".."), { recursive: true, force: true });
    worktrees = [];
    repo.remove();
    document.body.empty();
    Notice.shown.length = 0;
    vi.restoreAllMocks();
});

function wire() {
    const wiring = wireCompare(plugin as unknown as ObsidianPlugin, { current: () => ({ headerButton, baseBranch: "main" }) });
    app.workspace.viewFactory = plugin.views.get("doc-review") ?? null;
    return wiring;
}

describe("wireCompare", () => {
    it("registers the view and the commands; the note commands need an active Markdown note", () => {
        wire();
        expect(plugin.views.has("doc-review")).toBe(true);
        expect(plugin.commands.map((c) => c.id)).toEqual(["review-current-note", "review-changed-notes", "compare-with-last-commit", "compare-with-commit"]);
        expect(plugin.commands.map((c) => c.name).slice(0, 2)).toEqual(["Review changes of current note", "Review changed notes…"]);
        expect(command("review-current-note")?.(true)).toBe(false);
        app.workspace.active = noteFile("committed.md");
        expect(command("review-current-note")?.(true)).toBe(true);
        app.workspace.active = null;
        expect(command("compare-with-commit")?.(true)).toBe(false);
        app.workspace.active = noteFile("image.png");
        expect(command("compare-with-commit")?.(true)).toBe(false);
        app.workspace.active = noteFile("committed.md");
        expect(command("compare-with-commit")?.(true)).toBe(true);
    });

    it("shows a friendly notice for an uncommitted note, without a console error", async () => {
        wire();
        const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
        app.workspace.active = noteFile("new.md");
        command("compare-with-last-commit")?.(false);
        await settle();
        expect(Notice.shown).toEqual(['"new" has no commits in a git repository, so there is no version to compare with.']);
        expect(errors).not.toHaveBeenCalled();
        expect(modalOpen()).toBe(false);
        command("compare-with-commit")?.(false);
        expect(Notice.shown).toHaveLength(2);
    });

    it("opens the comparison of a committed note, and from there a separate window", async () => {
        wire();
        repo.write("committed.md", "# One changed\n");
        app.workspace.active = noteFile("committed.md");
        command("compare-with-last-commit")?.(false);
        await settle();
        expect(Notice.shown).toEqual([]);
        expect(modalOpen()).toBe(true);
        const resizeTo = vi.fn();
        const moveTo = vi.fn();
        app.workspace.popoutWindow = { screen: { availWidth: 1000, availHeight: 500 }, resizeTo, moveTo };
        Array.from(document.querySelectorAll("button"))
            .find((b) => b.textContent === "⧉ Open in new window")
            ?.click();
        await settle();
        expect(modalOpen()).toBe(false);
        expect(resizeTo).toHaveBeenCalledWith(920, 450);
        expect(moveTo).toHaveBeenCalledWith(40, 25);
        const restored = plugin.views.get("doc-review")?.({}) as { getDisplayText(): string };
        expect(restored.getDisplayText()).toBe("Rendered note diff");
    });

    it("picks a commit from the history, and reviews from the file menu", async () => {
        wire();
        repo.write("committed.md", "# One changed\n");
        app.workspace.active = noteFile("committed.md");
        command("compare-with-commit")?.(false);
        const picker = document.querySelector(".modal");
        expect(picker).not.toBeNull();
        const items: Array<(item: unknown) => void> = [];
        const menu = { addItem: (cb: (item: unknown) => void) => items.push(cb) };
        const onMenu = app.workspace.handlers.get("file-menu");
        onMenu?.(menu, {});
        onMenu?.(menu, noteFile("image.png"));
        expect(items).toHaveLength(0);
        onMenu?.(menu, noteFile("committed.md"));
        const titles: string[] = [];
        let click: () => void = () => undefined;
        const item = { setTitle: (t: string) => (titles.push(t), item), setIcon: () => item, onClick: (cb: () => void) => ((click = cb), item) };
        for (const add of items) add(item);
        expect(titles).toEqual(["Review changes…"]);
        click();
        await settle();
        expect(Notice.shown).toEqual(["Nothing to review: the vault is on the base branch and the repository has no other worktree."]);
    });

    it("reviews the current note directly when there is one counterpart", async () => {
        wire();
        onTopicBranch();
        app.workspace.active = noteFile("committed.md");
        run("review-current-note");
        await settle();
        expect(Notice.shown).toEqual([]);
        expect(modalOpen()).toBe(true);
    });

    it("asks for the counterpart first when there are several", async () => {
        wire();
        onTopicBranch();
        addWorktree("other");
        const picker = captured<CounterpartModal>(CounterpartModal);
        app.workspace.active = noteFile("committed.md");
        run("review-current-note");
        const modal = picker.opened();
        expect(modal?.getItems().map((c) => c.version.kind)).toEqual(["branch", "worktree"]);
        expect(modalOpen()).toBe(false);
        const base = modal?.getItems()[0];
        if (base) modal?.onChooseItem(base);
        await settle();
        expect(modalOpen()).toBe(true);
    });

    it("says there is nothing to review on the base branch without other worktrees", () => {
        wire();
        repo.git("branch", "-M", "main");
        app.workspace.active = noteFile("committed.md");
        run("review-current-note");
        expect(Notice.shown).toEqual(["Nothing to review: the vault is on the base branch and the repository has no other worktree."]);
    });

    it("says the vault is not in a repository", () => {
        const outside = realpathSync(mkdtempSync(join(tmpdir(), "doc-review-plain-")));
        worktrees.push(join(outside, "x"));
        (app as unknown as { vault: { adapter: unknown } }).vault.adapter = new FileSystemAdapter(outside);
        wire();
        app.workspace.active = noteFile("committed.md");
        run("review-current-note");
        run("review-changed-notes");
        expect(Notice.shown).toEqual(["This note is not in a git repository.", "This note is not in a git repository."]);
    });

    it("shows a notice when the review finds nothing to compare", async () => {
        wire();
        repo.git("branch", "-M", "main");
        repo.git("checkout", "-q", "-b", "topic");
        app.workspace.active = noteFile("committed.md");
        run("review-current-note");
        await settle();
        expect(Notice.shown).toEqual(["The two versions are identical."]);
        expect(modalOpen()).toBe(false);
    });

    it("lists changed notes without an active note and reviews the picked one", async () => {
        wire();
        onTopicBranch();
        const picker = captured<ChangedNotesModal>(ChangedNotesModal);
        expect(app.workspace.getActiveFile()).toBeNull();
        run("review-changed-notes");
        await settle();
        const modal = picker.opened();
        expect(modal?.getItems().map((n) => n.path)).toContain("committed.md");
        const note = modal?.getItems().find((n) => n.path === "committed.md");
        if (note) modal?.onChooseItem(note);
        await settle();
        expect(Notice.shown).toEqual([]);
        expect(modalOpen()).toBe(true);
    });

    it("asks for the counterpart when listing changed notes", () => {
        wire();
        onTopicBranch();
        addWorktree("other");
        const picker = captured<CounterpartModal>(CounterpartModal);
        run("review-changed-notes");
        expect(picker.opened()?.getItems()).toHaveLength(2);
    });

    it("shows a notice when the changed notes cannot be listed", async () => {
        wire();
        repo.git("branch", "-M", "trunk");
        run("review-changed-notes");
        await settle();
        expect(Notice.shown).toEqual(['Base branch "main" does not exist. Set it in the Document Review settings.']);
    });

    it("keeps the header buttons in step with the setting and removes them on unload", () => {
        const view = { addAction: vi.fn(() => document.createElement("button")) };
        app.workspace.leaves = [{ view }];
        const wiring = wire();
        wiring.refreshHeaderButtons();
        app.workspace.handlers.get("layout-change")?.();
        headerButton = false;
        wiring.refreshHeaderButtons();
        wiring.unload();
        expect(plugin.events).toHaveLength(2);
    });

    it("uses the vault path itself when the vault is not on the file system", async () => {
        (app as unknown as { vault: { adapter: unknown } }).vault.adapter = {};
        wire();
        app.workspace.active = noteFile("committed.md");
        command("compare-with-last-commit")?.(false);
        await settle();
        expect(Notice.shown).toEqual(["This note is not in a git repository."]);
    });
});

