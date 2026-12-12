// Pick a commit of the note to compare with the current file.
import { FuzzySuggestModal, type App } from "obsidian";
import type { Commit } from "../domain/commits";
import type { NoteHistory } from "../services/VersionReader";

export interface HistoryItem {
    commit: Commit;
    text: string;
}

const fileName = (path: string): string => path.slice(path.lastIndexOf("/") + 1);

/** The picker's entries, newest first; the newest is marked, and so is a commit where the note had another name. */
export function historyItems(history: NoteHistory): HistoryItem[] {
    return history.commits.map((commit, i) => {
        const latest = i === 0 ? "Last commit · " : "";
        const renamed = commit.path !== history.rel ? ` (then named ${fileName(commit.path)})` : "";
        return { commit, text: `${latest}${commit.date} · ${commit.subject}  ${commit.hash.slice(0, 7)}${renamed}` };
    });
}

export class HistoryModal extends FuzzySuggestModal<HistoryItem> {
    constructor(
        app: App,
        note: string,
        private readonly items: readonly HistoryItem[],
        private readonly choose: (commit: Commit) => void,
    ) {
        super(app);
        this.setPlaceholder(`Pick a version of "${note}" to compare with the current file (search by date or commit message)`);
        this.setInstructions([
            { command: "↑↓", purpose: "to navigate" },
            { command: "↵", purpose: "to compare with the current file" },
            { command: "esc", purpose: "to dismiss" },
        ]);
    }

    getItems(): HistoryItem[] {
        return [...this.items];
    }

    getItemText(item: HistoryItem): string {
        return item.text;
    }

    onChooseItem(item: HistoryItem): void {
        this.choose(item.commit);
    }
}
