import CatalogChoice from "./CatalogChoice.jsx";
import { useRules } from "./Rules.jsx";
import React, { useId, useState } from "react";
import {
  backgrounds,
  officialBackground,
  backgroundReference,
} from "../shared/backgrounds.mjs";

export default function BackgroundPicker({
  value,
  edition,
  onChange,
  abilityScoresManaged = false,
  suggestions,
}) {
  const rules = useRules();
  const currentEdition = edition || rules.edition || "5e-2024";
  const id = useId();
  const [custom, setCustom] = useState(false);
  const background = officialBackground(value);
  const isCustom = custom || (!!value && !background);
  const choices = [
    ...(currentEdition === "5e-2024"
      ? backgrounds.map((entry) => entry.name)
      : []),
    ...rules.entries
      .filter((entry) => entry.category === "Backgrounds")
      .map((entry) => entry.name),
  ];
  return (
    <CatalogChoice
      label="Background"
      value={value}
      options={choices}
      onChange={(next, custom) => {
        setCustom(custom);
        onChange(next);
      }}
      custom={isCustom && custom ? true : undefined}
    >
      <div id={`${id}-help`} className="helper">
        {currentEdition !== "5e-2024" && (
          <p>
            Record the background’s skills, languages, tools, features, and
            equipment on the sheet. Use your race or lineage for ability
            increases.
          </p>
        )}
        {currentEdition === "5e-2024" && (
          <>
            {!isCustom && background && (
              <>
                <p>
                  <strong>Ability options:</strong>{" "}
                  {background.abilities.join(", ")}. Choose +2 to one and +1 to
                  another, or +1 to all three; maximum 20.
                </p>
                <p>
                  <strong>Origin feat:</strong> {background.feat}
                </p>
                <p>
                  <strong>Skills:</strong> {background.skills.join(", ")}
                </p>
                <p>
                  <strong>Tool:</strong> {background.tool}
                </p>
                <p>
                  <strong>Starting equipment:</strong> Choose the background’s
                  equipment package or 50 GP.
                </p>
                <a
                  href={backgroundReference(background.name)}
                  target="_blank"
                  rel="noreferrer"
                >
                  {background.name} · 2024 rules & equipment ↗
                </a>
              </>
            )}
            <p>
              {abilityScoresManaged
                ? "Point buy on page 3 applies the background’s ability increases. Record skill proficiencies in Overview, "
                : "Selecting a background records its name. Apply ability increases and skill proficiencies in Overview, "}
              record the origin feat and tool proficiency in Features, and add
              starting gear or gold in Inventory. For Alert, enable the trait
              under Inventory; add Magic Initiate spells as feature grants in
              Spells.
            </p>
          </>
        )}
      </div>
    </CatalogChoice>
  );
}
