// Pick what the current note is reviewed against: the base branch or another worktree.
import { FuzzySuggestModal, type App } from "obsidian";
import type { Counterpart } from "../services/VersionReader";

export class CounterpartModal extends FuzzySuggestModal<Counterpart> {
    constructor(
        app: App,
        private readonly items: readonly Counterpart[],
        private readonly choose: (counterpart: Counterpart) => void,
    ) {
        super(app);
        this.setPlaceholder("Pick what to review against");
        this.setInstructions([
            { command: "↑↓", purpose: "to navigate" },
            { command: "↵", purpose: "to pick" },
            { command: "esc", purpose: "to dismiss" },
        ]);
    }

    getItems(): Counterpart[] {
        return [...this.items];
    }

    getItemText(item: Counterpart): string {
        return item.label;
    }

    onChooseItem(item: Counterpart): void {
        this.choose(item);
    }
}
