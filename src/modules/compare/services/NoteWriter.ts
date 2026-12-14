// Writes a reverted text back to the note, unless the note changed since the comparison was built.
import type { Vault } from "obsidian";
import type { GitGateway } from "./GitGateway";
import type { EditTarget } from "./VersionReader";

/** `stale`: the note no longer holds the text the comparison was built from; nothing was written. */
export type WriteOutcome = "written" | "stale";

class StaleNote extends Error {}

export class NoteWriter {
    constructor(
        private readonly vault: Pick<Vault, "process">,
        private readonly files: Pick<GitGateway, "readFile" | "writeFile">,
    ) {}

    async replace(target: EditTarget, expected: string, text: string): Promise<WriteOutcome> {
        if (target.kind === "path") return this.replaceAt(target.fullPath, expected, text);
        try {
            await this.vault.process(target.file, (current) => {
                if (current !== expected) throw new StaleNote();
                return text;
            });
            return "written";
        } catch (e) {
            if (e instanceof StaleNote) return "stale";
            throw e;
        }
    }

    /** A file outside the vault; a missing file counts as changed. */
    private replaceAt(fullPath: string, expected: string, text: string): WriteOutcome {
        if (this.files.readFile(fullPath) !== expected) return "stale";
        this.files.writeFile(fullPath, text);
        return "written";
    }
}
