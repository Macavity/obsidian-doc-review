# Welcome

Test vault for Document Review. The notes live in the plugin's repository, so they have its git history: edit one, then run **Compare current note with last commit** (or use the header button) to see the change side by side.

## Fixture notes

- [[Sensor tables]] — tables: alignment padding, escaped pipes, inline code with pipes, added and removed rows.
- [[Release notes]] — prose: paragraphs with bold lead-ins, links and wikilinks, a quote.
- [[Build steps]] — fenced code, a Mermaid diagram and nested lists.

## Things to try

- Change one cell of a table, add a row, delete a row; hover a changed row in the right column to revert just that row.
- Reword a sentence, then compare: only the changed words are marked.
- Reformat a table (padding, separator dashes) only: the compare view reports "formatting only".
- Commit a change, then use **Compare two versions of current note…** with `HEAD~1` and `HEAD`.
