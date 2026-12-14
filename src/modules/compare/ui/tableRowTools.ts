// Changed tables: hovering a row shows a button that reverts that row only, in the column's left margin.
import type { TablePair } from "../domain/tables";

/** `pairs` index of the rendered table row `k`: the separator line is pair 1, so body rows sit one further. */
const pairOfRow = (k: number): number => (k === 0 ? 0 : k + 1);

export function addTableRowTools(cell: HTMLElement, markdownEl: HTMLElement, pairs: readonly TablePair[], revertPair: (pair: number) => void): void {
    const table = markdownEl.querySelector("table");
    if (!table) return;
    const tools = cell.createDiv("doc-review-row-tools");
    let current: number | null = null;
    tools.createEl("button", { text: "↩", attr: { title: "Revert only this row to the left version" } }).addEventListener("click", () => {
        if (current !== null) revertPair(current);
    });
    Array.from(table.rows).forEach((tr, k) => {
        tr.addEventListener("mouseenter", () => {
            current = pairOfRow(k);
            const pair = pairs[current];
            const on = pair !== undefined && !pair.same;
            tools.toggleClass("is-on", on);
            if (on) tools.setCssProps({ "--doc-review-row-tools-top": `${tr.getBoundingClientRect().top - cell.getBoundingClientRect().top}px` });
        });
    });
    cell.addEventListener("mouseleave", () => tools.removeClass("is-on"));
}
