// The plugin's settings and their defaults.

export interface Settings {
    /** Show a "compare with a commit" button in each note's header. */
    headerButton: boolean;
    /** Branch a checked-out feature branch is compared against. */
    baseBranch: string;
}

export const DEFAULT_SETTINGS: Readonly<Settings> = { headerButton: true, baseBranch: "main" };
