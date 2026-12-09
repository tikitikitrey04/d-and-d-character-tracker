import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { dirname, resolve, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
function runtimeCopies(dockerfile) {
  const runtime = dockerfile.split(/^FROM /m).at(-1);
  return [...runtime.matchAll(/^COPY\s+(.+)$/gm)]
    .filter(([, line]) => !line.includes("--from="))
    .map(([, line]) =>
      line.split(/\s+/).filter((part) => !part.startsWith("--")),
    )
    .map((parts) => ({
      source: parts[0].replace(/^\.\//, ""),
      destination: parts.at(-1).replace(/^\.\//, ""),
    }));
}
function runtimeImports() {
  const visited = new Set();
  const pending = readdirSync(resolve(root, "server"))
    .filter((name) => name.endsWith(".mjs"))
    .map((name) => resolve(root, "server", name));
  while (pending.length) {
    const path = pending.pop();
    if (visited.has(path)) continue;
    assert.ok(
      existsSync(path),
      `Missing runtime import: ${relative(root, path)}`,
    );
    visited.add(path);
    if (!path.endsWith(".mjs")) continue;
    // The server uses literal ESM imports; follow both static and dynamic ones.
    const text = readFileSync(path, "utf8");
    for (const [, specifier] of text.matchAll(
      /\b(?:from\s*|import\s*(?:\(\s*)?)["'](\.{1,2}\/[^"']+)["']/g,
    ))
      pending.push(resolve(dirname(path), specifier));
  }
  // Compare host-discovered files with the Dockerfile's POSIX paths.
  return [...visited].map((path) => relative(root, path).split(sep).join("/"));
}
function omitted(imports, dockerfile) {
  const copies = runtimeCopies(dockerfile);
  return imports.filter(
    (path) =>
      !copies.some(
        ({ source, destination }) =>
          source === destination &&
          (path === source || path.startsWith(`${source}/`)),
      ),
  );
}

test("Docker runtime copies every local file imported by server entry points", () => {
  const dockerfile = readFileSync(resolve(root, "Dockerfile"), "utf8");
  const imports = runtimeImports();
  assert.ok(imports.includes("src/data/mechanics-2014.json"));
  assert.deepEqual(omitted(imports, dockerfile), []);
  // Demonstrate that removing the packaging fix reproduces the regression.
  const missingData = dockerfile.replace(
    /^COPY .*src\/data\/mechanics-2014\.json.*\r?\n/gm,
    "",
  );
  assert.deepEqual(omitted(imports, missingData), [
    "src/data/mechanics-2014.json",
  ]);
});
