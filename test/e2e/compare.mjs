// Helpers of the compare specs: a git history inside the vault copy, opening a comparison, reading the compare view.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { browser } from "@wdio/globals";
import { obsidianPage } from "wdio-obsidian-service";
import { loaded, until, vaultPath } from "./support.mjs";
import { closeModals, waitForSelector } from "./ui.mjs";

/** A fixture of the compare specs (test/e2e/fixtures). before.md and after.md are the original engine's test pair. */
export const fixture = (name) => readFileSync(fileURLToPath(new URL(`fixtures/${name}`, import.meta.url)), "utf8");

/** Runs git in the vault copy with an identity of its own, so a commit never depends on the machine's git config. */
export const git = (...args) =>
    execFileSync("git", ["-c", "user.name=Smoke", "-c", "user.email=smoke@example.invalid", "-c", "commit.gpgsign=false", ...args], {
        cwd: vaultPath(),
        encoding: "utf8",
    });

/** Makes the vault copy a repository of its own; the fixture vault as copied is the first commit. */
export async function startHistory() {
    await until("plugin loaded", loaded, 30000);
    git("init", "--quiet", "--initial-branch=main");
    writeFileSync(join(vaultPath(), ".gitignore"), ".obsidian/\n");
    commitAll("fixture vault");
}

export function commitAll(message) {
    git("add", "--all");
    git("commit", "--quiet", "--message", message);
}

/** Branch of the vault's repository, created from the checked-out one. */
export const checkoutNewBranch = (name) => git("checkout", "--quiet", "-b", name);

/** Checks a branch out, throwing away what changed in the working tree (the spec rewrites its notes anyway). */
export const checkoutBranch = (name) => git("checkout", "--quiet", "--force", name);

/**
 * A worktree of the vault's repository on a new branch, outside the vault folder. Returns its folder; `removeWorktree`
 * takes it away again.
 */
export function addWorktree(branch) {
    const base = mkdtempSync(join(tmpdir(), "doc-review-worktree-"));
    const folder = join(base, "linked");
    git("worktree", "add", "--quiet", "-b", branch, folder);
    return folder;
}

export function removeWorktree(folder) {
    git("worktree", "remove", "--force", folder);
    rmSync(join(folder, ".."), { recursive: true, force: true });
}

/** Writes a file straight into a folder outside Obsidian (a worktree), creating its folders. */
export function writeFileIn(folder, path, text) {
    const target = join(folder, path);
    mkdirSync(join(target, ".."), { recursive: true });
    writeFileSync(target, text);
}

export const fileIn = (folder, path) => readFileSync(join(folder, path), "utf8");

/** Writes the note through Obsidian, so its file cache knows the text at once. */
export const writeNote = (path, text) => obsidianPage.write(path, text);

/** The note as it is on disk. */
export const noteOnDisk = (path) => readFileSync(join(vaultPath(), path), "utf8");

/** Opens the note and runs one of the plugin's commands on it. */
export async function runOnNote(path, command) {
    await closeModals();
    await obsidianPage.openFile(path);
    await browser.executeObsidianCommand(`document-review:${command}`);
}

/** Opens the note against its last commit and waits for the rendered rows. */
export async function compareWithLastCommit(path) {
    await runOnNote(path, "compare-with-last-commit");
    await waitForSelector(".doc-review-modal .doc-review-compare__stats");
    await rendered();
}

/** MarkdownRenderer fills the cells asynchronously: wait until every non-empty cell has content. */
export const rendered = () =>
    until("compare rows rendered", () =>
        browser.execute(() => {
            const cells = [...window.document.querySelectorAll(".doc-review-row__cell:not(.doc-review-row__cell--empty) .doc-review-row__markdown")];
            return cells.length > 0 && cells.every((c) => c.childElementCount > 0);
        }),
    );

export const statsText = () => browser.execute(() => window.document.querySelector(".doc-review-compare__stats")?.textContent ?? "");

/** How many rows of each type are on screen. */
export const rowCounts = () =>
    browser.execute(() => {
        const out = {};
        for (const type of ["equal", "format", "changed", "deleted", "added"]) out[type] = window.document.querySelectorAll(`.doc-review-row--${type}`).length;
        return out;
    });

/** Sets a toolbar checkbox by its label. */
export async function setToggle(label, on) {
    const found = await browser.execute(
        (text, want) => {
            const el = [...window.document.querySelectorAll(".doc-review-compare__toggle")].find((l) => l.textContent.trim() === text);
            const box = el?.querySelector("input");
            if (!box) return false;
            if (box.checked !== want) box.click();
            return true;
        },
        label,
        on,
    );
    if (!found) throw new Error(`toggle "${label}" not found`);
    await rendered();
}

/** Clicks the first button with exactly this text inside `scope`. In-page: the revert tools only show on hover. */
export async function clickButton(text, scope = ".doc-review-compare") {
    const found = await browser.execute(
        (sel, label) => {
            const button = [...window.document.querySelectorAll(`${sel} button`)].find((b) => b.textContent.trim() === label);
            button?.click();
            return !!button;
        },
        scope,
        text,
    );
    if (!found) throw new Error(`button "${text}" not found in ${scope}`);
}

/** Texts of the notices on screen. */
export const notices = () => browser.execute(() => [...window.document.querySelectorAll(".notice")].map((n) => n.textContent.trim()));

export const waitForNotice = (text) => until(() => `notice "${text}"`, async () => (await notices()).some((n) => n.includes(text)));

export const clearNotices = () => browser.execute(() => window.document.querySelectorAll(".notice").forEach((n) => n.remove()));
