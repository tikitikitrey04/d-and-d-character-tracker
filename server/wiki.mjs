import { build2014Catalog, parseLineages2014 } from "./wiki-2014.mjs";
import { load } from "cheerio";
import { mkdir, readFile, writeFile, rename } from "node:fs/promises";
import { join } from "node:path";
import { weaponProperties } from "../shared/weapon-catalog.mjs";

export const WIKI_ORIGIN = "https://dnd2024.wikidot.com";
const DAY = 86400000;
const clean = (s) => s.replace(/\s+/g, " ").trim();
const slug = (s) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
export function wikiUrl(href, origin = WIKI_ORIGIN) {
  if (typeof href !== "string" || !href) return null;
  try {
    const url = new URL(href, origin);
    if (
      url.origin !== origin ||
      url.search ||
      url.username ||
      url.password ||
      !/^\/[a-z0-9:-]*$/i.test(url.pathname)
    )
      return null;
    url.hash = "";
    return url.href;
  } catch {
    return null;
  }
}
export function pageText(html) {
  const $ = load(html);
  const content = $("#page-content").clone();
  content
    .find("script,style,.collapsible-block-link,.toc,.page-rate-widget-box")
    .remove();
  content.find("br").replaceWith("\n");
  content.find("th,td").append(" | ");
  content.find("p,li,tr,h1,h2,h3,h4,h5,h6").append("\n");
  return content.text().split("\n").map(clean).filter(Boolean).join("\n");
}
function document(html) {
  const $ = load(html);
  if (
    !$("#page-content").length ||
    /page does not exist/i.test($("#page-title").text())
  )
    throw new Error("Wiki page missing or unreadable.");
  return $;
}
export function parseSpells(html) {
  const $ = document(html),
    spells = [];
  $("#page-content .yui-content > div").each((level, panel) => {
    $(panel)
      .find("table tr")
      .each((i, row) => {
        const cells = $(row).children("td");
        if (cells.length !== 7) return;
        const url = wikiUrl(cells.eq(0).find("a").attr("href"));
        if (!url) return;
        const value = (n) => clean(cells.eq(n).text());
        spells.push({
          key: new URL(url).pathname.slice(1),
          name: value(0),
          level,
          school: value(1)
            .replace(/\(.*?\)/g, "")
            .trim(),
          classes: value(2).split(",").map(clean),
          castingTime: value(3).replace(/\s*(?:or R|\(R\))$/g, ""),
          range: value(4),
          components: value(5),
          duration: value(6).replace(/^C,?\s*(up to\s*)?/i, ""),
          concentration: /^C[,\s]/.test(value(6)),
          ritual: /\bR\b|Ritual/i.test(value(3)),
          description: "",
          higherLevel: "",
          url,
        });
      });
  });
  if (spells.length < 100 || spells.some((s) => s.level > 9))
    throw new Error("Wiki spell table format changed.");
  return spells;
}
export function parseWeapons(html) {
  const $ = document(html),
    weapons = [];
  $("#page-content table").each((i, table) => {
    const heading = clean($(table).find("th").first().text());
    const group = heading.match(/(Simple|Martial) (Melee|Ranged)/);
    if (!group) return;
    $(table)
      .find("tr")
      .each((i, row) => {
        const cells = $(row).children("td");
        if (cells.length !== 6) return;
        const v = (n) => clean(cells.eq(n).text());
        const damage = v(1).match(/^(\d+d\d+|\d+)\s+(.+)$/);
        if (!damage) throw new Error("Unrecognized wiki weapon damage.");
        const name = v(0).replace(/\*+$/, "");
        weapons.push({
          key: slug(name),
          name,
          category: group[1],
          kind: group[2],
          damageDice: damage[1],
          damageType: damage[2],
          properties: weaponProperties.filter((p) => v(2).includes(p)),
          mastery: v(3).replace(/^[—–-]$/, ""),
          versatileDice: v(2).match(/Versatile\s*\(([^)]+)\)/)?.[1] || "",
          range: v(2).match(/Range\s+(\d+\/\d+)/i)?.[1] || "",
          ammunition:
            v(2).match(/Ammunition\s*\([^;]*;\s*([^)]*)\)/i)?.[1] || "",
          weight: v(4),
          cost: v(5),
          url: `${WIKI_ORIGIN}/equipment:weapon`,
        });
      });
  });
  if (weapons.length < 30)
    throw new Error("Wiki weapons table format changed.");
  return weapons;
}
export function parseLinks(
  html,
  category,
  predicate = () => true,
  selector = "#page-content a[href]",
  origin = WIKI_ORIGIN,
) {
  const $ = document(html),
    records = new Map();
  $(selector).each((i, a) => {
    const url = wikiUrl($(a).attr("href"), origin),
      name = clean($(a).text());
    if (url && name && predicate(new URL(url).pathname))
      records.set(url, {
        key: new URL(url).pathname.slice(1),
        name,
        category,
        url,
      });
  });
  return [...records.values()];
}
// Some mundane equipment is only a table row, with no separate wiki page.
export function parseEquipmentRows(html, url) {
  const origin = new URL(url).origin;
  const $ = document(html),
    records = [];
  $("#page-content table").each((i, table) => {
    const headers = $(table)
      .find("tr")
      .filter((i, r) => $(r).children("th").length > 1)
      .first()
      .children("th")
      .map((i, e) => clean($(e).text()))
      .get();
    if (!headers.length) return;
    $(table)
      .find("tr")
      .each((i, row) => {
        const cells = $(row).children("td");
        if (cells.length !== headers.length || !cells.length) return;
        const name = clean(cells.first().text());
        if (!name || name.length > 150) return;
        const linked = wikiUrl(cells.first().find("a").attr("href"), origin);
        records.push({
          key: `${new URL(url).pathname.slice(1)}:${slug(name)}`,
          name,
          category: "Equipment",
          url: linked || url,
          inline: !linked,
          cost: clean(
            cells.eq(headers.findIndex((h) => /cost|price/i.test(h))).text(),
          ),
          weight: clean(
            cells.eq(headers.findIndex((h) => /weight/i.test(h))).text(),
          ),
          detail: cells
            .map((i, e) => `${headers[i]}: ${clean($(e).text())}`)
            .get()
            .join("\n"),
        });
      });
  });
  return records;
}

