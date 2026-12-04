import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  createWikiStore,
  parseSpells,
  parseWeapons,
  pageText,
  wikiUrl,
  WIKI_ORIGIN,
} from "../server/wiki.mjs";
import {
  classes,
  blankCharacter,
  validateCharacter,
} from "../shared/character.mjs";
import { makeWeapon } from "../shared/weapon-catalog.mjs";
import { validateWeapon } from "../shared/weapons.mjs";

const wrap = (body) => `<div id="page-content">${body}</div>`;
const spellIndex = (extra = false) =>
  wrap(
    `<div class="yui-content">${Array.from({ length: 10 }, (_, level) => `<div><table>${Array.from({ length: 10 + (extra && level === 0 ? 1 : 0) }, (_, i) => `<tr><td><a href="/spell:test-${level}-${i}">Test ${level}-${i}</a></td><td>Evocation<sup>(HB)</sup></td><td>Wizard, Artificer</td><td>Action or <sup>R</sup></td><td>60 feet</td><td>V, S</td><td><sup>C</sup>, up to 1 minute</td></tr>`).join("")}</table></div>`).join("")}</div>`,
  );
const weaponIndex = () =>
  wrap(
    `<table><tr><th colspan="6">Martial Ranged Weapons</th></tr>${Array.from({ length: 30 }, (_, i) => `<tr><td>Crossbow ${i}</td><td>1d8 Piercing</td><td>Ammunition (Range 80/320; Bolt), Loading, Two-Handed</td><td>Slow</td><td>5&nbsp;lb.</td><td>25 GP</td></tr>`).join("")}</table>`,
  );

test("wiki parser preserves spell levels, lists, ritual and concentration, and valid weapon statistics", () => {
  const spells = parseSpells(spellIndex());
  assert.equal(spells.length, 100);
  assert.equal(spells.find((s) => s.name === "Test 3-2").level, 3);
  assert.deepEqual(spells[0].classes, ["Wizard", "Artificer"]);
  assert.equal(spells[0].school, "Evocation");
  assert.equal(spells[0].ritual, true);
  assert.equal(spells[0].concentration, true);
  assert.equal(spells[0].castingTime, "Action");
  assert.equal(spells[0].duration, "1 minute");
  const weapon = parseWeapons(weaponIndex())[0];
  assert.equal(weapon.ammunition, "Bolt");
  assert.equal(weapon.range, "80/320");
  assert.equal(weapon.weight, "5 lb.");
  assert.ok(validateWeapon(makeWeapon(weapon, "test")));
  assert.throws(() => parseSpells(wrap("Login or challenge page")));
  assert.throws(() => parseWeapons(wrap("Missing table")));
});

test("wiki references stay on the configured source and descriptions are inert plain text", () => {
  for (const url of [
    undefined,
    "https://evil.test/spell:x",
    "//evil.test/x",
    "javascript:alert(1)",
    "/spell:x?redirect=evil",
    "/../../admin?x=1",
  ])
    assert.equal(wikiUrl(url), null);
  assert.equal(
    wikiUrl("/spell:fireball#source"),
    `${WIKI_ORIGIN}/spell:fireball`,
  );
  assert.equal(
    pageText(
      wrap(
        '<p>Damage <strong>8d6</strong>.</p><script>alert("bad")</script><p>Higher level.</p>',
      ),
    ),
    "Damage 8d6.\nHigher level.",
  );
});

test("wiki updates discover additions, persist snapshots, coalesce requests and retain saved data after failure", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "keeper-wiki-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  let extra = false,
    failed = false,
    detailDownloads = 0;
  const fetcher = async (url) => {
    if (failed) return new Response("unavailable", { status: 503 });
    const path = new URL(url).pathname;
    let html;
    if (path === "/")
      html = wrap(
        classes
          .map((c) => `<a href="/${c.toLowerCase()}:main">${c}</a>`)
          .join("") +
          '<a href="/artificer:main">Artificer</a><a href="/equipment:weapon">Weapons</a><table><tr><td><a href="/fighter:eldritch-knight">Eldritch Knight</a></td></tr></table>',
      );
    else if (path === "/spell:all") html = spellIndex(extra);
    else if (path === "/equipment:weapon") html = weaponIndex();
    else if (path === "/species:all")
      html = wrap('<a href="/species:human">Human</a>');
    else if (path === "/background:all")
      html = wrap('<a href="/background:sage">Sage</a>');
    else if (path === "/feat:all")
      html = wrap('<a href="/feat:alert">Alert</a>');
    else if (path.endsWith(":all")) html = wrap("<p>Items</p>");
    else {
      detailDownloads++;
      html = wrap("<p>Source: Test</p><p>Full spell description.</p>");
    }
    return new Response(html);
  };
  const wiki = createWikiStore({
    directory,
    fetcher,
    delayMs: 0,
    intervalMs: 1,
  });
  t.after(() => wiki.stop());
  await wiki.init({ automatic: false });
  await Promise.all([wiki.refresh(), wiki.refresh()]);
  assert.equal(wiki.snapshot().spells.length, 100);
  assert.equal(wiki.snapshot().status.error, null);
  assert.ok(wiki.snapshot().entries.some((e) => e.category === "Subclasses"));
  const spellUrl = wiki.snapshot().spells[0].url;
  const [page1, page2] = await Promise.all([
    wiki.page(spellUrl),
    wiki.page(spellUrl),
  ]);
  assert.equal(detailDownloads, 1);
  assert.deepEqual(page1, page2);
  assert.match(page1.detail, /Full spell description/);
  await assert.rejects(wiki.page("https://evil.test/"));
  extra = true;
  await wiki.refresh();
  assert.equal(wiki.snapshot().spells.length, 101);
  failed = true;
  const previous = wiki.snapshot().updatedAt;
  await wiki.refresh();
  assert.equal(wiki.snapshot().updatedAt, previous);
  assert.equal(wiki.snapshot().spells.length, 101);
  assert.match(wiki.snapshot().status.error, /503/);
  await new Promise((resolve) => setTimeout(resolve, 5));
  assert.equal((await wiki.page(spellUrl)).stale, true);
  const restarted = createWikiStore({ directory, fetcher, delayMs: 0 });
  t.after(() => restarted.stop());
  await restarted.init({ automatic: false });
  assert.equal(restarted.snapshot().spells.length, 101);
  assert.equal((await restarted.page(spellUrl)).detail, page1.detail);
});

test("wiki classes and longer equipment descriptions validate when available", () => {
  const character = {
    ...blankCharacter(),
    name: "Inventor",
    class: "Artificer",
    inventory: [
      {
        id: "gear",
        name: "Gear",
        quantity: 1,
        equipped: false,
        detail: "x".repeat(3000),
      },
    ],
  };
  assert.equal(validateCharacter(character), false);
  assert.equal(validateCharacter(character, [...classes, "Artificer"]), true);
});
