import lineageIndex from "./fixtures/lineages-2014.json" with { type: "json" };
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { blankCharacter, validateCharacter } from "../shared/character.mjs";
import { automaticSlotMaximums } from "../shared/slots.mjs";
import {
  automaticPreparationLimits,
  preparationIncreaseError,
  isSpellReady,
} from "../shared/preparation.mjs";
import { spellAccess } from "../shared/spells.mjs";
import { subclassSummary } from "../shared/subclasses.mjs";
import { characterStats } from "../shared/stats.mjs";
import {
  weaponProficient,
  weaponMasteryLimit,
  attackWithWeapon,
  validateWeapon,
} from "../shared/weapons.mjs";
import { makeWeapon } from "../shared/weapon-catalog.mjs";
import { pointBuy2014 } from "../shared/legacy2014.mjs";
import { applyStarting2014 } from "../shared/starting-2014.mjs";
import {
  parseLineages2014,
  parseClass2014,
  parseSpells2014,
  parseWeapons2014,
} from "../server/wiki-2014.mjs";
import { createWikiStore, wikiUrl } from "../server/wiki.mjs";
import weapons from "./fixtures/weapons-2014.json" with { type: "json" };
const hero = (cls, level = 1) => ({
  ...blankCharacter(),
  edition: "5e-2014",
  name: "Legacy Hero",
  class: cls,
  level,
});
const wrap = (body) => `<div id="page-content">${body}</div>`;
const spells = () =>
  wrap(
    `<div class="yui-content">${Array.from({ length: 10 }, (_, level) => `<div><table>${Array.from({ length: 10 }, (_, i) => `<tr><td><a href="/spell:test-${level}-${i}">Test ${level}-${i}</a></td><td>Abjuration (ritual)</td><td>1 Action</td><td>Touch</td><td>Concentration, up to 1 minute</td><td>V, S</td></tr>`).join("")}</table></div>`).join("")}</div>`,
  );
const classPage = () =>
  wrap(
    `<table><tr><th>Level</th><th>Cantrips Known</th><th>Spells Known</th><th>1st</th></tr>${Array.from({ length: 20 }, (_, i) => `<tr><td>${i + 1}th</td><td>3</td><td>2</td><td>2</td></tr>`).join("")}</table><h5>Equipment</h5><ul><li>(a) a dagger or (b) a quarterstaff</li></ul>`,
  );
const weaponPage = () =>
  wrap(
    `<table><tr><th>Simple Melee Weapons</th></tr><tr><th>Name</th><th>Cost</th><th>Damage</th><th>Weight</th><th>Properties</th></tr>${Array.from({ length: 30 }, (_, i) => `<tr><td>Spear ${i}</td><td>1 gp</td><td>1d6 piercing</td><td>3 lb.</td><td>Thrown (20/60), versatile (1d8)</td></tr>`).join("")}</table>`,
  );

