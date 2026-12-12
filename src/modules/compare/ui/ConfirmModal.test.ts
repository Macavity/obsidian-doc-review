import type { App } from "obsidian";
import { afterEach, describe, expect, it } from "vitest";
import { ConfirmModal } from "./ConfirmModal";

afterEach(() => document.body.empty());

const press = (text: string): void => {
    Array.from(document.querySelectorAll("button"))
        .find((b) => b.textContent === text)
        ?.click();
};

describe("ConfirmModal", () => {
    it("resolves true on the OK button and false on cancel", async () => {
        const yes = ConfirmModal.ask({} as App, "Revert all", "Sure?", "Revert all");
        expect(document.querySelector(".modal-title")?.textContent).toBe("Revert all");
        press("Revert all");
        expect(await yes).toBe(true);
        const no = ConfirmModal.ask({} as App, "Revert all", "Sure?", "Revert all");
        press("Cancel");
        expect(await no).toBe(false);
    });
});
