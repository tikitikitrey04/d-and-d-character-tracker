import { chromium } from "@playwright/test";
import express from "express";
import assert from "node:assert/strict";
import { createApp } from "../server/app.mjs";
import weapons from "../tests/fixtures/weapons-2014.json" with { type: "json" };
const source = "https://dnd5e.wikidot.com";
const snapshot = {
  source,
  updatedAt: new Date().toISOString(),
  status: {},
  weapons,
  entries: [
    {
      key: "sorcerer",
      name: "Sorcerer",
      category: "Classes",
      url: source + "/sorcerer",
    },
    {
      key: "background:acolyte",
      name: "Acolyte",
      category: "Backgrounds",
      url: source + "/background:acolyte",
    },
    {
      key: "gear:rope",
      name: "Rope",
      category: "Equipment",
      inline: true,
      detail: "Cost: 1 gp",
      url: source + "/adventuring-gear",
    },
  ],
  spells: [
    {
      key: "spell:burning-hands",
      name: "Burning Hands",
      level: 1,
      school: "Evocation",
      classes: ["Sorcerer", "Wizard"],
      castingTime: "1 Action",
      range: "Self (15-foot cone)",
      components: "V, S",
      duration: "Instantaneous",
      concentration: false,
      ritual: false,
      url: source + "/spell:burning-hands",
    },
  ],
};
const wiki = {
  snapshot: (edition) =>
    edition === "5e-2014"
      ? snapshot
      : {
          source: "https://dnd2024.wikidot.com",
          entries: [],
          spells: [],
          weapons: [],
          status: {},
        },
  page: async (url) => {
    assert.ok(url.startsWith(source));
    return {
      url,
      detail: "2014 spell reference",
      updatedAt: new Date().toISOString(),
    };
  },
};
const { app, db } = createApp({
  databasePath: ":memory:",
  secureCookies: false,
  wiki,
});
app.use(express.static("dist"));
const server = app.listen(0, "127.0.0.1");
await new Promise((r) => server.once("listening", r));
let browser;
try {
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}`);
  await page.evaluate(() =>
    fetch("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Keeper-Request": "1" },
      body: JSON.stringify({
        name: "Edition Tester",
        email: "edition@example.com",
        password: "test-password",
      }),
    }),
  );
  await page.reload();
  await page
    .getByRole("button", { name: "Create your first character" })
    .click();
  await page.getByLabel("D&D edition", { exact: true }).selectOption("5e-2014");
  await page.getByLabel("New character", { exact: true }).check();
  await page
    .getByLabel("Character name", { exact: true })
    .fill("Legacy sorcerer");
  await page.getByLabel("Class", { exact: true }).selectOption("Sorcerer");
  await page.getByLabel("Background", { exact: true }).selectOption("Acolyte");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page
    .getByRole("heading", { name: "2014 starting equipment" })
    .waitFor();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("heading", { name: "2014 · 27-point buy" }).waitFor();
  await page.getByLabel("Charisma racial increase", { exact: true }).fill("2");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Create character", exact: true })
    .click();
  await page
    .getByRole("heading", { name: "Legacy sorcerer", exact: true })
    .waitFor();
  await page.getByText("5E · 2014", { exact: true }).waitFor();
  let stored = JSON.parse(db.prepare("SELECT data FROM characters").get().data);
  assert.equal(stored.edition, "5e-2014");
  assert.equal(stored.abilities[5], 10);
  assert.equal(stored.slots[0].max, 2);
  assert.equal(stored.gold, 15);
  await page.getByRole("button", { name: "Weapons", exact: true }).click();
  assert.equal(
    await page.getByText("Weapon kinds mastered", { exact: true }).count(),
    0,
  );
  await page.getByRole("button", { name: "Spells", exact: true }).click();
  await page
    .getByLabel("Available spell", { exact: true })
    .selectOption("spell:burning-hands");
  await page
    .getByLabel("Spell description", { exact: true })
    .filter({ visible: true })
    .waitFor();
  await page
    .getByRole("button", { name: "Add spell", exact: true })
    .last()
    .click();
  await page.getByText("All changes saved", { exact: true }).waitFor();
  stored = JSON.parse(db.prepare("SELECT data FROM characters").get().data);
  assert.equal(stored.spells[0].name, "Burning Hands");
  assert.ok(stored.spells[0].detail.includes(source));
  await page.reload();
  await page.getByRole("button", { name: /Legacy sorcerer/ }).click();
  await page.getByText("5E · 2014", { exact: true }).waitFor();
  await page
    .getByRole("button", { name: "My characters", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Create character", exact: true })
    .first()
    .click();
  assert.equal(
    await page.getByLabel("D&D edition", { exact: true }).inputValue(),
    "5e-2024",
  );
  await page.getByLabel("Existing character", { exact: true }).check();
  await page
    .getByLabel("Character name", { exact: true })
    .fill("Modern paladin");
  await page.getByLabel("Class", { exact: true }).selectOption("Paladin");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Next", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Next", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Create character", exact: true })
    .click();
  await page
    .getByRole("heading", { name: "Modern paladin", exact: true })
    .waitFor();
  await page.getByText("5E · 2024", { exact: true }).waitFor();
  const modern = JSON.parse(
    db
      .prepare(
        "SELECT data FROM characters WHERE json_extract(data, '$.name')='Modern paladin'",
      )
      .get().data,
  );
  assert.equal(modern.slots[0].max, 2);
  assert.equal(modern.edition, "5e-2024");
  await page.getByRole("button", { name: "Spells", exact: true }).click();
  assert.ok(
    !(
      await page.getByLabel("Available spell", { exact: true }).textContent()
    ).includes("Burning Hands"),
  );
  assert.deepEqual(errors, []);
  console.log(
    "2014 creation, race boosts, starting kit, spells, no mastery, autosave/reload and 2024 edition isolation passed.",
  );
} finally {
  await browser?.close();
  await new Promise((r) => server.close(r));
  db.close();
}
