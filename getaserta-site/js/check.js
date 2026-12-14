(function () {
  var PLANT_BEFORE_BUTTER = {
    peanut: 1, almond: 1, cocoa: 1, cacao: 1, shea: 1, mango: 1, nut: 1,
    seed: 1, sunflower: 1, cashew: 1, soy: 1, soya: 1, apple: 1, illipe: 1,
    kokum: 1, cupuacu: 1, murumuru: 1
  };
  var PLANT_BEFORE_MILK = {
    coconut: 1, oat: 1, almond: 1, soy: 1, soya: 1, rice: 1, hemp: 1,
    cashew: 1, pea: 1, macadamia: 1, hazelnut: 1, flax: 1, quinoa: 1
  };
  var NON_GLUTEN_FLOUR = {
    rice: 1, almond: 1, oat: 1, oats: 1, coconut: 1, chickpea: 1, gram: 1,
    corn: 1, maize: 1, potato: 1, tapioca: 1, buckwheat: 1, chestnut: 1,
    sorghum: 1, teff: 1, millet: 1, quinoa: 1, cassava: 1, banana: 1,
    lentil: 1, bean: 1, pea: 1, hemp: 1, flax: 1, arrowroot: 1
  };
  var NON_WHEAT_FLOUR = {
    rice: 1, almond: 1, oat: 1, oats: 1, coconut: 1, chickpea: 1, gram: 1,
    corn: 1, maize: 1, potato: 1, tapioca: 1, buckwheat: 1, chestnut: 1,
    sorghum: 1, teff: 1, millet: 1, quinoa: 1, cassava: 1, banana: 1,
    lentil: 1, bean: 1, pea: 1, hemp: 1, flax: 1, arrowroot: 1,
    spelt: 1, rye: 1, barley: 1
  };

  function prevWord(text, index) {
    var before = text.slice(0, index).toLowerCase();
    var match = before.match(/([a-z0-9-]+)\s*$/);
    return match ? match[1] : "";
  }

  function nextWord(text, index, len) {
    var after = text.slice(index + len).toLowerCase();
    var match = after.match(/^\s*([a-z0-9-]+)/);
    return match ? match[1] : "";
  }

  function findSpans(text, phrase) {
    var lower = text.toLowerCase();
    var needle = phrase.toLowerCase();
    var found = [];
    var from = 0;
    if (!needle) return found;
    while (from <= lower.length) {
      var at = lower.indexOf(needle, from);
      if (at === -1) break;
      var before = at === 0 ? "" : lower.charAt(at - 1);
      var after = lower.charAt(at + needle.length);
      var isBoundary = function (ch) { return !ch || !/[a-z0-9]/.test(ch); };
      if (isBoundary(before) && isBoundary(after)) found.push(at);
      from = at + needle.length;
    }
    return found;
  }

  function suppressed(text, index, phrase, groupId) {
    var word = phrase.toLowerCase();
    var prev = prevWord(text, index);
    var next = nextWord(text, index, phrase.length);
    if (word === "milk" && (PLANT_BEFORE_MILK[prev] || next === "thistle")) return true;
    if (word === "butter" && PLANT_BEFORE_BUTTER[prev]) return true;
    if (word === "cream" && (prev === "coconut" || next === "of")) return true;
    if (word === "flour") {
      var block = groupId === "wheat" ? NON_WHEAT_FLOUR : NON_GLUTEN_FLOUR;
      if (block[prev]) return true;
    }
    if (word === "lead" && (next === "to" || next === "the" || next === "a")) return true;
    if (word === "silica") return true;
    return false;
  }

  function detailFor(kind, label) {
    if (kind === "prop65" && /titanium dioxide/i.test(label)) {
      return "Titanium dioxide is on the Prop 65 list for airborne, unbound particles. A name on a label is a prompt to check the form, not a warning by itself.";
    }
    if (kind === "prop65" && /aloe vera/i.test(label)) {
      return "Aloe vera is on the Prop 65 list for non-decolorized whole-leaf extract, not every aloe ingredient.";
    }
    if (kind === "prop65") {
      return "This name is on the California Prop 65 list Aserta uses. A warning depends on exposure and the form of the chemical, not on the name alone.";
    }
    if (kind === "allergen") {
      return "This name is on the allergen list for this region. On a food label it usually needs emphasis in the ingredient list. A paste cannot show bold or capitals.";
    }
    return label;
  }

  function lecithinPhrases(groupId) {
    var id = groupId.toLowerCase();
    if (id.indexOf("soy") !== -1) return ["soy lecithin", "soya lecithin"];
    if (id.indexOf("egg") !== -1) return ["egg lecithin"];
    return [];
  }

  function scan(text, modules) {
    var lists = window.ASERTA_LISTS || {};
    var flags = [];
    var notes = [];
    var lower = text.toLowerCase();

    if (/\blecithin\b/.test(lower) && !/\b(?:soy|soya|egg)\s+lecithin\b/.test(lower)) {
      notes.push("Lecithin is listed without a source this check treats as an allergen. Name it as soy, soya, or egg if that is what it is. Sunflower lecithin is not flagged.");
    }
    if (/\bsilica\b/.test(lower)) {
      notes.push("Silica is not flagged. The Prop 65 entry is crystalline silica, not every silica on a cream or powder label.");
    }

    modules.forEach(function (mod) {
      (lists[mod] || []).forEach(function (group) {
        var keywords = group.keywords.slice().sort(function (a, b) { return b.length - a.length; });
        var hits = [];
        keywords.forEach(function (keyword) {
          var phrases = keyword.toLowerCase() === "lecithin" ? lecithinPhrases(group.id) : [keyword];
          phrases.forEach(function (phrase) {
            findSpans(text, phrase).forEach(function (at) {
              if (suppressed(text, at, phrase, group.id)) return;
              hits.push({ phrase: phrase, at: at, len: phrase.length });
            });
          });
        });
        hits.sort(function (a, b) { return b.len - a.len || a.at - b.at; });
        var kept = [];
        hits.forEach(function (hit) {
          var overlaps = kept.some(function (earlier) {
            return hit.at < earlier.at + earlier.len && earlier.at < hit.at + hit.len;
          });
          if (!overlaps) kept.push(hit);
        });
        if (!kept.length) return;
        var terms = [];
        kept.forEach(function (hit) {
          if (terms.indexOf(hit.phrase) === -1) terms.push(hit.phrase);
        });
        flags.push({
          module: mod,
          label: group.label,
          kind: group.kind,
          terms: terms,
          detail: detailFor(group.kind, group.label)
        });
      });
    });

    return { flags: flags, notes: notes };
  }

  window.AsertaCheck = { scan: scan };
})();
