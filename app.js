(function () {
  const GAMES = window.GAMES || [];
  const CFG = window.SITE || {};
  const REVIEW = location.hash.includes("review") || new URLSearchParams(location.search).has("review");
  const TYPES = { recomp: "Recomp", decomp: "Decomp", port: "Port" };
  const STATUS = { playable: "Playable", wip: "In progress", experimental: "Experimental", unknown: "Unknown" };
  const STATUS_RANK = { playable: 0, wip: 1, experimental: 2, unknown: 3 };

  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const state = { q: "", type: "all", plat: "all", sort: "title", view: "cards", confirmed: "0" };

  // deterministic gradient per title for games without cover art
  function gradient(t) {
    let h = 0; for (const c of t) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    const a = h % 360, b = (a + 50 + (h >> 8) % 60) % 360;
    return `linear-gradient(155deg,hsl(${a} 70% 38%),hsl(${b} 75% 18%))`;
  }
  function coverUrl(g) {
    if (g.cover) return g.cover;
    if (g.steamAppId) return `https://cdn.cloudflare.steamstatic.com/steam/apps/${g.steamAppId}/library_600x900.jpg`;
    return null;
  }
  function coverHTML(g, withBadge) {
    const url = coverUrl(g);
    const badge = withBadge ? `<span class="badge ${g.type}">${TYPES[g.type]}</span>` : "";
    const unv = REVIEW && !g.verified ? `<span class="unv">UNVERIFIED</span>` : "";
    const gen = `<div class="cover gen" style="background:${gradient(g.title)}"><span class="glyph">${esc(g.title[0])}</span><span class="t">${esc(g.title)}<small>${esc(g.platform||"")}</small></span>${badge}${unv}</div>`;
    if (!url) return gen;
    return `<div class="cover"><img loading="lazy" src="${esc(url)}" alt="${esc(g.title)} cover" data-fallback="${esc(g.title)}">${badge}${unv}</div>`;
  }
  // swap broken images for generated covers
  document.addEventListener("error", (e) => {
    const img = e.target;
    if (img.tagName !== "IMG" || !img.dataset.fallback) return;
    const box = img.parentElement, t = img.dataset.fallback;
    box.classList.add("gen");
    box.style.background = gradient(t);
    img.outerHTML = `<span class="glyph">${esc(t[0])}</span><span class="t">${esc(t)}</span>`;
  }, true);

  // ---- community playability votes: 👍 reactions on each game's "Playability" GitHub issue ----
  const MIN_VOTES = CFG.confirmVotes || 3;
  const votes = {}, issueUrl = {};
  const votesOf = (g) => votes[g.id] || 0;
  const voteLink = (g) => issueUrl[g.id] || `https://github.com/${CFG.repo}/issues?q=label%3Aplayability+${encodeURIComponent(g.title)}`;
  async function loadVotes() {
    if (!CFG.repo) return;
    const KEY = "kaihen-votes-v1";
    let data;
    try { const c = JSON.parse(localStorage.getItem(KEY) || "null"); if (c && Date.now() - c.t < 5 * 60e3) data = c.d; } catch {}
    if (!data) {
      try {
        const r = await fetch(`https://api.github.com/repos/${CFG.repo}/issues?labels=playability&state=open&per_page=100`, { headers: { Accept: "application/vnd.github+json" } });
        if (!r.ok) throw 0;
        data = (await r.json()).map((i) => ({ id: (i.body || "").match(/<!-- game:([\w-]+) -->/)?.[1], n: i.reactions?.["+1"] || 0, url: i.html_url })).filter((x) => x.id);
        try { localStorage.setItem(KEY, JSON.stringify({ t: Date.now(), d: data })); } catch {}
      } catch { return; } // offline or rate-limited: the site simply shows no counts
    }
    data.forEach((x) => { votes[x.id] = x.n; issueUrl[x.id] = x.url; });
    render();
  }

  function visible() {
    const q = state.q.trim().toLowerCase();
    let list = GAMES.filter((g) =>
      (state.type === "all" || g.type === state.type) &&
      (state.confirmed !== "1" || votesOf(g) >= MIN_VOTES) &&
      (state.plat === "all" || g.platform === state.plat) &&
      (!q || [g.title, g.author, g.platform, g.desc, g.type].join(" ").toLowerCase().includes(q)));
    const s = state.sort;
    list.sort((a, b) =>
      s === "votes" ? votesOf(b) - votesOf(a) || a.title.localeCompare(b.title) :
      s === "stars" ? (b.stars || 0) - (a.stars || 0) :
      s === "updated" ? String(b.updated || "").localeCompare(String(a.updated || "")) :
      s === "status" ? STATUS_RANK[a.status || "unknown"] - STATUS_RANK[b.status || "unknown"] || a.title.localeCompare(b.title) :
      a.title.localeCompare(b.title));
    return list;
  }

  function renderChips() {
    const tc = { all: GAMES.length };
    const pc = { all: GAMES.length };
    GAMES.forEach((g) => { tc[g.type] = (tc[g.type] || 0) + 1; if (g.platform) pc[g.platform] = (pc[g.platform] || 0) + 1; });
    const chip = (kind, key, label, n) => `<button class="chip${state[kind] === key ? " on" : ""}" data-k="${kind}" data-v="${esc(key)}">${esc(label)}<i>${n}</i></button>`;
    const nConf = GAMES.filter((g) => votesOf(g) >= MIN_VOTES).length;
    const confChip = `<button class="chip conf${state.confirmed === "1" ? " on" : ""}" data-k="confirmed" data-v="${state.confirmed === "1" ? "0" : "1"}" title="Games with ${MIN_VOTES}+ community votes saying it runs well">👍 Community-confirmed<i>${nConf}</i></button>`;
    $("#typeChips").innerHTML = chip("type", "all", "All", tc.all) + Object.keys(TYPES).filter((t) => tc[t]).map((t) => chip("type", t, TYPES[t] + "s", tc[t])).join("") + confChip;
    const plats = Object.keys(pc).filter((k) => k !== "all").sort((a, b) => pc[b] - pc[a]);
    $("#platChips").innerHTML = chip("plat", "all", "Any original platform", pc.all) + plats.map((p) => chip("plat", p, p, pc[p])).join("");
  }

  function render() {
    const list = visible();
    const grid = $("#grid");
    grid.className = "grid" + (state.view === "list" ? " list" : "");
    grid.innerHTML = list.map((g) => `
      <button class="card" data-id="${esc(g.id)}">
        ${coverHTML(g, true)}
        <div class="meta">
          <h3>${esc(g.title)}</h3>
          <p><span><span class="dot ${g.status || ""}"></span>${STATUS[g.status || "unknown"]}</span><span>${esc(g.platform || "")}${votesOf(g) ? `<span class="vote" title="Community votes: runs well">👍 ${votesOf(g)}</span>` : ""}</span></p>
          <span class="lt ${g.type}">${TYPES[g.type]}</span>
        </div>
      </button>`).join("");
    $("#empty").hidden = list.length > 0;
    $("#count").textContent = `${list.length} project${list.length === 1 ? "" : "s"}`;
    renderChips();
  }

  function openModal(id) {
    const g = GAMES.find((x) => x.id === id); if (!g) return;
    const rows = [
      ["Type", TYPES[g.type]], ["Original platform", g.platform], ["Author", g.author],
      ["Status", STATUS[g.status || "unknown"]], g.stars != null ? ["GitHub stars", g.stars.toLocaleString()] : null,
      g.updated ? ["Last updated", g.updated] : null,
    ].filter((r) => r && r[1]);
    $("#mbody").innerHTML = `
      <div class="detail">
        ${coverHTML(g, false)}
        <div>
          <h2>${esc(g.title)}</h2>
          <div class="tags"><span class="tag">${TYPES[g.type]}</span><span class="tag">Switch 2 · kaiHEN</span>${(g.tags || []).map((t) => `<span class="tag">${esc(t)}</span>`).join("")}</div>
          <p>${esc(g.desc || "No description yet.")}</p>
          <dl>${rows.map((r) => `<dt>${r[0]}</dt><dd>${esc(r[1])}</dd>`).join("")}</dl>
          <a class="btn primary" href="${esc(g.url)}" target="_blank" rel="noopener noreferrer">View on GitHub ↗</a>
          <div class="votebox">
            <div><b>👍 ${votesOf(g)}</b> ${votesOf(g) === 1 ? "player says" : "players say"} it runs well${votesOf(g) >= MIN_VOTES ? ` <span class="confd">Community-confirmed</span>` : ""}</div>
            <a class="btn ghost" href="${esc(voteLink(g))}" target="_blank" rel="noopener noreferrer">✅ It runs well for me</a>
            <p class="muted">Opens this game's report page on GitHub. Click the 👍 on the first post (needs a free GitHub account; one vote each). Crashes? Leave a comment there.</p>
          </div>
          ${REVIEW && !g.verified ? `<div class="warn">Not yet verified by the maintainer. ${esc(g.note || "")}</div>` : ""}
          <p class="muted" style="font-size:13px;margin-top:16px">You need your own legally obtained copy of the game. No game files are hosted here.</p>
        </div>
      </div>`;
    $("#modal").hidden = false; document.body.style.overflow = "hidden";
  }
  function closeModal() { $("#modal").hidden = true; document.body.style.overflow = ""; }

  // events
  $("#q").addEventListener("input", (e) => { state.q = e.target.value; render(); });
  $("#sort").addEventListener("change", (e) => { state.sort = e.target.value; render(); });
  $("#view").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    state.view = b.dataset.v; document.querySelectorAll("#view button").forEach((x) => x.classList.toggle("on", x === b)); render();
  });
  document.addEventListener("click", (e) => {
    const c = e.target.closest(".chip"); if (c) { state[c.dataset.k] = c.dataset.v; render(); return; }
    const card = e.target.closest(".card"); if (card) openModal(card.dataset.id);
    if (e.target.id === "modal" || e.target.id === "mx") closeModal();
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeModal(); });

  // stats
  const n = (t) => GAMES.filter((g) => g.type === t).length;
  $("#stats").innerHTML = [["Projects", GAMES.length], ["Recomps", n("recomp")], ["Decomps", n("decomp")], ["Ports", n("port")]]
    .map(([l, v]) => `<div class="stat"><b>${v}</b><span>${l}</span></div>`).join("");
  $("#updated").textContent = window.GAMES_UPDATED ? "Data updated " + window.GAMES_UPDATED : "";
  if (CFG.repo) $("#repoLink").href = "https://github.com/" + CFG.repo;

  // submissions
  $("#form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target, msg = $("#formMsg"), d = Object.fromEntries(new FormData(f));
    msg.className = "muted";
    if (!d.title || !d.type || !/^https?:\/\//.test(d.url || "") || !f.s2.checked) { msg.className = "err"; msg.textContent = "Please fill the required fields and confirm it targets Switch 2."; return; }
    const body = `**Game:** ${d.title}\n**Type:** ${d.type}\n**Link:** ${d.url}\n**Original platform:** ${d.platform || "?"}\n**Submitter is author:** ${d.mine ? "yes" : "no"}\n\n**Notes:**\n${d.notes || "(none)"}`;
    if (CFG.formEndpoint) {
      try {
        const r = await fetch(CFG.formEndpoint, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ title: d.title, type: d.type, url: d.url, platform: d.platform, author: !!d.mine, notes: d.notes }) });
        if (!r.ok) throw 0;
        msg.className = "ok"; msg.textContent = "Thanks! Your submission was sent for review."; f.reset(); return;
      } catch { /* fall through to GitHub issue */ }
    }
    if (!CFG.repo) { msg.className = "err"; msg.textContent = "Submissions aren't configured yet."; return; }
    const u = `https://github.com/${CFG.repo}/issues/new?labels=submission&title=${encodeURIComponent("[Submission] " + d.title + " (" + d.type + ")")}&body=${encodeURIComponent(body)}`;
    window.open(u, "_blank", "noopener");
    msg.className = "ok"; msg.textContent = "Opened a pre-filled GitHub issue — press “Submit new issue” there to send it.";
  });

  render();
  loadVotes();
})();
