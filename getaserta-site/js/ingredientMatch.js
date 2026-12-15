// Shared ingredient-match guards for the live v2 app (scanner.ts) and the
// public checker on getaserta.com. One copy: the site file is this file.
//
// A guard stops a whole-word hit that is not the regulated substance.
// It does not stop a different keyword in the same phrase: "almond milk"
// is not dairy, and "almond" is still a tree nut.

const PLANT_MILKS = new Set([
  "coconut",
  "oat",
  "rice",
  "hemp",
  "flax",
  "pea",
  "quinoa",
  "soy",
  "soya",
  "almond",
  "cashew",
  "hazelnut",
  "macadamia",
  "walnut",
  "pecan",
  "pistachio",
  "brazil",
  "chestnut",
]);

const PLANT_BUTTERS = new Set([
  "shea",
  "cocoa",
  "cacao",
  "mango",
  "kokum",
  "murumuru",
  "cupuacu",
  "cupuaçu",
  "illipe",
  "avocado",
  "coconut",
  "almond",
  "cashew",
  "peanut",
  "nut",
  "seed",
  "sunflower",
  "soy",
  "soya",
  "apple",
]);

/// Official OEHHA name. "crystalline silica" and "quartz" are the phrases
/// a label actually uses; bare "silica" is not this listing.
export const CRYSTALLINE_SILICA_NAME =
  "Silica, crystalline (airborne particles of respirable size)";

export const SILICA_ALIAS_KEYWORDS = ["crystalline silica", "quartz"];

const SILICA_ALIASES = {
  "crystalline silica": CRYSTALLINE_SILICA_NAME,
  quartz: CRYSTALLINE_SILICA_NAME,
};

export function normaliseMatch(keyword) {
  return String(keyword || "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function wordBefore(text, index) {
  const before = text.slice(0, index);
  const match = before.match(/([A-Za-z][A-Za-z-]*)\)?\s*$/);
  return match ? match[1].toLowerCase() : "";
}

function wordAfter(text, index, length) {
  const after = text.slice(index + length);
  const match = after.match(/^\s*([A-Za-z][A-Za-z-]*)/);
  return match ? match[1].toLowerCase() : "";
}

/// True when this hit should be ignored. `keyword` is the matched text.
export function isGuardedAllergen(keyword, text, offset) {
  const word = normaliseMatch(keyword);
  const prev = wordBefore(text, offset);
  const next = wordAfter(text, offset, keyword.length);
  if (word === "milk") return PLANT_MILKS.has(prev) || next === "thistle";
  if (word === "butter") return PLANT_BUTTERS.has(prev);
  if (word === "cream") return PLANT_MILKS.has(prev) || next === "of";
  // Bare "lecithin" is never soy or egg. "soy lecithin" and "egg lecithin"
  // are their own keywords.
  if (word === "lecithin") return true;
  // Bare "silica" is not the Prop 65 crystalline-silica listing.
  if (word === "silica") return true;
  return false;
}

function hasWord(text, phrase) {
  const body = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+");
  return new RegExp(`(?<![\\p{L}\\p{N}])${body}(?![\\p{L}\\p{N}])`, "iu").test(text);
}

/// "soy" | "egg" | "unspecified" | null when the text has no lecithin.
export function lecithinReading(text) {
  if (!hasWord(text, "lecithin")) return null;
  if (hasWord(text, "soy lecithin") || hasWord(text, "soya lecithin")) return "soy";
  if (hasWord(text, "egg lecithin")) return "egg";
  return "unspecified";
}

export function lecithinReview(text) {
  if (lecithinReading(text) !== "unspecified") return null;
  return {
    moduleKey: "uk_allergens",
    label: "Lecithin",
    notes: [
      "Lecithin is listed without a source. Name it as soy, soya, or egg. Sunflower lecithin is not soy or egg, so it is not flagged as either.",
    ],
  };
}

/// Map a label phrase onto the official Prop 65 name, or null.
export function prop65Alias(name) {
  return SILICA_ALIASES[normaliseMatch(name)] ?? null;
}

function wholeWordHits(text, phrase) {
  const body = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+");
  const re = new RegExp(`(?<![\\p{L}\\p{N}])${body}(?![\\p{L}\\p{N}])`, "giu");
  const hits = [];
  for (const match of text.matchAll(re)) hits.push({ text: match[0], index: match.index ?? 0 });
  return hits;
}

