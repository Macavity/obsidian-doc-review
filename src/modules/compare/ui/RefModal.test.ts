import type { App } from "obsidian";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Scope } from "../../../../test/__mocks__/obsidian";
import { RefModal } from "./RefModal";

afterEach(() => document.body.empty());

describe("RefModal", () => {
    it("hands the two refs on, trimmed, from the button or Enter", () => {
        const submit = vi.fn();
        const modal = new RefModal({} as App, submit);
        modal.open();
        const [before, after] = Array.from(modal.contentEl.querySelectorAll("input"));
        expect(before?.value).toBe("HEAD");
        if (after) after.value = " main ";
        modal.contentEl.querySelector("button")?.click();
        expect(submit).toHaveBeenCalledWith("HEAD", "main");
        expect(modal.contentEl.childElementCount).toBe(0);
        modal.open();
        expect((modal.scope as unknown as Scope).keys.get("Enter")?.()).toBe(false);
        expect(submit).toHaveBeenCalledTimes(2);
    });
});
