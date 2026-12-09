import React, { useEffect, useRef, useState } from "react";
import { BookOpen, X } from "lucide-react";
import { abilities, blankCharacter } from "../shared/character.mjs";
import { editions, is2014 } from "../shared/editions.mjs";
import { applyStarting2014 } from "../shared/starting-2014.mjs";
import { pointBuy2014 } from "../shared/legacy2014.mjs";
import { pointBuyResult } from "../shared/point-buy.mjs";
import CatalogChoice from "./CatalogChoice.jsx";
import BackgroundPicker from "./BackgroundPicker.jsx";
import SubclassPicker from "./SubclassPicker.jsx";
import PointBuy from "./PointBuy.jsx";
import { Field, NumberField } from "./FormFields.jsx";
import { RulesProvider, useRules, RuleSuggestions } from "./Rules.jsx";

const StartingEquipmentPicker = React.lazy(
  () => import("./StartingEquipmentPicker.jsx"),
);

export default function CharacterCreator(props) {
  const [edition, setEdition] = useState("5e-2024");
  return (
    <RulesProvider edition={edition} key={edition}>
      <RuleSuggestions id="creator-species" category="Species" />
      <RuleSuggestions id="creator-backgrounds" category="Backgrounds" />
      <CreatorForm {...props} edition={edition} onEdition={setEdition} />
    </RulesProvider>
  );
}
function CreatorForm({ onClose, onCreate, edition, onEdition }) {
  const rules = useRules();
  const { classes, entries } = rules;
  const modalRef = useRef(null);
  useEffect(() => {
    const previous = document.activeElement;
    function handleKey(e) {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
      if (e.key === "Tab") {
        const focusable = [
          ...modalRef.current.querySelectorAll(
            "button:not(:disabled),input,select,textarea",
          ),
        ];
        const first = focusable[0],
          last = focusable.at(-1);
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("keydown", handleKey);
      previous?.focus();
    };
  }, [onClose]);
  const [draft, setDraft] = useState(() => ({ ...blankCharacter(), edition })),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [characterType, setCharacterType] = useState(null),
    [abilityMethod, setAbilityMethod] = useState("manual"),
    [baseScores, setBaseScores] = useState(Array(6).fill(8)),
    [boostMode, setBoostMode] = useState("split"),
    [boostChoices, setBoostChoices] = useState([]),
    [includeStartingKit, setIncludeStartingKit] = useState(false),
    [kitSelection, setKitSelection] = useState({}),
    [page, setPage] = useState(1);
  const pageHeading = useRef(null);
  useEffect(() => {
    pageHeading.current?.focus();
    if (modalRef.current) modalRef.current.scrollTop = 0;
  }, [page]);
  const set = (k, v, patch = {}) => {
    setDraft((c) => ({ ...c, [k]: v, ...patch }));
    if (k === "background" && !is2014(draft)) setBoostChoices([]);
    if (k === "species" && is2014(draft)) setBoostChoices([]);
    if (k === "class" || k === "background") {
      const prefix = k === "class" ? "class-" : "background-";
      setKitSelection((previous) => ({
        ...previous,
        [k === "class" ? "classOption" : "backgroundOption"]: undefined,
        choices: Object.fromEntries(
          Object.entries(previous.choices || {}).filter(
            ([key]) => !key.startsWith(prefix),
          ),
        ),
        ...(k === "class" ? { legacyOptions: undefined } : {}),
        legacyWeapons: Object.fromEntries(
          Object.entries(previous.legacyWeapons || {}).filter(([key]) =>
            k === "class"
              ? key.startsWith("background-")
              : !key.startsWith("background-"),
          ),
        ),
      }));
    }
  };
  async function submit(e) {
    e.preventDefault();
    if (page < 3) {
      if (
        page === 1 &&
        (!draft.name.trim() ||
          !draft.class.trim() ||
          !draft.species.trim() ||
          (abilityMethod === "point-buy" &&
            !is2014(draft) &&
            !draft.background.trim()))
      ) {
        setError(
          "Enter a character name, species, and background before continuing. Existing characters using manual scores may leave background blank.",
        );
        return;
      }
      setError("");
      setPage(page + 1);
      return;
    }
    setBusy(true);
    try {
      if (!characterType)
        throw new Error("Choose whether this is a new or existing character.");
      const creationDraft = { ...draft };
      if (abilityMethod === "point-buy") {
        if (
          !draft.species.trim() ||
          (!is2014(draft) && !draft.background.trim())
        )
          throw new Error(
            "Choose a species and background before using point buy.",
          );
        creationDraft.abilities = is2014(draft)
          ? pointBuy2014(baseScores, boostChoices).final
          : pointBuyResult(
              baseScores,
              draft.background,
              boostMode,
              boostChoices,
            ).final;
      }
      const character = includeStartingKit
        ? is2014(creationDraft)
          ? applyStarting2014(creationDraft, kitSelection, rules)
          : (
              await import("../shared/starting-equipment.mjs")
            ).applyStartingEquipment(creationDraft, kitSelection)
        : creationDraft;
      await onCreate(character);
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }
  return (
    <div className="modal-backdrop">
      <section
        ref={modalRef}
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-title"
      >
        <header>
          <div>
            <p className="eyebrow">A NEW CHAPTER</p>
            <h2 id="create-title">Meet your next hero.</h2>
          </div>
          <button
            className="icon-button"
            aria-label="Close character builder"
            onClick={onClose}
          >
            <X />
          </button>
        </header>
        <p className="muted">
          Start with the essentials. You can fill in every detail on your sheet.
        </p>
        <ol className="creator-steps" aria-label="Character creation progress">
          {["Character details", "Starting equipment", "Ability scores"].map(
            (label, index) => (
              <li
                key={label}
                aria-current={page === index + 1 ? "step" : undefined}
              >
                {index + 1}. {label}
              </li>
            ),
          )}
        </ol>
        <h3 ref={pageHeading} tabIndex={-1}>
          Page {page} of 3:{" "}
          {
            [
              "Character details",
              "Starting equipment",
              "Point buy & ability scores",
            ][page - 1]
          }
        </h3>
        {page === 1 && (
          <Field label="D&D edition">
            <select
              value={draft.edition}
              onChange={(event) => onEdition(event.target.value)}
            >
              {editions.map((edition) => (
                <option
                  key={edition.id}
                  value={edition.id}
                  disabled={!edition.supported}
                >
                  {edition.label}
                  {edition.supported ? "" : " — Coming later"}
                </option>
              ))}
            </select>
          </Field>
        )}
        {page === 1 && (
          <fieldset className="character-type-choice">
            <legend>Is this a new character?</legend>
            {[
              ["new", "New character"],
              ["existing", "Existing character"],
            ].map(([type, label]) => (
              <label key={type}>
                <input
                  type="radio"
                  name="character-type"
                  value={type}
                  checked={characterType === type}
                  onChange={() => {
                    setCharacterType(type);
                    setIncludeStartingKit(type === "new");
                    setAbilityMethod(type === "new" ? "point-buy" : "manual");
                    setError("");
                  }}
                />{" "}
                {label}
              </label>
            ))}
            <p className="helper">
              New characters start with point buy and starting equipment
              enabled. Existing characters use manual scores and optional
              equipment.
            </p>
          </fieldset>
        )}
        {characterType && (
          <form onSubmit={submit}>
            {page === 1 && (
              <>
                <Field
                  label="Character name"
                  value={draft.name}
                  onChange={(e) => set("name", e.target.value)}
                  placeholder="A name worth remembering"
                  required
                  maxLength={80}
                  autoFocus
                />
                <div className="form-grid">
                  <CatalogChoice
                    label="Class"
                    value={draft.class}
                    options={classes}
                    custom={!!draft.customClass}
                    required
                    maxLength={80}
                    onChange={(value, custom) => {
                      set("class", value, { customClass: custom });
                      if (custom) setIncludeStartingKit(false);
                    }}
                  >
                    {draft.customClass && (
                      <small className="helper">
                        Set spell slots, preparation limits, proficiency, and
                        starting equipment manually for your homebrew class.
                      </small>
                    )}
                  </CatalogChoice>
                  <NumberField
                    label="Level"
                    value={draft.level}
                    onChange={(v) => set("level", v)}
                    min={1}
                    max={20}
                  />
                  <CatalogChoice
                    label={is2014(draft) ? "Race / lineage" : "Species"}
                    value={draft.species}
                    options={entries
                      .filter((entry) => entry.category === "Species")
                      .map((entry) => entry.name)
                      .concat(
                        is2014(draft)
                          ? ["Human"]
                          : [
                              "Aasimar",
                              "Dragonborn",
                              "Dwarf",
                              "Elf",
                              "Gnome",
                              "Goliath",
                              "Halfling",
                              "Human",
                              "Orc",
                              "Tiefling",
                            ],
                      )}
                    required
                    onChange={(value) => set("species", value)}
                  />
                  <BackgroundPicker
                    edition={draft.edition}
                    value={draft.background}
                    suggestions="creator-backgrounds"
                    abilityScoresManaged={abilityMethod === "point-buy"}
                    onChange={(value) => set("background", value)}
                  />
                </div>
                <SubclassPicker
                  character={draft}
                  suggestions="creator-subclasses"
                  onChange={(value) => set("subclass", value)}
                />
                <RuleSuggestions
                  id="creator-subclasses"
                  category="Subclasses"
                  className={draft.class}
                />
                <Field
                  label="Campaign (optional)"
                  value={draft.campaign}
                  onChange={(e) => set("campaign", e.target.value)}
                  placeholder="Where will your story unfold?"
                  maxLength={200}
                />
              </>
            )}
            {page === 2 && (
              <>
                <fieldset className="starting-equipment-section">
                  <legend>Starting equipment</legend>
                  <label className="slot-override">
                    <input
                      type="checkbox"
                      checked={includeStartingKit}
                      disabled={draft.customClass}
                      onChange={(e) => setIncludeStartingKit(e.target.checked)}
                    />
                    Include starting equipment and gold
                  </label>
                  {includeStartingKit && (
                    <React.Suspense
                      fallback={
                        <p className="helper">Loading starting kits…</p>
                      }
                    >
                      <StartingEquipmentPicker
                        character={draft}
                        selection={kitSelection}
                        onChange={setKitSelection}
                      />
                    </React.Suspense>
                  )}
                </fieldset>
              </>
            )}
            {page === 3 && (
              <>
                <fieldset className="creation-abilities">
                  <legend>Ability scores</legend>
                  <Field label="Ability score method">
                    <select
                      value={abilityMethod}
                      onChange={(e) => setAbilityMethod(e.target.value)}
                    >
                      <option value="point-buy">
                        Point buy ({is2014(draft) ? "2014" : "2024"} · 27
                        points)
                      </option>
                      <option value="manual">Manual final scores</option>
                    </select>
                  </Field>
                  {abilityMethod === "point-buy" ? (
                    draft.class &&
                    draft.species.trim() &&
                    (is2014(draft) || draft.background.trim()) ? (
                      <PointBuy
                        character={draft}
                        scores={baseScores}
                        onScores={setBaseScores}
                        boostMode={boostMode}
                        onBoostMode={setBoostMode}
                        boostChoices={boostChoices}
                        onBoostChoices={setBoostChoices}
                      />
                    ) : (
                      <p className="helper" role="status">
                        Select your class, species, and background on page 1 to
                        open point buy.
                      </p>
                    )
                  ) : (
                    <>
                      <p className="helper">
                        Enter final scores, including{" "}
                        {is2014(draft) ? "racial" : "background"} increases and
                        any other bonuses.
                      </p>
                      <div className="form-grid">
                        {abilities.map((name, i) => (
                          <NumberField
                            key={name}
                            label={`${name} final score`}
                            value={draft.abilities[i]}
                            min={1}
                            max={30}
                            onChange={(value) =>
                              set(
                                "abilities",
                                draft.abilities.map((n, j) =>
                                  i === j ? value : n,
                                ),
                              )
                            }
                          />
                        ))}
                      </div>
                    </>
                  )}
                </fieldset>
                <div className="builder-note">
                  <BookOpen size={18} />
                  <p>
                    Point buy includes the selected{" "}
                    {is2014(draft) ? "race’s" : "background’s"} ability
                    increases. Manual scores should already include bonuses.
                    Enter class features and HP on the sheet, and review your
                    starting equipment on page 2.
                  </p>
                </div>
              </>
            )}
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <div className="creator-navigation">
              {page > 1 && (
                <button
                  type="button"
                  className="secondary"
                  disabled={busy}
                  onClick={() => {
                    setError("");
                    setPage(page - 1);
                  }}
                >
                  Back
                </button>
              )}
              <button type="submit" className="primary" disabled={busy}>
                {page < 3 ? "Next" : busy ? "Creating…" : "Create character"}
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
