import React from "react";
import { useRules } from "./Rules.jsx";
import { kitPlan2014, kitOptions2014 } from "../shared/starting-2014.mjs";
export default function StartingEquipment2014({
  character,
  selection,
  onChange,
}) {
  const rules = useRules();
  const plan = kitPlan2014(character, selection, rules);
  return (
    <div>
      <h3>2014 starting equipment</h3>
      <p className="helper">
        Choose each class equipment option. Weapons are added unequipped; armor
        and shields are equipped. Focus, tool, and flavor choices retain their
        source descriptions. Review conditional proficiency choices with your
        DM.
      </p>
      {plan.lines.map((line, i) => (
        <label key={i}>
          Class equipment {i + 1}
          <select
            value={selection.legacyOptions?.[i] || 0}
            onChange={(e) =>
              onChange({
                ...selection,
                legacyOptions: {
                  ...selection.legacyOptions,
                  [i]: Number(e.target.value),
                },
              })
            }
          >
            {kitOptions2014(line).map((option, j) => (
              <option key={j} value={j}>
                {option}
              </option>
            ))}
          </select>
        </label>
      ))}
      {plan.choices.map((choice) => (
        <label key={choice.id}>
          {choice.label}
          <select
            value={choice.key || ""}
            onChange={(e) =>
              onChange({
                ...selection,
                legacyWeapons: {
                  ...selection.legacyWeapons,
                  [choice.id]: e.target.value,
                },
              })
            }
          >
            {choice.options.map((w) => (
              <option key={w.key} value={w.key}>
                {w.name}
              </option>
            ))}
          </select>
        </label>
      ))}
      <p>
        {plan.background
          ? `${plan.background.name} equipment and ${plan.gold} GP`
          : "Custom background: add its equipment and gold manually after creation."}
      </p>
      {plan.background && <p className="helper">{plan.background.equipment}</p>}
      {!rules.weapons.length && (
        <p role="status">Loading 2014 equipment from Wikidot…</p>
      )}
    </div>
  );
}
