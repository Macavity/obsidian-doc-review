// Line endings: git hands out a version with LF while the file on disk may use CRLF (Windows, `core.autocrlf`, `eol=crlf`).

/**
 * `text` with the line endings of `model` (CRLF when `model` has any, else LF). Without this, every block of a CRLF file
 * differs from its LF version in formatting, and a revert writes LF lines into a CRLF file.
 */
export function withLineEndingsOf(text: string, model: string): string {
    const lf = text.replace(/\r\n/g, "\n");
    return model.includes("\r\n") ? lf.replace(/\n/g, "\r\n") : lf;
}
