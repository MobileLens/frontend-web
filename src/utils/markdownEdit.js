// The review editor's formatting buttons, on the text of a <textarea> and its selection. The same
// four formats as the mobile editors: **bold**, *italic*, "## " headings and "- " lists.
// Each returns { text, start, end }: the new text and the selection to restore.

// The number of "*" in a row going left from `from` (step -1) or right from it (step 1), up to `limit`.
function starRun(text, from, step, limit) {
  let count = 0;
  while (count < limit && text[step < 0 ? from - count - 1 : from + count] === "*") count += 1;
  return count;
}

// Bold or italic around the selection; pressed again on marked text, the marks come off.
export function toggleInline(text, start, end, marker, placeholder) {
  // Spaces at the ends of the selection stay outside the marks ("** a **" isn't bold).
  while (start < end && /\s/.test(text[start])) start += 1;
  while (end > start && /\s/.test(text[end - 1])) end -= 1;

  const size = marker.length;
  // The marks can be just outside the selection ("**|good|**") or selected with the word
  // ("|**good**|"), so the "*" on each side are counted in both places. A run of three is bold
  // and italic: "**" is in it when it has two or more, "*" when the count is odd.
  const before = starRun(text, start, -1, start);
  const after = starRun(text, end, 1, text.length - end);
  let lead = starRun(text, start, 1, end - start);
  let trail = starRun(text, end, -1, end - start - lead);
  // A selection of only "*" has no word to unwrap.
  if (lead + trail === end - start) lead = trail = 0;

  const left = before + lead;
  const right = trail + after;
  const isMarked = size === 2 ? left >= 2 && right >= 2 : left % 2 === 1 && right % 2 === 1;

  if (isMarked) {
    // The marks inside the selection come off first, so what stays selected is still marked text.
    const leadOff = Math.min(lead, size);
    const trailOff = Math.min(trail, size);
    const keptBefore = before - (size - leadOff);
    const keptAfter = after - (size - trailOff);
    const selected = text.slice(start, end).slice(leadOff, end - start - trailOff);
    const from = start - before + keptBefore;

    return {
      text: text.slice(0, start - before) + "*".repeat(keptBefore) + selected + "*".repeat(keptAfter) + text.slice(end + after),
      start: from,
      end: from + selected.length,
    };
  }

  const selected = text.slice(start, end) || placeholder;
  return {
    text: text.slice(0, start) + marker + selected + marker + text.slice(end),
    start: start + size,
    end: start + size + selected.length,
  };
}

const HEADING = /^#{1,6} /;
const BULLET = /^[-*+] /;

// "## " or "- " at the start of every line the selection touches; off again when all have it.
export function toggleLinePrefix(text, start, end, prefix) {
  const lineStart = text.lastIndexOf("\n", start - 1) + 1;
  // A selection of whole lines ends after a line break: the next line isn't part of it.
  const last = end > start && text[end - 1] === "\n" ? end - 1 : end;
  const nextBreak = text.indexOf("\n", last);
  const lineEnd = nextBreak === -1 ? text.length : nextBreak;

  const lines = text.slice(lineStart, lineEnd).split("\n");
  // Empty lines between paragraphs are left alone (no "- " on them, and they don't stop a list
  // from being turned off), unless nothing else is selected: "- " on an empty line starts a list.
  const isBlank = (line) => !line.trim();
  const skipBlank = lines.some((line) => !isBlank(line));
  const allHaveIt = lines.every((line) => (skipBlank && isBlank(line)) || line.startsWith(prefix));

  const changed = lines
    .map((line) => {
      if (skipBlank && isBlank(line)) return line;
      if (allHaveIt) return line.slice(prefix.length);
      if (line.startsWith(prefix)) return line;
      // A heading turned into a list item (or the other way) loses its old mark.
      return prefix + line.replace(HEADING, "").replace(BULLET, "");
    })
    .join("\n");

  return {
    text: text.slice(0, lineStart) + changed + text.slice(lineEnd),
    start: lineStart,
    end: lineStart + changed.length,
  };
}
