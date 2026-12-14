// The comparison itself, shared by the modal and the separate window.
import { Component, Notice, type Scope, type TFile } from "obsidian";
import type { Block } from "../domain/blocks";
import { diffDocs, type DiffResult, type DiffRow, type DiffStats, type RowType } from "../domain/diff";
import { MARK_CLASS } from "../domain/marks";
import { applyReverts, type RevertPick } from "../domain/reverts";
import type { NoteWriter } from "../services/NoteWriter";
import type { Version } from "../domain/versions";
import type { Comparison, VersionRead } from "../services/VersionReader";
import { showFailure } from "./compareNotices";
import { jumpIndex, type JumpMemory } from "./jump";
import { layoutRows } from "./rowLayout";
import { addTableRowTools } from "./tableRowTools";
import { addVersionPicker } from "./versionPicker";

export interface MarkdownRendering {
    render(markdown: string, el: HTMLElement, sourcePath: string, component: Component): Promise<void>;
}

export interface Confirmation {
    ask(title: string, text: string, okText: string): Promise<boolean>;
}

export interface ToolbarAction {
    label: string;
    run: () => void;
}

/** Builds a compare view into `root`; the modal and the pane hold one each. */
export interface CompareViews {
    open(root: HTMLElement, comparison: Comparison, scope: Scope | null, actions: readonly ToolbarAction[]): CompareView;
}

/** When collapsed, this many unchanged blocks stay around each change. */
const CONTEXT = 2;
const FLASH_MS = 900;
const JUMP_OFFSET = 8;

const ROW_CLASS: Record<RowType, string> = {
    equal: "doc-review-row--equal",
    format: "doc-review-row--format",
    changed: "doc-review-row--changed",
    added: "doc-review-row--added",
    deleted: "doc-review-row--deleted",
};

const NO_CHANGES =
    'No content changes to show: the versions differ only in formatting, blank lines or properties. Turn on "Show formatting changes" to see formatting differences.';