export function createWikiStore({
  directory = "data/wiki",
  fetcher = fetch,
  intervalMs = DAY,
  delayMs = 500,
  origin = WIKI_ORIGIN,
} = {}) {
  const WIKI_ORIGIN = origin;
  let catalog = null,
    pending = null,
    timer,
    stopped = false,
    error = null,
    checkedAt = null;
  const details = new Map(),
    requests = new Map();
  let downloadQueue = Promise.resolve();
  const file = join(directory, "catalog.json");
  const empty = () => ({
    source: WIKI_ORIGIN,
    updatedAt: null,
    spells: [],
    weapons: [],
    entries: [],
  });
  async function save(path, value) {
    await mkdir(directory, { recursive: true });
    const temp = `${path}.tmp`;
    await writeFile(temp, JSON.stringify(value));
    await rename(temp, path);
  }
  async function download(url) {
    if (stopped) throw new Error("Wiki synchronization stopped.");
    if (delayMs) await new Promise((resolve) => setTimeout(resolve, delayMs));
    let response;
    for (let redirects = 0; redirects <= 3; redirects++) {
      response = await fetcher(url, {
        signal: AbortSignal.timeout(20000),
        redirect: "manual",
        headers: {
          "User-Agent": "CharacterKeeper/1.0 (Wikidot edition catalog sync)",
        },
      });
      if (!(response.status >= 300 && response.status < 400)) break;
      const target = wikiUrl(response.headers?.get("location"), origin);
      if (!target || redirects === 3) throw Error("Wiki redirect rejected.");
      url = target;
    }
    if (!response.ok) throw new Error(`Wiki returned HTTP ${response.status}.`);
    const html = await response.text();
    if (html.length > 5000000) throw new Error("Wiki page exceeds size limit.");
    return html;
  }
  function get(url) {
    const task = downloadQueue.then(() => download(url));
    downloadQueue = task.catch(() => {});
    return task;
  }
  async function refresh() {
    if (pending) return pending;
    pending = (async () => {
      try {
        let spells, weapons, entries, mechanics;
        if (origin === "https://dnd5e.wikidot.com") {
          ({ spells, weapons, entries, mechanics } =
            await build2014Catalog(get));
        } else {
          const home = await get(`${WIKI_ORIGIN}/`);
          const classes = parseLinks(home, "Classes", (p) => /:main$/.test(p));
          if (classes.length < 12)
            throw new Error("Wiki class index format changed.");
          const classNamespaces = new Set(
            classes.map((c) => new URL(c.url).pathname.split(":")[0]),
          );
          const subclasses = parseLinks(
            home,
            "Subclasses",
            (p) => classNamespaces.has(p.split(":")[0]) && !/:main$/.test(p),
            "#page-content table a[href]",
          );
          const subclassUrls = new Set(subclasses.map((e) => e.url));
          entries = [
            ...classes,
            ...subclasses,
            ...parseLinks(
              home,
              "Class options",
              (p) => classNamespaces.has(p.split(":")[0]) && !/:main$/.test(p),
            ).filter((e) => !subclassUrls.has(e.url)),
            ...parseLinks(
              home,
              "Rules",
              () => true,
              '#page-content .feature:has(a[name="Misc"]) a[href]',
            ),
          ];

          const seeds = new Map([
            ["/spell:all", "Spells"],
            ["/species:all", "Species"],
            ["/background:all", "Backgrounds"],
            ["/feat:all", "Feats"],
            ["/equipment:all", "Equipment"],
            ["/magic-item:all", "Magic items"],
          ]);
          for (const entry of parseLinks(home, "Equipment", (p) =>
            /^\/(equipment|magic-item):/.test(p),
          ))
            seeds.set(
              new URL(entry.url).pathname,
              new URL(entry.url).pathname.startsWith("/magic-item:")
                ? "Magic items"
                : "Equipment",
            );
          // Only indexes are downloaded here. Full descriptions load on demand.
          for (const [path, category] of seeds) {
            const url = `${WIKI_ORIGIN}${path}`,
              html = await get(url);
            if (path === "/spell:all") spells = parseSpells(html);
            if (path === "/equipment:weapon") weapons = parseWeapons(html);
            const prefix = path.split(":")[0];
            entries.push(
              ...parseLinks(
                html,
                category,
                (p) => p.startsWith(`${prefix}:`) && !/:all$/.test(p),
              ),
            );
            if (category === "Equipment")
              entries.push(...parseEquipmentRows(html, url));
          }
        }
        if (
          !spells?.length ||
          !weapons?.length ||
          !entries.some((e) => e.category === "Species") ||
          !entries.some((e) => e.category === "Feats")
        )
          throw new Error("Incomplete wiki catalog.");
        if (
          catalog &&
          (spells.length < catalog.spells.length * 0.8 ||
            weapons.length < catalog.weapons.length * 0.8 ||
            entries.length < catalog.entries.length * 0.8)
        )
          throw new Error(
            "Unexpected catalog shrink; previous snapshot retained.",
          );
        const unique = new Map(
          entries.map((e) => [`${e.category}:${e.key}`, e]),
        );
        const next = {
          ...empty(),
          updatedAt: new Date().toISOString(),
          spells,
          weapons,
          mechanics,
          ...(origin === "https://dnd5e.wikidot.com"
            ? { lineageIndexVersion: 1 }
            : {}),
          entries: [...unique.values()].sort((a, b) =>
            a.name.localeCompare(b.name),
          ),
        };
        await save(file, next);
        catalog = next;
        error = null;
      } catch (e) {
        error = e.message;
      }
      checkedAt = new Date().toISOString();
      return snapshot();
    })().finally(() => {
      pending = null;
    });
    return pending;
  }
  function snapshot() {
    return {
      ...(catalog || empty()),
      status: { refreshing: !!pending, error, checkedAt, automatic: !!timer },
    };
  }
  async function init({ automatic = true } = {}) {
    try {
      const saved = JSON.parse(await readFile(file, "utf8"));
      if (
        saved.source === WIKI_ORIGIN &&
        Array.isArray(saved.spells) &&
        Array.isArray(saved.entries) &&
        Array.isArray(saved.weapons)
      )
        catalog = saved;
    } catch {
      /* First startup has no snapshot. */
    }
    if (automatic) {
      // Older snapshots filtered out /lineage:* links. Repair just this index
      // before serving the saved catalog instead of waiting for its daily TTL.
      if (
        catalog &&
        origin === "https://dnd5e.wikidot.com" &&
        (catalog.lineageIndexVersion !== 1 ||
          catalog.entries.filter((entry) => entry.category === "Species")
            .length < 60)
      ) {
        try {
          const lineages = parseLineages2014(await get(`${origin}/lineage`));
          const repaired = {
            ...catalog,
            lineageIndexVersion: 1,
            entries: [
              ...catalog.entries.filter(
                (entry) => entry.category !== "Species",
              ),
              ...lineages,
            ].sort((a, b) => a.name.localeCompare(b.name)),
          };
          await save(file, repaired);
          catalog = repaired;
        } catch (e) {
          error = e.message;
        }
      }
      if (
        !catalog ||
        Date.now() - Date.parse(catalog.updatedAt) >= intervalMs ||
        (origin === "https://dnd5e.wikidot.com" &&
          catalog.lineageIndexVersion !== 1)
      )
        void refresh();
      timer = setInterval(() => void refresh(), intervalMs);
      timer.unref();
    }
  }
  async function page(input) {
    const url = wikiUrl(input, origin);
    if (
      !url ||
      ![...(catalog?.entries || []), ...(catalog?.spells || [])].some(
        (e) => e.url === url,
      )
    )
      throw new Error("Unknown wiki reference.");
    if (requests.has(url)) return requests.get(url);
    if (requests.size >= 8)
      throw new Error("Wiki requests are busy. Try again shortly.");
    const task = (async () => {
      const path = join(
        directory,
        `${Buffer.from(url).toString("base64url")}.json`,
      );
      let previous = details.get(url);
      if (!previous)
        try {
          previous = JSON.parse(await readFile(path, "utf8"));
        } catch {}
      if (previous && Date.now() - Date.parse(previous.updatedAt) < intervalMs)
        return previous;
      try {
        const html = await get(url);
        document(html);
        const detail = pageText(html);
        if (!detail) throw new Error("Empty wiki description.");
        const result = { url, detail, updatedAt: new Date().toISOString() };
        await save(path, result);
        details.set(url, result);
        return result;
      } catch (e) {
        if (previous) return { ...previous, stale: true };
        throw e;
      }
    })().finally(() => requests.delete(url));
    requests.set(url, task);
    return task;
  }
  return {
    init,
    refresh,
    snapshot,
    page,
    stop() {
      stopped = true;
      clearInterval(timer);
    },
  };
}

