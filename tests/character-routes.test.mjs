import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../server/app.mjs";
import { blankCharacter } from "../shared/character.mjs";
import { makeWeapon, weaponCatalog } from "../shared/weapon-catalog.mjs";

test("character routes preserve class catalogs, validation precedence and legacy editions", async (t) => {
  const { app, db } = createApp({
    databasePath: ":memory:",
    secureCookies: false,
    wiki: {
      snapshot: (edition) => ({
        entries: [
          {
            category: "Classes",
            name: edition === "5e-2014" ? "Legacy Invoker" : "Modern Invoker",
          },
          { category: "Classes", name: "Wizard" },
          { category: "Backgrounds", name: "Not a class" },
        ],
      }),
    },
  });
  const server = app.listen(0, "127.0.0.1");
  await new Promise((done) => server.once("listening", done));
  t.after(async () => {
    await new Promise((done) => server.close(done));
    db.close();
  });
  async function request(path, method, body, cookie) {
    const response = await fetch(
      `http://127.0.0.1:${server.address().port}/api${path}`,
      {
        method,
        headers: {
          "Content-Type": "application/json",
          "X-Keeper-Request": "1",
          ...(cookie ? { Cookie: cookie } : {}),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      },
    );
    return {
      status: response.status,
      data: await response.json(),
      cookie: response.headers.get("set-cookie")?.split(";")[0],
    };
  }
  const register = (name) =>
    request("/auth/register", "POST", {
      name,
      email: `${name}@example.com`,
      password: "test-route-password",
    });
  const owner = (await register("Owner")).cookie;
  const other = (await register("Other")).cookie;
  const draft = { ...blankCharacter(), name: "Route hero" };
  const invalidFields = {
    error: "Some character fields are invalid. Check the values and try again.",
  };
  for (const [edition, className] of [
    ["5e-2024", "Fighter"],
    ["5e-2014", "Fighter"],
    ["5e-2024", "Modern Invoker"],
    ["5e-2014", "Legacy Invoker"],
    ["5e-2014", "Artificer"],
  ]) {
    const body = { ...draft, edition, class: className };
    const created = await request("/characters", "POST", body, owner);
    assert.equal(created.status, 201, `${edition} ${className}`);
    assert.equal(
      (await request(`/characters/${created.data.id}`, "PUT", body, owner))
        .status,
      200,
    );
  }
  const created = await request("/characters", "POST", draft, owner);
  assert.equal(created.status, 201);
  const path = `/characters/${created.data.id}`;
  for (const body of [
    { ...draft, name: "" },
    { ...draft, class: "Artificer" },
    { ...draft, class: "Legacy Invoker" },
    { ...draft, class: "Not a class" },
    { ...draft, edition: "5e-2014", class: "Modern Invoker" },
  ])
    for (const [target, method] of [
      ["/characters", "POST"],
      [path, "PUT"],
    ]) {
      const response = await request(target, method, body, owner);
      assert.equal(response.status, 400);
      assert.deepEqual(response.data, invalidFields);
    }
  const armed = {
    ...draft,
    weapons: ["Greatsword", "Dagger"].map((name) => ({
      ...makeWeapon(
        weaponCatalog.find((weapon) => weapon.name === name),
        name,
      ),
      equipped: true,
    })),
  };
  const preparationFailure = {
    ...armed,
    edition: "5e-2014",
    spells: [
      { id: "light", name: "Light", detail: "", level: 0, prepared: true },
    ],
  };
  const prep = await request(path, "PUT", preparationFailure, owner);
  assert.equal(prep.status, 400);
  assert.deepEqual(prep.data, {
    error:
      "Class cantrips known: 1 selected, limit 0. Remove a selection, mark a legitimate feature grant, or adjust the manual preparation limits.",
  });
  const edition = await request(
    path,
    "PUT",
    { ...armed, edition: "5e-2014" },
    owner,
  );
  assert.equal(edition.status, 400);
  assert.deepEqual(edition.data, {
    error: "A character’s edition cannot be changed after creation.",
  });
  const weapon = await request(path, "PUT", armed, owner);
  assert.equal(weapon.status, 400);
  assert.deepEqual(weapon.data, {
    error:
      "Equipped weapons and shield need 3 hands; your limit is 2. Unequip an item or adjust the manual hand limit.",
  });
  const foreign = await request(path, "PUT", preparationFailure, other);
  assert.equal(foreign.status, 404);
  assert.deepEqual(foreign.data, { error: "Character not found." });
  assert.equal(
    (await request(`${path}/archive`, "POST", undefined, owner)).status,
    200,
  );
  const archived = await request(path, "PUT", preparationFailure, owner);
  assert.equal(archived.status, 409);
  assert.deepEqual(archived.data, {
    error: "Restore this character before editing it.",
  });
  const invalidArchived = await request(
    path,
    "PUT",
    { ...draft, name: "" },
    owner,
  );
  assert.equal(invalidArchived.status, 400);
  assert.deepEqual(invalidArchived.data, invalidFields);
  assert.equal(
    (await request(`${path}/restore`, "POST", undefined, owner)).status,
    200,
  );
  const legacy = { ...draft };
  delete legacy.edition;
  db.prepare("UPDATE characters SET data=? WHERE id=?").run(
    JSON.stringify(legacy),
    created.data.id,
  );
  const legacyEdition = await request(
    path,
    "PUT",
    { ...draft, edition: "5e-2014" },
    owner,
  );
  assert.equal(legacyEdition.status, 400);
  assert.deepEqual(legacyEdition.data, edition.data);
  const updated = await request(
    path,
    "PUT",
    { ...draft, notes: "Updated legacy sheet" },
    owner,
  );
  assert.equal(updated.status, 200);
  assert.equal(updated.data.edition, "5e-2024");
  assert.equal(updated.data.notes, "Updated legacy sheet");
});
