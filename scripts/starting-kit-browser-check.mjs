import { startingChoiceOptions } from "../shared/starting-equipment.mjs";
import assert from "node:assert/strict";
import express from "express";
import { resolve } from "node:path";
import { mkdirSync } from "node:fs";
import { chromium } from "@playwright/test";
import { createApp } from "../server/app.mjs";
import weapons2014 from "../tests/fixtures/weapons-2014.json" with { type: "json" };

const legacyGear = ["Amulet", "Emblem", "Lute", "Flute"].map((name) => ({
  key: `gear:${name.toLowerCase()}`,
  name,
  category: "Equipment",
  inline: true,
  detail: `2014 ${name}`,
  url: "https://dnd5e.wikidot.com/adventuring-gear",
}));
const wiki = {
  snapshot: (edition) => ({
    entries:
      edition === "5e-2014"
        ? [
            ...legacyGear,
            ...["Entertainer", "Acolyte"].map((name) => ({
              key: `background:${name.toLowerCase()}`,
              name,
              category: "Backgrounds",
            })),
          ]
        : [],
    weapons: edition === "5e-2014" ? weapons2014 : [],
    spells: [],
    status: {},
  }),
};

const { app, db } = createApp({
  databasePath: ":memory:",
  secureCookies: false,
  wiki,
});
app.use(express.static(resolve("dist")));
const server = app.listen(0, "127.0.0.1");
await new Promise((done) => server.once("listening", done));
let browser;
try {
  browser = await chromium.launch({
    channel: process.env.PLAYWRIGHT_BROWSER_CHANNEL || "chrome",
    headless: true,
  });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`http://127.0.0.1:${server.address().port}`);
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await page.getByLabel("Your name").fill("Autosave player");
  await page.getByLabel("Email address").fill("autosave@example.com");
  await page
    .getByLabel("Password", { exact: true })
    .fill("autosave-test-password");
  await page.getByRole("button", { name: "Begin your adventure" }).click();
  await page
    .getByRole("button", { name: "Create your first character" })
    .click();
  await page.getByLabel("New character", { exact: true }).check();
  await page.getByLabel("Character name", { exact: true }).fill("Starter hero");
  async function goToPage(target) {
    let current = Number(
      (
        await page
          .getByRole("dialog")
          .getByRole("heading", { level: 3 })
          .first()
          .innerText()
      ).match(/Page (\d)/)[1],
    );
    while (current !== target) {
      await page
        .getByRole("button", {
          name: current < target ? "Next" : "Back",
          exact: true,
        })
        .click();
      current += current < target ? 1 : -1;
    }
  }
  const create = async () => {
    await goToPage(3);
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Create character", exact: true })
      .click();
  };
  const kitToggle = page.getByLabel("Include starting equipment and gold", {
    exact: true,
  });

  await page.getByLabel("Background", { exact: true }).selectOption("Soldier");
  await goToPage(2);
  await kitToggle.check();
  await page
    .getByLabel("Class starting equipment", { exact: true })
    .selectOption("B");
  const preview = page.getByRole("region", {
    name: "Starting kit preview",
    exact: true,
  });
  await preview
    .getByRole("heading", { name: "Starting gold: 25 GP", exact: true })
    .waitFor();
  assert.match(await preview.innerText(), /Longbow/);
  const dragonchess = startingChoiceOptions("gaming").find((i) =>
    i.name.includes("Dragonchess"),
  ).key;
  await page
    .getByLabel("Background gaming set", { exact: true })
    .selectOption(dragonchess);
  await goToPage(1);
  await page.getByLabel("Class", { exact: true }).selectOption("Paladin");
  await goToPage(2);
  await preview
    .getByRole("heading", { name: "Starting gold: 23 GP", exact: true })
    .waitFor();
  assert.doesNotMatch(await preview.innerText(), /Longbow|Studded Leather/);
  assert.equal(
    await page
      .getByLabel("Background gaming set", { exact: true })
      .inputValue(),
    dragonchess,
  );
  const emblem = startingChoiceOptions("symbol").find((i) =>
    i.name.includes("Emblem"),
  ).key;
  await page
    .getByLabel("Class holy symbol", { exact: true })
    .selectOption(emblem);
  await goToPage(1);
  await page.getByLabel("Class", { exact: true }).selectOption("Cleric");
  await goToPage(2);
  assert.equal(
    await page.getByLabel("Class holy symbol", { exact: true }).inputValue(),
    startingChoiceOptions("symbol")[0].key,
  );
  await goToPage(1);
  await page.getByLabel("Class", { exact: true }).selectOption("Paladin");
  await goToPage(2);
  await page
    .getByLabel("Class holy symbol", { exact: true })
    .selectOption(emblem);
  // Background changes clear background choices, while retaining class choices.
  await goToPage(1);
  await page.getByLabel("Background", { exact: true }).selectOption("Guard");
  await goToPage(2);
  assert.equal(
    await page
      .getByLabel("Background gaming set", { exact: true })
      .inputValue(),
    startingChoiceOptions("gaming")[0].key,
  );
  assert.equal(
    await page.getByLabel("Class holy symbol", { exact: true }).inputValue(),
    emblem,
  );
  await goToPage(1);
  await page.getByLabel("Background", { exact: true }).selectOption("Soldier");
  await goToPage(2);
  await page
    .getByLabel("Background gaming set", { exact: true })
    .selectOption(dragonchess);
  const beforeSpecies = await preview.innerText();
  await goToPage(1);
  await page.getByLabel("Species", { exact: true }).selectOption("Elf");
  await goToPage(2);
  assert.equal(await preview.innerText(), beforeSpecies);
  await goToPage(1);
  await page.getByLabel("Level", { exact: true }).fill("3");
  await goToPage(2);
  await page
    .getByText("This is the normal level 1 kit.", { exact: false })
    .waitFor();
  await goToPage(1);
  await page.getByLabel("Level", { exact: true }).fill("1");
  await goToPage(2);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM characters").get().n, 0);
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  );
  mkdirSync("artifacts", { recursive: true });
  await page
    .locator(".starting-equipment-section")
    .screenshot({ path: "artifacts/character-keeper-starting-kit.png" });
  await create();
  await page
    .getByRole("heading", { name: "Starter hero", exact: true })
    .waitFor();
  assert.equal(
    await page.getByLabel("Armor class", { exact: true }).inputValue(),
    "18",
  );
  let saved = JSON.parse(db.prepare("SELECT data FROM characters").get().data);
  assert.equal(saved.gold, 23);
  assert.equal(saved.species, "Elf");
  assert.equal(saved.weapons.find((w) => w.name === "Javelin").quantity, 6);
  assert.equal(
    saved.weapons.find((w) => w.name === "Shortbow").ammunitionCount,
    20,
  );
  assert.equal(
    saved.weapons.some((w) => w.name === "Longbow"),
    false,
  );
  assert.ok(saved.inventory.some((i) => i.name.includes("Dragonchess")));
  assert.ok(
    saved.inventory.some((i) => i.name.includes("Holy Symbol (Emblem)")),
  );
  await page.reload();
  await page.locator(".character-card").click();
  assert.equal(
    await page.getByLabel("Armor class", { exact: true }).inputValue(),
    "18",
  );
  await page
    .getByRole("button", { name: "My characters", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Create character", exact: true })
    .click();
  await page.getByLabel("New character", { exact: true }).check();
  await page.getByLabel("Character name", { exact: true }).fill("Gold hero");
  await page.getByLabel("Class", { exact: true }).selectOption("Bard");
  await page
    .getByLabel("Background", { exact: true })
    .selectOption("Entertainer");
  await goToPage(2);
  await kitToggle.check();
  await page
    .getByLabel("Class starting equipment", { exact: true })
    .selectOption("B");
  await page
    .getByLabel("Background starting equipment", { exact: true })
    .selectOption("B");
  // Preserve the background gold option, but reset the class package.
  await goToPage(1);
  await page.getByLabel("Class", { exact: true }).selectOption("Wizard");
  await goToPage(2);
  assert.equal(
    await page
      .getByLabel("Class starting equipment", { exact: true })
      .inputValue(),
    "A",
  );
  assert.equal(
    await page
      .getByLabel("Background starting equipment", { exact: true })
      .inputValue(),
    "B",
  );
  await preview.getByText("1 × Spellbook", { exact: true }).waitFor();
  await goToPage(1);
  await page.getByLabel("Class", { exact: true }).selectOption("Bard");
  await goToPage(2);
  await page
    .getByLabel("Class starting equipment", { exact: true })
    .selectOption("B");
  await preview
    .getByRole("heading", { name: "Starting gold: 140 GP", exact: true })
    .waitFor();
  await create();
  await page.getByRole("heading", { name: "Gold hero", exact: true }).waitFor();
  saved = JSON.parse(
    db
      .prepare(
        "SELECT data FROM characters WHERE json_extract(data, '$.name') = ?",
      )
      .get("Gold hero").data,
  );
  assert.equal(saved.gold, 140);
  assert.deepEqual(saved.inventory, []);
  assert.deepEqual(saved.weapons, []);
  await page
    .getByRole("button", { name: "My characters", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Create character", exact: true })
    .click();
  await page.getByLabel("New character", { exact: true }).check();
  await page.getByLabel("Character name", { exact: true }).fill("Manual hero");
  await page.getByLabel("Class", { exact: true }).selectOption("Wizard");
  await page.getByLabel("Background", { exact: true }).selectOption("Sage");
  await goToPage(2);
  await kitToggle.check();
  await preview.getByText("1 × Spellbook", { exact: true }).waitFor();
  await kitToggle.uncheck();
  await goToPage(1);
  await page.getByLabel("Class", { exact: true }).selectOption("custom");
  await page.getByLabel("Custom class name", { exact: true }).fill("Homebrew");
  await goToPage(2);
  assert.equal(await kitToggle.isChecked(), false);
  assert.equal(await kitToggle.isDisabled(), true);
  await goToPage(1);
  await page.getByLabel("Class", { exact: true }).selectOption("Wizard");
  await goToPage(2);
  assert.equal(await kitToggle.isChecked(), false);
  assert.equal(await kitToggle.isDisabled(), false);
  await create();
  await page
    .getByRole("heading", { name: "Manual hero", exact: true })
    .waitFor();
  saved = JSON.parse(
    db
      .prepare(
        "SELECT data FROM characters WHERE json_extract(data, '$.name') = ?",
      )
      .get("Manual hero").data,
  );
  assert.equal(saved.gold, 0);
  assert.deepEqual(saved.inventory, []);
  assert.deepEqual(saved.weapons, []);

  // Edition switches discard the previous draft and equipment selections.
  await page
    .getByRole("button", { name: "My characters", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Create character", exact: true })
    .click();
  const edition = page.getByLabel("D&D edition", { exact: true });
  await page.getByLabel("New character", { exact: true }).check();
  await page
    .getByLabel("Character name", { exact: true })
    .fill("Discarded draft");
  await edition.selectOption("5e-2014");
  assert.equal(
    await page.getByLabel("New character", { exact: true }).isChecked(),
    false,
  );
  assert.equal(
    await page.getByLabel("Character name", { exact: true }).count(),
    0,
  );
  await edition.selectOption("5e-2024");
  await page.getByLabel("New character", { exact: true }).check();
  assert.equal(
    await page.getByLabel("Character name", { exact: true }).inputValue(),
    "",
  );
  await edition.selectOption("5e-2014");
  await page.getByLabel("New character", { exact: true }).check();
  await page
    .getByLabel("Character name", { exact: true })
    .fill("Legacy starter");
  await page.getByLabel("Class", { exact: true }).selectOption("Bard");
  await page
    .getByLabel("Background", { exact: true })
    .selectOption("Entertainer");
  await goToPage(2);
  await page.getByLabel(/^Class equipment 1/).selectOption("1");
  const backgroundInstrument = page.getByLabel(
    /^musical instrument \(one of your choice\)/,
  );
  await backgroundInstrument.selectOption("gear:flute");
  await goToPage(1);
  await page.getByLabel("Class", { exact: true }).selectOption("Paladin");
  await goToPage(2);
  assert.equal(await page.getByLabel(/^Class equipment 1/).inputValue(), "0");
  assert.equal(await backgroundInstrument.inputValue(), "gear:flute");
  const martialWeapon = page.getByLabel(/^martial\s+weapon 1/);
  const martialOptions = weapons2014.filter(
    (weapon) => weapon.category === "Martial",
  );
  const chosenWeapon = martialOptions.at(-1).key;
  await martialWeapon.selectOption(chosenWeapon);
  await goToPage(1);
  await page.getByLabel("Background", { exact: true }).selectOption("Acolyte");
  await goToPage(2);
  assert.equal(await martialWeapon.inputValue(), chosenWeapon);
  await page
    .getByLabel(
      /^holy symbol \(a gift to you when you entered the priesthood\)/,
    )
    .selectOption("gear:emblem");
  await goToPage(1);
  await page
    .getByLabel("Background", { exact: true })
    .selectOption("Entertainer");
  await goToPage(2);
  assert.equal(await backgroundInstrument.inputValue(), "gear:lute");
  await backgroundInstrument.selectOption("gear:flute");
  await goToPage(1);
  await page.getByLabel("Class", { exact: true }).selectOption("Wizard");
  await goToPage(2);
  await goToPage(1);
  await page.getByLabel("Class", { exact: true }).selectOption("Paladin");
  await goToPage(2);
  assert.equal(await martialWeapon.inputValue(), martialOptions[0].key);
  assert.equal(await backgroundInstrument.inputValue(), "gear:flute");
  await create();
  await page
    .getByRole("heading", { name: "Legacy starter", exact: true })
    .waitFor();
  saved = JSON.parse(
    db
      .prepare(
        "SELECT data FROM characters WHERE json_extract(data, '$.name') = ?",
      )
      .get("Legacy starter").data,
  );
  assert.equal(saved.edition, "5e-2014");
  assert.equal(saved.class, "Paladin");
  assert.equal(saved.gold, 15);
  assert.ok(saved.inventory.some((item) => item.name === "Flute"));
  assert.equal(
    saved.inventory.some(
      (item) => item.name === "Lute" || item.name === "Emblem",
    ),
    false,
  );
  assert.deepEqual(errors, []);
  console.log(
    "Starting kit browser checks passed: 2024 and 2014 background choice preservation, independent class/background resets, saved equipment, edition switching, opt-out, custom classes, armor AC, ammunition, gold alternatives, reload and mobile layout.",
  );
} finally {
  if (browser) await browser.close();
  await new Promise((done) => server.close(done));
  db.close();
}
