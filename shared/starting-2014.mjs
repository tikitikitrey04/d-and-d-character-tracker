import { mechanics2014 } from "./legacy2014.mjs";
import backgrounds from "../src/data/backgrounds-2014.json" with { type: "json" };
import { makeWeapon } from "./weapon-catalog.mjs";
import { newId } from "./id.mjs";
const normalize = (text) =>
  text
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
export const background2014 = (name) =>
  Object.values(backgrounds).find((b) => normalize(b.name) === normalize(name));
// Split lists without breaking the explanatory parentheticals in source rows.
function splitItems(text) {
  let depth = 0,
    start = 0;
  const result = [];
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "(") depth++;
    if (text[i] === ")") depth--;
    if (depth === 0 && (text[i] === "," || text.slice(i, i + 5) === " and ")) {
      result.push(text.slice(start, i).trim());
      start = i + (text[i] === "," ? 1 : 5);
      i = start - 1;
    }
  }
  result.push(text.slice(start).trim());
  return result.filter(Boolean).map((s) => s.replace(/^and\s+/i, ""));
}
export function kitLines2014(c) {
  return mechanics2014[c.class]?.equipment || [];
}
export function kitOptions2014(line) {
  const parts = line.split(/\([a-z]\)\s*/i).slice(1);
  return parts.length
    ? parts.map((s) => s.replace(/,?\s*(?:or)?\s*$/i, "").trim())
    : [line];
}
export function kitPlan2014(
  c,
  selection = {},
  rules = { weapons: [], entries: [] },
) {
  const lines = kitLines2014(c),
    background = background2014(c.background),
    items = [],
    choices = [];
  const sourceInstructions = [];
  const gear = rules.entries.filter(
    (e) => e.category === "Equipment" && e.inline,
  );
  function addPhrase(phrase, id, url) {
    let text = phrase.replace(/\s*\(if proficient\)/i, "").trim();
    if (!text || /^\d+\s*(?:gp|arrows|bolts|bullets)$/i.test(text)) return;
    const generic = text.match(
      /(?:any\s+)?(two|a|any)\s+(simple|martial)(?:\s+(melee|ranged))?\s+weapons?/i,
    );
    if (generic) {
      const options = rules.weapons.filter(
        (w) =>
          w.category.toLowerCase() === generic[2].toLowerCase() &&
          (!generic[3] || w.kind.toLowerCase() === generic[3].toLowerCase()),
      );
      for (let k = 0; k < (generic[1].toLowerCase() === "two" ? 2 : 1); k++) {
        const choiceId = `${id}-${k}`,
          key = selection.legacyWeapons?.[choiceId] || options[0]?.key;
        const weapon = options.find((w) => w.key === key);
        if (!weapon && rules.weapons.length)
          throw Error("Choose a valid starting weapon.");
        choices.push({
          id: choiceId,
          label: `${generic[2]} ${generic[3] || ""} weapon ${k + 1}`,
          options,
          key,
        });
        if (weapon) items.push({ weapon, quantity: 1 });
      }
      return;
    }
    let quantity = 1;
    const match = text.match(/^(two|four|five|ten|\d+)\s+/i);
    if (match) {
      quantity =
        { two: 2, four: 4, five: 5, ten: 10 }[match[1].toLowerCase()] ||
        Number(match[1]);
      text = text.slice(match[0].length);
    }
    text = text
      .replace(/^(?:an?|any other|any)\s+/i, "")
      .replace(/,?\s*or\s*$/i, "");
    if (
      /musical instrument|artisan.s tools|holy symbol|arcane focus|druidic focus/i.test(
        text,
      )
    ) {
      const names = /musical instrument/i.test(text)
        ? [
            "bagpipes",
            "drum",
            "dulcimer",
            "flute",
            "lute",
            "lyre",
            "horn",
            "pan flute",
            "shawm",
            "viol",
          ]
        : /artisan/i.test(text)
          ? [
              "alchemist",
              "brewer",
              "calligrapher",
              "carpenter",
              "cartographer",
              "cobbler",
              "cook",
              "glassblower",
              "jeweler",
              "leatherworker",
              "mason",
              "painter",
              "potter",
              "smith",
              "tinker",
              "weaver",
              "woodcarver",
            ]
          : /holy symbol/i.test(text)
            ? ["amulet", "emblem", "reliquary"]
            : /arcane focus/i.test(text)
              ? ["crystal", "orb", "rod", "staff", "wand"]
              : ["sprig of mistletoe", "totem", "wooden staff", "yew wand"];
      const options = gear.filter((e) =>
        names.some(
          (n) =>
            normalize(e.name) === n || normalize(e.name).startsWith(n + " "),
        ),
      );
      if (options.length) {
        const key = selection.legacyWeapons?.[id] || options[0].key;
        const entry = options.find((e) => e.key === key);
        if (!entry) throw Error("Choose valid starting equipment.");
        choices.push({ id, label: text, options, key });
        items.push({ entry, quantity });
        return;
      }
    }
    const key = normalize(
      text.replace(/\([^)]*\)/g, "").replace(/\s+containing\s+\d+\s*gp/i, ""),
    );
    const weapon = rules.weapons.find((w) => {
      const name = normalize(w.name),
        alias = name.includes("crossbow")
          ? name.split(" ").reverse().join(" ")
          : name;
      return [name, alias, name + "s", alias + "s"].includes(key);
    });
    if (weapon) {
      items.push({ weapon, quantity });
      return;
    }
    const simplified = key
      .replace(/^set of /, "")
      .replace(/^wooden shield$/, "shield")
      .replace(/^leather armor$/, "leather")
      .replace(/^studded leather armor$/, "studded leather");
    const entry =
      gear.find((e) => normalize(e.name) === simplified) ||
      gear.find((e) => normalize(e.name) === simplified.replace(/s$/, ""));
    items.push({
      entry: entry || {
        name: text.replace(/\s+containing\s+\d+\s*gp/i, "").slice(0, 200),
        detail: text,
        url,
      },
      quantity,
    });
  }
  lines.forEach((line, i) => {
    const options = kitOptions2014(line),
      text = options[selection.legacyOptions?.[i] || 0];
    if (!text) throw Error("Choose a valid class starting equipment option.");
    sourceInstructions.push(text);
    const before = items.length;
    splitItems(text).forEach((phrase, j) =>
      addPhrase(phrase, `${i}-${j}`, mechanics2014[c.class].url),
    );
    const ammo = Number(
      text.match(/(\d+)\s+(?:arrows|bolts|bullets)/i)?.[1] || 0,
    );
    if (ammo) {
      const ranged = items
        .slice(before)
        .find((item) => item.weapon?.properties.includes("Ammunition"));
      if (ranged) ranged.ammunitionCount = ammo;
    }
  });
  if (background)
    splitItems(background.equipment).forEach((phrase, i) =>
      addPhrase(phrase, `background-${i}`, background.url),
    );
  return {
    lines,
    items,
    choices,
    background,
    gold: background?.gold || 0,
    sourceInstructions,
  };
}
export function applyStarting2014(c, selection, rules) {
  if (!rules.weapons.length || !rules.entries.length)
    throw Error(
      "Wait for the 2014 wiki catalog to load before applying starting equipment.",
    );
  const plan = kitPlan2014(c, selection, rules);
  const next = {
    ...c,
    gold: c.gold + plan.gold,
    inventory: [...c.inventory],
    weapons: [...(c.weapons || [])],
  };
  for (const item of plan.items) {
    if (item.weapon)
      next.weapons.push({
        ...makeWeapon(item.weapon, newId()),
        quantity: item.quantity,
        ammunitionCount: item.ammunitionCount || 0,
      });
    else
      next.inventory.push({
        id: newId(),
        name: item.entry.name,
        detail: `${item.entry.detail || ""}\nSource: ${item.entry.url}`,
        quantity: item.quantity,
        equipped:
          selection.equipArmor !== false &&
          /^(?:leather|studded leather|chain mail|chain shirt|scale mail|shield)$/i.test(
            item.entry.name,
          ),
      });
  }
  return next;
}
