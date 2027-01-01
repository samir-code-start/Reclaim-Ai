// Build a fresh, history-free source tree. Never traverse private input folders.
import { copyFileSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { dirname } from "node:path";

const files = [".env.example",".gitignore",".gitattributes","README.md","LICENSE","package.json",
  "package-lock.json","tsconfig.json","next.config.ts","postcss.config.mjs","vitest.config.ts","eslint.config.mjs"];
const rules = {
  src: /\.(tsx?|css|svg)$/,
  tests: /\.(ts|mjs|py)$/,
  scripts: /\.mjs$/,
  supabase: /\.(sql|md)$/,
  submission: /\.(md|webm|png)$/,
  "public/sample-invoices": /^demo-\d+-rcl-\d+\.png$/,
};
function collect(dir,pattern) {
  if (!lstatSync(dir).isDirectory()) throw Error("Unexpected export directory");
  for (const entry of readdirSync(dir,{withFileTypes:true})) {
    const path=dir+"/"+entry.name;
    if (entry.isSymbolicLink()) throw Error("Export refuses links");
    if (entry.isDirectory()) collect(path,pattern);
    else if (entry.isFile() && pattern.test(entry.name)) files.push(path);
  }
}
for (const [dir,pattern] of Object.entries(rules)) collect(dir,pattern);
for (const file of files) {
  if (!lstatSync(file).isFile()) throw Error("Unexpected export file");
  if (/\.(png|webm)$/.test(file)) continue;
  if (/-----BEGIN (?:RSA )?PRIVATE KEY-----|sb_secret_[\w-]{18,}|AIza[\w-]{35}|BEGIN[:]VCARD/i.test(readFileSync(file,"utf8")))
    throw Error("Review sensitive content in "+file);
}
mkdirSync(".cache",{recursive:true});
const out=mkdtempSync(".cache/reclaim-source-");
for (const file of files) {
  mkdirSync(dirname(out+"/"+file),{recursive:true});
  copyFileSync(file,out+"/"+file);
}
console.log(out);
