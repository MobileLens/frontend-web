// The sensor maker next to the model, as in the Android app (SensorModel.kt): "IMX890" reads
// "Sony IMX890", "ISOCELL HP2" reads "Samsung ISOCELL HP2". A brand typed with the model
// ("Sony IMX989", "IMX989 (Sony)", "SonyIMX766") isn't repeated.

const TOKEN_START = "(?<![^\\s_/:,;().\\[\\]-])";
const TOKEN_END = "(?=$|[\\s_/:,;().\\[\\]-])";

const RULES = [
  {
    brand: "Sony",
    prefixes: ["Sony"],
    models: ["IMX[- ]?\\d{2,}[A-Z0-9]*", "LYT[- ]?(?:T[- ]?)?\\d{2,}[A-Z0-9]*", "LYTIA(?:\\d+[A-Z0-9]*)?", "ISX[- ]?\\d{2,}[A-Z0-9]*", "EXMOR"],
  },
  {
    brand: "Samsung",
    prefixes: ["Samsung"],
    models: [
      "S5K[- ]?[A-Z0-9]{2,}", "ISOCELL", "HP(?:\\d+[A-Z0-9]*|X)", "HM(?:\\d+[A-Z0-9]*|X)", "GN(?:\\d+[A-Z0-9]*|[JKV])",
      "JN(?:\\d+[A-Z0-9]*|P)", "G[WMDH]\\d+[A-Z0-9]*", "[KJ]D\\d+[A-Z0-9]*",
    ],
  },
  { brand: "OmniVision", prefixes: ["OmniVision", "Omni Vision", "Omni-Vision", "Omni_Vision"], models: ["OV[- ]?(?:[ABX]\\d|\\d[A-Z0-9])[A-Z0-9]*"] },
  { brand: "SK Hynix", prefixes: ["SK Hynix", "SK-Hynix", "SK_Hynix", "SKHynix", "Hynix"], models: ["HI[- ]?\\d{3,}[A-Z0-9]*"] },
  { brand: "GalaxyCore", prefixes: ["GalaxyCore", "Galaxy Core", "Galaxy-Core", "Galaxy_Core"], models: ["GC[- ]?\\d{2,}[A-Z0-9]*"] },
  { brand: "SmartSens", prefixes: ["SmartSens", "Smart Sens", "Smart-Sens", "Smart_Sens"], models: ["SC[- ]?\\d{3,}[A-Z0-9]*"] },
  { brand: "Toshiba", prefixes: ["Toshiba"], models: ["T4K[- ]?[A-Z0-9]{2,}"] },
  {
    brand: "onsemi",
    prefixes: ["onsemi", "ON Semiconductor", "ON-Semiconductor", "ON_Semiconductor", "ON Semi", "ON-Semi", "ON_Semi", "Aptina"],
    models: ["AR[- ]?\\d{4,}[A-Z0-9]*"],
  },
  { brand: "SuperPix", prefixes: ["SuperPix", "Super Pix", "Super-Pix", "Super_Pix"], models: ["SP[- ]?(?=(?:[A-Z]*\\d){2,})[A-Z0-9]{4,}"] },
  { brand: "BYD", prefixes: ["BYD"], models: ["BF[- ]?(?=(?:[A-Z]*\\d){2,})[A-Z0-9]{4,}"] },
  {
    brand: "STMicroelectronics",
    prefixes: ["STMicroelectronics", "ST Microelectronics", "ST-Microelectronics", "ST_Microelectronics", "STMicro", "ST Micro", "ST-Micro", "ST_Micro"],
    models: ["VD[- ]?(?=(?:[A-Z]*\\d){2,})[A-Z0-9]{4,}"],
  },
];

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Longest first, so "SK Hynix" wins over "Hynix".
const PREFIXES = RULES.flatMap((rule) => rule.prefixes.map((prefix) => ({ prefix, brand: rule.brand })))
  .sort((a, b) => b.prefix.length - a.prefix.length);

const MODEL_ANYWHERE = RULES.map((rule) => ({
  brand: rule.brand,
  regex: new RegExp(`${TOKEN_START}(?:${rule.models.join("|")})${TOKEN_END}`, "i"),
}));

const MODEL_AT_START = Object.fromEntries(
  RULES.map((rule) => [rule.brand, new RegExp(`^(?:${rule.models.join("|")})${TOKEN_END}`, "i")]),
);

const BRAND_TOKENS = PREFIXES.map(({ prefix, brand }) => ({
  brand,
  wrapped: new RegExp(`(?:\\(\\s*${escape(prefix)}\\s*\\)|\\[\\s*${escape(prefix)}\\s*\\])`, "i"),
  bare: new RegExp(`${TOKEN_START}${escape(prefix)}${TOKEN_END}`, "i"),
  trailingWrapped: new RegExp(`\\s*[(\\[]\\s*${escape(prefix)}\\s*[)\\]]$`, "i"),
}));

