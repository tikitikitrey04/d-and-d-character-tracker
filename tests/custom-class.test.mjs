import test from "node:test";
import assert from "node:assert/strict";
import { blankCharacter, validateCharacter } from "../shared/character.mjs";
import {
  exportCharacter,
  importCharacter,
} from "../shared/character-transfer.mjs";
test("custom classes require explicit metadata and survive JSON transfer", () => {
  const c = {
    ...blankCharacter(),
    name: "Homebrew Hero",
    class: "Star Weaver",
    customClass: true,
    species: "Cloudkin",
    background: "Sky Cartographer",
  };
  assert.equal(validateCharacter(c), true);
  assert.deepEqual(importCharacter(exportCharacter(c)), c);
  assert.equal(validateCharacter({ ...c, customClass: false }), false);
  for (const name of [
    "",
    " ",
    "x".repeat(81),
    "__proto__",
    "constructor",
    "prototype",
    "toString",
  ])
    assert.equal(validateCharacter({ ...c, class: name }), false, name);
  assert.equal(validateCharacter({ ...c, customClass: "true" }), false);
  const legacy = { ...blankCharacter(), name: "Legacy Hero" };
  delete legacy.customClass;
  assert.equal(validateCharacter(legacy), true);
});
