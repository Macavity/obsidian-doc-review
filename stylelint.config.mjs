// Stylelint for the stylesheets under src/ (beside their components). The class pattern is derived from BEM_PATTERN, the one definition the class check uses too.
import { BEM_PATTERN } from "./scripts/lib/css-classes.mjs";

const ownClass = BEM_PATTERN.source.replace(/^\^|\$$/g, "");

export default {
    extends: "stylelint-config-standard",
    rules: {
        "no-descending-specificity": null,
        // the bundler (scripts/lib/bundle-styles.mjs) parses `@import "file.css";`
        "import-notation": "string",
        // Plugin classes follow BEM; anything else is a class of Obsidian or a state (`is-*`)
        "selector-class-pattern": [
            `^(?:${ownClass}|(?!doc-review-)[a-z][a-z0-9-]*)$`,
            { message: "Plugin classes are doc-review-<block>[__<element>][--<modifier>] (docs/technical-framework.md)" },
        ],
        // -moz-appearance and -webkit-appearance are deliberate: the unprefixed form would restyle number inputs
        "property-no-vendor-prefix": null,
        // no nesting: flat rules keep selectors greppable and specificity predictable
        "max-nesting-depth": 0,
    },
};