/// True when the text names a dairy ingredient that is still in scope.
export function hasRealDairy(text) {
  const phrases = [
    "buttermilk",
    "goat milk",
    "sheep milk",
    "milk powder",
    "milk chocolate",
    "whey",
    "casein",
    "caseinate",
    "lactose",
    "cheese",
    "ghee",
    "yoghurt",
    "yogurt",
    "milk",
    "butter",
    "cream",
  ];
  for (const phrase of phrases) {
    for (const hit of wholeWordHits(text, phrase)) {
      if (!isGuardedAllergen(hit.text, text, hit.index)) return true;
    }
  }
  return false;
}

function hasRealSoy(text) {
  return ["soy lecithin", "soya lecithin", "soy", "soya", "soybean", "soybeans", "tofu", "edamame", "miso", "tempeh", "tamari"].some(
    (phrase) => hasWord(text, phrase),
  );
}

function hasRealEgg(text) {
  return ["egg lecithin", "egg", "eggs", "albumen", "albumin", "ovalbumin", "mayonnaise", "meringue"].some((phrase) =>
    hasWord(text, phrase),
  );
}

function tagMatches(tags, pattern) {
  return tags.some((tag) => pattern.test(tag));
}

const MILK_TAG = /allergen:\s*milk|fda:\s*milk|\[(?:uk|us|eu)\]\s*contains:\s*milk/i;
const SOY_TAG = /allergen:\s*soy|fda:\s*soy|\[(?:uk|us|eu)\]\s*contains:\s*soy/i;
const EGG_TAG = /allergen:\s*egg|fda:\s*egg|\[(?:uk|us|eu)\]\s*contains:\s*egg/i;
const SILICA_TAG = /\[ca warning\]:\s*silica\b/i;

function emphasised(html, word) {
  return new RegExp(`<(?:strong|b)>\\s*${word}\\s*<\\/(?:strong|b)>`, "i").test(html);
}

/// Reviews for a fix Aserta already applied that this matcher would not
/// apply again. The merchant can undo it.
export function falseFixReviews(input) {
  const text = input.text || "";
  const html = input.html || "";
  const tags = input.tags || [];
  const warning = input.warningText || "";
  const reviews = [];

  const dairyMarked =
    tagMatches(tags, MILK_TAG) ||
    emphasised(html, "milk") ||
    emphasised(html, "butter") ||
    emphasised(html, "cream");
  if (dairyMarked && !hasRealDairy(text)) {
    reviews.push({
      moduleKey: "uk_allergens",
      label: "Milk",
      notes: [
        "A milk, butter, or cream mark on this product comes from a non-dairy phrase such as coconut milk or shea butter. Undo that change if Aserta applied it.",
      ],
    });
  }

  const reading = lecithinReading(text);
  if (reading === "unspecified" && (tagMatches(tags, SOY_TAG) || emphasised(html, "lecithin")) && !hasRealSoy(text)) {
    reviews.push({
      moduleKey: "uk_allergens",
      label: "Lecithin",
      notes: [
        "Lecithin was treated as soy. It has no soy source. Undo that change if Aserta applied it.",
      ],
    });
  }
  if (reading === "unspecified" && tagMatches(tags, EGG_TAG) && !hasRealEgg(text)) {
    reviews.push({
      moduleKey: "uk_allergens",
      label: "Lecithin",
      notes: [
        "Lecithin was treated as egg. It has no egg source. Undo that change if Aserta applied it.",
      ],
    });
  }

  const warningNamesBareSilica = /\bsilica\b/i.test(warning) && !/crystalline|quartz/i.test(warning);
  if (warningNamesBareSilica || tagMatches(tags, SILICA_TAG)) {
    reviews.push({
      moduleKey: "ca_prop65",
      label: "CA Prop 65",
      notes: [
        "A Prop 65 warning names silica. The listing is crystalline silica (airborne particles of respirable size), not every silica on a label. Undo that warning if Aserta added it.",
      ],
    });
  }

  return reviews;
}

const api = {
  CRYSTALLINE_SILICA_NAME,
  SILICA_ALIAS_KEYWORDS,
  normaliseMatch,
  isGuardedAllergen,
  lecithinReading,
  lecithinReview,
  prop65Alias,
  hasRealDairy,
  falseFixReviews,
};

export default api;

if (typeof globalThis !== "undefined") globalThis.AsertaIngredientMatch = api;
