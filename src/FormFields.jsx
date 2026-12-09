import React, { useId } from "react";
import NumberInput from "./NumberInput.jsx";

export function Field({ label, children, ...props }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children ? (
        React.cloneElement(children, { id })
      ) : (
        <input id={id} {...props} />
      )}
    </div>
  );
}
export function NumberField({ label, value, onChange, min = 0, max = 9999 }) {
  return (
    <Field label={label}>
      <NumberInput
        value={value}
        min={min}
        max={max}
        onChange={(e) =>
          onChange(Math.max(min, Math.min(max, Number(e.target.value))))
        }
      />
    </Field>
  );
}