test("2014 slots and spell access follow source tables, not 2024 progression", () => {
  for (const cls of ["Paladin", "Ranger"]) {
    assert.equal(automaticSlotMaximums(hero(cls))[0], 0);
    assert.equal(spellAccess(hero(cls)).maxLevel, 0);
    assert.deepEqual(automaticSlotMaximums(hero(cls, 2)).slice(0, 2), [2, 0]);
    assert.equal(spellAccess(hero(cls, 5)).maxLevel, 2);
  }
  assert.deepEqual(
    automaticSlotMaximums(hero("Artificer")).slice(0, 2),
    [2, 0],
  );
  assert.equal(spellAccess(hero("Artificer", 5)).maxLevel, 2);
  assert.deepEqual(
    automaticSlotMaximums({
      ...hero("Fighter", 3),
      subclass: "Eldritch Knight",
    }).slice(0, 2),
    [2, 0],
  );
  assert.equal(automaticSlotMaximums(hero("Warlock", 11))[4], 3);
  assert.deepEqual(spellAccess(hero("Bard", 10)).lists, ["Bard"]);
});
test("2014 prepared formulas, known spells, racial point buy and subclass levels", () => {
  assert.equal(
    automaticPreparationLimits({
      ...hero("Cleric", 5),
      abilities: [10, 10, 10, 10, 18, 10],
    }).prepared,
    9,
  );
  assert.equal(automaticPreparationLimits(hero("Sorcerer")).prepared, 2);
  const bard = hero("Bard");
  const s = { id: "s", name: "Known", level: 1, prepared: false, detail: "" };
  assert.equal(isSpellReady(bard, s), true);
  assert.ok(
    preparationIncreaseError({
      ...bard,
      spells: Array.from({ length: 5 }, (_, i) => ({ ...s, id: String(i) })),
    }),
  );
  assert.equal(
    subclassSummary({ ...hero("Cleric"), subclass: "Life Domain" }).unlocked,
    true,
  );
  assert.equal(
    subclassSummary({ ...hero("Wizard"), subclass: "Evocation" }).unlocked,
    false,
  );
  assert.deepEqual(
    pointBuy2014([15, 14, 13, 12, 10, 8], [0, 0, 0, 0, 0, 2]).final,
    [15, 14, 13, 12, 10, 10],
  );
  assert.throws(() => pointBuy2014([7, 15, 15, 15, 15, 15]));
  assert.throws(() => pointBuy2014([15, 15, 15, 15, 15, 15]));
});
test("2014 proficiency, Heavy size rules, Alert and no mastery", () => {
  const dagger = weapons.find((w) => w.name === "Dagger"),
    mace = weapons.find((w) => w.name === "Mace"),
    rapier = weapons.find((w) => w.name === "Rapier");
  assert.equal(weaponProficient(hero("Wizard"), dagger), true);
  assert.equal(weaponProficient(hero("Wizard"), mace), false);
  assert.equal(weaponProficient(hero("Bard"), rapier), true);
  assert.equal(weaponMasteryLimit(hero("Fighter", 20)), 0);
  assert.equal(
    makeWeapon(
      weapons.find((w) => w.name === "Lance"),
      "lance",
    ).grip,
    2,
  );
  const greatsword = {
    ...makeWeapon(
      weapons.find((w) => w.name === "Greatsword"),
      "great",
    ),
    equipped: true,
  };
  let rolls = 0;
  const roll = () => {
    rolls++;
    return 10;
  };
  attackWithWeapon(
    { ...hero("Fighter"), size: "Small", weapons: [greatsword] },
    "great",
    "melee",
    roll,
  );
  assert.ok(rolls >= 4);
  assert.equal(
    characterStats({
      ...hero("Bard", 5),
      abilities: [10, 14, 10, 10, 10, 10],
      statTraits: ["alert", "jackOfAllTrades"],
    }).initiative,
    8,
  );
  for (const w of weapons)
    assert.equal(validateWeapon(makeWeapon(w, "test")), true, w.name);
});
test("all 2014 core classes can apply Wikidot starting equipment without 2024 items", () => {
  const rules = {
    weapons,
    entries: [
      {
        key: "armor",
        name: "Chain Mail",
        category: "Equipment",
        inline: true,
        detail: "Armor",
        url: "https://dnd5e.wikidot.com/armor",
      },
    ],
  };
  for (const cls of [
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
  ]) {
    const c = applyStarting2014(
      { ...hero(cls), background: "Acolyte" },
      {},
      rules,
    );
    assert.equal(c.gold, 15);
    assert.equal(validateCharacter(c), true, cls);
    assert.ok(c.weapons.length > 0, cls);
    assert.ok(c.weapons.every((w) => !w.mastery));
  }
  const c = applyStarting2014(
    { ...hero("Fighter"), background: "Hermit" },
    {},
    rules,
  );
  assert.equal(c.gold, 5);
  assert.equal(
    c.weapons.find((w) => w.name === "Crossbow, light").ammunitionCount,
    20,
  );
  assert.ok(c.inventory.some((i) => i.name === "Chain Mail" && i.equipped));
});
test("2014 parser handles six-column spells, five-column weapons, and class tables", () => {
  const parsed = parseSpells2014(spells());
  assert.equal(parsed.length, 100);
  assert.equal(parsed[30].level, 3);
  assert.equal(parsed[0].ritual, true);
  assert.equal(parsed[0].concentration, true);
  assert.equal(parsed[0].duration, "1 minute");
  assert.ok(
    parsed.every((s) => s.url.startsWith("https://dnd5e.wikidot.com/")),
  );
  const weapon = parseWeapons2014(weaponPage())[0];
  assert.equal(weapon.cost, "1 gp");
  assert.equal(weapon.mastery, "");
  assert.equal(weapon.versatileDice, "1d8");
  assert.equal(weapon.range, "20/60");
  assert.equal(parseClass2014(classPage(), "Wizard").rows.length, 20);
  assert.equal(
    wikiUrl(
      "https://dnd2024.wikidot.com/spell:fireball",
      "https://dnd5e.wikidot.com",
    ),
    null,
  );
});
test("2014 store caches separately and rejects references from the other edition", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "keeper2014-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const names = [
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
  const home = wrap(
    names
      .map(
        (c) =>
          `<a href="/${c.toLowerCase()}">${c}</a>` +
          Array.from(
            { length: 3 },
            (_, i) =>
              `<a href="/${c.toLowerCase()}:sub${i}">${c} subclass ${i}</a>`,
          ).join(""),
      )
      .join("") +
      `<a href="/background:acolyte">Acolyte</a><a href="/feat:alert">Alert</a>`,
  );
  let failed = false;
  const store = createWikiStore({
    origin: "https://dnd5e.wikidot.com",
    directory,
    delayMs: 0,
    fetcher: async (url) => ({
      ok: !failed,
      status: failed ? 503 : 200,
      text: async () => {
        const path = new URL(url).pathname;
        if (path === "/") return home;
        if (path === "/spells" || path.startsWith("/spells:")) return spells();
        if (path === "/weapons") return weaponPage();
        if (
          names.some((c) => path === "/" + c.toLowerCase()) ||
          path === "/fighter:eldritch-knight" ||
          path === "/rogue:arcane-trickster"
        )
          return classPage();
        if (path === "/lineage")
          return wrap(
            `<table>${lineageIndex.map((entry) => `<tr><td><a href="${entry.href}">${entry.name}</a></td></tr>`).join("")}</table>`,
          );
        return wrap(
          "<table><tr><th>Name</th><th>Cost</th></tr><tr><td>Rope</td><td>1 gp</td></tr></table>",
        );
      },
    }),
  });
  t.after(() => store.stop());
  await store.init({ automatic: false });
  const result = await store.refresh();
  assert.equal(result.status.error, null);
  assert.equal(result.source, "https://dnd5e.wikidot.com");
  assert.equal(result.spells[0].classes.length, 9);
  await assert.rejects(
    store.page("https://dnd2024.wikidot.com/spell:test-0-0"),
  );
  failed = true;
  await store.refresh();
  assert.equal(store.snapshot().spells.length, 100);
  assert.ok(store.snapshot().status.error);
  const restarted = createWikiStore({
    origin: "https://dnd5e.wikidot.com",
    directory,
  });
  t.after(() => restarted.stop());
  await restarted.init({ automatic: false });
  assert.equal(restarted.snapshot().spells.length, 100);
});

