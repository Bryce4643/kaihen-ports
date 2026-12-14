# kaiHEN Ports

Index of ports, static recompilations and decompilations that run natively on **Nintendo Switch 2 (kaiHEN)**. Static site, no build step.

## Before going public — review checklist
1. Open `index.html#review` (or `?review`): every entry shows an **UNVERIFIED** tag.
2. Run `GITHUB_TOKEN=<token> node tools/verify.mjs` — confirms each repo exists, flags archived/stale repos, checks Steam cover IDs, and prints reviewer notes for the entries I wasn't sure about. Add `--write` to refresh star counts and dates.
3. Open each repo, confirm it really targets Switch 2 / kaiHEN, then set `verified:true` in `data/games.js` (delete the `note` once resolved). Remove anything that fails.

## Publish on GitHub Pages
1. Create a repo (e.g. `kaihen-ports`), push these files.
2. Settings → Pages → Deploy from branch → `main` / root.
3. Edit `config.js`: set `repo` to `yourname/kaihen-ports`.

## Submissions
The Submit form opens a pre-filled GitHub issue (label `submission`) on your repo, so you get a notification for each one. `.github/ISSUE_TEMPLATE/submission.yml` provides the same form on GitHub itself. For submissions without a GitHub account, create a free Formspree form and paste its URL into `formEndpoint` in `config.js` — they'll then arrive by email.

## Adding a game
Add an object to `data/games.js` (fields are documented at the top). `steamAppId` gives Steam's vertical cover art; otherwise set `cover` to an image URL, or a generated cover is used.
