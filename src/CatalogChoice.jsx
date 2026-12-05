import React, { useId, useState } from "react";

export default function CatalogChoice({
  label,
  value,
  options,
  onChange,
  custom,
  required = false,
  maxLength = 200,
  children,
}) {
  const id = useId();
  const [chosenCustom, setChosenCustom] = useState(false);
  const names = [...new Set(options.filter(Boolean))].sort((a, b) =>
    a.localeCompare(b),
  );
  const isCustom =
    custom ?? (chosenCustom || (!!value && !names.includes(value)));
  return (
    <div className="field catalog-choice">
      <label htmlFor={id}>{label}</label>
      <select
        id={id}
        value={isCustom ? "custom" : value}
        required={required}
        onChange={(event) => {
          const next = event.target.value;
          const useCustom = next === "custom";
          setChosenCustom(useCustom);
          onChange(useCustom ? "" : next, useCustom);
        }}
      >
        <option value="">Choose {label.toLowerCase()}</option>
        {names.map((name) => (
          <option key={name} value={name}>
            {name}
          </option>
        ))}
        <option value="custom">Custom / homebrew</option>
      </select>
      {isCustom && (
        <>
          <label htmlFor={`${id}-custom`}>
            Custom {label.toLowerCase()} name
          </label>
          <input
            id={`${id}-custom`}
            value={value}
            required={required}
            maxLength={maxLength}
            placeholder={`Enter a custom or homebrew ${label.toLowerCase()}`}
            onChange={(event) => onChange(event.target.value, true)}
          />
        </>
      )}
      {children}
    </div>
  );
}
