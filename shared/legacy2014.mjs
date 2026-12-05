import data from "../src/data/mechanics-2014.json" with { type: "json" };
export const mechanics2014 = data;
export function progression2014(c) {
  const key =
    c.class === "Fighter" && c.subclass?.toLowerCase() === "eldritch knight"
      ? "Eldritch Knight"
      : c.class === "Rogue" && c.subclass?.toLowerCase() === "arcane trickster"
        ? "Arcane Trickster"
        : c.class;
  return (
    data[key]?.rows.find((row) => row.level === c.level) || {
      cantrips: 0,
      known: 0,
      slots: Array(9).fill(0),
    }
  );
}
export const subclassLevels2014 = {
  Artificer: [3, 5, 9, 15],
  Barbarian: [3, 6, 10, 14],
  Bard: [3, 6, 14],
  Cleric: [1, 2, 6, 8, 17],
  Druid: [2, 6, 10, 14],
  Fighter: [3, 7, 10, 15, 18],
  Monk: [3, 6, 11, 17],
  Paladin: [3, 7, 15, 20],
  Ranger: [3, 7, 11, 15],
  Rogue: [3, 9, 13, 17],
  Sorcerer: [1, 6, 14, 18],
  Warlock: [1, 6, 10, 14],
  Wizard: [2, 6, 10, 14],
};
export const knownCaster2014 = (c) =>
  ["Bard", "Ranger", "Sorcerer", "Warlock"].includes(c.class) ||
  ((c.class === "Fighter" || c.class === "Rogue") &&
    progression2014(c).known > 0);

export function pointBuy2014(scores, bonuses = []) {
  const costs = { 8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9 };
  if (
    scores.length !== 6 ||
    scores.some((n) => !Number.isInteger(n) || costs[n] === undefined)
  )
    throw Error("2014 point-buy scores must be 8–15.");
  const spent = scores.reduce((sum, n) => sum + costs[n], 0);
  if (spent > 27) throw Error("2014 point buy cannot exceed 27 points.");
  if (bonuses.some((n) => !Number.isInteger(n) || n < 0 || n > 2))
    throw Error("Enter racial ability increases from 0 to 2.");
  return {
    spent,
    remaining: 27 - spent,
    final: scores.map((n, i) => n + (bonuses[i] || 0)),
  };
}
