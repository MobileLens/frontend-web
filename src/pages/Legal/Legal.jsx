import Markdown from "react-markdown";
import { Link, useSearchParams } from "react-router-dom";
import { LEGAL_LANGUAGES, legalLanguage, parseLegalDocument } from "../../legal/legalDocument";
import deleteAccountEn from "../../legal/delete-account.en.md?raw";
import deleteAccountPl from "../../legal/delete-account.pl.md?raw";
import privacyEn from "../../legal/privacy.en.md?raw";
import privacyPl from "../../legal/privacy.pl.md?raw";
import termsEn from "../../legal/terms.en.md?raw";
import termsPl from "../../legal/terms.pl.md?raw";
import { SITE_URL } from "../../seo/meta";
import "../../styles/reviews.css";
import "./Legal.css";

const DOCUMENTS = {
  terms: { en: parseLegalDocument(termsEn), pl: parseLegalDocument(termsPl) },
  privacy: { en: parseLegalDocument(privacyEn), pl: parseLegalDocument(privacyPl) },
  deleteAccount: { en: parseLegalDocument(deleteAccountEn), pl: parseLegalDocument(deleteAccountPl) },
};

// Links between the documents stay in the app and in the language being read.
function linkIn(language) {
  return function LegalLink({ href, children }) {
    if (!href?.startsWith(`${SITE_URL}/`)) return <a href={href}>{children}</a>;
    return <Link to={`${href.slice(SITE_URL.length)}?lang=${language}`}>{children}</Link>;
  };
}

const COMPONENTS = { en: { a: linkIn("en") }, pl: { a: linkIn("pl") } };
// In a table cell the text isn't a paragraph of its own.
const CellParagraph = ({ children }) => children;

// On a narrow screen each row is shown as a card (Legal.css); the roles keep it a table for screen readers.
function LegalTable({ head, rows, components }) {
  const cellComponents = { ...components, p: CellParagraph };
  return (
    <table className="legal-table" role="table">
      <thead role="rowgroup">
        <tr role="row">
          {head.map((label) => <th key={label} role="columnheader" scope="col">{label}</th>)}
        </tr>
      </thead>
      <tbody role="rowgroup">
        {rows.map((row) => (
          <tr key={row[0]} role="row">
            {row.map((cell, index) => (
              <td key={head[index]} role="cell" data-label={head[index]}>
                <div><Markdown components={cellComponents}>{cell}</Markdown></div>
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// The terms of service, the privacy policy or how to delete an account. The mobile apps open the first two, and
// the app stores link to the last, so all of them work without signing in.
export default function Legal({ kind }) {
  const [searchParams] = useSearchParams();
  const language = legalLanguage(searchParams.get("lang"), navigator.languages);
  const { title, blocks } = DOCUMENTS[kind][language];
  const components = COMPONENTS[language];

  return (
    <main className="page">
      <article className="page-narrow" lang={language}>
        <header className="page-header">
          <h1 className="page-title">{title}</h1>
          <nav className="legal-languages" aria-label="Language">
            {Object.entries(LEGAL_LANGUAGES).map(([code, name]) => (
              <Link key={code} to={`?lang=${code}`} replace lang={code} aria-current={code === language ? "true" : undefined}>
                {name}
              </Link>
            ))}
          </nav>
        </header>

        <div className="review-body">
          {blocks.map((block, index) =>
            block.rows
              ? <LegalTable key={index} {...block} components={components} />
              : <Markdown key={index} components={components}>{block.text}</Markdown>,
          )}
        </div>
      </article>
    </main>
  );
}
