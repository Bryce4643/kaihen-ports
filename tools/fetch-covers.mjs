// Downloads a vertical cover for every game from SteamGridDB into assets/covers/ and
// points each entry's `cover` at the local file.
//   SGDB_KEY=<your key> node tools/fetch-covers.mjs [--force] [id1 id2 ...]
// The key is read from the environment only; it is never written to disk.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const KEY = process.env.SGDB_KEY;
if (!KEY) { console.error("Set SGDB_KEY first."); process.exit(1); }
const root = new URL("../", import.meta.url);
const dataFile = new URL("data/games.js", root);
const outDir = new URL("assets/covers/", root);
fs.mkdirSync(outDir, { recursive: true });

let src = fs.readFileSync(dataFile, "utf8");
const ctx = { window: {} };
vm.runInContext(src, vm.createContext(ctx));
const games = ctx.window.GAMES;

// Search terms where the display title isn't what SteamGridDB calls the game.
const TERMS = {
  "gta-vc-revc": "Grand Theft Auto: Vice City", "gta-vc": "Grand Theft Auto: Vice City",
  "doom-uzdoom": "DOOM + DOOM II", "doom-ounzedoom": "DOOM + DOOM II", "doom-izdoom": "DOOM + DOOM II",
  "minecraft-java": "Minecraft: Java Edition", "minecraft-fabric": "Minecraft: Java Edition",
  "stardew": "Stardew Valley", "geometry-dash": "Geometry Dash", "morrowind-openmw": "The Elder Scrolls III: Morrowind",
  "pokemon-gen1": "Pokemon Red", "infinite-fusion": "Pokemon Infinite Fusion", "osu": "osu!",
  "nfs-mw": "Need for Speed: Most Wanted", "cod-aw": "Call of Duty: Advanced Warfare",
  "wind-waker-hd": "The Legend of Zelda: The Wind Waker HD", "smash-melee": "Super Smash Bros. Melee",
  "junkbot": "Junkbot", "mmu": "Mega Man Unlimited", "gta-v": "Grand Theft Auto V",
  "infinite-fusion-2": "Pokemon Infinite Fusion 2", "orange-box": "The Orange Box", "pokemon-emerald": "Pokemon Emerald", "mb-world-racing": "Mercedes-Benz World Racing", "test-drive-unlimited": "Test Drive Unlimited", "ff7": "Final Fantasy VII", "ratchet-and-clank-1": "Ratchet & Clank", "ratchet-and-clank-2": "Ratchet & Clank: Going Commando", "mario-strikers-charged": "Mario Strikers Charged Football", "rpg-maker-sw2": "RPG Maker MV", "lethal-company": "Lethal Company", "mw2": "Call of Duty: Modern Warfare 2", "pso-ep1-2-plus": "Phantasy Star Online Episode I & II Plus", "ffxiii": "Final Fantasy XIII", "mgr-revengeance": "Metal Gear Rising: Revengeance", "pokemon-luminescent-platinum": "Pokemon Luminescent Platinum", "btd5": "Bloons TD 5", "ac-city-folk": "Animal Crossing: City Folk", "pokemon-fulldex": "Pokemon Fulldex", "acgc": "Animal Crossing", "fear-2": "F.E.A.R. 2: Project Origin", "space-rangers-hd": "Space Rangers HD: A War Apart", "jak-and-daxter": "Jak and Daxter: The Precursor Legacy",
  "mario-kart-wii": "Mario Kart Wii", "twilight-princess": "The Legend of Zelda: Twilight Princess", "dkc-2-3": "Donkey Kong Country 2: Diddy's Kong Quest",
  "sm64-alo": "Super Mario 64", "metroid-zero-mission": "Metroid: Zero Mission", "sonic-3-air": "Sonic 3 A.I.R.", "srb2": "Sonic Robo Blast 2",
  "ring-racers": "Dr. Robotnik's Ring Racers", "starbound": "Starbound", "openrct2": "RollerCoaster Tycoon 2", "cave-story": "Cave Story",
  "celeste-classic": "Celeste Classic", "nic-cage-eats-stuff": "Nic Cage Eats Stuff", "torchlight": "Torchlight", "chocolate-doom": "DOOM + DOOM II",
};
const only = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const force = process.argv.includes("--force");
const H = { Authorization: `Bearer ${KEY}` };
const api = async (p) => {
  const r = await fetch("https://www.steamgriddb.com/api/v2" + p, { headers: H });
  if (!r.ok) throw new Error(`${p} -> HTTP ${r.status}`);
  return (await r.json()).data;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

for (const g of games) {
  if (only.length && !only.includes(g.id)) continue;
  const file = `assets/covers/${g.id}.jpg`;
  if (!force && fs.existsSync(new URL(file, root)) && /assets\/covers\//.test(g.cover || "")) { console.log("skip ", g.id); continue; }
  const term = TERMS[g.id] || g.title.replace(/\s*\(.*?\)\s*/g, " ").trim();
  try {
    const found = await api("/search/autocomplete/" + encodeURIComponent(term));
    if (!found?.length) { console.log("NONE  ", g.id.padEnd(22), `no SGDB match for "${term}"`); continue; }
    const game = found[0];
    const grids = await api(`/grids/game/${game.id}?dimensions=600x900&types=static&nsfw=false&humor=false`);
    if (!grids?.length) { console.log("NOGRID", g.id.padEnd(22), `matched "${game.name}" but no 600x900 grid`); continue; }
    const grid = grids[0];
    const img = await fetch(grid.url);
    if (!img.ok) throw new Error("download HTTP " + img.status);
    const buf = Buffer.from(await img.arrayBuffer());
    const ext = (grid.url.match(/\.(png|jpe?g|webp)(\?|$)/i) || [, "jpg"])[1].toLowerCase().replace("jpeg", "jpg");
    const rel = `assets/covers/${g.id}.jpg`; // final name after shrink-covers.py
    const rawPath = `assets/covers/${g.id}.${ext}`;
    fs.writeFileSync(new URL(rawPath, root), buf);
    // update data file: replace any existing cover/steam cover with the local file
    const at = src.indexOf(`id:"${g.id}"`);
    let head = src.slice(0, at), tail = src.slice(at);
    const end = tail.indexOf("verified:");
    let entry = tail.slice(0, end), rest = tail.slice(end);
    entry = entry.replace(/\s*cover:"[^"]*",/, "");
    entry = entry.replace(`id:"${g.id}",`, `id:"${g.id}", cover:"${rel}",`);
    src = head + entry + rest;
    console.log("ok    ", g.id.padEnd(22), `"${term}" -> "${game.name}" (${grids.length} grids, ${(buf.length / 1024) | 0} KB)`);
  } catch (e) { console.log("ERR   ", g.id.padEnd(22), e.message); }
  await sleep(300);
}
fs.writeFileSync(dataFile, src);
