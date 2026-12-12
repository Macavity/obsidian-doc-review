// The compare dialog: large, movable (drag the title bar), resizable, fills the window on double-click.
import { Modal, type App } from "obsidian";
import type { Comparison } from "../services/VersionReader";
import type { CompareView, CompareViews } from "./CompareView";

/** How far the dialog must stay inside the window when dragged left (px). */
const KEEP_VISIBLE = 80;

const px = (n: number): string => `${n}px`;

export class CompareModal extends Modal {
    private view: CompareView | null = null;

    constructor(
        app: App,
        private readonly start: Comparison,
        private readonly views: CompareViews,
        private readonly openInWindow: (comparison: Comparison) => void,
    ) {
        super(app);
    }

    override onOpen(): void {
        this.modalEl.addClass("doc-review-modal");
        this.contentEl.addClass("doc-review-modal__content");
        this.titleEl.setText(this.start.title || "Compare");
        this.titleEl.addClass("doc-review-modal__title");
        this.titleEl.setAttr(
            "title",
            "Drag the title bar to move, drag the bottom-right corner to resize, double-click the title bar to fill the window",
        );
        const toWindow = {
            label: "⧉ Open in new window",
            run: (): void => {
                const comparison = this.view?.comparison ?? this.start;
                this.close();
                this.openInWindow(comparison);
            },
        };
        this.view = this.views.open(this.contentEl, this.start, this.scope, [toWindow]);
        this.titleEl.addEventListener("mousedown", (e) => this.startDrag(e));
        this.titleEl.addEventListener("dblclick", () => {
            this.modalEl.toggleClass("doc-review-modal--maximized", !this.modalEl.hasClass("doc-review-modal--maximized"));
        });
    }

    override onClose(): void {
        this.view?.destroy();
    }

    private startDrag(e: MouseEvent): void {
        if (e.button !== 0) return;
        const m = this.modalEl;
        const r = m.getBoundingClientRect();
        const dx = e.clientX - r.left;
        const dy = e.clientY - r.top;
        const doc = m.ownerDocument;
        m.addClass("doc-review-modal--moved");
        m.setCssProps({ "--doc-review-modal-left": px(r.left), "--doc-review-modal-top": px(r.top) });
        const move = (ev: MouseEvent): void =>
            m.setCssProps({
                "--doc-review-modal-left": px(Math.max(-r.width + KEEP_VISIBLE, ev.clientX - dx)),
                "--doc-review-modal-top": px(Math.max(0, ev.clientY - dy)),
            });
        const up = (): void => {
            doc.removeEventListener("mousemove", move);
            doc.removeEventListener("mouseup", up);
        };
        doc.addEventListener("mousemove", move);
        doc.addEventListener("mouseup", up);
        e.preventDefault();
    }
}
