import { describe, expect, it } from "vitest";
import { FIELD, parseLog, RECORD } from "./commits";

describe("parseLog", () => {
    it("reads hash, date, author, subject and the note's path in each commit", () => {
        const out = `${RECORD}h2${FIELD}2026-04-18 10:00${FIELD}Ann${FIELD}Rename\n\nnotes/b.md\n${RECORD}h1${FIELD}2026-03-02 09:00${FIELD}Bob${FIELD}Init\n\n`;
        expect(parseLog(out, "notes/b.md")).toEqual([
            { hash: "h2", date: "2026-04-18 10:00", author: "Ann", subject: "Rename", path: "notes/b.md" },
            { hash: "h1", date: "2026-03-02 09:00", author: "Bob", subject: "Init", path: "notes/b.md" },
        ]);
        expect(parseLog("", "x.md")).toEqual([]);
    });

    it("tolerates records with missing fields", () => {
        expect(parseLog(`${RECORD}\n`, "x.md")).toEqual([]);
        expect(parseLog(`${RECORD}h`, "x.md")).toEqual([{ hash: "h", date: "", author: "", subject: "", path: "x.md" }]);
    });
});
