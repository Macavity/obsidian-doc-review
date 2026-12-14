// The comparison in a separate window: can be moved to another screen and resized freely.
import { ItemView, type WorkspaceLeaf } from "obsidian";
import type { Comparison } from "../services/VersionReader";
import type { CompareView, CompareViews } from "./CompareView";

export const COMPARE_VIEW_TYPE = "doc-review";

export class ComparePane extends ItemView {
    private view: CompareView | null = null;

    /** `start` is the comparison to show; null when Obsidian restores the pane from a saved layout. */
    constructor(
        leaf: WorkspaceLeaf,
        private readonly views: CompareViews,
        private readonly start: Comparison | null,
    ) {
        super(leaf);
    }

    getViewType(): string {
        return COMPARE_VIEW_TYPE;
    }

    getDisplayText(): string {
        const comparison = this.view?.comparison ?? this.start;
        return comparison ? `Compare: ${comparison.title}` : "Rendered note diff";
    }

    override getIcon(): string {
        return "diff";
    }

    override onOpen(): Promise<void> {
        this.contentEl.empty();
        if (this.start) {
            this.contentEl.addClass("doc-review-pane");
            this.view = this.views.open(this.contentEl, this.start, this.scope, []);
        } else {
            this.contentEl.setText("The comparison is built when it is opened. Close this window and run the compare command again.");
        }
        return Promise.resolve();
    }

    override onClose(): Promise<void> {
        this.view?.destroy();
        return Promise.resolve();
    }
}
