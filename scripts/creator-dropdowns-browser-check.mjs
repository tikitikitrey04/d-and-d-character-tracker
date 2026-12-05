import lineageIndex from "../tests/fixtures/lineages-2014.json" with { type: "json" };
import { chromium } from "@playwright/test";
import express from "express";
import assert from "node:assert/strict";
import { createApp } from "../server/app.mjs";
const edition = process.env.TEST_EDITION || "5e-2024";
const speciesLabel = edition === "5e-2014" ? "Race / lineage" : "Species";
const wiki = {
  snapshot: () => ({
    entries: [
      ...(edition === "5e-2014"
        ? lineageIndex.map((entry) => ({
            key: entry.href.slice(1),
            name: /-ua(?:-|$)/.test(entry.href)
              ? `${entry.name} (UA)`
              : entry.name,
            category: "Species",
          }))
        : []),
      { key: "species:cloud-elf", name: "Cloud Elf", category: "Species" },
      {
        key: "background:astronomer",
        name: "Astronomer",
        category: "Backgrounds",
      },
    ],
    spells: [],
    weapons: [],
    status: {},
  }),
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
        name: "Dropdown Tester",
        email: "dropdown@example.com",
        password: "test-password",
      }),
    }),
  );
  await page.reload();
  await page
    .getByRole("button", { name: "Create your first character" })
    .click();
  await page.getByLabel("D&D edition", { exact: true }).selectOption(edition);
  await page.getByLabel("New character", { exact: true }).check();
  await page.getByLabel("Character name", { exact: true }).fill("Custom Hero");
  for (const label of ["Class", speciesLabel, "Background"]) {
    const select = page.getByLabel(label, { exact: true });
    assert.equal(await select.evaluate((e) => e.tagName), "SELECT");
    assert.equal(
      await select.locator("option").last().textContent(),
      "Custom / homebrew",
    );
  }
  if (edition === "5e-2014") {
    await page
      .getByLabel(speciesLabel, { exact: true })
      .locator('option[value="Warforged"]')
      .waitFor({ state: "attached" });
    const names = await page
      .getByLabel(speciesLabel, { exact: true })
      .locator("option")
      .allTextContents();
    for (const entry of lineageIndex) {
      const name = /-ua(?:-|$)/.test(entry.href)
        ? `${entry.name} (UA)`
        : entry.name;
      assert.equal(names.filter((value) => value === name).length, 1, name);
    }
  }
  await page
    .getByLabel(speciesLabel, { exact: true })
    .selectOption("Cloud Elf");
  await page
    .getByLabel("Background", { exact: true })
    .selectOption("Astronomer");
  await page.getByLabel("Class", { exact: true }).selectOption("custom");
  await page
    .getByLabel("Custom class name", { exact: true })
    .fill("Star Weaver");
  await page.getByLabel(speciesLabel, { exact: true }).selectOption("custom");
  await page
    .getByLabel(`Custom ${speciesLabel.toLowerCase()} name`, { exact: true })
    .fill("Cloudkin");
  await page.getByLabel("Background", { exact: true }).selectOption("custom");
  await page
    .getByLabel("Custom background name", { exact: true })
    .fill("Sky Cartographer");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Next", exact: true })
    .click();
  assert.equal(
    await page
      .getByLabel("Include starting equipment and gold", { exact: true })
      .isChecked(),
    false,
  );
  assert.equal(
    await page
      .getByLabel("Include starting equipment and gold", { exact: true })
      .isDisabled(),
    true,
  );
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Next", exact: true })
    .click();
  await page
    .getByLabel("Ability score method", { exact: true })
    .selectOption("manual");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Create character", exact: true })
    .click();
  await page
    .getByRole("heading", { name: "Custom Hero", exact: true })
    .waitFor();
  let c = JSON.parse(db.prepare("SELECT data FROM characters").get().data);
  assert.equal(c.edition, edition);
  assert.equal(c.class, "Star Weaver");
  assert.equal(c.customClass, true);
  assert.equal(c.species, "Cloudkin");
  assert.equal(c.background, "Sky Cartographer");
  await page.reload();
  await page.getByRole("button", { name: /Custom Hero/ }).click();
  await page.getByRole("button", { name: "Features", exact: true }).click();
  assert.equal(
    await page.getByLabel("Class", { exact: true }).inputValue(),
    "Star Weaver",
  );
  assert.deepEqual(errors, []);
  console.log(
    `${edition}: catalog dropdowns, custom options, homebrew creation, persistence and reopening passed.`,
  );
} finally {
  await browser?.close();
  await new Promise((r) => server.close(r));
  db.close();
}
