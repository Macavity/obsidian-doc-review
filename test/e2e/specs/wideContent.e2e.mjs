// Step "wideContent": wide tables and Mermaid diagrams scroll inside their cell instead of being squeezed, until
// "Fit wide content" is ticked. The Mermaid rules hook into a class Obsidian sets (`mermaid`).
import { browser, expect } from "@wdio/globals";
import { before, describe, it } from "mocha";
import { commitAll, compareWithLastCommit, setToggle, startHistory, writeNote } from "../compare.mjs";
import { shot } from "../support.mjs";
import { closeModals, waitForSelector } from "../ui.mjs";

const NOTE = "Wide.md";
const STAGES = ["Source", "Checkout", "Install", "Typecheck", "Lint", "Tests", "Build", "Package", "Sign", "Upload", "Verify", "Publish"];
/** A sequence diagram is as wide as its participants need, whatever the column offers. */
const diagram = (last) => ["sequenceDiagram", ...STAGES.map((s) => `  participant ${s} as ${s} stage of the pipeline`), ...STAGES.slice(1).map((s, i) => `  ${STAGES[i]}->>${s}: ${last}`)];
const doc = (last) =>
    ["# Wide", "", "```mermaid", ...diagram(last), "```", "", `| ${"column with a long heading | ".repeat(12)}`, `|${"---|".repeat(12)}`, `| ${`cell ${last} | `.repeat(12)}`, ""].join("\n");

const styleOf = (selector) =>
    browser.execute((sel) => {
        const el = window.document.querySelector(sel);
        const style = window.getComputedStyle(el);
        return { maxWidth: style.maxWidth, overflow: style.overflowX, width: el.getBoundingClientRect().width, cell: el.closest(".doc-review-row__cell").getBoundingClientRect().width };
    }, selector);

describe("wideContent", () => {
    before(async () => {
        await startHistory();
        await writeNote(NOTE, doc("Done"));
        commitAll("wide");
        await writeNote(NOTE, doc("Finished"));
        await compareWithLastCommit(NOTE);
        await waitForSelector(".doc-review-row__markdown .mermaid svg");
    });

    it("lets a wide diagram and a wide table keep their width and scroll", async () => {
        const svg = await styleOf(".doc-review-row__markdown .mermaid svg");
        expect(svg.maxWidth).toBe("none");
        expect(svg.width).toBeGreaterThan(svg.cell);
        expect((await styleOf(".doc-review-row__markdown .mermaid")).overflow).toBe("visible");
        const table = await styleOf(".doc-review-row__markdown table");
        expect(table.width).toBeGreaterThan(table.cell);
        const scrolls = await browser.execute(() => {
            const md = window.document.querySelector(".doc-review-row__markdown .mermaid").closest(".doc-review-row__markdown");
            return md.scrollWidth > md.clientWidth;
        });
        expect(scrolls).toBe(true);
        await shot("wideContent", "scrolling");
    });

    it("fits them into the column on request", async () => {
        await setToggle("Fit wide content", true);
        const svg = await styleOf(".doc-review-row__markdown .mermaid svg");
        expect(svg.maxWidth).not.toBe("none");
        expect(svg.width).toBeLessThanOrEqual(svg.cell);
        await shot("wideContent", "fitted");
        await closeModals();
    });
});
