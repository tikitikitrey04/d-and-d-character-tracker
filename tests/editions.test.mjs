import test from "node:test";
import assert from "node:assert/strict";
import { blankCharacter, validateCharacter } from "../shared/character.mjs";
import { DEFAULT_EDITION, characterEdition } from "../shared/editions.mjs";
import { normalizeCharacterSlots } from "../shared/slots.mjs";
import {
  exportCharacter,
  importCharacter,
} from "../shared/character-transfer.mjs";

test("new and legacy characters use 2024 and preserve their edition through normalization and transfer", () => {
  const character = { ...blankCharacter(), name: "Edition Hero" };
  assert.equal(character.edition, DEFAULT_EDITION);
  assert.equal(validateCharacter(character), true);
  assert.equal(normalizeCharacterSlots(character).edition, DEFAULT_EDITION);
  assert.equal(
    importCharacter(exportCharacter(character)).edition,
    DEFAULT_EDITION,
  );
  const legacy = { ...character };
  delete legacy.edition;
  assert.equal(validateCharacter(legacy), true);
  assert.equal(characterEdition(legacy).label, "D&D 5e (2024)");
  assert.equal(normalizeCharacterSlots(legacy).edition, DEFAULT_EDITION);
  assert.equal(
    importCharacter(exportCharacter(legacy)).edition,
    DEFAULT_EDITION,
  );
  const envelope = JSON.parse(exportCharacter(character));
  delete envelope.character.edition;
  assert.equal(
    importCharacter(JSON.stringify(envelope)).edition,
    DEFAULT_EDITION,
  );
});

test("unsupported editions cannot silently use the 2024 rules", () => {
  for (const edition of ["unknown", "", 2014, {}]) {
    const character = { ...blankCharacter(), name: "Hero", edition };
    assert.equal(validateCharacter(character), false);
    assert.throws(() => exportCharacter(character), /invalid/);
  }
});
