// A throwaway git repository with one committed note (`committed.md`) and one never committed (`new.md`).
import { execFileSync } from "node:child_process";
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export interface TestRepo {
    dir: string;
    write(name: string, text: string): void;
    commit(message: string, ...names: string[]): void;
    git(...args: string[]): string;
    remove(): void;
}

export function makeRepo(): TestRepo {
    const dir = realpathSync(mkdtempSync(join(tmpdir(), "doc-review-")));
    const git = (...args: string[]): string => execFileSync("git", ["-C", dir, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    const repo: TestRepo = {
        dir,
        git,
        write: (name, text) => writeFileSync(join(dir, name), text),
        commit: (message, ...names) => {
            git("add", ...names);
            git("-c", "user.name=test", "-c", "user.email=test@example.com", "commit", "-q", "-m", message);
        },
        remove: () => rmSync(dir, { recursive: true, force: true }),
    };
    // a fixed branch name, whatever init.defaultBranch says on this machine
    git("init", "-q", "-b", "main");
    repo.write("committed.md", "# One\n");
    repo.commit("init", "committed.md");
    repo.write("new.md", "# New\n");
    return repo;
}
