// Creates one "playability" issue per game on the site's repo (skips games that already have one).
// Visitors 👍 the issue to say the game runs well; the website reads those reaction counts.
//   node tools/create-report-issues.mjs         (needs the GitHub CLI logged in: `gh auth login`)
import fs from "node:fs";
import vm from "node:vm";
import { execFileSync } from "node:child_process";

const ctx = { window: {} };
vm.runInContext(fs.readFileSync(new URL("../data/games.js", import.meta.url), "utf8"), vm.createContext(ctx));
vm.runInContext(fs.readFileSync(new URL("../config.js", import.meta.url), "utf8"), vm.createContext(ctx));
const repo = ctx.window.SITE.repo;
const gh = (...a) => execFileSync("gh", a, { encoding: "utf8", maxBuffer: 1 << 26 });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

try { gh("label", "create", "playability", "--repo", repo, "--color", "3ddc97", "--description", "Community playability votes (👍 = runs well)"); } catch {}

const existing = JSON.parse(gh("api", `repos/${repo}/issues?labels=playability&state=all&per_page=100`, "--paginate", "--slurp")).flat();
const have = new Set(existing.map((i) => (i.body || "").match(/<!-- game:([\w-]+) -->/)?.[1]).filter(Boolean));

for (const g of ctx.window.GAMES) {
  if (have.has(g.id)) { console.log("skip  ", g.id); continue; }
  const body = `Does **${g.title}** run well on your Switch 2 (little to no crashes)?\n\n` +
    `👍 **React with a thumbs-up on this post** if it does. One vote per GitHub account; the website shows the total.\n\n` +
    `Hit crashes or bugs? Leave a comment with your firmware version, SD card and what happened so others (and the author) can see.\n\n` +
    `Project: ${g.url}\n\n<!-- game:${g.id} -->`;
  // REST (not `gh issue create`, which needs GraphQL)
  gh("api", "-X", "POST", `repos/${repo}/issues`, "-f", `title=Playability: ${g.title}`, "-f", `body=${body}`, "-f", "labels[]=playability");
  console.log("created", g.id);
  await sleep(2500); // stay well under GitHub's secondary rate limits
}
