(() => {
  "use strict";

  const japanese = /\u30af\u30ed\u30b9\u30e1\u30bd\u30c3\u30c9(?:\s*(?:™[\ufe0e\ufe0f]?|&trade;|&#8482;|&#x2122;|\(TM\)))?/gi;
  const english = /\bCross[ -]+Method(?:\s*(?:™[\ufe0e\ufe0f]?|&trade;|\(TM\)))?/gi;

  function normalize(value) {
    if (typeof value === "string") {
      return /^(?:https?:|data:|mailto:|tel:)/i.test(value)
        ? value
        : value.replace(japanese, "外部相談窓口").replace(english, "External Consultation Desk");
    }
    if (Array.isArray(value)) return value.map(normalize);
    if (value && typeof value === "object") {
      return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, normalize(item)]));
    }
    return value;
  }

  window.TsunagariBrand = Object.freeze({ normalize });
})();
