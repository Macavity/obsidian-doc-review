import { Plugin } from "obsidian";
import { compose, type Composition } from "./wiring/compose";

export default class DocumentReviewPlugin extends Plugin {
    private composition: Composition | null = null;

    override async onload(): Promise<void> {
        this.composition = await compose(this);
    }

    override onunload(): void {
        this.composition?.unload();
    }
}
