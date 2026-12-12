// Splits Markdown into blocks (headings, paragraphs, lists, tables, fenced code, quotes, rules, frontmatter).

export type BlockKind = "frontmatter" | "code" | "heading" | "table" | "hr" | "quote" | "list" | "para";

export interface Block {
    kind: BlockKind;
    text: string;
    /** First and last line of the block in the source text, zero-based and inclusive. */
    start: number;
    end: number;
    /** Language of a fenced code block. */
    lang?: string;
}

export interface SplitOptions {
    /** Keep the frontmatter as a block of its own; by default it is skipped. */
    keepFrontmatter?: boolean;
}

const FENCE = /^\s*(`{3,}|~{3,})\s*([\w-]*)/;
const HEADING = /^#{1,6}\s/;
const LIST = /^(\s*)([-*+]|\d+[.)])\s/;
const QUOTE = /^\s*>/;
const HR = /^\s*(\*{3,}|-{3,}|_{3,})\s*$/;

const isTableLine = (line: string): boolean => line.trim().startsWith("|");

const startsBlock = (line: string): boolean =>
    [FENCE, HEADING, LIST, QUOTE, HR].some((re) => re.test(line)) || isTableLine(line);

const lineAt = (lines: readonly string[], i: number): string => lines[i] ?? "";

/** Last index of the run starting at `i` whose following lines all satisfy `more`. */
function runEnd(lines: readonly string[], i: number, more: (line: string) => boolean): number {
    let j = i;
    while (j + 1 < lines.length && more(lineAt(lines, j + 1))) j++;
    return j;
}

function closesFence(line: string, mark: string, length: number): boolean {
    const t = line.trim();
    return t.startsWith(mark.repeat(length)) && t.replace(mark === "`" ? /^`+/ : /^~+/, "").trim() === "";
}

/** Index of the closing fence line, or `lines.length` when the fence is never closed. */
function fenceEnd(lines: readonly string[], i: number, fence: string): number {
    const mark = fence.charAt(0);
    let j = i + 1;
    while (j < lines.length && !closesFence(lineAt(lines, j), mark, fence.length)) j++;
    return j;
}

/** A list item continues on more-indented items and on lazy continuation lines. */
function continuesList(line: string, indent: number): boolean {
    if (!line.trim()) return false;
    const item = LIST.exec(line);
    if (item) return (item[1] ?? "").length > indent;
    return line.search(/\S/) > indent || !startsBlock(line);
}

interface Scanned {
    kind: BlockKind;
    end: number;
    lang?: string;
}

/** The block that starts at the non-blank line `i`. */
function scanBlock(lines: readonly string[], i: number): Scanned {
    const line = lineAt(lines, i);
    const fence = FENCE.exec(line);
    if (fence) return { kind: "code", end: fenceEnd(lines, i, fence[1] ?? "```"), lang: fence[2] ?? "" };
    if (HEADING.test(line)) return { kind: "heading", end: i };
    if (isTableLine(line)) return { kind: "table", end: runEnd(lines, i, isTableLine) };
    if (HR.test(line)) return { kind: "hr", end: i };
    if (QUOTE.test(line)) return { kind: "quote", end: runEnd(lines, i, (l) => QUOTE.test(l)) };
    const item = LIST.exec(line);
    if (item) {
        const indent = (item[1] ?? "").length;
        return { kind: "list", end: runEnd(lines, i, (l) => continuesList(l, indent)) };
    }
    return { kind: "para", end: runEnd(lines, i, (l) => l.trim() !== "" && !startsBlock(l)) };
}

/** Index of the frontmatter's closing line, or -1 when the text has none. */
function frontmatterEnd(lines: readonly string[]): number {
    return lines[0] === "---" ? lines.indexOf("---", 1) : -1;
}

function makeBlock(lines: readonly string[], kind: BlockKind, start: number, end: number): Block {
    return { kind, text: lines.slice(start, end + 1).join("\n"), start, end };
}

export function splitBlocks(text: string, options: SplitOptions = {}): Block[] {
    const lines = text.split("\n");
    const out: Block[] = [];
    let i = 0;
    const fm = frontmatterEnd(lines);
    if (fm > 0) {
        if (options.keepFrontmatter) out.push(makeBlock(lines, "frontmatter", 0, fm));
        i = fm + 1;
    }
    while (i < lines.length) {
        if (!lineAt(lines, i).trim()) {
            i++;
            continue;
        }
        const scanned = scanBlock(lines, i);
        const end = Math.min(scanned.end, lines.length - 1);
        const block = makeBlock(lines, scanned.kind, i, end);
        out.push(scanned.lang === undefined ? block : { ...block, lang: scanned.lang });
        i = scanned.end + 1;
    }
    return out;
}
