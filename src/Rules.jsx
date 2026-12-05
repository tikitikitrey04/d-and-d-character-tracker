import React, {
  createContext,
  useContext,
  useEffect,
  useId,
  useState,
} from "react";
import { classes as defaultClasses } from "../shared/character.mjs";
import { newId } from "../shared/id.mjs";

const RulesContext = createContext({
  spells: [],
  weapons: [],
  entries: [],
  classes: defaultClasses,
});
export const useRules = () => useContext(RulesContext);
export async function wikiPage(url, signal) {
  const response = await fetch(
    `/api/rules/page?url=${encodeURIComponent(url)}`,
    { signal },
  );
  const value = await response.json();
  if (!response.ok) throw new Error(value.error);
  return value;
}
export function RulesProvider({ children, edition = "5e-2024" }) {
  const [data, setData] = useState({ spells: [], weapons: [], entries: [] });
  const [error, setError] = useState("");
  useEffect(() => {
    setData({ spells: [], weapons: [], entries: [] });
    setError("");
    const controller = new AbortController();
    async function refresh() {
      try {
        const response = await fetch(`/api/rules?edition=${edition}`, {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("Wiki catalog unavailable.");
        setData(await response.json());
        setError("");
      } catch (e) {
        if (!controller.signal.aborted) setError(e.message);
      }
    }
    void refresh();
    const timer = setInterval(refresh, 60000);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [edition]);
  const classes = [
    ...new Set([
      ...defaultClasses,
      ...data.entries
        .filter((e) => e.category === "Classes")
        .map((e) => e.name),
    ]),
  ].sort();
  const fallbackClasses =
    edition === "5e-2014" ? [...defaultClasses, "Artificer"] : defaultClasses;
  return (
    <RulesContext.Provider
      value={{
        ...data,
        classes: [...new Set([...fallbackClasses, ...classes])],
        error,
        edition,
      }}
    >
      {children}
    </RulesContext.Provider>
  );
}
export function RuleSuggestions({ category, id, className }) {
  const { entries } = useRules();
  return (
    <datalist id={id}>
      {entries
        .filter(
          (e) =>
            e.category === category &&
            (!className || e.key.startsWith(`${className.toLowerCase()}:`)),
        )
        .map((e) => (
          <option key={e.key} value={e.name} />
        ))}
    </datalist>
  );
}
export function WikiAttribution() {
  const rules = useRules();
  return (
    <p className="spell-attribution" role="status">
      Game catalog:{" "}
      <a
        href={
          rules.source ||
          (rules.edition === "5e-2014"
            ? "https://dnd5e.wikidot.com/"
            : "https://dnd2024.wikidot.com/")
        }
        target="_blank"
        rel="noreferrer"
      >
        D&D {rules.edition === "5e-2014" ? "2014" : "2024"} Wikidot
      </a>
      .
      {rules.updatedAt
        ? ` Updated ${new Date(rules.updatedAt).toLocaleString()}.`
        : " First import is in progress; choices appear when it finishes."}
      {rules.status?.automatic
        ? " Checks for additions daily."
        : " Automatic updates are disabled."}
      {(rules.error || rules.status?.error) &&
        ` Update unavailable: ${rules.error || rules.status.error}. Saved data is kept.`}
    </p>
  );
}
export function WikiBrowser({
  categories,
  onAdd,
  addLabel = "Add reference",
  maxDetailLength = 20000,
}) {
  const rules = useRules(),
    id = useId();
  const [search, setSearch] = useState(""),
    [category, setCategory] = useState("All"),
    [key, setKey] = useState("");
  const [detail, setDetail] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const entries = rules.entries.filter(
    (e) =>
      (!categories || categories.includes(e.category)) &&
      (category === "All" || e.category === category) &&
      e.name.toLowerCase().includes(search.toLowerCase()),
  );
  const selected = rules.entries.find((e) => e.key === key);
  useEffect(() => {
    setDetail("");
    setError("");
    if (!selected) {
      setBusy(false);
      return;
    }
    if (selected.inline) {
      setBusy(false);
      setDetail(`${selected.detail}\n\nSource: ${selected.url}`);
      return;
    }
    const controller = new AbortController();
    setBusy(true);
    wikiPage(selected.url, controller.signal)
      .then((page) =>
        setDetail(
          `${selected.detail ? selected.detail + "\n\n" : ""}${page.detail}\n\nSource: ${selected.url}${page.stale ? "\nSaved copy: the wiki is currently unavailable." : ""}`,
        ),
      )
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setBusy(false);
      });
    return () => controller.abort();
  }, [selected?.key, selected?.url]);
  const reset = () => setKey("");
  return (
    <section className="panel wiki-browser">
      <h3>
        Browse wiki{" "}
        {categories?.length === 1 ? categories[0].toLowerCase() : "rules"}
      </h3>
      <div className="form-grid">
        <div className="field">
          <label htmlFor={`${id}-search`}>Search the wiki catalog</label>
          <input
            id={`${id}-search`}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              reset();
            }}
          />
        </div>
        <div className="field">
          <label htmlFor={`${id}-category`}>Category</label>
          <select
            id={`${id}-category`}
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              reset();
            }}
          >
            <option>All</option>
            {[...new Set(rules.entries.map((e) => e.category))]
              .filter((c) => !categories || categories.includes(c))
              .map((c) => (
                <option key={c}>{c}</option>
              ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor={`${id}-entry`}>Wiki entry</label>
          <select
            id={`${id}-entry`}
            value={key}
            onChange={(e) => setKey(e.target.value)}
          >
            <option value="">Choose from {entries.length} entries</option>
            {entries.map((e) => (
              <option key={`${e.category}:${e.key}`} value={e.key}>
                {e.name} · {e.category}
              </option>
            ))}
          </select>
        </div>
      </div>
      {busy && <p role="status">Loading wiki description…</p>}
      {error && <p role="alert">{error}</p>}
      {selected && (
        <p>
          <a href={selected.url} target="_blank" rel="noreferrer">
            Open {selected.name} on the wiki
          </a>
        </p>
      )}
      {detail && (
        <textarea
          aria-label="Wiki description"
          rows={10}
          value={detail}
          onChange={(e) => setDetail(e.target.value)}
        />
      )}
      {detail.length > maxDetailLength && (
        <p role="status">
          This page exceeds the space available in this field ({maxDetailLength}{" "}
          characters). Edit the description to keep the relevant section before
          adding it.
        </p>
      )}
      {onAdd && (
        <button
          type="button"
          className="secondary"
          disabled={
            !detail || detail.length > maxDetailLength || busy || !!error
          }
          onClick={() => onAdd({ id: newId(), name: selected.name, detail })}
        >
          {addLabel}
        </button>
      )}
      <WikiAttribution />
    </section>
  );
}
