// Pick a note that changed against the counterpart, to review it.
import { FuzzySuggestModal, type App } from "obsidian";
import type { ChangedNote } from "../domain/versions";

const STATUS_LABELS: Record<ChangedNote["status"], string> = {
    modified: "Modified",
    added: "Added",
    deleted: "Deleted",
};

export function changedNoteText(note: ChangedNote): string {
    return `${STATUS_LABELS[note.status]} · ${note.path}`;
}

export class ChangedNotesModal extends FuzzySuggestModal<ChangedNote> {
    constructor(
        app: App,
        counterpart: string,
        private readonly notes: readonly ChangedNote[],
        private readonly choose: (note: ChangedNote) => void,
    ) {
        super(app);
        this.setPlaceholder(`Changed notes against ${counterpart} (pick one to review)`);
        this.setInstructions([
            { command: "↑↓", purpose: "to navigate" },
            { command: "↵", purpose: "to review" },
            { command: "esc", purpose: "to dismiss" },
        ]);
    }

    getItems(): ChangedNote[] {
        return [...this.notes];
    }

    getItemText(item: ChangedNote): string {
        return changedNoteText(item);
    }

    onChooseItem(item: ChangedNote): void {
        this.choose(item);
    }
}
