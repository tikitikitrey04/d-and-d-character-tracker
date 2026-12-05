import { chromium } from "@playwright/test";
import express from "express";
import assert from "node:assert/strict";
import { createApp } from "../server/app.mjs";
import { blankCharacter, validateCharacter } from "../shared/character.mjs";
import {
  exportCharacter,
  importCharacter,
} from "../shared/character-transfer.mjs";
const { app, db } = createApp({
  databasePath: ":memory:",
  secureCookies: false,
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
  const origin = `http://127.0.0.1:${server.address().port}`;
  await page.goto(origin);
  await page.evaluate(
    async (character) => {
      const post = (path, body) =>
        fetch(`/api${path}`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Keeper-Request": "1",
          },
          body: JSON.stringify(body),
        });
      await post("/auth/register", {
        name: "Photo Tester",
        email: "photo@example.com",
        password: "test-password",
      });
      await post("/characters", character);
    },
    { ...blankCharacter(), name: "Portrait Hero" },
  );
  await page.reload();
  await page.getByRole("button", { name: /Portrait Hero/ }).click();
  await page.getByRole("button", { name: "Features", exact: true }).click();
  const data = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1000;
    canvas.height = 800;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "purple";
    ctx.fillRect(0, 0, 1000, 800);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await page.getByLabel("Character photo", { exact: true }).setInputFiles({
    name: "portrait.png",
    mimeType: "image/png",
    buffer: Buffer.from(data, "base64"),
  });
  await page.getByRole("button", { name: "Replace photo" }).waitFor();
  await page.getByText("All changes saved", { exact: true }).waitFor();
  await page.reload();
  await page.getByRole("button", { name: /Portrait Hero/ }).click();
  const img = page.getByRole("img", { name: "Portrait Hero portrait" });
  assert.ok(await img.isVisible());
  const stored = JSON.parse(
    db.prepare("SELECT data FROM characters").get().data,
  );
  assert.ok(stored.portrait.startsWith("data:image/jpeg;base64,"));
  assert.equal(
    importCharacter(exportCharacter(stored)).portrait,
    stored.portrait,
  );
  assert.equal(
    validateCharacter({
      ...stored,
      portrait: "data:image/svg+xml;base64,PHN2Zz4=",
    }),
    false,
  );
  await page.getByRole("button", { name: "Features", exact: true }).click();
  await page.getByRole("button", { name: "Remove photo" }).click();
  await page.getByText("All changes saved", { exact: true }).waitFor();
  assert.equal(
    JSON.parse(db.prepare("SELECT data FROM characters").get().data).portrait,
    "",
  );
  assert.deepEqual(errors, []);
  console.log(
    "Portrait upload, autosave, reload, removal, JSON transfer and validation passed.",
  );
} finally {
  await browser?.close();
  await new Promise((r) => server.close(r));
  db.close();
}
