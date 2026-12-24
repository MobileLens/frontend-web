// Where a phone's picture comes from: the fields of the form, their limits (the backend's) and rules.
export const SOURCE_FIELDS = [
  { key: "imageSourceUrl", label: "Picture source", hint: "The page it comes from, https://…", max: 512, missing: "Enter where the picture comes from." },
  { key: "imageAuthor", label: "Picture author", hint: "The person or company that made it.", max: 256, missing: "Enter the picture's author." },
  { key: "imageLicence", label: "Picture licence", hint: "E.g. CC BY-SA 4.0, or how its use is allowed.", max: 128, missing: "Enter the picture's licence." },
];

export function pictureSource(phone) {
  return Object.fromEntries(SOURCE_FIELDS.map(({ key }) => [key, phone?.[key] ?? ""]));
}

export function sourceValues(source) {
  return Object.fromEntries(SOURCE_FIELDS.map(({ key }) => [key, source[key].trim() || null]));
}

function isWebAddress(address) {
  try {
    return ["http:", "https:"].includes(new URL(address).protocol);
  } catch {
    return false;
  }
}

// "" when fine. Pictures from before these fields existed may stay without them; a new one may not.
export function sourceProblem(source, { newPicture }) {
  const values = sourceValues(source);
  const missing = newPicture && SOURCE_FIELDS.find(({ key }) => !values[key]);
  if (missing) return missing.missing;
  if (values.imageSourceUrl && !isWebAddress(values.imageSourceUrl)) {
    return "The source must be an address starting with http:// or https://.";
  }
  return "";
}
