import CharacterCreator from "./CharacterCreator.jsx";
import { Field } from "./FormFields.jsx";
import { characterEdition, is2014 } from "../shared/editions.mjs";
import Recovery from "./Recovery.jsx";
import React, { useEffect, useId, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Sword,
  Shield,
  Heart,
  BookOpen,
  Dices,
  Plus,
  LogOut,
  ChevronRight,
  Eye,
  EyeClosed,
  ChevronDown,
  X,
  ScrollText,
  Users,
  Upload,
  Bug,
  Archive,
} from "lucide-react";
import { characterStats } from "../shared/stats.mjs";
import "./styles.css";
import CharacterSheet from "./CharacterSheet.jsx";
import AdminLogs from "./AdminLogs.jsx";
import BugReports from "./BugReports.jsx";
import AccountSettings from "./AccountSettings.jsx";
import HowToUse from "./HowToUse.jsx";
import CharacterArchive from "./CharacterArchive.jsx";
import { RulesProvider, useRules } from "./Rules.jsx";
import ThemeToggle, { ThemeProvider } from "./Theme.jsx";
import {
  importCharacter,
  MAX_CHARACTER_FILE_BYTES,
} from "../shared/character-transfer.mjs";

async function api(path, options = {}) {
  const response = await fetch(`/api${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      "X-Keeper-Request": "1",
      ...options.headers,
    },
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Something went wrong.");
  return data;
}
function Brand() {
  return (
    <div className="brand">
      <span className="brand-icon">
        <Dices size={25} />
      </span>
      <span>
        character<span className="brand-light">keeper</span>
        <small>EVERY HERO HAS A STORY</small>
      </span>
    </div>
  );
}
function ProfileMenu({ user, onNavigate }) {
  const [open, setOpen] = useState(false);
  const [bugCount, setBugCount] = useState(0);
  useEffect(() => {
    if (!user.isAdmin) return;
    let active = true;
    async function refresh() {
      try {
        const data = await api("/admin/bugs/count");
        if (active) setBugCount(data.count);
      } catch {
        /* Keep navigation available if the count cannot be loaded. */
      }
    }
    refresh();
    const timer = setInterval(refresh, 60000);
    window.addEventListener("bugs-updated", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("bugs-updated", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [user.isAdmin, open]);
  const badge =
    user.isAdmin && bugCount > 0 ? (
      <span className="bug-count" aria-label={`${bugCount} open bugs`}>
        {bugCount}
      </span>
    ) : null;
  const container = useRef(null);
  const trigger = useRef(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const outside = (event) => {
      if (!container.current?.contains(event.target)) setOpen(false);
    };
    const escape = (event) => {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  return (
    <section
      className="profile-menu"
      ref={container}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        className="profile-trigger"
        ref={trigger}
        aria-label={`User menu for ${user.name}${user.isAdmin && bugCount > 0 ? `, ${bugCount} open bugs` : ""}`}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="avatar">{user.name.charAt(0).toUpperCase()}</span>
        <span className="profile-details">
          <strong>{user.name}</strong>
          <small>{user.isAdmin ? "Administrator" : "Adventurer"}</small>
        </span>
        {badge}
        <ChevronDown size={14} aria-hidden="true" />
      </button>
      {open && (
        <div
          id={id}
          className="profile-popup"
          role="group"
          aria-label="Account options"
        >
          <button
            onClick={() => {
              setOpen(false);
              onNavigate("account");
            }}
          >
            <Shield size={16} /> Account settings
          </button>
          {user.isAdmin && (
            <>
              <button
                onClick={() => {
                  setOpen(false);
                  onNavigate("logs");
                }}
              >
                <ScrollText size={16} /> Admin logs
              </button>
              <button
                onClick={() => {
                  setOpen(false);
                  onNavigate("bugs");
                }}
              >
                <Bug size={16} /> Admin bugs {badge}
              </button>
            </>
          )}
        </div>
      )}
    </section>
  );
}

function Auth({ onLogin }) {
  const [recovery, setRecovery] = useState(() =>
    location.hash.startsWith("#reset=") ? location.hash.slice(7) : null,
  );
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [mode, setMode] = useState("login"),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  if (recovery !== null)
    return (
      <Recovery
        token={recovery}
        onBack={() => {
          history.replaceState(null, "", location.pathname + location.search);
          setRecovery(null);
          setMode("login");
        }}
      />
    );
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      onLogin(
        await api(`/auth/${mode}`, {
          method: "POST",
          body: JSON.stringify(
            Object.fromEntries(new FormData(e.currentTarget)),
          ),
        }),
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="auth-page">
      <section className="auth-story">
        <Brand />
        <div className="auth-copy">
          <p className="eyebrow">YOUR NEXT CHAPTER STARTS HERE</p>
          <h1>
            Small beginnings.
            <br />
            <em>Legendary stories.</em>
          </h1>
          <p>
            A home for every character you dream up. Build your hero, keep your
            story, and bring it all to the table.
          </p>
          <div className="feature-pills">
            <span>
              <Shield size={15} /> D&D 5e · 2014 & 2024
            </span>
            <span>
              <Users size={15} /> Your own character vault
            </span>
          </div>
        </div>
        <div className="hero-emblem">
          <div className="orbit orbit-one" />
          <div className="orbit orbit-two" />
          <Sword size={110} strokeWidth={0.7} />
          <span className="emblem-star">✦</span>
        </div>
        <footer>FOR THE ADVENTURE. FOR THE STORY. FOR THE TABLE.</footer>
      </section>
      <section className="auth-form">
        <div className="auth-theme-toggle">
          <ThemeToggle />
        </div>
        <div className="form-wrap">
          <p className="eyebrow">PULL UP A CHAIR</p>
          <h2>
            {mode === "register"
              ? "An adventure awaits."
              : "Welcome back, adventurer."}
          </h2>
          <p className="muted">
            {mode === "register"
              ? "Create your account and make room for a new hero."
              : "Your characters are right where you left them."}
          </p>
          <div className="segmented">
            <button
              className={mode === "login" ? "active" : ""}
              onClick={() => {
                setPasswordVisible(false);
                setMode("login");
                setError("");
              }}
            >
              Sign in
            </button>
            <button
              className={mode === "register" ? "active" : ""}
              onClick={() => {
                setPasswordVisible(false);
                setMode("register");
                setError("");
              }}
            >
              Create account
            </button>
          </div>
          <form onSubmit={submit}>
            {mode === "register" && (
              <Field
                label="Your name"
                name="name"
                autoComplete="nickname"
                placeholder="What should we call you?"
                required
                maxLength={80}
              />
            )}
            <Field
              label="Email address"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              required
              maxLength={254}
            />
            <div className="password-visibility">
              <Field
                label="Password"
                name="password"
                type={passwordVisible ? "text" : "password"}
                autoComplete={
                  mode === "register" ? "new-password" : "current-password"
                }
                placeholder="At least 10 characters"
                minLength={10}
                maxLength={128}
                required
              />
              <button
                type="button"
                className="password-toggle"
                aria-label={passwordVisible ? "Hide password" : "Show password"}
                aria-pressed={passwordVisible}
                onClick={() => setPasswordVisible((value) => !value)}
              >
                {passwordVisible ? (
                  <Eye size={18} aria-hidden="true" />
                ) : (
                  <EyeClosed size={18} aria-hidden="true" />
                )}
              </button>
            </div>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <button className="primary wide" disabled={busy}>
              {busy
                ? "Opening the gates…"
                : mode === "register"
                  ? "Begin your adventure"
                  : "Return to your characters"}
              <ChevronRight size={17} />
            </button>
          </form>
          {mode === "login" && (
            <button
              className="forgot-password"
              type="button"
              onClick={() => setRecovery("")}
            >
              Forgot password?
            </button>
          )}
          <p className="auth-note">
            <Shield size={14} /> Private sheets. Saved progress. More time for
            adventure.
          </p>
          <a
            className="rules-link"
            href="https://www.dndbeyond.com/sources/dnd/br-2024/creating-a-character"
            target="_blank"
            rel="noreferrer"
          >
            New to D&D? Explore the free 2024 rules ↗
          </a>
        </div>
      </section>
    </div>
  );
}
function App() {
  const { classes } = useRules();
  const [page, setPage] = useState("characters");
  const importInput = useRef(null);
  const [importing, setImporting] = useState(false);
  async function importFile(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setImporting(true);
    setError("");
    try {
      if (file.size > MAX_CHARACTER_FILE_BYTES)
        throw new Error("Choose a JSON file smaller than 5 MB.");
      const text = await file.text();
      let sourceEdition;
      try {
        sourceEdition = JSON.parse(text)?.character?.edition;
      } catch {
        /* importCharacter supplies the validation message. */
      }
      let allowedClasses = classes;
      if (sourceEdition === "5e-2014") {
        const rules = await api("/rules?edition=5e-2014");
        allowedClasses = [
          ...classes,
          ...rules.entries
            .filter((entry) => entry.category === "Classes")
            .map((entry) => entry.name),
        ];
      }
      await create(importCharacter(text, allowedClasses));
      setQuery("");
      setFilter("All classes");
    } catch (e) {
      setError(e.message);
    } finally {
      setImporting(false);
    }
  }
  const [user, setUser] = useState(null),
    [loading, setLoading] = useState(true),
    [characters, setCharacters] = useState([]),
    [archivedCharacters, setArchivedCharacters] = useState([]),
    [selected, setSelected] = useState(null),
    [creating, setCreating] = useState(false),
    [error, setError] = useState(""),
    [query, setQuery] = useState(""),
    [filter, setFilter] = useState("All classes");
  useEffect(() => {
    api("/me")
      .then(setUser)
      .catch((e) => {
        if (e.message !== "Please sign in to continue.") setError(e.message);
      })
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => {
    if (user)
      Promise.all([api("/characters"), api("/characters?archived=true")])
        .then(([active, archived]) => {
          setCharacters(active);
          setArchivedCharacters(archived);
        })
        .catch((e) => setError(e.message));
  }, [user]);
  async function create(c) {
    const saved = await api("/characters", {
      method: "POST",
      body: JSON.stringify(c),
    });
    setCharacters((prev) => [saved, ...prev]);
    setCreating(false);
    setSelected(saved);
  }
  async function save(c) {
    const saved = await api(`/characters/${c.id}`, {
      method: "PUT",
      body: JSON.stringify(c),
    });
    setCharacters((prev) => prev.map((v) => (v.id === saved.id ? saved : v)));
    return saved;
  }
  async function remove(id) {
    await api(`/characters/${id}`, { method: "DELETE" });
    setCharacters((prev) => prev.filter((v) => v.id !== id));
    setSelected(null);
  }
  async function archive(c) {
    // Save current edits before moving the sheet, so no in-browser progress is lost.
    const saved = await save(c);
    const archived = await api(`/characters/${saved.id}/archive`, {
      method: "POST",
    });
    setCharacters((prev) => prev.filter((v) => v.id !== saved.id));
    setArchivedCharacters((prev) => [
      archived,
      ...prev.filter((v) => v.id !== saved.id),
    ]);
    setSelected(null);
    setPage("archive");
  }
  async function restore(id) {
    const restored = await api(`/characters/${id}/restore`, { method: "POST" });
    setArchivedCharacters((prev) => prev.filter((v) => v.id !== id));
    setCharacters((prev) => [restored, ...prev.filter((v) => v.id !== id)]);
  }
  async function logout() {
    if (
      selected &&
      !window.confirm("Sign out? Any unsaved sheet changes will be discarded.")
    )
      return;
    try {
      await api("/logout", { method: "POST" });
      setUser(null);
      setPage("characters");
      setSelected(null);
      setCharacters([]);
      setArchivedCharacters([]);
    } catch (e) {
      setError(e.message);
    }
  }
  if (location.hash.startsWith("#reset="))
    return (
      <Recovery
        token={location.hash.slice(7)}
        onBack={() => {
          history.replaceState(null, "", location.pathname + location.search);
          location.reload();
        }}
      />
    );
  if (loading)
    return (
      <div className="loading">
        <Dices size={36} />
        <p>Gathering your party…</p>
      </div>
    );
  if (!user)
    return (
      <>
        <Auth
          onLogin={(u) => {
            setError("");
            setUser(u);
          }}
        />
        {error && (
          <p className="connection-error" role="alert">
            {error} Make sure the API server is running, then refresh.
          </p>
        )}
      </>
    );
  const filtered = characters.filter(
    (c) =>
      `${c.name} ${c.species} ${c.campaign}`
        .toLowerCase()
        .includes(query.toLowerCase()) &&
      (filter === "All classes" || c.class === filter),
  );
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Brand />
        <div className="sidebar-section">YOUR ADVENTURES</div>
        <button
          className={`sidebar-link ${["characters", "archive"].includes(page) ? "active" : ""}`}
          onClick={() => {
            if (
              !selected ||
              window.confirm(
                "Return to your vault? Unsaved sheet changes will be discarded.",
              )
            ) {
              setSelected(null);
              setPage("characters");
            }
          }}
        >
          <Users size={18} /> My characters<span>{characters.length}</span>
        </button>

        <button
          className={`sidebar-link ${page === "report" ? "active" : ""}`}
          onClick={() => {
            if (
              selected &&
              !window.confirm(
                "Report a bug? Unsaved sheet changes will be discarded.",
              )
            )
              return;
            setSelected(null);
            setPage("report");
          }}
        >
          <Bug size={18} /> Report a bug
        </button>

        <button
          className={`sidebar-link ${page === "help" ? "active" : ""}`}
          onClick={() => {
            if (
              selected &&
              !window.confirm(
                "Open the guide? Unsaved sheet changes will be discarded.",
              )
            )
              return;
            setSelected(null);
            setPage("help");
          }}
        >
          <BookOpen size={18} /> How to use
        </button>
        <div className="sidebar-callout">
          <div className="tiny-stars">✦ · ✧</div>
          <h3>Make it a good story.</h3>
          <p>The best characters start with a little imagination.</p>
          <button
            onClick={() => {
              if (
                !selected ||
                window.confirm(
                  "Create another character? Unsaved sheet changes will be discarded.",
                )
              ) {
                setSelected(null);
                setCreating(true);
                setPage("characters");
              }
            }}
          >
            Create a character <Plus size={14} />
          </button>
        </div>
        <a
          className="sidebar-rules"
          href={
            selected && is2014(selected)
              ? "https://dnd5e.wikidot.com/"
              : "https://dnd2024.wikidot.com/"
          }
          target="_blank"
          rel="noreferrer"
        >
          <BookOpen size={17} />
          <span>
            D&D {selected && is2014(selected) ? "2014" : "2024"} wiki
            <small>A little guidance for the road ↗</small>
          </span>
        </a>
        <div className="sidebar-theme">
          <ThemeToggle />
        </div>
        <div className="user-block">
          <ProfileMenu
            user={user}
            onNavigate={(destination) => {
              if (
                selected &&
                !window.confirm(
                  `Open ${destination === "account" ? "account settings" : destination === "logs" ? "admin logs" : "admin bugs"}? Unsaved sheet changes will be discarded.`,
                )
              )
                return;
              setSelected(null);
              setPage(destination);
            }}
          />
          <button
            className="icon-button"
            aria-label="Sign out"
            onClick={logout}
          >
            <LogOut size={17} />
          </button>
        </div>
      </aside>
      <main className="main-area">
        <label className="mobile-navigation">
          Navigate
          <select
            aria-label="Navigate"
            value={page === "archive" ? "characters" : page}
            onChange={(e) => {
              if (
                selected &&
                !window.confirm(
                  "Leave this character? Unsaved sheet changes will be discarded.",
                )
              )
                return;
              setSelected(null);
              setPage(e.target.value);
            }}
          >
            <option value="characters">My characters</option>
            <option value="report">Report a bug</option>
            <option value="account">Account settings</option>
            <option value="help">How to use</option>
            {user.isAdmin && (
              <>
                <option value="logs">Admin logs</option>
                <option value="bugs">Admin bugs</option>
              </>
            )}
          </select>
        </label>
        {error && (
          <div className="error" role="alert">
            {error}
            <button className="text-button" onClick={() => setError("")}>
              Dismiss
            </button>
          </div>
        )}
        {page === "archive" ? (
          <CharacterArchive
            characters={archivedCharacters}
            onRestore={restore}
            onBack={() => setPage("characters")}
          />
        ) : page === "help" ? (
          <HowToUse
            isAdmin={user.isAdmin}
            onBack={() => setPage("characters")}
          />
        ) : page === "account" ? (
          <AccountSettings
            api={api}
            email={user.email}
            onBack={() => setPage("characters")}
          />
        ) : page === "report" || (page === "bugs" && user.isAdmin) ? (
          <BugReports
            key={page}
            api={api}
            admin={page === "bugs"}
            onBack={() => setPage("characters")}
          />
        ) : page === "logs" && user.isAdmin ? (
          <AdminLogs api={api} onBack={() => setPage("characters")} />
        ) : selected ? (
          <CharacterSheet
            key={selected.id}
            character={selected}
            onSave={save}
            onDelete={remove}
            onArchive={archive}
            onBack={() => setSelected(null)}
          />
        ) : (
          <>
            <header className="vault-heading">
              <div>
                <p className="eyebrow">THE ADVENTURE IS YOURS</p>
                <h1>
                  My characters<span className="heading-dot">.</span>
                </h1>
                <p className="muted">
                  Every great story starts with a character. Here are yours.
                </p>
              </div>
              <div className="top-actions">
                <button
                  className="secondary"
                  aria-label="Character archive"
                  onClick={() => setPage("archive")}
                >
                  <Archive size={17} /> Character archive{" "}
                  <span className="count">{archivedCharacters.length}</span>
                </button>
                <input
                  ref={importInput}
                  type="file"
                  accept=".json,application/json"
                  aria-label="Import character JSON file"
                  hidden
                  onChange={importFile}
                />
                <button
                  className="secondary"
                  disabled={importing}
                  onClick={() => importInput.current.click()}
                >
                  <Upload size={17} />{" "}
                  {importing ? "Importing…" : "Import JSON"}
                </button>
                <button className="primary" onClick={() => setCreating(true)}>
                  <Plus size={17} /> Create character
                </button>
              </div>
            </header>
            <section className="welcome-banner">
              <div>
                <span className="pill">YOUR NEXT CHAPTER</span>
                <h2>A whole world of possibility.</h2>
                <p>
                  A brave new face. A familiar old friend.
                  <br />
                  Who will you bring to the table?
                </p>
                <button
                  className="banner-button"
                  onClick={() => setCreating(true)}
                >
                  Build your next character <ChevronRight size={15} />
                </button>
              </div>
              <div className="banner-art" aria-hidden="true">
                <div className="art-ring" />
                <Sword size={100} strokeWidth={0.7} />
                <span>✦</span>
                <Shield size={50} strokeWidth={0.7} />
              </div>
            </section>
            <div className="vault-toolbar">
              <div>
                <h2>Your character vault</h2>
                <span className="count">{characters.length}</span>
              </div>
              <div className="filters">
                <input
                  aria-label="Search characters"
                  placeholder="Search characters…"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                <select
                  aria-label="Filter by class"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                >
                  <option>All classes</option>
                  {classes.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </div>
            </div>
            {characters.length === 0 ? (
              <section className="empty-vault">
                <div className="empty-icon">
                  <ScrollText size={36} strokeWidth={1} />
                </div>
                <h2>Your first chapter is unwritten.</h2>
                <p>
                  Create your first character and give your next adventure a
                  name.
                </p>
                <button className="primary" onClick={() => setCreating(true)}>
                  <Plus size={16} /> Create your first character
                </button>
                <small>Built for D&D 5e · 2014 & 2024 rules</small>
              </section>
            ) : filtered.length === 0 ? (
              <section className="empty-vault">
                <h2>No adventurers found.</h2>
                <p>Try a different name or class.</p>
                <button
                  className="secondary"
                  onClick={() => {
                    setQuery("");
                    setFilter("All classes");
                  }}
                >
                  Clear filters
                </button>
              </section>
            ) : (
              <div className="character-grid">
                {filtered.map((c) => (
                  <button
                    className="character-card"
                    key={c.id}
                    onClick={() => setSelected(c)}
                  >
                    <div className={`card-portrait ${c.class.toLowerCase()}`}>
                      {c.portrait ? (
                        <img src={c.portrait} alt={`${c.name} portrait`} />
                      ) : (
                        <Sword size={58} strokeWidth={0.8} />
                      )}
                      <span className="level-badge">LEVEL {c.level}</span>
                      <span className="card-star">✦</span>
                    </div>
                    <div className="card-body">
                      <span className="class-label">
                        {c.class} · {characterEdition(c)?.shortLabel}
                      </span>
                      <h3>{c.name}</h3>
                      <p>
                        {c.species}
                        {c.background ? ` · ${c.background}` : ""}
                      </p>
                      <div className="card-stats">
                        <span>
                          <Heart size={14} />
                          {c.hp}/{c.maxHp} HP
                        </span>
                        <span>
                          <Shield size={14} />
                          {characterStats(c).ac} AC
                        </span>
                      </div>
                      <div className="card-bottom">
                        <span>{c.campaign || "Ready for adventure"}</span>
                        <ChevronRight size={16} />
                      </div>
                    </div>
                  </button>
                ))}
                <button
                  className="new-character-card"
                  onClick={() => setCreating(true)}
                >
                  <div>
                    <Plus size={23} />
                  </div>
                  <strong>A new story awaits</strong>
                  <span>Create another character</span>
                </button>
              </div>
            )}
            <footer className="vault-footer">
              <Dices size={15} />
              <span>
                Made for the moments between “roll initiative” and “one more
                session.”
              </span>
              <span>CHARACTER KEEPER · 5E</span>
            </footer>
          </>
        )}
      </main>
      {creating && (
        <CharacterCreator
          onClose={() => setCreating(false)}
          onCreate={create}
        />
      )}
    </div>
  );
}
createRoot(document.getElementById("root")).render(
  <ThemeProvider>
    <RulesProvider>
      <App />
    </RulesProvider>
  </ThemeProvider>,
);
