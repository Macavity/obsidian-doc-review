// The plugin's settings and their defaults.

export interface Settings {
    /** Show a "compare with a commit" button in each note's header. */
    headerButton: boolean;
}

export const DEFAULT_SETTINGS: Readonly<Settings> = { headerButton: true };
