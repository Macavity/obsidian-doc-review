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

describe("NoteWriter", () => {
    it("writes when the note still holds the expected text", async () => {
        const vault = vaultHolding("old");
        expect(await new NoteWriter(vault).replace(new TFile(), "old", "new")).toBe("written");
        expect(vault.text).toBe("new");
    });

    it("writes nothing when the note changed meanwhile", async () => {
        const vault = vaultHolding("edited");
        expect(await new NoteWriter(vault).replace(new TFile(), "old", "new")).toBe("stale");
        expect(vault.text).toBe("edited");
    });

    it("passes other errors on", async () => {
        const vault = { process: (): Promise<string> => Promise.reject(new Error("disk full")) };
        await expect(new NoteWriter(vault).replace(new TFile(), "a", "b")).rejects.toThrow("disk full");
    });
});
