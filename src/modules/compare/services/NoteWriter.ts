// Writes a reverted text back to the note, unless the note changed since the comparison was built.
import type { TFile, Vault } from "obsidian";

/** `stale`: the note no longer holds the text the comparison was built from; nothing was written. */
export type WriteOutcome = "written" | "stale";

class StaleNote extends Error {}

export class NoteWriter {
    constructor(private readonly vault: Pick<Vault, "process">) {}

    async replace(file: TFile, expected: string, text: string): Promise<WriteOutcome> {
        try {
            await this.vault.process(file, (current) => {
                if (current !== expected) throw new StaleNote();
                return text;
            });
            return "written";
        } catch (e) {
            if (e instanceof StaleNote) return "stale";
            throw e;
        }
    }
}
