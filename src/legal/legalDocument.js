// The terms, the privacy policy and the account deletion page are the Markdown files in this folder, one per language.

// While true, search engines are told to skip these pages. The tests keep it in step with the files: it has
// to be true as long as any of them has a [placeholder] or a draft note, and false once none does.
export const LEGAL_DRAFT = false;

export const LEGAL_LANGUAGES = { en: "English", pl: "Polski" };

// ?lang= in the address, else the first of the browser's languages we have, else English.
export function legalLanguage(requested, browserLanguages) {
  const wanted = [requested, ...(browserLanguages ?? []).map((tag) => tag.toLowerCase().split("-")[0])];
  return wanted.find((language) => language && Object.hasOwn(LEGAL_LANGUAGES, language)) ?? "en";
}

const tableCells = (row) => row.trim().replace(/^\||\|$/g, "").split("|").map((cell) => cell.trim());

// Splits a document into its title and blocks: { text } is Markdown, { head, rows } a table, which the
// Markdown renderer doesn't know. E-mail addresses become links.
export function parseLegalDocument(markdown) {
  const [first, ...rest] = markdown
    .replace(/\r\n/g, "\n")
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "<$&>")
    .trim()
    .split(/\n{2,}/);

  const blocks = [];
  for (const paragraph of rest) {
    const previous = blocks.at(-1);
    if (paragraph.startsWith("|")) {
      const [head, , ...rows] = paragraph.split("\n");
      blocks.push({ head: tableCells(head), rows: rows.map(tableCells) });
    } else if (previous?.text) {
      previous.text += `\n\n${paragraph}`;
    } else {
      blocks.push({ text: paragraph });
    }
  }

  return { title: first.replace(/^#\s+/, ""), blocks };
}
