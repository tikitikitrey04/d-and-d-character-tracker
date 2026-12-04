import { createWikiStore } from "../server/wiki.mjs";
const wiki = createWikiStore();
await wiki.init({ automatic: false });
const result = await wiki.refresh();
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
