export const MAX_NAME = 16;

/** Control characters and zero-width / bidi-override characters that would make a name misleading. */
function isHidden(code: number): boolean {
  return (
    code <= 0x1f ||
    (code >= 0x7f && code <= 0x9f) ||
    (code >= 0x200b && code <= 0x200f) ||
    (code >= 0x2028 && code <= 0x202f) ||
    (code >= 0x2060 && code <= 0x206f) ||
    code === 0xfeff
  );
}

/**
 * Cleans a display name: strips control and invisible characters, collapses
 * whitespace and caps the length. Names come from other players (or from a
 * link someone sent), so they are cleaned every time they are read, too.
 */
export function sanitizeName(raw: string): string {
  // Tabs and newlines are control characters, so turn them into spaces first.
  // Angle brackets are dropped too: names are only ever shown as plain text, but "<script>" looks bad.
  const spaced = raw.replace(/[<>]/g, '').replace(/\s/g, ' ');
  const visible = Array.from(spaced)
    .filter((ch) => !isHidden(ch.codePointAt(0) ?? 0))
    .join('');
  const collapsed = visible.replace(/ +/g, ' ').trim();
  return Array.from(collapsed).slice(0, MAX_NAME).join('').trim();
}
