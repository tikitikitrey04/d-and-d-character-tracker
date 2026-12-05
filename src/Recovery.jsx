import React, { useState } from "react";

export default function Recovery({ token, onBack }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  async function submit(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    if (token && values.password !== values.confirm) {
      setError("The passwords don't match.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch(
        `/api/recovery/${token ? "reset" : "request"}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Keeper-Request": "1",
          },
          body: JSON.stringify(
            token
              ? { token, password: values.password }
              : { email: values.email },
          ),
        },
      );
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.error || "Unable to complete the request.");
      setMessage(data.message);
      if (token)
        history.replaceState(null, "", location.pathname + location.search);
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="auth-page">
      <section className="auth-form">
        <div className="form-wrap">
          <h2>{token ? "Choose a new password" : "Forgot your password?"}</h2>
          {message ? (
            <p role="status">{message}</p>
          ) : (
            <form onSubmit={submit}>
              {token ? (
                <>
                  <label>
                    New password
                    <input
                      name="password"
                      type="password"
                      autoComplete="new-password"
                      minLength={10}
                      maxLength={128}
                      required
                    />
                  </label>
                  <label>
                    Confirm new password
                    <input
                      name="confirm"
                      type="password"
                      autoComplete="new-password"
                      minLength={10}
                      maxLength={128}
                      required
                    />
                  </label>
                </>
              ) : (
                <label>
                  Email address
                  <input
                    name="email"
                    type="email"
                    autoComplete="email"
                    maxLength={254}
                    required
                  />
                </label>
              )}
              {error && (
                <p className="error" role="alert">
                  {error}
                </p>
              )}
              <button className="primary wide" disabled={busy}>
                {busy
                  ? "Please wait…"
                  : token
                    ? "Reset password"
                    : "Send reset link"}
              </button>
            </form>
          )}
          <button type="button" disabled={busy} onClick={onBack}>
            Back to sign in
          </button>
        </div>
      </section>
    </div>
  );
}
