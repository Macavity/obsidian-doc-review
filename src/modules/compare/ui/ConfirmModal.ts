// A yes/no question before a change that replaces much of a note.
import { Modal, type App } from "obsidian";

export class ConfirmModal extends Modal {
    private confirmed = false;

    private constructor(
        app: App,
        private readonly text: string,
        private readonly okText: string,
        private readonly answer: (ok: boolean) => void,
    ) {
        super(app);
    }

    /** Resolves true when the user confirms, false on cancel or close. */
    static ask(app: App, title: string, text: string, okText: string): Promise<boolean> {
        return new Promise((resolve) => {
            const modal = new ConfirmModal(app, text, okText, resolve);
            modal.titleEl.setText(title);
            modal.open();
        });
    }

    override onOpen(): void {
        this.contentEl.createEl("p", { text: this.text });
        const buttons = this.contentEl.createDiv("doc-review-confirm__buttons");
        buttons.createEl("button", { text: "Cancel" }).addEventListener("click", () => this.close());
        buttons.createEl("button", { text: this.okText, cls: "mod-warning" }).addEventListener("click", () => {
            this.confirmed = true;
            this.close();
        });
    }

    override onClose(): void {
        this.answer(this.confirmed);
    }
}