test("API persists each edition and rejects changing an existing character's edition", async (t) => {
  const { createApp } = await import("../server/app.mjs");
  const { app, db } = createApp({
    databasePath: ":memory:",
    secureCookies: false,
  });
  const server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  t.after(async () => {
    await new Promise((r) => server.close(r));
    db.close();
  });
  let cookie;
  const request = async (path, body, method = "POST") => {
    const res = await fetch(
      `http://127.0.0.1:${server.address().port}/api${path}`,
      {
        method,
        headers: {
          "Content-Type": "application/json",
          "X-Keeper-Request": "1",
          ...(cookie ? { Cookie: cookie } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      },
    );
    if (res.headers.get("set-cookie"))
      cookie = res.headers.get("set-cookie").split(";")[0];
    return { status: res.status, data: await res.json() };
  };
  await request("/auth/register", {
    name: "Editions",
    email: "editions@example.com",
    password: "test-password",
  });
  const legacy = await request("/characters", hero("Paladin"));
  assert.equal(legacy.status, 201);
  assert.equal(legacy.data.slots[0].max, 0);
  const modern = await request("/characters", {
    ...blankCharacter(),
    name: "Modern paladin",
    class: "Paladin",
  });
  assert.equal(modern.status, 201);
  assert.equal(modern.data.slots[0].max, 2);
  const artificer = await request("/characters", hero("Artificer"));
  assert.equal(artificer.status, 201);
  assert.equal(artificer.data.slots[0].max, 2);
  assert.equal(
    (
      await request(
        `/characters/${legacy.data.id}`,
        { ...legacy.data, edition: "5e-2024" },
        "PUT",
      )
    ).status,
    400,
  );
  const saved = await request(
    `/characters/${legacy.data.id}`,
    { ...legacy.data, notes: "Edition stays with my character" },
    "PUT",
  );
  assert.equal(saved.status, 200);
  assert.equal(saved.data.edition, "5e-2014");
  assert.equal(
    (await request("/rules?edition=invalid", null, "GET")).status,
    400,
  );
  assert.equal(
    (await request("/rules?edition=5e-2014", null, "GET")).data.source,
    "https://dnd5e.wikidot.com",
  );
  assert.equal(
    (await request("/rules?edition=5e-2024", null, "GET")).data.source,
    "https://dnd2024.wikidot.com",
  );
});

test("reference downloads follow moved pages only within the selected Wikidot origin", async (t) => {
  const { writeFile, mkdir } = await import("node:fs/promises");
  const directory = await mkdtemp(join(tmpdir(), "keeper2014-redirect-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const url = "https://dnd5e.wikidot.com/human";
  await writeFile(
    join(directory, "catalog.json"),
    JSON.stringify({
      source: "https://dnd5e.wikidot.com",
      updatedAt: new Date().toISOString(),
      spells: [],
      weapons: [],
      entries: [{ key: "human", name: "Human", category: "Species", url }],
    }),
  );
  let external = false;
  const store = createWikiStore({
    origin: "https://dnd5e.wikidot.com",
    directory,
    delayMs: 0,
    intervalMs: 0,
    fetcher: async (address) =>
      address === url
        ? new Response(null, {
            status: 302,
            headers: {
              location: external
                ? "https://evil.example/steal"
                : "/lineage:human",
            },
          })
        : new Response(wrap("<p>Human size and speed reference</p>")),
  });
  t.after(() => store.stop());
  await store.init({ automatic: false });
  assert.match((await store.page(url)).detail, /Human size/);
  external = true;
  await new Promise((resolve) => setTimeout(resolve, 2));
  // A fresh store has no successful cached detail to fall back to.
  const secondDir = await mkdtemp(join(tmpdir(), "keeper2014-unsafe-"));
  t.after(() => rm(secondDir, { recursive: true, force: true }));
  await writeFile(
    join(secondDir, "catalog.json"),
    JSON.stringify(store.snapshot()),
  );
  const unsafe = createWikiStore({
    origin: "https://dnd5e.wikidot.com",
    directory: secondDir,
    delayMs: 0,
    fetcher: async () =>
      new Response(null, {
        status: 302,
        headers: { location: "https://evil.example/steal" },
      }),
  });
  t.after(() => unsafe.stop());
  await unsafe.init({ automatic: false });
  await assert.rejects(unsafe.page(url), /redirect rejected/i);
});

test("the complete lineage table includes all categories and distinct UA variants", () => {
  const html = wrap(
    `<a href="/">Unearthed Arcana</a><a href="#toc1">Index</a><table>${lineageIndex.map((entry) => `<tr><td><a href="${entry.href}">${entry.name}</a></td></tr>`).join("")}</table>`,
  );
  const entries = parseLineages2014(html);
  assert.equal(entries.length, 83);
  for (const name of [
    "Half-Elf",
    "Fairy",
    "Genasi (Air)",
    "Goblin",
    "Warforged",
    "Dhampir",
    "Astral Elf",
    "Leonin",
    "Glitchling (UA)",
    "Autognome",
    "Autognome (UA)",
  ])
    assert.ok(
      entries.some((entry) => entry.name === name),
      name,
    );
  assert.ok(entries.every((entry) => entry.key.startsWith("lineage:")));
  assert.throws(
    () =>
      parseLineages2014(
        wrap(
          '<table><tr><td><a href="/lineage:human">Human</a></td></tr></table>',
        ),
      ),
    /incomplete/,
  );
});

test("a fresh but incomplete saved 2014 catalog repairs its lineage index immediately", async (t) => {
  const { writeFile, readFile } = await import("node:fs/promises");
  const directory = await mkdtemp(join(tmpdir(), "keeper2014-lineages-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const now = new Date().toISOString();
  await writeFile(
    join(directory, "catalog.json"),
    JSON.stringify({
      source: "https://dnd5e.wikidot.com",
      updatedAt: now,
      spells: [],
      weapons: [],
      entries: [{ key: "", category: "Species", name: "Unearthed Arcana" }],
    }),
  );
  const requested = [];
  const store = createWikiStore({
    origin: "https://dnd5e.wikidot.com",
    directory,
    delayMs: 0,
    fetcher: async (url) => {
      requested.push(url);
      return new Response(
        wrap(
          `<table>${lineageIndex.map((entry) => `<tr><td><a href="${entry.href}">${entry.name}</a></td></tr>`).join("")}</table>`,
        ),
      );
    },
  });
  t.after(() => store.stop());
  await store.init();
  assert.deepEqual(requested, ["https://dnd5e.wikidot.com/lineage"]);
  assert.equal(
    store.snapshot().entries.filter((entry) => entry.category === "Species")
      .length,
    83,
  );
  assert.equal(store.snapshot().updatedAt, now);
  assert.equal(
    JSON.parse(await readFile(join(directory, "catalog.json"), "utf8"))
      .lineageIndexVersion,
    1,
  );
});
