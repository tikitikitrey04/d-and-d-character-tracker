import React, { useEffect, useId, useRef, useState } from "react";
import {
  Sword,
  Shield,
  Heart,
  Sparkles,
  Backpack,
  BookOpen,
  Dices,
  Plus,
  ChevronDown,
  Check,
  X,
  ArrowLeft,
  Trash2,
  Download,
  Save,
  Flame,
  Compass,
  Minus,
  Archive,
} from "lucide-react";
import {
  abilities,
  skills,
  modifier,
  signed,
  proficiency,
} from "../shared/character.mjs";
import { characterEdition, is2014 } from "../shared/editions.mjs";
import { characterStats } from "../shared/stats.mjs";
import { newId } from "../shared/id.mjs";
import {
  exportCharacter,
  characterFilename,
} from "../shared/character-transfer.mjs";
import { weaponChangeError, attackWithWeapon } from "../shared/weapons.mjs";
import { castSpell } from "../shared/casting.mjs";
import { normalizeCharacterSlots } from "../shared/slots.mjs";
import {
  preparationIncreaseError,
  preparationSummary,
  spellSource,
} from "../shared/preparation.mjs";
import { Field, NumberField } from "./FormFields.jsx";
import CharacterJournal from "./CharacterJournal.jsx";
import PortraitUpload from "./PortraitUpload.jsx";
import RecordEditor from "./RecordEditor.jsx";
import BackgroundPicker from "./BackgroundPicker.jsx";
import NumberInput from "./NumberInput.jsx";
import StatSettings from "./StatSettings.jsx";
import PrintableCharacter from "./PrintableCharacter.jsx";
import SubclassPicker from "./SubclassPicker.jsx";
import useAutosave from "./useAutosave.jsx";
import {
  RulesProvider,
  useRules,
  RuleSuggestions,
  WikiBrowser,
} from "./Rules.jsx";
import SpellSlots from "./SpellSlots.jsx";
import OverviewSpells from "./OverviewSpells.jsx";
import Weapons, { OverviewWeapons } from "./Weapons.jsx";
import SpellPreparation, {
  SpellStatus,
  SpellSource,
  SpellCounters,
} from "./SpellPreparation.jsx";

