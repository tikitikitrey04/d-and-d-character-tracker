import React, { useState } from "react";
import { useRules } from "./Rules.jsx";
import { newId } from "../shared/id.mjs";
import NumberInput from "./NumberInput.jsx";
export default function Equipment2014({ character, onChange }) {
  const { entries } = useRules();
  const [custom, setCustom] = useState(false);
  const [name, setName] = useState("");
  const [detail, setDetail] = useState("");
  const [key, setKey] = useState("");
  const [search, setSearch] = useState("");
  const [quantity, setQuantity] = useState(1);
  const options = entries.filter(
    (e) =>
      e.category === "Equipment" &&
      e.name.toLowerCase().includes(search.toLowerCase()),
  );
  const selected = custom
    ? name.trim()
      ? { name: name.trim(), detail, url: "" }
      : null
    : options.find((e) => e.key === key);
  return (
    <div>
      <p className="helper">
        2014 equipment from Wikidot. Add individual items here or load full
        descriptions from the wiki browser above. Use Custom equipment for your
        own items.
      </p>
      <label>
        <input
          type="checkbox"
          checked={custom}
          onChange={(e) => setCustom(e.target.checked)}
        />
        Custom equipment
      </label>
      {custom ? (
        <>
          <label>
            Item name
            <input
              value={name}
              maxLength={200}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label>
            Item description
            <textarea
              value={detail}
              maxLength={20000}
              onChange={(e) => setDetail(e.target.value)}
            />
          </label>
        </>
      ) : (
        <>
          <label>
            Search 2014 equipment
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setKey("");
              }}
            />
          </label>
          <label>
            2014 equipment
            <select value={key} onChange={(e) => setKey(e.target.value)}>
              <option value="">Choose an item</option>
              {options.map((e) => (
                <option key={e.key} value={e.key}>
                  {e.name}
                </option>
              ))}
            </select>
          </label>
        </>
      )}
      <label>
        Quantity
        <NumberInput
          value={quantity}
          min={1}
          max={9999}
          onChange={(e) =>
            setQuantity(Math.max(1, Math.min(9999, Number(e.target.value))))
          }
        />
      </label>
      {selected?.detail && <p className="helper">{selected.detail}</p>}
      <button
        type="button"
        className="secondary"
        disabled={!selected || character.inventory.length >= 200}
        onClick={() => {
          onChange({
            inventory: [
              ...character.inventory,
              {
                id: newId(),
                name: selected.name,
                detail: `${selected.detail || ""}${selected.url ? `\nSource: ${selected.url}` : ""}`,
                quantity,
                equipped: false,
              },
            ],
          });
          setKey("");
        }}
      >
        Add equipment
      </button>
    </div>
  );
}
