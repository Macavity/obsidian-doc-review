import type { Plugin as ObsidianPlugin } from "obsidian";
import { Notice, Plugin } from "../../../test/__mocks__/obsidian";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeApp, noteFile, type FakeApp } from "../../../test/helpers/fakeApp";
import { makeRepo, type TestRepo } from "../../../test/helpers/gitRepo";
import { wireCompare } from "./compare";

let repo: TestRepo;
let app: FakeApp;
let plugin: Plugin;
let headerButton = true;

const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 0));
const modalOpen = (): boolean => document.querySelector(".doc-review-modal") !== null;
const command = (id: string) => plugin.commands.find((c) => c.id === id)?.checkCallback;

beforeEach(() => {
    repo = makeRepo();
    app = createFakeApp(repo.dir);
    plugin = new Plugin(app);
    headerButton = true;
});

afterEach(() => {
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
    it("registers the view and three commands that need an active Markdown note", () => {
        wire();
        expect(plugin.views.has("doc-review")).toBe(true);
        expect(plugin.commands.map((c) => c.id)).toEqual(["compare-with-last-commit", "compare-with-commit", "compare-two-versions"]);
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

    it("picks a commit from the history, also from the file menu", () => {
        wire();
        repo.write("committed.md", "# One changed\n");
        app.workspace.active = noteFile("committed.md");
        command("compare-with-commit")?.(false);
        const picker = document.querySelector(".modal");
        expect(picker).not.toBeNull();
        const items: Array<(item: { setTitle(): unknown }) => void> = [];
        const menu = { addItem: (cb: (item: unknown) => void) => items.push(cb) };
        const onMenu = app.workspace.handlers.get("file-menu");
        onMenu?.(menu, {});
        onMenu?.(menu, noteFile("image.png"));
        expect(items).toHaveLength(0);
        onMenu?.(menu, noteFile("committed.md"));
        let click: () => void = () => undefined;
        const item = { setTitle: () => item, setIcon: () => item, onClick: (cb: () => void) => ((click = cb), item) };
        items[0]?.(item);
        click();
        expect(document.querySelectorAll(".modal")).toHaveLength(2);
    });

    it("compares two refs typed into the dialog", async () => {
        wire();
        app.workspace.active = noteFile("committed.md");
        command("compare-two-versions")?.(false);
        const input = document.querySelectorAll("input")[1];
        if (input) input.value = "nope";
        document.querySelector<HTMLButtonElement>(".doc-review-reference-form button")?.click();
        await settle();
        expect(Notice.shown[0]).toMatch(/^Compare failed: fatal: /);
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