function downloadCharacter(character, allowedClasses) {
  const blob = new Blob([exportCharacter(character, allowedClasses)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = characterFilename(character);
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const EquipmentPicker = React.lazy(() => import("./EquipmentPicker.jsx"));
const SpellPicker = React.lazy(() => import("./SpellPicker.jsx"));

const uid = newId;
function ExportButton({ onJSON, onPDF }) {
  const [open, setOpen] = useState(false);
  const container = useRef(null);
  const trigger = useRef(null);
  const optionsId = useId();
  useEffect(() => {
    if (!open) return;
    function dismiss(event) {
      if (!container.current?.contains(event.target)) setOpen(false);
    }
    function escape(event) {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  function choose(action) {
    setOpen(false);
    trigger.current?.focus();
    action();
  }
  return (
    <div
      className="export-dropdown"
      ref={container}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={trigger}
        className="secondary small"
        aria-expanded={open}
        aria-controls={optionsId}
        onClick={() => setOpen(!open)}
      >
        <Download size={15} /> Export <ChevronDown size={14} />
      </button>
      {open && (
        <div
          id={optionsId}
          className="export-options"
          role="group"
          aria-label="Export format"
        >
          <button
            onClick={() => choose(onJSON)}
            title="Download the current sheet, including unsaved changes"
          >
            JSON
          </button>
          <button
            onClick={() => choose(onPDF)}
            title="Open the print dialog, then choose Save as PDF"
          >
            PDF
          </button>
        </div>
      )}
    </div>
  );
}

const tabs = [
  ["Overview", Shield],
  ["Spells", Sparkles],
  ["Weapons", Sword],
  ["Inventory", Backpack],
  ["Features", Flame],
  ["Journal", BookOpen],
];
function RecordList({ title, items, onChange, type, addForm, character }) {
  const spellSummary =
    type === "spells" && character ? preparationSummary(character) : null;
  const bonusCantrips = spellSummary
    ? items.filter(
        (s) => s.level === 0 && spellSource(character, s) === "granted",
      ).length
    : 0;
  const [name, setName] = useState(""),
    [detail, setDetail] = useState(""),
    [level, setLevel] = useState(0),
    [quantity, setQuantity] = useState(1),
    [max, setMax] = useState(1);
  function add(e) {
    e.preventDefault();
    onChange([
      ...items,
      {
        id: uid(),
        name: name.trim(),
        detail,
        ...(type === "spells"
          ? { level, prepared: false }
          : type === "inventory"
            ? { quantity, equipped: false }
            : type === "resources"
              ? { max, used: 0 }
              : {}),
      },
    ]);
    setName("");
    setDetail("");
  }
  const update = (id, patch) =>
    onChange(items.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  const renderRecord = (item) => (
    <div className="record-entry" key={item.id}>
      <div className="record">
        <div className="record-main">
          {type === "spells" && character && (
            <SpellStatus
              character={character}
              spell={item}
              onChange={(patch) => update(item.id, patch)}
            />
          )}
          {type === "inventory" && (
            <input
              type="checkbox"
              aria-label={`${type === "spells" ? "Prepare" : "Equip"} ${item.name}`}
              checked={type === "spells" ? item.prepared : item.equipped}
              onChange={(e) =>
                update(item.id, {
                  [type === "spells" ? "prepared" : "equipped"]:
                    e.target.checked,
                })
              }
            />
          )}
          <div>
            <strong>{item.name}</strong>
            {type === "spells" && character && (
              <SpellSource
                character={character}
                spell={item}
                onChange={(patch) => update(item.id, patch)}
              />
            )}
            <p>
              {type === "spells"
                ? item.level === 0
                  ? "Cantrip"
                  : `Level ${item.level}`
                : type === "inventory"
                  ? `Quantity ${item.quantity}`
                  : ""}
              {item.detail &&
                `${["spells", "inventory"].includes(type) ? " · " : ""}${item.detail}`}
            </p>
          </div>
        </div>
        {type === "resources" && (
          <div className="stepper">
            <button
              type="button"
              aria-label={`Restore ${item.name}`}
              onClick={() =>
                update(item.id, { used: Math.max(0, item.used - 1) })
              }
            >
              <Plus size={13} />
            </button>
            <span>
              {item.max - item.used} / {item.max}
            </span>
            <button
              type="button"
              aria-label={`Use ${item.name}`}
              onClick={() =>
                update(item.id, { used: Math.min(item.max, item.used + 1) })
              }
            >
              <Minus size={13} />
            </button>
          </div>
        )}
        {type === "inventory" && (
          <NumberInput
            className="quantity"
            aria-label={`${item.name} quantity`}
            min={0}
            max={9999}
            value={item.quantity}
            onChange={(e) =>
              update(item.id, {
                quantity: Math.max(0, Math.min(9999, Number(e.target.value))),
              })
            }
          />
        )}
        <button
          type="button"
          className="icon-button danger"
          aria-label={`Remove ${item.name}`}
          onClick={() => onChange(items.filter((i) => i.id !== item.id))}
        >
          <Trash2 size={15} />
        </button>
      </div>
      {["inventory", "spells"].includes(type) && (
        <RecordEditor
          item={item}
          type={type}
          items={items}
          character={character}
          onSave={(next) => update(item.id, next)}
        />
      )}
    </div>
  );
  return (
    <section className="panel">
      <div className="panel-title">
        <h3>{title}</h3>
        <span className="count">{items.length}</span>
      </div>
      {spellSummary && <SpellCounters character={character} />}
      {items.length === 0 && (
        <p className="empty-inline">
          Your story has room for more. Add your first entry below.
        </p>
      )}
      <div className="records">
        {type === "spells"
          ? Array.from({ length: 10 }, (_, level) => {
              const spells = items.filter((item) => item.level === level);
              if (!spells.length) return null;
              const label =
                level === 0 ? "Cantrips" : "Level " + level + " spells";
              return (
                <section
                  className="spell-level-group"
                  aria-label={label}
                  key={level}
                >
                  <div className="spell-level-heading">
                    <h4>{label}</h4>
                    <span
                      className="count"
                      aria-label={
                        level === 0 && spellSummary
                          ? `${spellSummary.counts.cantrips} of ${spellSummary.limits.cantrips} class cantrips, ${bonusCantrips} bonus cantrips`
                          : `${spells.length} spells`
                      }
                    >
                      {level === 0 && spellSummary
                        ? `${spellSummary.counts.cantrips} / ${spellSummary.limits.cantrips}${bonusCantrips ? ` +${bonusCantrips} bonus` : ""}`
                        : spells.length}
                    </span>
                  </div>
                  {spells.map(renderRecord)}
                </section>
              );
            })
          : items.map(renderRecord)}
      </div>
      {addForm || (
        <form className="add-record" onSubmit={add}>
          <div className="add-record-fields">
            <Field
              label="Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={
                type === "spells"
                  ? "e.g. Fire Bolt"
                  : type === "inventory"
                    ? "e.g. Longsword"
                    : type === "resources"
                      ? "e.g. Second Wind"
                      : "e.g. Longbow"
              }
              maxLength={200}
              required
              pattern=".*\S.*"
            />
            {type === "spells" && (
              <NumberField
                label="Spell level"
                value={level}
                onChange={setLevel}
                max={9}
              />
            )}
            {type === "inventory" && (
              <NumberField
                label="Quantity"
                value={quantity}
                onChange={setQuantity}
              />
            )}
            {type === "resources" && (
              <NumberField
                label="Maximum"
                value={max}
                onChange={setMax}
                min={1}
                max={999}
              />
            )}
          </div>
          <Field
            label="Details"
            value={detail}
            onChange={(e) => setDetail(e.target.value)}
            placeholder={
              type === "attacks"
                ? "Attack bonus, damage, range, and properties"
                : "Description, effects, or a reminder…"
            }
            maxLength={type === "inventory" ? 20000 : 2000}
          />
          <button className="secondary small" disabled={items.length >= 200}>
            <Plus size={14} /> Add{" "}
            {type === "inventory"
              ? "item"
              : type === "spells"
                ? "spell"
                : type === "resources"
                  ? "resource"
                  : "attack"}
          </button>
        </form>
      )}
    </section>
  );
}
export default function CharacterSheet(props) {
  return (
    <RulesProvider
      edition={props.character.edition || "5e-2024"}
      key={`${props.character.id}:${props.character.edition}`}
    >
      <SheetContent {...props} />
    </RulesProvider>
  );
}
function SheetContent({ character, onSave, onBack, onDelete, onArchive }) {
  const appearanceId = useId();
  const { classes } = useRules();
  const [c, setC] = useState(() => normalizeCharacterSlots(character)),
    [tab, setTab] = useState("Overview"),
    [actionBusy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [saved, setSaved] = useState(() => normalizeCharacterSlots(character)),
    [roll, setRoll] = useState(""),
    [castMessage, setCastMessage] = useState(""),
    [weaponMessage, setWeaponMessage] = useState(""),
    [amount, setAmount] = useState(1);
  const autosave = useAutosave(
    c,
    onSave,
    (result, snapshot) => {
      setC((current) =>
        JSON.stringify(current) === JSON.stringify(snapshot) ? result : current,
      );
      setSaved(result);
    },
    actionBusy,
  );
  const busy = actionBusy || autosave.phase === "saving";
  const dirty = JSON.stringify(c) !== JSON.stringify(saved);
  useEffect(() => {
    const handler = (e) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);
  const set = (k, v) =>
    setC((prev) => normalizeCharacterSlots({ ...prev, [k]: v }));
  const prof = proficiency(c.level);
  const stats = characterStats(c);
  function changeWeapons(patch) {
    const next = { ...c, ...patch };
    const error = weaponChangeError(next, c);
    if (error) {
      setError(error);
      return;
    }
    setError("");
    setC(next);
  }
  function attackWeapon(id, mode, rollMode) {
    try {
      const result = attackWithWeapon(c, id, mode, undefined, rollMode);
      setC(result.character);
      setWeaponMessage(result.message);
    } catch (error) {
      setWeaponMessage(error.message);
    }
  }
  function cast(spellId, level) {
    try {
      const result = castSpell(c, spellId, level);
      setC(result.character);
      setCastMessage(result.message);
    } catch (error) {
      setCastMessage(error.message);
    }
  }
  function restoreArcanum(spellId) {
    setC((previous) => ({
      ...previous,
      spells: previous.spells.map((s) =>
        s.id === spellId ? { ...s, arcanumUsed: false } : s,
      ),
    }));
    setCastMessage(
      "Mystic Arcanum use restored. Only restore after completing a Long Rest.",
    );
  }
  function changeSpells(spells) {
    const error = preparationIncreaseError({ ...c, spells }, c);
    if (error) {
      setError(error);
      return;
    }
    setError("");
    set("spells", spells);
  }
  function save() {
    setError("");
    void autosave.flush();
  }
  function back() {
    if (
      !dirty ||
      window.confirm("Leave this sheet and discard your unsaved changes?")
    )
      onBack();
  }
  function exportSheet() {
    window.print();
  }
  function dice(label, bonus) {
    const values = new Uint32Array(1);
    do {
      crypto.getRandomValues(values);
    } while (values[0] >= 4294967280);
    const n = (values[0] % 20) + 1;
    setRoll(`${label}: ${n} ${signed(bonus)} = ${n + bonus}`);
  }
  return (
    <>
      <PrintableCharacter character={c} stats={stats} proficiencyBonus={prof} />
      <div className="page-top">
        <button className="text-button" onClick={back}>
          <ArrowLeft size={15} /> My characters
        </button>
        <div className="top-actions">
          <span
            role="status"
            aria-live="polite"
            className={dirty ? "save-status unsaved" : "save-status"}
          >
            {autosave.phase === "saving" ? (
              "Saving…"
            ) : autosave.phase === "error" && dirty ? (
              "Not saved"
            ) : dirty ? (
              "Changes waiting to save…"
            ) : (
              <>
                <Check size={13} /> All changes saved
              </>
            )}
          </span>
          <ExportButton
            onPDF={exportSheet}
            onJSON={() => {
              try {
                downloadCharacter(c, classes);
                setError("");
              } catch (e) {
                setError(e.message);
              }
            }}
          />
          <button
            className="primary small"
            onClick={save}
            disabled={busy || !dirty}
          >
            <Save size={15} />
            {busy ? "Saving…" : "Save character"}
          </button>
        </div>
      </div>
      {autosave.error && dirty && (
        <p className="error" role="alert">
          Autosave failed: {autosave.error} Your edits are still here. Use Save
          character to retry.
        </p>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <section className="character-banner">
        <div className={`portrait ${c.class.toLowerCase()}`}>
          {c.portrait ? (
            <img src={c.portrait} alt={`${c.name} portrait`} />
          ) : (
            <>
              <Sword size={44} strokeWidth={1} />
              <span>✦</span>
            </>
          )}
        </div>
        <div>
          <p className="eyebrow">
            {c.campaign || "AN ADVENTURE IN THE MAKING"}
          </p>
          <h1>{c.name}</h1>
          <p>
            {c.species} <span>•</span> {c.class}
            {c.subclass ? ` · ${c.subclass}` : ""} <span>•</span> Level{" "}
            {c.level}
          </p>
        </div>
        <div className="edition-badge">
          <Dices size={16} /> {characterEdition(c)?.shortLabel}
        </div>
      </section>
      <nav className="sheet-tabs" aria-label="Character sections">
        {tabs.map(([name, Icon]) => (
          <button
            key={name}
            className={tab === name ? "active" : ""}
            onClick={() => setTab(name)}
          >
            <Icon size={16} />
            {name}
          </button>
        ))}
      </nav>
      <div className="sheet-content">
        {tab === "Overview" && (
          <>
            <div className="combat-stats">
              <div className="stat-card hp-card">
                <div className="stat-label">
                  <Heart size={16} /> HIT POINTS
                </div>
                <div className="hp-value">
                  {c.hp}
                  <span>/ {c.maxHp}</span>
                </div>
                <div className="hp-bar">
                  <span style={{ width: `${(c.hp / c.maxHp) * 100}%` }} />
                </div>
                <div className="hp-controls">
                  <NumberInput
                    aria-label="Damage or healing amount"
                    min={1}
                    max={9999}
                    value={amount}
                    onChange={(e) =>
                      setAmount(
                        Math.max(1, Math.min(9999, Number(e.target.value))),
                      )
                    }
                  />
                  <button
                    className="damage"
                    onClick={() =>
                      setC((prev) => {
                        const absorbed = Math.min(prev.tempHp, amount);
                        return {
                          ...prev,
                          tempHp: prev.tempHp - absorbed,
                          hp: Math.max(0, prev.hp - (amount - absorbed)),
                        };
                      })
                    }
                  >
                    − Damage
                  </button>
                  <button
                    onClick={() => set("hp", Math.min(c.maxHp, c.hp + amount))}
                  >
                    + Heal
                  </button>
                </div>
                <div className="form-grid hp-fields">
                  <NumberField
                    label="Maximum HP"
                    value={c.maxHp}
                    min={1}
                    onChange={(v) =>
                      setC((prev) => ({
                        ...prev,
                        maxHp: v,
                        hp: Math.min(prev.hp, v),
                      }))
                    }
                  />
                  <NumberField
                    label="Temporary HP"
                    value={c.tempHp}
                    onChange={(v) => set("tempHp", v)}
                  />
                </div>
              </div>
              <div className="stat-card">
                <div className="stat-label">
                  <Shield size={16} /> ARMOR CLASS
                </div>
                <NumberInput
                  className="big-stat"
                  aria-label="Armor class"
                  min={0}
                  max={99}
                  value={stats.ac}
                  readOnly={c.acMode === "auto"}
                  onChange={(e) =>
                    set("ac", Math.max(0, Math.min(99, Number(e.target.value))))
                  }
                />
                <span className="muted">
                  {c.acMode === "auto"
                    ? stats.acSource
                    : "Manual AC · configure in Equipment"}
                </span>
              </div>
              <button
                className="stat-card roll-stat"
                onClick={() => dice("Initiative", stats.initiative)}
              >
                <div className="stat-label">
                  <Dices size={16} /> INITIATIVE
                </div>
                <strong className="big-stat">{signed(stats.initiative)}</strong>
                <span className="muted">Roll initiative ↗</span>
              </button>
              <div className="stat-card">
                <div className="stat-label">
                  <Compass size={16} /> SPEED
                </div>
                <NumberInput
                  className="big-stat"
                  aria-label="Speed in feet"
                  min={0}
                  max={999}
                  value={c.speed}
                  onChange={(e) =>
                    set(
                      "speed",
                      Math.max(0, Math.min(999, Number(e.target.value))),
                    )
                  }
                />
                <span className="muted">Feet</span>
              </div>
            </div>
            <div className="ability-grid">
              {abilities.map((name, i) => (
                <div className="ability" key={name}>
                  <span>{name}</span>
                  <button
                    title={`Roll ${name}`}
                    onClick={() => dice(name, modifier(c.abilities[i]))}
                  >
                    {signed(modifier(c.abilities[i]))}
                  </button>
                  <NumberInput
                    min={1}
                    max={30}
                    aria-label={`${name} score`}
                    value={c.abilities[i]}
                    onChange={(e) =>
                      set(
                        "abilities",
                        c.abilities.map((v, j) =>
                          i === j
                            ? Math.max(1, Math.min(30, Number(e.target.value)))
                            : v,
                        ),
                      )
                    }
                  />
                </div>
              ))}
            </div>
            <div className="sheet-columns">
              <div>
                <section className="panel">
                  <div className="panel-title">
                    <h3>Skills & saving throws</h3>
                    <span className="pill">{signed(prof)} proficiency</span>
                  </div>
                  <p className="helper">
                    Click a skill circle to cycle: none → proficient →
                    expertise. Click its bonus to roll.
                  </p>
                  <div className="saving-throws">
                    {abilities.map((name, i) => (
                      <label key={name}>
                        <input
                          type="checkbox"
                          checked={c.saves.includes(i)}
                          onChange={(e) =>
                            set(
                              "saves",
                              e.target.checked
                                ? [...c.saves, i]
                                : c.saves.filter((n) => n !== i),
                            )
                          }
                        />
                        <span>{name.slice(0, 3).toUpperCase()}</span>
                        <button
                          onClick={() => dice(`${name} save`, stats.saves[i])}
                        >
                          {signed(stats.saves[i])}
                        </button>
                      </label>
                    ))}
                  </div>
                  <div className="skills-list">
                    {skills.map(([name, index]) => (
                      <div key={name}>
                        <button
                          className={`skill-dot rank-${c.skills[name] || 0}`}
                          aria-label={`${name}: ${["not proficient", "proficient", "expertise"][c.skills[name] || 0]}. Change proficiency`}
                          onClick={() =>
                            set("skills", {
                              ...c.skills,
                              [name]: ((c.skills[name] || 0) + 1) % 3,
                            })
                          }
                        >
                          {c.skills[name] === 2 ? "✦" : ""}
                        </button>
                        <span>
                          {name}
                          <small>
                            {abilities[index].slice(0, 3).toUpperCase()}
                          </small>
                        </span>
                        <button
                          className="skill-bonus"
                          onClick={() => dice(name, stats.skillBonuses[name])}
                        >
                          {signed(stats.skillBonuses[name])}
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="passive">
                    <span>Passive Perception</span>
                    <strong>{stats.passivePerception}</strong>
                  </div>
                </section>
                <OverviewSpells
                  character={c}
                  onManage={() => setTab("Spells")}
                  onCast={cast}
                  onRestore={restoreArcanum}
                  castMessage={castMessage}
                />
              </div>
              <div>
                <section className="panel">
                  <div className="panel-title">
                    <h3>At the table</h3>
                    <Sparkles size={17} />
                  </div>
                  <label className="inspiration">
                    <div>
                      <strong>Heroic Inspiration</strong>
                      <small>A little possibility in your pocket.</small>
                    </div>
                    <input
                      type="checkbox"
                      checked={c.inspiration}
                      onChange={(e) => set("inspiration", e.target.checked)}
                    />
                  </label>
                  <div className="death-saves">
                    <span>Death saves</span>
                    {[
                      ["Successes", "deathSuccess"],
                      ["Failures", "deathFailure"],
                    ].map(([label, key]) => (
                      <div key={key}>
                        <small>{label}</small>
                        {[1, 2, 3].map((n) => (
                          <button
                            key={n}
                            aria-label={`${label}: ${n}`}
                            className={c[key] >= n ? "filled" : ""}
                            onClick={() => set(key, c[key] === n ? n - 1 : n)}
                          />
                        ))}
                      </div>
                    ))}
                  </div>
                  <Field label="Conditions">
                    <select
                      value=""
                      onChange={(e) => {
                        if (
                          e.target.value &&
                          !c.conditions.includes(e.target.value)
                        )
                          set("conditions", [...c.conditions, e.target.value]);
                      }}
                    >
                      <option value="">Add a condition…</option>
                      {[
                        "Blinded",
                        "Charmed",
                        "Deafened",
                        "Exhaustion",
                        "Frightened",
                        "Grappled",
                        "Incapacitated",
                        "Invisible",
                        "Paralyzed",
                        "Petrified",
                        "Poisoned",
                        "Prone",
                        "Restrained",
                        "Stunned",
                        "Unconscious",
                      ].map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                  </Field>
                  <div className="conditions">
                    {c.conditions.map((s) => (
                      <button
                        key={s}
                        onClick={() =>
                          set(
                            "conditions",
                            c.conditions.filter((v) => v !== s),
                          )
                        }
                      >
                        {s}
                        <X size={11} />
                      </button>
                    ))}
                  </div>
                  {c.conditions.includes("Exhaustion") && (
                    <p className="helper">
                      Record your exhaustion level in your journal; apply its
                      effects manually.
                    </p>
                  )}
                </section>
                <OverviewWeapons
                  character={c}
                  onManage={() => setTab("Weapons")}
                  onAttack={attackWeapon}
                  message={weaponMessage}
                />
                <RecordList
                  title="Attacks & actions"
                  type="attacks"
                  items={c.attacks}
                  onChange={(v) => set("attacks", v)}
                />
                <RecordList
                  title="Limited resources"
                  type="resources"
                  items={c.resources}
                  onChange={(v) => set("resources", v)}
                />
              </div>
            </div>
          </>
        )}
        {tab === "Spells" && (
          <>
            <SpellPreparation
              character={c}
              onChange={(patch) =>
                setC((previous) => ({ ...previous, ...patch }))
              }
            />
            <SpellSlots
              character={c}
              onChange={(patch) =>
                setC((previous) =>
                  normalizeCharacterSlots({ ...previous, ...patch }),
                )
              }
            />
            <RecordList
              title="Spellbook"
              type="spells"
              character={c}
              items={c.spells}
              onChange={changeSpells}
              addForm={
                <React.Suspense
                  fallback={
                    <p className="helper" role="status">
                      Opening the spell catalog…
                    </p>
                  }
                >
                  <SpellPicker
                    character={c}
                    items={c.spells}
                    onChange={changeSpells}
                  />
                </React.Suspense>
              }
            />
            <p className="helper">
              {is2014(c)
                ? "Known casters can cast every known spell; prepared casters use the checkboxes to choose their prepared spells."
                : "Check a level 1+ class spell to mark it prepared."}{" "}
              Cantrips are always available. Record spellcasting ability, attack
              bonus, save DC, and special slot rules in Features.
            </p>
          </>
        )}
        {tab === "Weapons" && (
          <Weapons character={c} onChange={changeWeapons} />
        )}
        {tab === "Inventory" && (
          <>
            <section className="panel">
              <div className="panel-title">
                <h3>Your pack & purse</h3>
                <Backpack size={18} />
              </div>
              <NumberField
                label="Gold pieces"
                value={c.gold}
                max={100000000}
                onChange={(v) => set("gold", v)}
              />
              <p className="helper">
                Browse the {is2014(c) ? "2014" : "2024"} equipment catalog
                below, or add a custom item. Check an owned item to mark it
                equipped. Equipped armor and shields update automatic AC.
              </p>
              <button className="text-button" onClick={() => setTab("Weapons")}>
                <Sword size={14} /> Manage weapons, ammunition & mastery
              </button>
            </section>
            <StatSettings
              character={c}
              onChange={(patch) => setC((prev) => ({ ...prev, ...patch }))}
            />
            <WikiBrowser
              categories={["Equipment", "Magic items"]}
              maxDetailLength={c.inventory.length >= 200 ? 0 : 20000}
              addLabel="Add to equipment"
              onAdd={(item) =>
                set("inventory", [
                  ...c.inventory,
                  { ...item, quantity: 1, equipped: false },
                ])
              }
            />
            <RecordList
              title="Equipment"
              type="inventory"
              items={c.inventory}
              onChange={(v) => set("inventory", v)}
              addForm={
                <React.Suspense
                  fallback={
                    <p className="helper">Opening equipment catalog…</p>
                  }
                >
                  <EquipmentPicker character={c} onChange={changeWeapons} />
                </React.Suspense>
              }
            />
          </>
        )}
        {tab === "Features" && (
          <>
            <section className="panel">
              <div className="panel-title">
                <h3>The person behind the legend</h3>
                <Flame size={18} />
              </div>
              <div className="form-grid">
                <Field
                  label="Character name"
                  value={c.name}
                  maxLength={80}
                  onChange={(e) => set("name", e.target.value)}
                />
                <Field label="Class">
                  <select
                    value={c.class}
                    onChange={(e) =>
                      setC((previous) => ({
                        ...previous,
                        class: e.target.value,
                        customClass: false,
                      }))
                    }
                  >
                    {c.customClass && !classes.includes(c.class) && (
                      <option value={c.class}>{c.class} (custom)</option>
                    )}
                    {classes.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </Field>
                <SubclassPicker
                  character={c}
                  suggestions="sheet-subclasses"
                  onChange={(value) => set("subclass", value)}
                />
                <NumberField
                  label="Level"
                  value={c.level}
                  min={1}
                  max={20}
                  onChange={(v) => set("level", v)}
                />
                <BackgroundPicker
                  edition={c.edition}
                  value={c.background}
                  suggestions="sheet-backgrounds"
                  onChange={(value) => set("background", value)}
                />
                {[
                  ["species", is2014(c) ? "Race / lineage" : "Species"],
                  ["campaign", "Campaign"],
                  ["languages", "Languages"],
                  [
                    "equipmentProficiencies",
                    "Armor, weapon & tool proficiencies",
                  ],
                ].map(([key, label]) => (
                  <Field
                    key={key}
                    label={label}
                    list={key === "species" ? "sheet-species" : undefined}
                    value={c[key]}
                    maxLength={200}
                    onChange={(e) => set(key, e.target.value)}
                  />
                ))}
                <NumberField
                  label="Experience points"
                  value={c.xp}
                  max={10000000}
                  onChange={(v) => set("xp", v)}
                />
              </div>
              <div className="field appearance-field">
                <div className="appearance-heading">
                  <label htmlFor={appearanceId}>
                    Appearance &amp; personality
                  </label>
                  <PortraitUpload
                    value={c.portrait}
                    onChange={(value) => set("portrait", value)}
                  />
                </div>
                <textarea
                  id={appearanceId}
                  rows={3}
                  maxLength={200}
                  value={c.appearance}
                  onChange={(e) => set("appearance", e.target.value)}
                  placeholder="What makes this character unmistakably yours?"
                />
              </div>
            </section>
            <RuleSuggestions
              id="sheet-subclasses"
              category="Subclasses"
              className={c.class}
            />
            <RuleSuggestions id="sheet-species" category="Species" />
            <RuleSuggestions id="sheet-backgrounds" category="Backgrounds" />
            <WikiBrowser
              categories={[
                "Classes",
                "Subclasses",
                "Class options",
                "Species",
                "Backgrounds",
                "Feats",
                "Rules",
              ]}
              maxDetailLength={Math.max(0, 20000 - c.features.length - 203)}
              addLabel="Add to features"
              onAdd={(item) =>
                set(
                  "features",
                  `${c.features}${c.features ? "\n\n" : ""}${item.name}\n${item.detail}`,
                )
              }
            />
            <section className="panel">
              <h3>Features, feats & proficiencies</h3>
              <p className="helper">
                Keep class features, species traits, Origin feats, fighting
                styles, mastery properties, and other rules here.
              </p>
              <textarea
                className="journal-input"
                rows={14}
                maxLength={20000}
                value={c.features}
                onChange={(e) => set("features", e.target.value)}
                placeholder="Every hero has a few tricks up their sleeve…"
              />
            </section>
          </>
        )}
        {tab === "Journal" && (
          <CharacterJournal
            notes={c.notes}
            onChange={(value) => set("notes", value)}
          />
        )}
      </div>
      <footer className="sheet-footer">
        <span>
          <Shield size={13} /> Your sheet is private to your account.
        </span>
        <button
          className="text-button"
          disabled={busy}
          onClick={async () => {
            if (
              !window.confirm(
                `Save and archive ${c.name}? Its full sheet will be kept in your archive and can be restored later.`,
              )
            )
              return;
            setBusy(true);
            setError("");
            try {
              await onArchive(c);
            } catch (e) {
              setError(e.message);
              setBusy(false);
            }
          }}
        >
          <Archive size={13} /> Archive character
        </button>
        <button
          className="text-button danger"
          disabled={busy}
          onClick={async () => {
            if (
              window.confirm(
                `Permanently delete ${c.name}? This cannot be undone.`,
              )
            ) {
              setBusy(true);
              try {
                await onDelete(c.id);
              } catch (e) {
                setError(e.message);
                setBusy(false);
              }
            }
          }}
        >
          <Trash2 size={13} /> Delete character
        </button>
      </footer>
      {roll && (
        <div className="roll-toast" role="status">
          <Dices size={22} />
          <div>
            <small>THE DICE HAVE SPOKEN</small>
            <strong>{roll}</strong>
          </div>
          <button aria-label="Dismiss dice result" onClick={() => setRoll("")}>
            <X size={16} />
          </button>
        </div>
      )}
    </>
  );
}
