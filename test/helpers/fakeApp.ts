// In-memory stand-in for the parts of Obsidian's App the plugin wires: vault on disk, workspace with events.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Events, FileSystemAdapter, TFile } from "../__mocks__/obsidian";

export type Leaf = { view: unknown; setViewState(state: { type: string }): Promise<void> };

export interface FakeApp {
    vault: { adapter: unknown; getAbstractFileByPath(path: string): TFile | null; read(file: TFile): Promise<string>; process(file: TFile, fn: (data: string) => string): Promise<string> };
    metadataCache: { getCache(): null };
    workspace: Events & {
        active: TFile | null;
        leaves: Array<{ view: unknown }>;
        /** Builds a popout's view through this factory, as Obsidian would through `registerView`. */
        viewFactory: ((leaf: unknown) => unknown) | null;
        popoutWindow: unknown;
        getActiveFile(): TFile | null;
        getLeavesOfType(type: string): Array<{ view: unknown }>;
        onLayoutReady(cb: () => void): void;
        openPopoutLeaf(): Leaf;
    };
}

/** A note of the fake vault at `path`. */
export function noteFile(path: string): TFile {
    return Object.assign(new TFile(), { path, name: path, basename: path.replace(/\.md$/, ""), extension: path.split(".").pop() ?? "" });
}

export function createFakeApp(dir: string): FakeApp {
    const workspace = Object.assign(new Events(), {
        active: null as TFile | null,
        leaves: [] as Array<{ view: unknown }>,
        viewFactory: null as ((leaf: unknown) => unknown) | null,
        popoutWindow: null,
        getActiveFile: () => workspace.active,
        getLeavesOfType: () => workspace.leaves,
        onLayoutReady: (cb: () => void) => cb(),
        openPopoutLeaf: (): Leaf => {
            const leaf: Leaf = {
                view: null,
                setViewState: async () => {
                    const view = workspace.viewFactory?.(leaf) as { onOpen(): Promise<void>; containerEl: HTMLElement } | undefined;
                    leaf.view = view;
                    await view?.onOpen();
                    if (view && workspace.popoutWindow) Object.defineProperty(view.containerEl, "win", { value: workspace.popoutWindow });
                },
            };
            return leaf;
        },
    });
    return {
        vault: {
            adapter: new FileSystemAdapter(dir),
            getAbstractFileByPath: (path) => (existsSync(join(dir, path)) ? noteFile(path) : null),
            read: (file) => Promise.resolve(readFileSync(join(dir, file.path), "utf8")),
            process: (_file, fn) => Promise.resolve(fn("")),
        },
        metadataCache: { getCache: () => null },
        workspace,
    };
}
