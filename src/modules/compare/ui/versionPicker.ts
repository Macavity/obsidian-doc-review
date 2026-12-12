// Column headers that name the versions, and pickers to switch them in place.
import type { Commit } from "../domain/commits";
import type { VersionName } from "../services/VersionReader";

export type Side = "left" | "right";

const LABEL_SUBJECT = 30;
const OPTION_SUBJECT = 46;

/** A side's name in the column header. */
export function versionLabel(version: VersionName | null): string {
    if (!version) return "Current file";
    const { commit } = version;
    return commit ? `${commit.date} · ${commit.subject.slice(0, LABEL_SUBJECT)}` : version.ref;
}

const optionText = (c: Commit): string => `${c.date} · ${c.subject.slice(0, OPTION_SUBJECT)} · ${c.hash.slice(0, 7)}`;

function addOption(select: HTMLSelectElement, value: string, text: string): void {
    select.createEl("option", { text, value });
}

/**
 * Turns a column header into a version picker: left lists the commits, right also the current file (value "").
 * `pick` shows the chosen version and resolves false when it could not, which puts the picker back.
 */
export function addVersionPicker(
    cell: HTMLElement,
    side: Side,
    current: string,
    commits: readonly Commit[],
    hint: string | null,
    pick: (value: string) => Promise<boolean>,
): void {
    const label = cell.getText();
    cell.empty();
    cell.addClass("doc-review-version-picker");
    cell.createSpan({ text: side === "left" ? "Left:" : "Right:" });
    const select = cell.createEl("select", {
        cls: ["dropdown", "doc-review-version-picker__select"],
        attr: { title: "Pick another version to compare" },
    });
    if (side === "right") addOption(select, "", "Current file");
    for (const c of commits) addOption(select, c.hash, optionText(c));
    // a ref outside the note's history (say a branch) keeps its own entry
    if (!Array.from(select.options).some((o) => o.value === current)) select.prepend(createEl("option", { text: label, value: current }));
    select.value = current;
    if (hint) cell.createSpan({ cls: "doc-review-version-picker__hint", text: hint });
    select.addEventListener("change", () => {
        void pick(select.value).then((shown) => {
            if (!shown) select.value = current;
        });
    });
}
