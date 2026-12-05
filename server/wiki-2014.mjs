import { load } from "cheerio";
import { parseLinks, parseEquipmentRows, wikiUrl, pageText } from "./wiki.mjs";
import { weaponProperties } from "../shared/weapon-catalog.mjs";
const origin = "https://dnd5e.wikidot.com";
const clean = (value) => value.replace(/\s+/g, " ").trim();
const slug = (value) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
export const classNames2014 = [
  "Artificer",
  "Barbarian",
  "Bard",
  "Cleric",
  "Druid",
  "Fighter",
  "Monk",
  "Paladin",
  "Ranger",
  "Rogue",
  "Sorcerer",
  "Warlock",
  "Wizard",
];
const links = (html, category, predicate = () => true) =>
  parseLinks(html, category, predicate, "#page-content a[href]", origin);
export function parseSpells2014(html) {
  const $ = load(html),
    spells = [];
  $("#page-content .yui-content > div").each((level, panel) => {
    $(panel)
      .find("tr")
      .each((i, row) => {
        const cells = $(row).children("td");
        if (cells.length !== 6) return;
        const v = (n) => clean(cells.eq(n).text());
        const url = wikiUrl(cells.eq(0).find("a").attr("href"), origin);
        if (!url) return;
        spells.push({
          key: new URL(url).pathname.slice(1),
          name: v(0),
          level,
          school: v(1)
            .replace(/\(.*?\)/g, " ")
            .trim(),
          classes: [],
          castingTime: v(2),
          range: v(3),
          duration: v(4).replace(/^Concentration,?\s*(up to\s*)?/i, ""),
          concentration: /concentration/i.test(v(4)),
          ritual: /ritual/i.test(v(1)),
          components: v(5),
          description: "",
          higherLevel: "",
          url,
        });
      });
  });
  if (spells.length < 100 || spells.some((spell) => spell.level > 9))
    throw Error("2014 spell index format changed.");
  return spells;
}
export function parseWeapons2014(html) {
  const $ = load(html),
    weapons = [];
  $("#page-content table").each((i, table) => {
    let group;
    $(table)
      .find("tr")
      .each((i, row) => {
        const heading = clean($(row).children("th").text()).match(
          /(Simple|Martial) (Melee|Ranged)/i,
        );
        if (heading) group = heading;
        const cells = $(row).children("td");
        if (!group || cells.length !== 5) return;
        const v = (n) => clean(cells.eq(n).text());
        const damage = v(2).match(
          /^(\d+d\d+|\d+)\s+(bludgeoning|piercing|slashing)/i,
        );
        if (!damage) return; // Unusual weapons remain available through source references/custom weapons.
        let name = v(0).split("\n")[0];
        const props = v(4);
        const propertyNames = weaponProperties.filter((p) =>
          props.toLowerCase().includes(p.toLowerCase()),
        );
        weapons.push({
          key: slug(name),
          name,
          category: group[1],
          kind: group[2],
          damageDice: damage[1],
          damageType: damage[2],
          properties: propertyNames,
          mastery: "",
          versatileDice: props.match(/versatile\s*\(([^)]+)\)/i)?.[1] || "",
          range:
            props.match(/(?:range\s*\(?|thrown\s*\()(\d+\/\d+)/i)?.[1] || "",
          ammunition: propertyNames.includes("Ammunition")
            ? /crossbow/i.test(name)
              ? "Crossbow bolts"
              : /sling/i.test(name)
                ? "Sling bullets"
                : /blowgun/i.test(name)
                  ? "Blowgun needles"
                  : "Arrows"
            : "",
          weight: v(3),
          cost: v(1),
          url: origin + "/weapons",
        });
      });
  });
  if (weapons.length < 30) throw Error("2014 weapon index format changed.");
  return [...new Map(weapons.map((w) => [w.key, w])).values()];
}
export function parseClass2014(html, name) {
  const $ = load(html);
  let rows = [];
  $("#page-content table").each((i, table) => {
    if (rows.length >= 18) return;
    let headers;
    $(table)
      .find("tr")
      .each((i, row) => {
        const th = $(row).children("th");
        if (th.length > 2 && /level/i.test(th.first().text()))
          headers = th.map((i, e) => clean($(e).text())).get();
        const td = $(row).children("td");
        if (
          !headers ||
          td.length !== headers.length ||
          !/^\d+(?:st|nd|rd|th)$/.test(clean(td.first().text()))
        )
          return;
        const data = Object.fromEntries(
          headers.map((h, i) => [h, clean(td.eq(i).text())]),
        );
        const level = parseInt(td.first().text());
        const number = (value) =>
          value?.includes("Mage Hand") ? 3 : parseInt(value) || 0;
        const slots = Array.from({ length: 9 }, (_, i) =>
          number(
            data[
              ["1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th", "9th"][i]
            ],
          ),
        );
        if (data["Spell Slots"]) {
          slots.fill(0);
          const slotLevel = number(data["Slot Level"]);
          if (slotLevel) slots[slotLevel - 1] = number(data["Spell Slots"]);
        }
        rows.push({
          level,
          cantrips: number(data["Cantrips Known"]),
          known: number(data["Spells Known"]),
          slots,
        });
      });
  });
  if (rows.length < (name.includes(":") ? 18 : 20))
    throw Error(`2014 ${name} progression unavailable.`);
  const equipment = [];
  $(
    "#page-content h2,#page-content h3,#page-content h4,#page-content h5,#page-content h6",
  ).each((i, h) => {
    if (clean($(h).text()) !== "Equipment") return;
    $(h)
      .nextUntil("h2,h3,h4,h5,h6")
      .each((i, e) => {
        if ($(e).is("p") && $(e).find("br").length) {
          const copy = $(e).clone();
          copy.find("br").replaceWith("\n");
          equipment.push(
            ...copy
              .text()
              .split("\n")
              .map(clean)
              .filter((line) => line.startsWith("•"))
              .map((line) => line.replace(/^•\s*/, "")),
          );
        }
        if ($(e).is("ul"))
          $(e)
            .children("li")
            .each((i, li) => equipment.push(clean($(li).text())));
      });
  });
  return { rows, equipment, url: origin + "/" + name.toLowerCase() };
}
export async function build2014Catalog(get) {
  const home = await get(origin + "/");
  const entries = [];
  const classes = links(
    home,
    "Classes",
    (p) =>
      classNames2014.some((c) => p === "/" + c.toLowerCase()) ||
      [
        "/blood-hunter",
        "/mystic",
        "/ranger-revised",
        "/ranger-ambuscade-ua",
        "/ranger-no-spells",
        "/rune-scribe",
      ].includes(p),
  );
  entries.push(...classes);
  for (const c of [...classNames2014, "Blood-Hunter", "Mystic"]) {
    const prefix = "/" + c.toLowerCase() + ":";
    entries.push(
      ...links(
        home,
        "Subclasses",
        (p) =>
          p.startsWith(prefix) &&
          p.split(":").length === 2 &&
          !/:(?:eldritch-invocations|infusions|metamagic|fighting-style)$/.test(
            p,
          ),
      ),
    );
  }
  entries.push(
    ...links(home, "Class options", (p) =>
      /:(?:eldritch-invocations|infusions|metamagic|maneuvers|fighting-style)/.test(
        p,
      ),
    ),
  );
  entries.push(
    ...links(home, "Backgrounds", (p) => p.startsWith("/background:")),
    ...links(home, "Feats", (p) => p.startsWith("/feat:")),
    ...links(
      home,
      "Species",
      (p) =>
        !p.includes(":") &&
        /\/(?:dragonborn|dwarf|elf|gnome|half-elf|half-orc|halfling|human|tiefling)$/.test(
          p,
        ),
    ),
    ...links(home, "Class options", (p) =>
      /^\/(?:eldritch-invocation|fighting-style|artificer-infusion|metamagic):/.test(
        p,
      ),
    ),
  );
  const lineage = await get(origin + "/lineage");
  entries.push(
    ...links(
      lineage,
      "Species",
      (p) => p !== "/lineage" && !/^\/(?:spells|system):/.test(p),
    ),
  );
  const spells = parseSpells2014(await get(origin + "/spells"));
  for (const name of [
    "Artificer",
    "Bard",
    "Cleric",
    "Druid",
    "Paladin",
    "Ranger",
    "Sorcerer",
    "Warlock",
    "Wizard",
  ]) {
    const html = await get(origin + "/spells:" + name.toLowerCase());
    const urls = new Set(
      links(html, "Spells", (p) => p.startsWith("/spell:")).map((e) => e.url),
    );
    for (const spell of spells)
      if (urls.has(spell.url)) spell.classes.push(name);
  }
  const weapons = parseWeapons2014(await get(origin + "/weapons"));
  const mechanics = {};
  for (const name of classNames2014)
    mechanics[name] = parseClass2014(
      await get(origin + "/" + name.toLowerCase()),
      name,
    );
  for (const [name, path] of [
    ["Eldritch Knight", "fighter:eldritch-knight"],
    ["Arcane Trickster", "rogue:arcane-trickster"],
  ])
    mechanics[name] = parseClass2014(await get(origin + "/" + path), path);
  for (const path of [
    "weapons",
    "armor",
    "adventuring-gear",
    "tools",
    "mounts-vehicles",
    "currency",
    "poisons",
    "siege-equipment",
    "trinkets",
    "wondrous-items",
  ]) {
    const html = await get(origin + "/" + path);
    const category = path === "wondrous-items" ? "Magic items" : "Equipment";
    entries.push(
      ...parseEquipmentRows(html, origin + "/" + path).map((e) => ({
        ...e,
        category,
      })),
      ...links(html, category, (p) => p !== "/" + path),
    );
  }
  entries.push(
    ...links(home, "Rules", (p) =>
      /^\/(?:sidekicks|survivors|blessings|charms|dark-gifts|epic-boons|madness|spell-points|supernatural-gifts)$/.test(
        p,
      ),
    ),
  );
  if (entries.filter((e) => e.category === "Subclasses").length < 30)
    throw Error("2014 subclass index incomplete.");
  return { spells, weapons, entries, mechanics };
}

export function parseBackground2014(html, key) {
  const $ = load(html);
  $(".hover > span").remove();
  const label = $("#page-content strong")
    .filter((i, e) => $(e).text().trim() === "Equipment:")
    .first();
  const equipment = label
    .parent()
    .text()
    .match(/Equipment:\s*([\s\S]*)/)?.[1]
    .trim();
  if (!equipment) throw Error(`2014 ${key} equipment unavailable.`);
  const gold = Number([...equipment.matchAll(/(\d+)\s*gp/gi)].at(-1)?.[1] || 0);
  return {
    name: key
      .split("-")
      .map((s) => s[0].toUpperCase() + s.slice(1))
      .join(" "),
    url: origin + "/background:" + key,
    equipment,
    gold,
  };
}

export function parseLineages2014(html) {
  const records = parseLinks(
    html,
    "Species",
    (path) => /^\/lineage:[a-z0-9-]+$/i.test(path),
    "#page-content table a[href]",
    origin,
  ).map((entry) => ({
    ...entry,
    name: /-ua(?:-|$)/i.test(entry.key) ? `${entry.name} (UA)` : entry.name,
  }));
  if (records.length < 60)
    throw Error("2014 lineage index is incomplete or its format changed.");
  return records;
}
