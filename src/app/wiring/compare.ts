import { FileSystemAdapter, MarkdownRenderer, TFile, type App, type Plugin, type Vault } from "obsidian";
import type { Settings } from "../../modules/settings/exports";
import { GitGateway } from "../../modules/compare/services/GitGateway";
import { NoteWriter } from "../../modules/compare/services/NoteWriter";
import { VersionReader, type Comparison, type FullPaths, type Loaded, type VersionRead } from "../../modules/compare/services/VersionReader";
import { CompareModal } from "../../modules/compare/ui/CompareModal";
import { ComparePane, COMPARE_VIEW_TYPE } from "../../modules/compare/ui/ComparePane";
import { CompareView, type CompareViews, type Confirmation, type MarkdownRendering } from "../../modules/compare/ui/CompareView";
import { showFailure } from "../../modules/compare/ui/compareNotices";
import { ConfirmModal } from "../../modules/compare/ui/ConfirmModal";
import { HeaderButtons } from "../../modules/compare/ui/HeaderButtons";
import { HistoryModal, historyItems } from "../../modules/compare/ui/HistoryModal";
import { RefModal } from "../../modules/compare/ui/RefModal";

export interface CompareWiring {
    refreshHeaderButtons(): void;
    unload(): void;
}

/** Share of the screen the separate window takes. */
const POPOUT_WIDTH = 0.92;
const POPOUT_HEIGHT = 0.9;

function fullPaths(vault: Vault): FullPaths {
    return {
        getFullPath: (path) => (vault.adapter instanceof FileSystemAdapter ? vault.adapter.getFullPath(path) : path),
    };
}

/** The size option of openPopoutLeaf may not apply: resize the new window directly (the OS keeps it on screen). */
function fitToScreen(win: Window): void {
    const { availWidth, availHeight } = win.screen;
    const width = Math.round(availWidth * POPOUT_WIDTH);
    const height = Math.round(availHeight * POPOUT_HEIGHT);
    win.resizeTo(width, height);
    win.moveTo(Math.round((availWidth - width) / 2), Math.round((availHeight - height) / 2));
}

/** What the commands, the file menu and the header button do. */
class CompareActions {
    private pending: Comparison | null = null;

    constructor(
        private readonly app: App,
        private readonly reader: VersionRead,
        private readonly views: CompareViews,
    ) {}

    /** Compares two refs as typed (empty `refB`: the current file). */
    async compareFile(file: TFile, refA: string, refB: string): Promise<void> {
        this.show(file, await this.reader.resolve(file, refA, refB));
    }

    /** The commit picker; a note without commits gets a notice instead. */
    history(file: TFile): void {
        const history = this.reader.history(file);
        if (!history?.commits.length) {
            showFailure({ code: "no-commits" }, file.basename);
            return;
        }
        new HistoryModal(this.app, file.basename, historyItems(history), (commit) => {
            void this.reader.load(file, commit.hash, "").then((loaded) => this.show(file, loaded));
        }).open();
    }

    askRefs(file: TFile): void {
        new RefModal(this.app, (before, after) => void this.compareFile(file, before, after)).open();
    }

    openCompare(comparison: Comparison): void {
        new CompareModal(this.app, comparison, this.views, (c) => void this.openPopout(c)).open();
    }

    /** Opens the comparison in a separate window; the pane picks it up through `takePending`. */
    async openPopout(comparison: Comparison): Promise<void> {
        this.pending = comparison;
        const leaf = this.app.workspace.openPopoutLeaf({ size: { width: 1800, height: 1050 } });
        await leaf.setViewState({ type: COMPARE_VIEW_TYPE, active: true });
        this.pending = null;
        const win = leaf.view.containerEl.win;
        if (win !== window) fitToScreen(win);
    }

    /** The comparison a new pane shows (once); null for a pane restored from a saved layout. */
    takePending(): Comparison | null {
        const comparison = this.pending;
        this.pending = null;
        return comparison;
    }

    private show(file: TFile, loaded: Loaded): void {
        if (loaded.ok) this.openCompare(loaded.comparison);
        else showFailure(loaded.failure, file.basename);
    }
}

function activeNote(app: App): TFile | null {
    const file = app.workspace.getActiveFile();
    return file && file.extension === "md" ? file : null;
}

function registerCommands(plugin: Plugin, actions: CompareActions): void {
    const onActiveNote =
        (run: (file: TFile) => void) =>
        (checking: boolean): boolean => {
            const file = activeNote(plugin.app);
            if (!file) return false;
            if (!checking) run(file);
            return true;
        };
    plugin.addCommand({
        id: "compare-with-last-commit",
        name: "Compare current note with last commit",
        checkCallback: onActiveNote((f) => void actions.compareFile(f, "HEAD", "")),
    });
    plugin.addCommand({
        id: "compare-with-commit",
        name: "Compare current note with a commit…",
        checkCallback: onActiveNote((f) => actions.history(f)),
    });
    plugin.addCommand({
        id: "compare-two-versions",
        name: "Compare two versions of current note…",
        checkCallback: onActiveNote((f) => actions.askRefs(f)),
    });
}

function registerFileMenu(plugin: Plugin, actions: CompareActions): void {
    plugin.registerEvent(
        plugin.app.workspace.on("file-menu", (menu, file) => {
            if (!(file instanceof TFile) || file.extension !== "md") return;
            menu.addItem((item) => item.setTitle("Compare with a commit…").setIcon("git-compare").onClick(() => actions.history(file)));
        }),
    );
}

/** The compare views, built on the reader, the writer and Obsidian's renderer. */
function compareViews(app: App, reader: VersionRead, git: GitGateway): CompareViews {
    const writer = new NoteWriter(app.vault, git);
    const renderer: MarkdownRendering = { render: (markdown, el, sourcePath, component) => MarkdownRenderer.render(app, markdown, el, sourcePath, component) };
    const confirm: Confirmation = { ask: (title, text, okText) => ConfirmModal.ask(app, title, text, okText) };
    return { open: (root, comparison, scope, toolbar) => new CompareView(root, comparison, scope, toolbar, renderer, reader, writer, confirm) };
}

export function wireCompare(plugin: Plugin, settings: { current(): Readonly<Settings> }): CompareWiring {
    const { app } = plugin;
    const git = new GitGateway();
    const reader = new VersionReader(git, app.vault, fullPaths(app.vault), app.metadataCache, () => settings.current().baseBranch);
    const views = compareViews(app, reader, git);
    const actions = new CompareActions(app, reader, views);
    plugin.registerView(COMPARE_VIEW_TYPE, (leaf) => new ComparePane(leaf, views, actions.takePending()));
    registerCommands(plugin, actions);
    registerFileMenu(plugin, actions);
    const buttons = new HeaderButtons(app.workspace, (file) => actions.history(file));
    const refresh = (): void => buttons.update(settings.current());
    app.workspace.onLayoutReady(refresh);
    plugin.registerEvent(app.workspace.on("layout-change", refresh));
    return { refreshHeaderButtons: refresh, unload: () => buttons.removeAll() };
}
