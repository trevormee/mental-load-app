/**
 * Splits plain text into text / URL / phone segments so notes can render clickable links
 * without using dangerouslySetInnerHTML.
 */
export type Segment =
  | { kind: "text"; text: string }
  | { kind: "url"; text: string; href: string }
  | { kind: "phone"; text: string; href: string };

// URL: http(s)://… or www.…   Phone: US-style 10 digits with optional +1 and separators,
// not part of a longer digit run (so account numbers aren't turned into phone links).
const PATTERN =
  /(https?:\/\/[^\s<>"]+|www\.[^\s<>"]+)|((?<![\d+])(?:\+?1[\s.-]?)?(?:\(\d{3}\)|\d{3})[\s.-]?\d{3}[\s.-]?\d{4}(?!\d))/g;

const TRAILING_PUNCT = /[.,;:!?'"\])}]+$/;

export function linkify(text: string): Segment[] {
  const out: Segment[] = [];
  let last = 0;
  for (const m of text.matchAll(PATTERN)) {
    const start = m.index;
    let match = m[0];
    const kind: "url" | "phone" = m[1] ? "url" : "phone";
    if (kind === "url") {
      // Keep a closing paren that balances an opening one inside the URL, e.g. Wikipedia links.
      let trimmed = match.replace(TRAILING_PUNCT, "");
      const opens = (trimmed.match(/\(/g) ?? []).length;
      const closes = (trimmed.match(/\)/g) ?? []).length;
      if (opens > closes && match.slice(trimmed.length).startsWith(")")) trimmed += ")";
      match = trimmed;
    }
    if (start > last) out.push({ kind: "text", text: text.slice(last, start) });
    if (kind === "url") {
      out.push({ kind: "url", text: match, href: match.startsWith("www.") ? `https://${match}` : match });
    } else {
      const digits = match.replace(/\D/g, "");
      out.push({ kind: "phone", text: match, href: `tel:+${digits.length === 10 ? `1${digits}` : digits}` });
    }
    last = start + match.length;
  }
  if (last < text.length) out.push({ kind: "text", text: text.slice(last) });
  return mergeText(out);
}

function mergeText(segs: Segment[]): Segment[] {
  const out: Segment[] = [];
  for (const s of segs) {
    const prev = out[out.length - 1];
    if (s.kind === "text" && prev?.kind === "text") prev.text += s.text;
    else out.push({ ...s });
  }
  return out;
}
