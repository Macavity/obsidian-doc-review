// Asks for two refs to compare (commit hash, HEAD~1, branch, …).
import { Modal, type App } from "obsidian";

export class RefModal extends Modal {
    constructor(
        app: App,
        private readonly submit: (before: string, after: string) => void,
    ) {
        super(app);
    }

    override onOpen(): void {
        this.titleEl.setText("Compare two versions");
        const form = this.contentEl.createDiv("doc-review-reference-form");
        form.createEl("label", { text: "Before (commit hash, HEAD~1, branch, …)" });
        const before = form.createEl("input", { attr: { type: "text" }, value: "HEAD" });
        form.createEl("label", { text: "After (leave empty for the current file)" });
        const after = form.createEl("input", { attr: { type: "text" } });
        const go = (): void => {
            this.close();
            this.submit(before.value.trim(), after.value.trim());
        };
        form.createEl("button", { text: "Compare", cls: "mod-cta" }).addEventListener("click", go);
        this.scope.register([], "Enter", () => {
            go();
            return false;
        });
        before.focus();
    }

    override onClose(): void {
        this.contentEl.empty();
    }
}
