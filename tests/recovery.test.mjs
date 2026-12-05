import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../server/app.mjs";

test("recovery is private, expires, works once, and revokes sessions", async (t) => {
  const emails = [];
  let fail = false;
  const f = createApp({
    databasePath: ":memory:",
    secureCookies: false,
    publicOrigin: "https://keeper.example",
    recoveryEnabled: true,
    sendResetEmail: async (mail) => {
      if (fail) throw Error("secret provider detail");
      emails.push(mail);
    },
  });
  const server = f.app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => {
    server.close();
    f.db.close();
  });
  const request = async (path, body, cookie) => {
    const res = await fetch(
      `http://127.0.0.1:${server.address().port}/api${path}`,
      {
        method: body ? "POST" : "GET",
        headers: {
          "Content-Type": "application/json",
          "X-Keeper-Request": "1",
          ...(cookie ? { Cookie: cookie } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      },
    );
    return {
      status: res.status,
      data: await res.json(),
      cookie: res.headers.get("set-cookie")?.split(";")[0],
    };
  };
  const account = await request("/auth/register", {
    name: "Hero",
    email: "hero@example.com",
    password: "original-password",
  });
  const known = await request("/recovery/request", {
    email: " HERO@example.com ",
  });
  const unknown = await request("/recovery/request", {
    email: "unknown@example.com",
  });
  assert.deepEqual(known.data, unknown.data);
  assert.equal(emails.length, 1);
  assert.ok(emails[0].url.startsWith("https://keeper.example/#reset="));
  const token = emails[0].url.split("#reset=")[1];
  assert.notEqual(
    f.db.prepare("SELECT token FROM password_resets").get().token,
    token,
  );
  assert.equal(
    (await request("/recovery/reset", { token, password: "short" })).status,
    400,
  );
  const reset = await request("/recovery/reset", {
    token,
    password: "replacement-password",
  });
  assert.equal(reset.status, 200);
  assert.equal((await request("/me", null, account.cookie)).status, 401);
  assert.equal(
    (
      await request("/recovery/reset", {
        token,
        password: "replacement-password",
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await request("/auth/login", {
        email: "hero@example.com",
        password: "original-password",
      })
    ).status,
    401,
  );
  assert.equal(
    (
      await request("/auth/login", {
        email: "hero@example.com",
        password: "replacement-password",
      })
    ).status,
    200,
  );
  await request("/recovery/request", { email: "hero@example.com" });
  const expired = emails.at(-1).url.split("#reset=")[1];
  f.db.prepare("UPDATE password_resets SET expires=0").run();
  assert.equal(
    (
      await request("/recovery/reset", {
        token: expired,
        password: "replacement-password",
      })
    ).status,
    400,
  );
  fail = true;
  assert.deepEqual(
    (await request("/recovery/request", { email: "hero@example.com" })).data,
    known.data,
  );
  assert.equal(
    f.db.prepare("SELECT count(*) AS n FROM password_resets").get().n,
    0,
  );
  const logs = JSON.stringify(f.db.prepare("SELECT * FROM audit_logs").all());
  assert.ok(!logs.includes(token) && !logs.includes("secret provider detail"));
});

for (const [origin, secureCookies, expected] of [
  ["http://10.68.68.230:3010", false, 200],
  ["http://10.68.68.230:3010", true, 503],
  ["https://keeper.example", true, 200],
  ["", false, 503],
  ["https://keeper.example/path", false, 503],
]) {
  test(`recovery origin ${origin} with secure cookies ${secureCookies}`, async (t) => {
    const emails = [];
    const f = createApp({
      databasePath: ":memory:",
      publicOrigin: origin,
      secureCookies,
      recoveryEnabled: true,
      sendResetEmail: async (mail) => emails.push(mail),
    });
    const server = f.app.listen(0, "127.0.0.1");
    await new Promise((resolve) => server.once("listening", resolve));
    t.after(async () => {
      await new Promise((resolve) => server.close(resolve));
      f.db.close();
    });
    const post = (path, body) =>
      fetch(`http://127.0.0.1:${server.address().port}/api${path}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Keeper-Request": "1",
          ...(origin ? { Origin: origin } : {}),
        },
        body: JSON.stringify(body),
      });
    await post("/auth/register", {
      name: "Dev",
      email: "dev@example.com",
      password: "original-password",
    });
    const response = await post("/recovery/request", {
      email: "dev@example.com",
    });
    assert.equal(response.status, expected);
    assert.equal(emails.length, expected === 200 ? 1 : 0);
    if (emails.length) {
      assert.ok(emails[0].url.startsWith(`${origin}/#reset=`));
      const token = emails[0].url.split("#reset=")[1];
      assert.equal(
        (
          await post("/recovery/reset", {
            token,
            password: "replacement-password",
          })
        ).status,
        200,
      );
    }
  });
}
