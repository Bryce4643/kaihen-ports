// Review helper: checks every entry in data/games.js against GitHub and Steam.
//   node tools/verify.mjs            -> report only
//   node tools/verify.mjs --write    -> also refresh stars/updated in data/games.js
// Uses GITHUB_TOKEN if set (recommended, avoids the 60 req/h anonymous limit).
import fs from "node:fs";
import vm from "node:vm";

const file = new URL("../data/games.js", import.meta.url);
let src = fs.readFileSync(file, "utf8");
const ctx = { window: {} };
vm.runInContext(src, vm.createContext(ctx));
const games = ctx.window.GAMES;
const headers = { "User-Agent": "kaihen-ports-verify", Accept: "application/vnd.github+json" };
if (process.env.GITHUB_TOKEN) headers.Authorization = "Bearer " + process.env.GITHUB_TOKEN;

let problems = 0;
for (const g of games) {
  const m = g.url.match(/github\.com\/([^/]+)\/([^/#?]+)/);
  const out = [];
  if (!m) out.push("not a GitHub URL");
  else {
    const r = await fetch(`https://api.github.com/repos/${m[1]}/${m[2]}`, { headers });
    if (r.status === 404) out.push("REPO NOT FOUND (fake or deleted?)");
    else if (!r.ok) out.push("GitHub HTTP " + r.status);
    else {
      const d = await r.json();
      if (d.archived) out.push("archived");
      if (!d.description && !d.stargazers_count) out.push("no description, 0 stars");
      const days = (Date.now() - new Date(d.pushed_at)) / 864e5;
      if (days > 120) out.push(`stale (${Math.round(days)} days since push)`);
      if (process.argv.includes("--write")) {
        const at = src.indexOf(`id:"${g.id}"`);
        src = src.slice(0, at) + src.slice(at).replace(/stars:\d+, updated:"[^"]*"/, `stars:${d.stargazers_count}, updated:"${d.pushed_at.slice(0, 10)}"`);
      }
    }
  }
  if (g.steamAppId) {
    const r = await fetch(`https://store.steampowered.com/api/appdetails?appids=${g.steamAppId}&filters=basic`);
    const j = r.ok ? Object.values(await r.json())[0] : null;
    if (!j?.success) out.push(`Steam app ${g.steamAppId} not found`);
    else console.log(`   steam ${g.steamAppId} = "${j.data.name}" (listed as "${g.title}")`);
  }
  if (g.note) out.push("NOTE: " + g.note);
  if (out.length) problems++;
  console.log(`${out.length ? "!!" : "ok"} ${g.title}  ${g.url}${out.length ? "\n     - " + out.join("\n     - ") : ""}`);
}
if (process.argv.includes("--write")) fs.writeFileSync(file, src);
console.log(`\n${games.length} entries, ${problems} need attention.`);
