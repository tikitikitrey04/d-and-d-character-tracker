import { chromium } from "@playwright/test";
import express from "express";
import assert from "node:assert/strict";
import { createApp } from "../server/app.mjs";
const { app, db } = createApp({
  databasePath: ":memory:",
  secureCookies: false,
});
app.use(express.static("dist"));
const server = app.listen(0, "127.0.0.1");
await new Promise((resolve) => server.once("listening", resolve));
let browser;
try {
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const origin = `http://127.0.0.1:${server.address().port}`;
  await page.goto(origin);
  await page.getByRole("button", { name: "Return to your characters" }).waitFor();
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  assert.equal(
    await page.getByRole("button", { name: "Forgot password?" }).count(),
    0,
  );
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByRole("button", { name: "Forgot password?" }).click();
  await page.getByLabel("Email address").fill("hero@example.com");
  await page.getByRole("button", { name: "Send reset link" }).click();
  await page
    .getByRole("alert")
    .filter({ hasText: "currently unavailable" })
    .waitFor();
  await page.goto("about:blank");
  await page.goto(`${origin}/#reset=${"a".repeat(64)}`);
  await page
    .getByLabel("New password", { exact: true })
    .fill("replacement-password");
  await page.getByLabel("Confirm new password").fill("replacement-password");
  await page
    .getByRole("button", { name: "Reset password", exact: true })
    .click();
  await page.getByRole("alert").filter({ hasText: "expired" }).waitFor();
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.getByRole("button", { name: "Back to sign in" }).click();
  await page.getByRole("button", { name: "Sign in", exact: true }).waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "Recovery browser checks passed (mobile forms, unavailable email, invalid link, back navigation).",
  );
} finally {
  await browser?.close();
  await new Promise((resolve) => server.close(resolve));
  db.close();
}