export function createEditionWikiStores() {
  const stores = {
    "5e-2024": createWikiStore(),
    "5e-2014": createWikiStore({
      origin: "https://dnd5e.wikidot.com",
      directory: "data/wiki-2014",
    }),
  };
  return {
    init: (options) =>
      Promise.all(Object.values(stores).map((store) => store.init(options))),
    stop: () => Object.values(stores).forEach((store) => store.stop()),
    snapshot: (edition = "5e-2024") => stores[edition]?.snapshot(),
    refresh: (edition = "5e-2024") => stores[edition]?.refresh(),
    page: (url) =>
      stores[
        new URL(url).hostname === "dnd5e.wikidot.com" ? "5e-2014" : "5e-2024"
      ].page(url),
  };
}
export function registerWikiRoutes(app, wiki) {
  app.get("/api/rules", (req, res) => {
    const edition = req.query.edition || "5e-2024";
    if (!["5e-2024", "5e-2014"].includes(edition))
      return res.status(400).json({ error: "Choose a supported edition." });
    res.json(wiki.snapshot(edition));
  });
  app.get("/api/rules/page", async (req, res) => {
    if (typeof req.query.url !== "string")
      return res.status(400).json({ error: "Choose a wiki reference." });
    try {
      res.json(await wiki.page(req.query.url));
    } catch {
      res.status(503).json({
        error:
          "The wiki description is unavailable. Try again shortly or open the source link.",
      });
    }
  });
}
