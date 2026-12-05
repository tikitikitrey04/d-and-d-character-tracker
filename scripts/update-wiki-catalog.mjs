import { createEditionWikiStores } from "../server/wiki.mjs";
const wiki = createEditionWikiStores();
await wiki.init({ automatic: false });
const edition = process.argv[2] || "5e-2024";
if (!["5e-2024", "5e-2014"].includes(edition)) throw Error("Choose 5e-2024 or 5e-2014.");
const result = await wiki.refresh(edition);
wiki.stop();
if (result.status.error) {
  console.error(
    `Wiki sync failed; previous snapshot retained: ${result.status.error}`,
  );
  process.exitCode = 1;
} else
  console.log(
    `Wiki catalog updated: ${result.spells.length} spells, ${result.weapons.length} weapons, ${result.entries.length} references.`,
  );
