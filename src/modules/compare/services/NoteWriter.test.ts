import { TFile } from "obsidian";
import { describe, expect, it } from "vitest";
import { NoteWriter } from "./NoteWriter";

function vaultHolding(text: string) {
    const vault = {
        text,
        process: (_file: TFile, fn: (data: string) => string): Promise<string> => {
            vault.text = fn(vault.text);
            return Promise.resolve(vault.text);
        },
    };
    return vault;
}

function filesHolding(text: string | null) {
    const files = { text, readFile: (): string | null => files.text, writeFile: (_p: string, t: string): void => void (files.text = t) };
    return files;
}
const never = { process: (): Promise<string> => Promise.reject(new Error("vault must not be used")) };
const noFiles = { readFile: (): string | null => { throw new Error("files must not be used"); }, writeFile: (): void => { throw new Error("files must not be used"); } };
const vaultTarget = () => ({ kind: "vault" as const, file: new TFile() });

describe("NoteWriter", () => {
    it("writes when the note still holds the expected text", async () => {
        const vault = vaultHolding("old");
        expect(await new NoteWriter(vault, noFiles).replace(vaultTarget(), "old", "new")).toBe("written");
        expect(vault.text).toBe("new");
    });

    it("writes nothing when the note changed meanwhile", async () => {
        const vault = vaultHolding("edited");
        expect(await new NoteWriter(vault, noFiles).replace(vaultTarget(), "old", "new")).toBe("stale");
        expect(vault.text).toBe("edited");
    });

    it("writes a file by path when it still holds the expected text", async () => {
        const files = filesHolding("old");
        expect(await new NoteWriter(never, files).replace({ kind: "path", fullPath: "/wt/a.md" }, "old", "new")).toBe("written");
        expect(files.text).toBe("new");
    });

    it("writes nothing by path when the file changed or vanished", async () => {
        for (const now of ["edited", null]) {
            const files = filesHolding(now);
            expect(await new NoteWriter(never, files).replace({ kind: "path", fullPath: "/wt/a.md" }, "old", "new")).toBe("stale");
            expect(files.text).toBe(now);
        }
    });

    it("passes other errors on", async () => {
        const vault = { process: (): Promise<string> => Promise.reject(new Error("disk full")) };
        await expect(new NoteWriter(vault, noFiles).replace(vaultTarget(), "a", "b")).rejects.toThrow("disk full");
    });
});
