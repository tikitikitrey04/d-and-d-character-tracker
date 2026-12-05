import { useRules } from "./Rules.jsx";
import { is2014 } from "../shared/editions.mjs";
import { subclassLevels2014 } from "../shared/legacy2014.mjs";
import React, { useId, useState } from "react";
import { subclassNames, subclassSummary } from "../shared/subclasses.mjs";

export default function SubclassPicker({ character, onChange, suggestions }) {
  const rules = useRules();
  const id = useId();
  const summary = subclassSummary(character);
  const [custom, setCustom] = useState(false);
  const isCustom = custom || (!!character.subclass && !summary.name);
  if (is2014(character)) {
    const levels = subclassLevels2014[character.class] || [3];
    const choices = rules.entries.filter(
      (e) =>
        e.category === "Subclasses" &&
        e.key.startsWith(character.class.toLowerCase() + ":"),
    );
    return (
      <div className="field">
        <label htmlFor={id}>Subclass</label>
        <input
          id={id}
          list={`${id}-2014`}
          value={character.subclass}
          maxLength={200}
          onChange={(e) => onChange(e.target.value)}
          placeholder={`Choose at level ${levels[0]}`}
        />
        <datalist id={`${id}-2014`}>
          {choices.map((e) => (
            <option
              key={e.key}
              value={e.name.replace(
                new RegExp(`^${character.class}:?\\s*`, "i"),
                "",
              )}
            />
          ))}
        </datalist>
        <p className="helper">
          {character.class} subclasses begin at level {levels[0]}.{" "}
          {character.level < levels[0]
            ? "Your selection is kept for later."
            : `Feature levels reached: ${levels.filter((n) => n <= character.level).join(", ")}.`}{" "}
          Record subclass features and granted spells on your sheet.
        </p>
        <a
          href={`https://dnd5e.wikidot.com/${character.class.toLowerCase()}`}
          target="_blank"
          rel="noreferrer"
        >
          2014 class and subclass reference ↗
        </a>
      </div>
    );
  }
  return (
    <div className="field subclass-picker">
      <label htmlFor={id}>Subclass</label>
      <select
        id={id}
        value={isCustom ? "custom" : summary.name || ""}
        aria-describedby={`${id}-help`}
        onChange={(event) => {
          const value = event.target.value;
          setCustom(value === "custom");
          onChange(value === "custom" ? character.subclass : value);
        }}
      >
        <option value="">
          {summary.unlocked
            ? "Choose a subclass (optional)"
            : "Choose at level 3"}
        </option>
        <optgroup label={`${character.class} · 2024 Player’s Handbook`}>
          {(subclassNames[character.class] || []).map((name) => (
            <option key={name} value={name} disabled={!summary.unlocked}>
              {name}
            </option>
          ))}
        </optgroup>
        <option value="custom">Custom / other source</option>
      </select>
      {isCustom && (
        <>
          <label htmlFor={`${id}-custom`}>Custom subclass name</label>
          <input
            id={`${id}-custom`}
            list={suggestions}
            value={character.subclass}
            maxLength={200}
            placeholder="Enter a subclass from another source or homebrew"
            onChange={(event) => onChange(event.target.value)}
          />
        </>
      )}
      <div id={`${id}-help`} className="helper">
        {summary.warning && <p role="status">{summary.warning}</p>}
        {!summary.unlocked && !summary.warning && (
          <p>All 2024 classes choose a subclass at level 3.</p>
        )}
        {summary.name && (
          <>
            <p>2024 Player’s Handbook · {summary.name}</p>
            {summary.reached.length > 0 && (
              <p>
                Subclass feature levels reached: {summary.reached.join(", ")}.
              </p>
            )}
            <p>
              {summary.next
                ? `Next subclass features: level ${summary.next}.`
                : "All subclass feature levels reached."}
            </p>
          </>
        )}
        <p>
          Record subclass abilities in Features and resources, and add granted
          spells in Spells. Eldritch Knight and Arcane Trickster spellcasting
          updates automatically.
        </p>
        <a
          href="https://www.dndbeyond.com/posts/1810-updates-in-the-players-handbook-2024"
          target="_blank"
          rel="noreferrer"
        >
          2024 subclass reference ↗
        </a>
      </div>
    </div>
  );
}
