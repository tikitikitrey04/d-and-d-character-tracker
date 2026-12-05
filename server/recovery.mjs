import { randomBytes, createHash, scrypt as derive } from "node:crypto";
import { promisify } from "node:util";
const scrypt = promisify(derive);
const hash = (value) => createHash("sha256").update(value).digest("hex");

export async function sendRecoveryEmail({ to, url }) {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    signal: AbortSignal.timeout(10000),
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM,
      to: [to],
      subject: "Reset your Character Keeper password",
      text: `Reset your Character Keeper password using this link:\n\n${url}\n\nThis link expires in 30 minutes and can only be used once. If you didn't request this, you can ignore this email.`,
    }),
  });
  if (!response.ok) throw new Error("Email delivery failed.");
}

export function registerRecovery(
  app,
  db,
  {
    publicOrigin,
    secureCookies,
    sendResetEmail,
    recoveryEnabled,
    rateLimit,
    audit,
  },
) {
  let originAllowed = false;
  try {
    const url = new URL(publicOrigin);
    originAllowed =
      url.origin === publicOrigin &&
      !url.username &&
      !url.password &&
      (url.protocol === "https:" ||
        (url.protocol === "http:" && secureCookies === false));
  } catch {}
  db.exec(`CREATE TABLE IF NOT EXISTS password_resets (
    token TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
    password_version TEXT NOT NULL, expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS recovery_limits (key TEXT PRIMARY KEY, count INTEGER NOT NULL, until INTEGER NOT NULL);`);
  app.post("/api/recovery/request", rateLimit, async (req, res, next) => {
    try {
      if (!recoveryEnabled || !originAllowed)
        return res
          .status(503)
          .json({ error: "Password recovery is currently unavailable." });
      const email = req.body?.email;
      if (
        typeof email !== "string" ||
        email.length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
      )
        return res.status(400).json({ error: "Enter a valid email address." });
      const normalized = email.trim().toLowerCase();
      const now = Date.now();
      db.prepare("DELETE FROM recovery_limits WHERE until<=?").run(now);
      const key = hash(normalized);
      db.prepare(
        "INSERT INTO recovery_limits VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET count=count+1",
      ).run(key, now + 3600000);
      const allowed =
        db.prepare("SELECT count FROM recovery_limits WHERE key=?").get(key)
          .count <= 3;
      db.prepare("DELETE FROM password_resets WHERE expires<=?").run(now);
      const user = db
        .prepare("SELECT * FROM users WHERE email=?")
        .get(normalized);
      if (user && allowed) {
        const token = randomBytes(32).toString("hex");
        db.prepare("INSERT INTO password_resets VALUES (?,?,?,?)").run(
          hash(token),
          user.id,
          user.password,
          now + 1800000,
        );
        try {
          await sendResetEmail({
            to: user.email,
            url: `${new URL(publicOrigin).origin}/#reset=${token}`,
          });
        } catch {
          db.prepare("DELETE FROM password_resets WHERE token=?").run(
            hash(token),
          );
          audit({
            event: "auth.recovery.delivery_failed",
            level: "error",
            actorId: user.id,
          });
        }
      }
      res.json({
        message:
          "If an account exists for that email, a reset link will be sent. Check your inbox and spam folder.",
      });
    } catch (error) {
      next(error);
    }
  });
  app.post("/api/recovery/reset", rateLimit, async (req, res, next) => {
    try {
      const { token, password } = req.body || {};
      if (
        typeof token !== "string" ||
        !/^[a-f0-9]{64}$/.test(token) ||
        typeof password !== "string" ||
        password.length < 10 ||
        password.length > 128
      )
        return res.status(400).json({
          error: "Use a valid reset link and a password of 10–128 characters.",
        });
      const reset = db
        .prepare("SELECT * FROM password_resets WHERE token=? AND expires>?")
        .get(hash(token), Date.now());
      const invalid = () =>
        res.status(400).json({
          error:
            "This reset link has expired or was already used. Request a new link.",
        });
      if (!reset) return invalid();
      const salt = randomBytes(16).toString("hex");
      const derived = await scrypt(password, salt, 64);
      db.exec("BEGIN IMMEDIATE");
      try {
        const changed = db
          .prepare(
            `UPDATE users SET password=? WHERE id=? AND password=? AND EXISTS
          (SELECT 1 FROM password_resets WHERE token=? AND expires>?)`,
          )
          .run(
            `${salt}:${derived.toString("hex")}`,
            reset.user_id,
            reset.password_version,
            hash(token),
            Date.now(),
          );
        if (!changed.changes) {
          db.exec("ROLLBACK");
          return invalid();
        }
        db.prepare("DELETE FROM password_resets WHERE user_id=?").run(
          reset.user_id,
        );
        db.prepare("DELETE FROM sessions WHERE user_id=?").run(reset.user_id);
        db.exec("COMMIT");
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
      audit({
        event: "auth.recovery.completed",
        level: "info",
        actorId: reset.user_id,
      });
      res.json({
        message:
          "Your password has been reset. Sign in with your new password.",
      });
    } catch (error) {
      next(error);
    }
  });
}
