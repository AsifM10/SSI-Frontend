export const normalizeTags = (raw) => {
  let list = [];

  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === "string" && raw.trim()) {
    const clean = raw.trim();

    if (clean === "string" || clean === "[]" || clean === "[null]" || clean === "null") {
      return [];
    }

    const stripped = clean.replace(/^\[|\]$/g, "").replace(/["']/g, "");
    list = stripped ? stripped.split(",") : [];
  }

  return list.map((t) => String(t).trim()).filter(Boolean);
};
/**
 * Display-only: drops leading emoji/pictographs (and the space after them)
 * from a stored title. The stored value is not changed.
 */
export const stripLeadingEmoji = (text) =>
  String(text ?? "").replace(/^(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\u200D|\uFE0F|\u20E3|\s)+/u, "");
