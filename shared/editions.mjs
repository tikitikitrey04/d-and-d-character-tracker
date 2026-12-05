// Stable IDs are stored with characters. Enable editions only when their rules
// and catalogs are supported throughout the app.
export const DEFAULT_EDITION = "5e-2024";
export const editions = [
  {
    id: "5e-2024",
    label: "D&D 5e (2024)",
    shortLabel: "5E · 2024",
    supported: true,
  },
  {
    id: "5e-2014",
    label: "D&D 5e (2014)",
    shortLabel: "5E · 2014",
    supported: true,
  },
];
export function characterEdition(character) {
  return editions.find(
    (edition) => edition.id === (character.edition ?? DEFAULT_EDITION),
  );
}
export function validCharacterEdition(character) {
  return characterEdition(character)?.supported === true;
}

export const is2014 = character => character.edition === "5e-2014";
