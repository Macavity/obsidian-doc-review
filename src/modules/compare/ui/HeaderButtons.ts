// An optional "compare with a commit" button in each note's header.
import { MarkdownView, type TFile, type Workspace } from "obsidian";
import type { Settings } from "../../settings/exports";

export class HeaderButtons {
    private readonly buttons = new WeakMap<MarkdownView, HTMLElement>();

    constructor(
        private readonly workspace: Pick<Workspace, "getLeavesOfType">,
        private readonly open: (file: TFile) => void,
    ) {}

    /** Adds the button to every open note, or removes it when the setting is off. */
    update(settings: Readonly<Pick<Settings, "headerButton">>): void {
        for (const view of this.views()) {
            if (!settings.headerButton) this.remove(view);
            else if (!this.buttons.has(view)) this.add(view);
        }
    }

    removeAll(): void {
        for (const view of this.views()) this.remove(view);
    }

    private views(): MarkdownView[] {
        return this.workspace.getLeavesOfType("markdown").flatMap((leaf) => (leaf.view instanceof MarkdownView ? [leaf.view] : []));
    }

    private add(view: MarkdownView): void {
        const button = view.addAction("git-compare", "Compare with a commit", () => {
            if (view.file) this.open(view.file);
        });
        this.buttons.set(view, button);
    }

    private remove(view: MarkdownView): void {
        this.buttons.get(view)?.remove();
        this.buttons.delete(view);
    }
}
