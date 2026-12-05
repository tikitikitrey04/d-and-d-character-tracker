// Refresh the bundled mechanical tables from Wikidot; full rules text stays on demand.
import { writeFile } from "node:fs/promises";
import {
  parseClass2014,
  classNames2014,
  parseBackground2014,
} from "../server/wiki-2014.mjs";
const mechanics = {};
for (const name of [
  ...classNames2014,
  "fighter:eldritch-knight",
  "rogue:arcane-trickster",
]) {
  const response = await fetch(
    `https://dnd5e.wikidot.com/${name.toLowerCase()}`,
  );
  if (!response.ok) throw Error(`Unable to load ${name}`);
  const key = name.includes(":")
    ? name.endsWith("eldritch-knight")
      ? "Eldritch Knight"
      : "Arcane Trickster"
    : name;
  mechanics[key] = parseClass2014(await response.text(), name);
}
await writeFile(
  new URL("../src/data/mechanics-2014.json", import.meta.url),
  JSON.stringify(mechanics, null, 2) + "\n",
);

const backgrounds = {};
for (const name of [
  "acolyte",
  "charlatan",
  "criminal",
  "entertainer",
  "folk-hero",
  "guild-artisan",
  "hermit",
  "noble",
  "outlander",
  "sage",
  "sailor",
  "soldier",
  "urchin",
]) {
  const response = await fetch(`https://dnd5e.wikidot.com/background:${name}`);
  if (!response.ok) throw Error(`Unable to load ${name}`);
  backgrounds[name] = parseBackground2014(await response.text(), name);
}
await writeFile(
  new URL("../src/data/backgrounds-2014.json", import.meta.url),
  JSON.stringify(backgrounds, null, 2) + "\n",
);