const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? "" : "s"}`;

export function statText(s: DiffStats): string {
    return `${s.changed} changed · ${s.added} added · ${s.deleted} removed${s.format ? ` · ${s.format} formatting only` : ""}`;
}

/** Keys N and P jump between changes, but not while typing in a field. */
function isTyping(el: Element | null): boolean {
    if (!el) return false;
    if (el.tagName === "TEXTAREA") return true;
    if (el.tagName === "INPUT") return !/^(checkbox|radio|button)$/.test(el.getAttribute("type") ?? "text");
    return "isContentEditable" in el && el.isContentEditable === true;
}

function addButton(parent: HTMLElement, text: string, title: string | null, run: () => void): void {
    parent.createEl("button", title ? { text, attr: { title } } : { text }).addEventListener("click", run);
}

/** Wide tables and diagrams scroll horizontally; the two columns of a row scroll together. */
function syncScroll(a: HTMLElement, b: HTMLElement): void {
    let lock = false;
    const follow = (from: HTMLElement, to: HTMLElement): void =>
        from.addEventListener(
            "scroll",
            () => {
                if (lock) return;
                lock = true;
                to.scrollLeft = from.scrollLeft;
                from.win.requestAnimationFrame(() => {
                    lock = false;
                });
            },
            { passive: true },
        );
    follow(a, b);
    follow(b, a);
}

interface SideContent {
    block: Block;
    markdown: string;
}

/** What one column of a row renders: marked Markdown for changes, the plain block otherwise. */
function sideOf(block: Block | null, marked: string, plain: boolean): SideContent | null {
    return block ? { block, markdown: plain ? block.text : marked } : null;
}

/** A side's value in a version picker: the commit hash, or "" for the current file. */
function pickerValue(version: Version): string {
    return version.kind === "commit" ? version.hash : "";
}

export class CompareView {
    private component = new Component();
    private result: DiffResult;
    private showFormat = false;
    private collapse = true;
    private expanded = new Set<number>();
    private readonly picked = new Set<number>();
    private lastPick: number | null = null;
    private changed: number[] = [];
    private marks: HTMLElement[] = [];
    private jumpLast: JumpMemory | null = null;
    private statEl: HTMLElement;
    private body: HTMLElement;

    constructor(
        private readonly root: HTMLElement,
        private current: Comparison,
        scope: Scope | null,
        private readonly actions: readonly ToolbarAction[],
        private readonly renderer: MarkdownRendering,
        private readonly versions: VersionRead,
        private readonly writer: Pick<NoteWriter, "replace">,
        private readonly confirm: Confirmation,
    ) {
        this.result = diffDocs(current.before, current.after);
        [this.statEl, this.body] = this.build();
        scope?.register([], "n", () => this.onKey(1));
        scope?.register([], "p", () => this.onKey(-1));
        this.draw(false);
    }

    /** The comparison on screen (versions switched or reverted in place included). */
    get comparison(): Comparison {
        return this.current;
    }

    destroy(): void {
        this.component.unload();
        this.root.empty();
    }

    /** False stops the key from also reaching the editor. */
    private onKey(d: 1 | -1): boolean {
        if (isTyping(this.root.ownerDocument.activeElement)) return true;
        this.jump(d);
        return false;
    }

    /** Toolbar, column headers and the (empty) body; returns the stats line and the body. */
    private build(): [HTMLElement, HTMLElement] {
        this.root.addClass("doc-review-compare");
        const bar = this.root.createDiv("doc-review-compare__toolbar");
        const stats = bar.createSpan({ cls: "doc-review-compare__stats", text: statText(this.result.stats) });
        this.addToggle(bar, "Collapse unchanged", this.collapse, (on) => {
            this.collapse = on;
            this.expanded.clear();
            this.draw(false);
        });
        this.addToggle(bar, "Show formatting changes", this.showFormat, (on) => {
            this.showFormat = on;
            this.draw(false);
        });
        this.addToggle(bar, "Fit wide content", false, (on) => this.body.toggleClass("doc-review-compare__body--wide", !on));
        this.addNavigation(bar.createDiv("doc-review-compare__navigation"));
        const legend = bar.createSpan({ cls: "doc-review-compare__legend" });
        legend.createSpan({ cls: MARK_CLASS.removed, text: "Removed" });
        legend.appendText(" ");
        legend.createSpan({ cls: MARK_CLASS.added, text: "Added" });
        const head = this.root.createDiv("doc-review-compare__header");
        const left = head.createDiv({ text: this.current.leftLabel });
        const right = head.createDiv({ text: this.current.rightLabel });
        this.addPickers(left, right);
        return [stats, this.root.createDiv({ cls: ["doc-review-compare__body", "doc-review-compare__body--wide"] })];
    }

    private addToggle(bar: HTMLElement, label: string, on: boolean, change: (on: boolean) => void): void {
        const el = bar.createEl("label", { cls: "doc-review-compare__toggle" });
        const box = el.createEl("input", { attr: { type: "checkbox" } });
        box.checked = on;
        el.appendText(label);
        box.addEventListener("change", () => change(box.checked));
    }

    private addNavigation(nav: HTMLElement): void {
        addButton(nav, "↑ Previous", "Previous change (P)", () => this.jump(-1));
        addButton(nav, "↓ Next", "Next change (N)", () => this.jump(1));
        for (const a of this.actions) addButton(nav, a.label, null, a.run);
        if (!this.current.target) return;
        addButton(nav, "↩ Revert selected", "Revert the checked blocks to the left version", () => {
            void this.revert([...this.picked].map((i) => ({ i })));
        });
        addButton(nav, "↩ Revert all", "Replace the whole note with the left version", () => {
            void this.revertAll();
        });
    }

    /** Switch versions in place: left any commit, right the current file or any commit. */
    private addPickers(left: HTMLElement, right: HTMLElement): void {
        const { history, target, title } = this.current;
        if (!history) return;
        const commits = this.versions.history(history.file)?.commits ?? [];
        if (!commits.length) return;
        const leftValue = pickerValue(this.current.left);
        const rightValue = pickerValue(this.current.right);
        const pick = (l: string, r: string): Promise<boolean> => this.switchTo(history.file, title, l, r);
        addVersionPicker(left, "left", leftValue, commits, null, (v) => pick(v, rightValue));
        addVersionPicker(right, "right", rightValue, commits, target ? "Reverting edits this file" : null, (v) => pick(leftValue, v));
    }

    private async switchTo(file: TFile, title: string, left: string, right: string): Promise<boolean> {
        const loaded = await this.versions.load(file, left, right);
        if (!loaded.ok) {
            showFailure(loaded.failure, title);
            return false;
        }
        this.reload(loaded.comparison);
        return true;
    }

    private reload(comparison: Comparison): void {
        this.component.unload();
        this.root.empty();
        this.current = comparison;
        this.expanded = new Set();
        this.picked.clear();
        this.lastPick = null;
        this.result = diffDocs(comparison.before, comparison.after);
        [this.statEl, this.body] = this.build();
        this.draw(false);
    }

    private isChange(r: DiffRow): boolean {
        return r.type === "changed" || r.type === "added" || r.type === "deleted" || (this.showFormat && r.type === "format");
    }

    private draw(keepScroll: boolean): void {
        const top = this.body.scrollTop;
        const rows = this.result.rows;
        const changes = rows.map((r) => this.isChange(r));
        this.changed = changes.flatMap((c, i) => (c ? [i] : []));
        this.body.empty();
        this.component.unload();
        this.component = new Component();
        this.component.load();
        this.marks = [];
        this.jumpLast = null;
        for (const item of layoutRows(changes, this.collapse, this.expanded, CONTEXT)) {
            const row = item.kind === "row" ? rows[item.index] : undefined;
            if (item.kind === "fold") this.drawFold(item.start, item.count);
            else if (row) this.drawRow(row, item.number, item.index);
        }
        if (!this.changed.length && this.collapse) this.body.createDiv({ cls: "doc-review-fold", text: NO_CHANGES });
        if (keepScroll) this.body.scrollTop = top;
    }

    private drawFold(start: number, count: number): void {
        const fold = this.body.createDiv({ cls: "doc-review-fold", text: `⋯ Show ${plural(count, "unchanged block")}` });
        fold.addEventListener("click", () => {
            for (let k = start; k < start + count; k++) this.expanded.add(k);
            this.draw(true);
        });
    }

    private drawRow(r: DiffRow, no: number, idx: number): void {
        const type = r.type === "format" && !this.showFormat ? "equal" : r.type;
        const el = this.body.createDiv({ cls: ["doc-review-row", ROW_CLASS[type]] });
        if (no) this.marks.push(el);
        const leftCell = el.createDiv({ cls: ["doc-review-row__cell", "doc-review-row__cell--left"] });
        const rightCell = el.createDiv({ cls: ["doc-review-row__cell", "doc-review-row__cell--right"] });
        const leftMd = this.markdownIn(leftCell);
        const rightMd = this.markdownIn(rightCell);
        syncScroll(leftMd, rightMd);
        const plain = type === "equal" || type === "format";
        this.renderSide(leftCell, leftMd, sideOf(r.left, r.leftMd, plain), r, idx);
        this.renderSide(rightCell, rightMd, sideOf(r.right, r.rightMd, plain), r, idx);
        if (!no) return;
        el.createDiv({ cls: "doc-review-row__number", text: `#${no}` });
        if (this.current.target) this.addRevertTools(el, r.right ? rightCell : leftCell, idx);
    }

    /** Same container classes as Reading view, so theme and plugin styles for tables, headings, lists and callouts apply. */
    private markdownIn(cell: HTMLElement): HTMLElement {
        return cell.createDiv({ cls: ["markdown-preview-view", "markdown-rendered", "doc-review-row__markdown", ...this.current.cssClasses] });
    }

    private renderSide(cell: HTMLElement, markdownEl: HTMLElement, side: SideContent | null, row: DiffRow, idx: number): void {
        if (!side) {
            cell.addClass("doc-review-row__cell--empty");
            return;
        }
        void this.renderer.render(side.markdown, markdownEl, this.current.sourcePath, this.component).then(() => {
            if (side.block.kind !== "table" || !this.current.target || !row.tableRows) return;
            addTableRowTools(cell, markdownEl, row.tableRows, (pair) => void this.revert([{ i: idx, pair }]));
        });
    }

    private addRevertTools(el: HTMLElement, cell: HTMLElement, idx: number): void {
        const tools = cell.createDiv("doc-review-row__tools");
        addButton(tools, "↩", "Revert this block to the left version", () => void this.revert([{ i: idx }]));
        const box = el.createEl("input", {
            cls: "doc-review-row__pick",
            attr: { type: "checkbox", title: 'Select for "Revert selected" (Shift-click selects a range)' },
        });
        box.checked = this.picked.has(idx);
        box.addEventListener("click", (e) => this.pick(idx, box.checked, e.shiftKey));
    }

    private pick(idx: number, checked: boolean, range: boolean): void {
        if (range && this.lastPick !== null) {
            const from = Math.min(this.lastPick, idx);
            const to = Math.max(this.lastPick, idx);
            for (const k of this.changed) if (k >= from && k <= to) this.picked.add(k);
            this.draw(true);
        } else if (checked) this.picked.add(idx);
        else this.picked.delete(idx);
        this.lastPick = idx;
    }

    private async revert(picks: RevertPick[]): Promise<void> {
        if (!picks.length) {
            new Notice("Select the blocks to revert first.");
            return;
        }
        await this.write(applyReverts(this.current.after, this.result.rows, picks), `Reverted ${plural(picks.length, "change")}.`);
    }

    private async revertAll(): Promise<void> {
        if (!(await this.confirm.ask("Revert all", `Replace the whole note in "${this.current.rightLabel}" with the version "${this.current.leftLabel}"?`, "Revert all"))) return;
        await this.write(this.current.before, "Reverted the whole note.");
    }

    private async write(text: string, done: string): Promise<void> {
        const { target } = this.current;
        if (!target) return;
        try {
            const outcome = await this.writer.replace(target, this.current.after, text);
            if (outcome === "stale") {
                new Notice("Revert failed: the file changed after the comparison was opened; close it and compare again");
                return;
            }
        } catch (e) {
            new Notice(`Revert failed: ${e instanceof Error ? e.message : String(e)}`);
            return;
        }
        this.current = { ...this.current, after: text };
        this.result = diffDocs(this.current.before, text);
        this.picked.clear();
        this.draw(true);
        this.statEl.setText(statText(this.result.stats));
        new Notice(done);
    }

    private jump(d: 1 | -1): void {
        if (!this.marks.length) return;
        const b = this.body;
        const top = b.getBoundingClientRect().top;
        const positions = this.marks.map((m) => m.getBoundingClientRect().top - top + b.scrollTop - JUMP_OFFSET);
        const now = Date.now();
        const k = jumpIndex(d, { positions, scrollTop: b.scrollTop, maxScroll: b.scrollHeight - b.clientHeight, last: this.jumpLast, now });
        const mark = this.marks[k];
        if (!mark) return;
        const y = Math.max(0, positions[k] ?? 0);
        this.jumpLast = { k, y, t: now };
        b.scrollTo({ top: y, behavior: "smooth" });
        mark.addClass("doc-review-row--flash");
        b.win.setTimeout(() => mark.removeClass("doc-review-row--flash"), FLASH_MS);
    }
}
