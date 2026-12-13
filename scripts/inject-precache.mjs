// Runs after `vite build`: lists every built file in the service worker so the
// app can precache it, and names the cache after a hash of the build.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)],
  );
}

const client = "dist/client";
const swPath = join(client, "sw.js");
const files = walk(client)
  .filter((file) => !["sw.js", "registerSW.js"].includes(relative(client, file)))
  .sort();

// Server output is hashed too, because it renders the precached pages.
const hash = createHash("sha256").update(readFileSync(swPath));
for (const file of [...files, ...walk("dist/server").sort()]) {
  hash.update(file).update(readFileSync(file));
}

const urls = files.map((file) => "/" + relative(client, file).split(sep).join("/"));

function replace(source, marker, value) {
  if (!source.includes(marker)) throw new Error(`inject-precache: "${marker}" not found in sw.js`);
  return source.replace(marker, () => value);
}

let sw = readFileSync(swPath, "utf8");
const id = hash.digest("hex").slice(0, 12);
sw = replace(sw, 'const BUILD_ID = "dev";', `const BUILD_ID = "${id}";`);
sw = replace(sw, "const BUILD_ASSETS = [];", `const BUILD_ASSETS = ${JSON.stringify(urls)};`);
writeFileSync(swPath, sw);
console.log(`inject-precache: ${urls.length} files, build ${id}`);