const isSeparator = (char) => /[\s_\-/:,;.]/.test(char);

function trimSeparators(text, { start = true, end = true } = {}) {
  let from = 0;
  let to = text.length;
  while (start && from < to && isSeparator(text[from])) from += 1;
  while (end && to > from && isSeparator(text[to - 1])) to -= 1;
  return text.slice(from, to);
}

// "(IMX989)" -> "IMX989", but "(a) b (c)" stays.
function unwrapParens(text) {
  if (text.length >= 2 && text.startsWith("(") && text.endsWith(")")) {
    const inner = text.slice(1, -1).trim();
    if (inner && !inner.includes("(") && !inner.includes(")")) return inner;
  }
  return text;
}

function isBrandOnly(text) {
  let bare = trimSeparators(text);
  if (/^[([].*[)\]]$/.test(bare)) bare = bare.slice(1, -1).trim();
  bare = trimSeparators(bare).toLowerCase();
  return PREFIXES.some(({ prefix }) => prefix.toLowerCase() === bare);
}

// "Sony IMX989", "Sony - IMX989", "SonyIMX766" (only before a known model code, so "SonyX" stays).
function stripLeadingBrand(text) {
  let current = text;
  let found = null;

  for (;;) {
    const lower = current.toLowerCase();
    const match = PREFIXES.find(({ prefix, brand }) => {
      if (found && brand !== found) return false;
      if (current.length <= prefix.length || !lower.startsWith(prefix.toLowerCase())) return false;
      const rest = current.slice(prefix.length);
      return isSeparator(rest[0]) ? trimSeparators(rest, { end: false }) !== "" : MODEL_AT_START[brand].test(rest);
    });
    if (!match) break;

    found = match.brand;
    current = trimSeparators(current.slice(match.prefix.length), { end: false });
  }

  return found ? { brand: found, model: unwrapParens(current) } : null;
}

// "IMX989 (Sony)", "IMX989 Sony".
function stripTrailingBrand(text) {
  for (const token of BRAND_TOKENS) {
    const match = token.trailingWrapped.exec(text);
    if (match && match.index > 0) {
      const model = trimSeparators(text.slice(0, match.index), { start: false });
      if (model) return { brand: token.brand, model };
    }
  }

  const lower = text.toLowerCase();
  for (const { prefix, brand } of PREFIXES) {
    if (text.length <= prefix.length || !lower.endsWith(prefix.toLowerCase())) continue;
    const before = text.slice(0, text.length - prefix.length);
    if (before && isSeparator(before[before.length - 1])) {
      const model = trimSeparators(before, { start: false });
      if (model) return { brand, model };
    }
  }

  return null;
}

// Takes the brand's own name out of the middle: "IMX989 Sony 1-inch" -> "IMX989 1-inch".
function withoutBrandToken(text, brand) {
  for (const kind of ["wrapped", "bare"]) {
    for (const token of BRAND_TOKENS) {
      if (token.brand !== brand) continue;
      const match = token[kind].exec(text);
      if (!match) continue;

      const before = trimSeparators(text.slice(0, match.index), { start: false });
      const after = trimSeparators(text.slice(match.index + match[0].length), { end: false });
      const joined = !before ? after
        : !after ? before
          : /[([]$/.test(before) || /^[)\]]/.test(after) ? before + after
            : `${before} ${after}`;
      if (/[\p{L}\p{N}]/u.test(joined)) return joined;
    }
  }
  return text;
}

/** { brand, model } with the brand null when unknown; null for an empty value. */
export function parseSensorModel(raw) {
  const cleaned = typeof raw === "string" ? raw.replace(/\0/g, "").trim() : "";
  if (!cleaned) return null;
  if (isBrandOnly(cleaned)) return { brand: null, model: cleaned };

  const explicit = stripLeadingBrand(cleaned) || stripTrailingBrand(cleaned);
  if (explicit) return explicit;

  const byCode = MODEL_ANYWHERE.find(({ regex }) => regex.test(cleaned));
  if (byCode) return { brand: byCode.brand, model: unwrapParens(withoutBrandToken(cleaned, byCode.brand)) };

  const named = BRAND_TOKENS.find((token) => token.bare.test(cleaned));
  if (named) {
    const model = unwrapParens(withoutBrandToken(cleaned, named.brand));
    if (model && model !== cleaned) return { brand: named.brand, model };
  }

  return { brand: null, model: cleaned };
}

/** "Sony IMX890", or the stored text when the maker isn't recognised; null when empty. */
export function formatSensorModel(raw) {
  const parsed = parseSensorModel(raw);
  if (!parsed) return null;
  return parsed.brand ? `${parsed.brand} ${parsed.model}` : parsed.model;
}
