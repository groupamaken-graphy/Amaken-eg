// Writes the list of photo folders that exist under public/images/sessions,
// so the admin panel can offer them when a session is created.
// Run after importing photos for a new session:  node scripts/photo-folders.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, "..");
const DIR = path.join(ROOT, "public", "images", "sessions");
const OUT = path.join(ROOT, "public", "assets", "js", "photo-folders.json");
const IMAGE = /\.(webp|jpe?g|png)$/i;

const folders = {};
for (const entry of fs.readdirSync(DIR, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  const files = fs.readdirSync(path.join(DIR, entry.name))
    .filter(file => IMAGE.test(file))
    .sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
  if (files.length) folders[entry.name] = files;
}
fs.writeFileSync(OUT, JSON.stringify(folders));
console.log("photo folders:", Object.keys(folders).length, "->", path.relative(ROOT, OUT));
