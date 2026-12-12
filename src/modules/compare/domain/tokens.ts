// Text normalisation and word tokens for the word-level diff.

/** Per line: runs of three or more dashes become `---`, runs of spaces and tabs one space; trimmed. */
export function normText(s: string): string {
    return s
        .split("\n")
        .map((l) => l.replace(/-{3,}/g, "---").replace(/[ \t]+/g, " ").trim())
        .join("\n")
        .trim();
}

// Inline code, wikilinks, links and images, HTML tags and bold runs stay whole, so a mark never splits them.
const TOKEN = /`[^`\n]*`|\[\[[^\]\n]*\]\]|!?\[[^\]\n]*\]\([^)\n]*\)|<[^>\n]+>|\*\*[^*\n]+?\*\*|[A-Za-z0-9_.]+|\s+|./gu;

export function tokenize(s: string): string[] {
    return s.match(TOKEN) ?? [];
}

export const isSpace = (token: string): boolean => /^\s+$/.test(token);

/** Dice coefficient of the character bigrams of the normalised texts: 1 for equal texts, 0 for nothing in common. */
export function dice(a: string, b: string): number {
    const x = normText(a);
    const y = normText(b);
    if (x === y) return 1;
    if (x.length < 2 || y.length < 2) return 0;
    const grams = new Map<string, number>();
    for (let i = 0; i < x.length - 1; i++) {
        const k = x.slice(i, i + 2);
        grams.set(k, (grams.get(k) ?? 0) + 1);
    }
    let hit = 0;
    for (let i = 0; i < y.length - 1; i++) {
        const k = y.slice(i, i + 2);
        const c = grams.get(k) ?? 0;
        if (c > 0) {
            hit++;
            grams.set(k, c - 1);
        }
    }
    return (2 * hit) / (x.length + y.length - 2);
}
