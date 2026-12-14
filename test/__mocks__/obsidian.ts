// Minimal stand-in for the `obsidian` runtime module; grows with the code under test.

/** Records every message shown, so tests can read what the user saw. */
export class Notice {
    static readonly shown: string[] = [];

    constructor(message: string) {
        Notice.shown.push(message);
    }
}

export type Handler = (...args: unknown[]) => unknown;

/** Key handlers by key, so a test can press a key. */
export class Scope {
    readonly keys = new Map<string, Handler>();

    register(_modifiers: string[], key: string, handler: Handler): void {
        this.keys.set(key, handler);
    }
}

/** Load / unload bookkeeping, so a test can see what is still loaded. */
export class Component {
    loaded = false;

    load(): void {
        this.loaded = true;
    }

    unload(): void {
        this.loaded = false;
    }
}

/** Renders Markdown as plain text; a `| … |` block becomes a real table, so table tools have rows to hover. */
export const MarkdownRenderer = {
    render(_app: unknown, markdown: string, el: HTMLElement): Promise<void> {
        const lines = markdown.split("\n");
        if (!lines.every((l) => l.trim().startsWith("|"))) {
            el.setText(markdown);
            return Promise.resolve();
        }
        const table = el.createEl("table");
        for (const line of lines.filter((l, i) => i !== 1)) {
            const tr = table.createEl("tr");
            for (const cell of line.trim().slice(1, -1).split("|")) tr.createEl("td", { text: cell.trim() });
        }
        return Promise.resolve();
    },
};

export class TAbstractFile {
    path = "";
    name = "";
}

export class TFile extends TAbstractFile {
    basename = "";
    extension = "";
}

export class FileSystemAdapter {
    constructor(private readonly base: string) {}

    getFullPath(path: string): string {
        return `${this.base}/${path}`;
    }
}

/** Records the event handlers by name, so a test can fire them. */
export class Events {
    readonly handlers = new Map<string, Handler>();

    on(name: string, handler: Handler): { name: string } {
        this.handlers.set(name, handler);
        return { name };
    }
}

export class Plugin {
    app: unknown;
    /** The plugin's data file (`data.json`); null until something is saved. */
    data: unknown = null;
    readonly settingTabs: unknown[] = [];
    readonly views = new Map<string, (leaf: unknown) => unknown>();
    readonly commands: Array<{ id: string; name: string; checkCallback?: (checking: boolean) => boolean; callback?: () => void }> = [];
    readonly events: unknown[] = [];

    constructor(app: unknown) {
        this.app = app;
    }

    registerEvent(ref: unknown): void {
        this.events.push(ref);
    }

    addSettingTab(tab: unknown): void {
        this.settingTabs.push(tab);
    }

    registerView(type: string, factory: (leaf: unknown) => unknown): void {
        this.views.set(type, factory);
    }

    addCommand<C extends { id: string; name: string }>(command: C): C {
        this.commands.push(command);
        return command;
    }

    loadData(): Promise<unknown> {
        return Promise.resolve(this.data);
    }

    saveData(data: unknown): Promise<void> {
        this.data = data;
        return Promise.resolve();
    }
}

/** A workspace view: `contentEl` sits inside `containerEl`, as in Obsidian. */
export class ItemView {
    readonly containerEl: HTMLElement = document.createElement("div");
    readonly contentEl: HTMLElement = this.containerEl.createDiv("view-content");
    readonly scope = new Scope();

    constructor(readonly leaf: unknown) {}

    getIcon(): string {
        return "";
    }

    onOpen(): Promise<void> {
        return Promise.resolve();
    }

    onClose(): Promise<void> {
        return Promise.resolve();
    }
}

/** A note view; `addAction` puts the button into the view's header. */
export class MarkdownView extends ItemView {
    file: TFile | null = null;
    readonly actions: HTMLElement = this.containerEl.createDiv("view-actions");

    addAction(icon: string, title: string, callback: () => unknown): HTMLElement {
        const button = this.actions.createEl("button", { attr: { "aria-label": title, "data-icon": icon } });
        button.addEventListener("click", () => callback());
        return button;
    }
}

/** The host renders the definitions; the mock only holds what the tab needs. */
export class PluginSettingTab {
    readonly containerEl: HTMLElement = document.createElement("div");

    constructor(
        readonly app: unknown,
        readonly plugin: unknown,
    ) {}
}

/** A modal with Obsidian's elements; `open` attaches it and runs `onOpen`, `close` runs `onClose` once and detaches it. */
export class Modal {
    readonly containerEl: HTMLElement = document.createElement("div");
    readonly modalEl: HTMLElement = this.containerEl.createDiv("modal");
    readonly titleEl: HTMLElement = this.modalEl.createDiv("modal-title");
    readonly contentEl: HTMLElement = this.modalEl.createDiv("modal-content");
    readonly scope = new Scope();
    isOpen = false;

    constructor(readonly app: unknown) {}

    open(): void {
        document.body.appendChild(this.containerEl);
        this.isOpen = true;
        void this.onOpen();
    }

    close(): void {
        if (!this.isOpen) return;
        this.isOpen = false;
        this.onClose();
        this.containerEl.remove();
    }

    onOpen(): Promise<void> | void {
        // subclasses build their content
    }

    onClose(): void {
        // subclasses clean up
    }
}

/** A fuzzy picker: records placeholder and instructions; a test chooses through `onChooseItem`. */
export class FuzzySuggestModal<T> extends Modal {
    placeholder = "";
    instructions: Array<{ command: string; purpose: string }> = [];

    setPlaceholder(text: string): void {
        this.placeholder = text;
    }

    setInstructions(instructions: Array<{ command: string; purpose: string }>): void {
        this.instructions = instructions;
    }

    getItems(): T[] {
        return [];
    }
}
