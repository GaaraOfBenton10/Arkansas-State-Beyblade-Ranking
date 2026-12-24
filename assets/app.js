/* Arkansas State Beyblade Ranking - public site.
 * Reads data/rankings.json (published by the ArkansasBeyRank Windows app)
 * and renders everything in the browser. No build step.
 * Data format: see DATA_FORMAT.md in this repo.
 */
(function () {
  "use strict";

  var DATA_URL = "data/rankings.json";
  var SAMPLE_URL = "data/sample.json";
  var SUPPORTED_SCHEMA = 1;

  var app = document.getElementById("app");
  var footer = document.getElementById("footer");
  var D = null;            // loaded data
  var usingSample = false;
  var playersById = {};
  var eventsById = {};     // per season: eventsById[seasonId][eventId]
  var clubsById = {};
  var seasonId = null;     // currently selected season

  // ------------------------------------------------------------ helpers
  function esc(v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function fmt(n, d) {
    if (n == null || isNaN(n)) return "-";
    return Number(n).toLocaleString("en-US", { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 });
  }
  function ordinal(n) {
    if (n == null) return "-";
    var s = ["th", "st", "nd", "rd"], v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
  }
  function placeBadge(p) {
    if (p == null) return "-";
    if (p <= 3) return '<span class="medal m' + p + '">' + ordinal(p) + "</span>";
    return ordinal(p);
  }
  function signed(n, d) {
    if (n == null || isNaN(n)) return "-";
    var cls = n > 0 ? "up" : n < 0 ? "down" : "muted";
    return '<span class="' + cls + '">' + (n > 0 ? "+" : "") + fmt(n, d) + "</span>";
  }
  function pct(a, b) { return b ? Math.round((a / b) * 100) + "%" : "-"; }
  function fmtDate(iso) {
    if (!iso) return "-";
    var p = iso.split("-");
    var d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]));
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  }
  function pname(id) { var p = playersById[id]; return p ? p.name : id; }
  function plink(id) {
    return '<a href="' + href("player/" + encodeURIComponent(id)) + '">' + esc(pname(id)) + "</a>";
  }
  function elink(ev) {
    return '<a href="' + href("event/" + encodeURIComponent(ev.id)) + '">' + esc(ev.name) + "</a>";
  }
  function href(path) {
    var q = seasonId && D && seasonId !== D.current_season_id ? "?season=" + encodeURIComponent(seasonId) : "";
    return "#/" + path + q;
  }
  function season() {
    return D.seasons.find(function (s) { return s.id === seasonId; }) || null;
  }
  function seasonsSorted() {
    return D.seasons.slice().sort(function (a, b) {
      return (b.start_date || "").localeCompare(a.start_date || "");
    });
  }
  function seasonPicker() {
    if (!D.seasons.length || D.seasons.length < 2) return "";
    var opts = seasonsSorted().map(function (s) {
      return '<option value="' + esc(s.id) + '"' + (s.id === seasonId ? " selected" : "") + ">" + esc(s.name) + "</option>";
    }).join("");
    return '<div class="season-picker"><label for="season">Season</label><select id="season">' + opts + "</select></div>";
  }
  function wireSeasonPicker() {
    var sel = document.getElementById("season");
    if (!sel) return;
    sel.addEventListener("change", function () {
      seasonId = sel.value;
      var path = (location.hash.replace(/^#\/?/, "").split("?")[0]) || "";
      location.hash = href(path).slice(1);
    });
  }
  function setNav(name) {
    document.querySelectorAll("[data-nav]").forEach(function (a) {
      a.classList.toggle("active", a.getAttribute("data-nav") === name);
      a.setAttribute("href", href(a.getAttribute("data-nav") === "rankings" ? "" : a.getAttribute("data-nav")));
    });
    document.getElementById("brand").setAttribute("href", href(""));
  }
  function sampleBanner() {
    return usingSample
      ? '<div class="notice"><strong>Sample data.</strong> These are made-up players so you can preview the site. ' +
        'Real rankings appear once the app publishes <code>data/rankings.json</code>.</div>'
      : "";
  }
  function emptySeason() {
    return '<div class="notice">No season data has been published yet.</div>';
  }

  // ------------------------------------------------------------ pages
  function renderRankings() {
    setNav("rankings");
    var s = season();
    document.title = "Rankings - " + D.league.name;
    if (!s) { app.innerHTML = sampleBanner() + emptySeason(); return; }
    var rows = s.standings.map(function (st) {
      var p = playersById[st.player_id] || { name: st.player_id, aliases: [] };
      var search = [p.name].concat(p.aliases || []).join(" ").toLowerCase();
      return '<tr class="clickable" data-href="' + href("player/" + encodeURIComponent(st.player_id)) + '" data-search="' + esc(search) + '">' +
        '<td class="rank">' + esc(st.rank) + "</td>" +
        '<td class="player">' + plink(st.player_id) + "</td>" +
        '<td class="num">' + fmt(st.points, 1) + "</td>" +
        '<td class="num">' + fmt(st.events) + "</td></tr>";
    }).join("");
    app.innerHTML = sampleBanner() +
      '<div class="page-head"><div><h1>State Ranking</h1><div class="muted">' + esc(s.name) +
      " &middot; " + fmtDate(s.start_date) + " to " + fmtDate(s.end_date) + "</div></div>" + seasonPicker() + "</div>" + stateTabs("rank") +
      '<p><input type="search" id="q" placeholder="Find a player" aria-label="Find a player"> <span class="muted small hint">Tap a player for their record, head-to-head and tournaments.</span></p>' +
      '<div class="card table-wrap"><table id="ranktable"><thead><tr>' +
      '<th>Rank</th><th>Player</th><th class="num">Placement points</th><th class="num">Events</th>' +
      "</tr></thead><tbody>" + (rows || '<tr><td colspan="4" class="muted">No results yet this season.</td></tr>') +
      "</tbody></table></div>" +
      '<p class="muted small">Ranked by placement points from each player\'s best ' + bestN() +
      ". Ties are broken by Swiss wins, then head-to-head, then Elo. Click a player for full stats. " +
      '<a href="' + href("about") + '">How the rankings work</a></p>';
    wireSeasonPicker();
    wireFilter("q", "#ranktable");
    // the whole row opens the player's page
    app.querySelectorAll("#ranktable tbody tr[data-href]").forEach(function (tr) {
      tr.addEventListener("click", function (e) {
        if (e.target.closest("a")) return;
        location.hash = tr.getAttribute("data-href").slice(1);
      });
    });
  }

  function bestN() {
    var n = D.elo_config && D.elo_config.points_best_n;
    return n ? n + " events" : "events (all count)";
  }

  function renderPlayer(id) {
    setNav("rankings");
    var p = playersById[id];
    var s = season();
    if (!p) {
      app.innerHTML = '<a class="back" href="' + href("") + '">&larr; Rankings</a><div class="notice">Player not found.</div>';
      return;
    }
    document.title = p.name + " - " + D.league.name;
    var st = s && s.standings.find(function (x) { return x.player_id === id; });
    var head = sampleBanner() + '<a class="back" href="' + href("") + '">&larr; Rankings</a>' +
      '<div class="page-head"><div><h1>' + esc(p.name) + "</h1>" +
      (p.aliases && p.aliases.length ? '<div class="muted small">Also played as: ' + esc(p.aliases.join(", ")) + "</div>" : "") +
      (hasClubData() ? '<div class="small">RVBA club: ' + clink(p.club_id) +
        (p.club_id && p.club_since ? ' <span class="muted">since ' + fmtDate(p.club_since) + "</span>" : "") + "</div>" : "") +
      "</div>" + seasonPicker() + "</div>";

    if (!st) {
      var other = seasonsSorted().filter(function (x) {
        return x.standings.some(function (y) { return y.player_id === id; });
      });
      app.innerHTML = head + '<div class="notice">' + esc(p.name) + " has no results in " + esc(s ? s.name : "this season") + "." +
        (other.length ? " Seasons played: " + other.map(function (x) {
          return '<a href="#/player/' + encodeURIComponent(id) + "?season=" + encodeURIComponent(x.id) + '">' + esc(x.name) + "</a>";
        }).join(", ") + "." : "") + "</div>" + h2hSection(id);
      wireSeasonPicker();
      wireFilter("hq", "#h2h");
      return;
    }

    var total = s.standings.length;
    var tieNote = st.tiebreak ? "Tiebreak: " + esc(st.tiebreak) : "";
    var stats = [
      { label: "Rank", value: "#" + st.rank, sub: "of " + total, hero: true },
      { label: "Placement points", value: fmt(st.points, 1), sub: "best " + bestN(), hero: true },
      { label: "Swiss wins", value: fmt(st.swiss_wins), sub: tieNote || "1st tiebreaker" },
      { label: "Events played", value: fmt(st.events), sub: "best finish " + ordinal(st.best_finish) },
      { label: "Elo rating", value: fmt(st.rating, 1), sub: "Elo rank #" + st.elo_rank },
      { label: "Peak Elo", value: fmt(st.peak_rating, 1) },
      { label: "Match record", value: st.wins + "-" + st.losses, sub: pct(st.wins, st.matches) + " of " + st.matches + " matches" },
      { label: "Games", value: st.games_won + "-" + st.games_lost, sub: pct(st.games_won, st.games_won + st.games_lost) + " won" },
      { label: "Sweeps (2-0 wins)", value: fmt(st.sweeps) }
    ].map(function (x) {
      return '<div class="stat' + (x.hero ? " hero" : "") + '"><div class="label">' + esc(x.label) +
        '</div><div class="value">' + esc(x.value) + "</div>" +
        (x.sub ? '<div class="sub">' + x.sub + "</div>" : "") + "</div>";
    }).join("");

    var evs = eventsById[s.id] || {};
    var hist = st.history.slice().reverse();
    var counted = st.history.filter(function (h) { return h.counts_for_points; }).length;
    var tRows = hist.map(function (h) {
      var ev = evs[h.event_id] || { id: h.event_id, name: h.event_id };
      return '<tr class="' + (h.counts_for_points ? "" : "not-counted") + '">' +
        "<td>" + fmtDate(h.date) + "</td>" +
        "<td>" + elink(ev) + "</td>" +
        '<td class="num">' + (ev.num_players != null ? fmt(ev.num_players) : "-") + "</td>" +
        "<td>" + placeBadge(h.placement) + "</td>" +
        '<td class="num">' + fmt(h.points, 1) + "</td>" +
        "<td>" + (h.counts_for_points ? '<span class="pill yes">Counts</span>' : '<span class="pill no">Not in best ' + esc(D.elo_config.points_best_n || "") + "</span>") + "</td>" +
        '<td class="num">' + fmt(h.swiss_wins) + "</td>" +
        '<td class="num">' + signed(h.rating_after - h.rating_before, 1) + "</td></tr>";
    }).join("");


    // match history for this player in this season
    var mRows = [];
    s.events.slice().reverse().forEach(function (ev) {
      (ev.matches || []).forEach(function (m) {
        var me1 = m.player1_id === id, me2 = m.player2_id === id;
        if (!me1 && !me2) return;
        var opp = me1 ? m.player2_id : m.player1_id;
        var mine = me1 ? m.player1_games : m.player2_games;
        var theirs = me1 ? m.player2_games : m.player1_games;
        var won = m.winner_id === id;
        var change = me1 ? m.player1_change : m.player2_change;
        mRows.push("<tr><td>" + fmtDate(ev.date) + "</td><td>" + elink(ev) + "</td><td>" + roundLabel(m.round) + "</td>" +
          "<td>" + plink(opp) + "</td>" +
          '<td><span class="' + (won ? "up" : "down") + '">' + (won ? "W" : "L") + "</span>" +
          (mine != null && theirs != null ? " " + mine + "-" + theirs : "") + "</td>" +
          '<td class="num">' + (m.counted ? signed(change, 2) : '<span class="muted">not counted</span>') + "</td></tr>");
      });
    });

    app.innerHTML = head +
      '<div class="stats">' + stats + "</div>" +
      h2hSection(id) +
      "<h2>Tournaments</h2>" +
      '<p class="muted small">' + counted + " of " + st.history.length + " events count toward placement points (best " + bestN() + "). Greyed rows do not count.</p>" +
      '<div class="card table-wrap"><table><thead><tr><th>Date</th><th>Event</th><th class="num">Players</th><th>Place</th>' +
      '<th class="num">Points</th><th>Best ' + esc(D.elo_config.points_best_n || "") + '</th><th class="num">Swiss wins</th><th class="num">Elo change</th></tr></thead><tbody>' +
      tRows + "</tbody></table></div>" +
      "<h2>Elo over the season</h2>" + eloChart(st) +
      (mRows.length ? '<details class="matches"><summary>Show every match this season (' + mRows.length + ")</summary>" +
        '<div class="card table-wrap"><table><thead><tr><th>Date</th><th>Event</th><th>Round</th><th>Opponent</th><th>Result</th><th class="num">Elo</th></tr></thead><tbody>' +
        mRows.join("") + "</tbody></table></div></details>" : "");
    wireSeasonPicker();
    wireFilter("hq", "#h2h");
  }

  // All-time head-to-head: every opponent this player has ever played, across all seasons.
  // Uses matches that counted (forfeits excluded).
  function h2hSection(id) {
    var h2h = {};
    D.seasons.forEach(function (s) {
      s.events.forEach(function (ev) {
        (ev.matches || []).forEach(function (m) {
          if (!m.counted || !m.winner_id) return;
          var me1 = m.player1_id === id, me2 = m.player2_id === id;
          if (!me1 && !me2) return;
          var opp = me1 ? m.player2_id : m.player1_id;
          var r = h2h[opp] || (h2h[opp] = { w: 0, l: 0, gw: 0, gl: 0 });
          if (m.winner_id === id) r.w++; else r.l++;
          var mine = me1 ? m.player1_games : m.player2_games;
          var theirs = me1 ? m.player2_games : m.player1_games;
          if (mine != null && theirs != null) { r.gw += mine; r.gl += theirs; }
        });
      });
    });
    var keys = Object.keys(h2h);
    if (!keys.length) return "";
    var tw = 0, tl = 0;
    var rows = keys.map(function (k) { return [k, h2h[k]]; }).sort(function (a, b) {
      return (b[1].w + b[1].l) - (a[1].w + a[1].l) || (b[1].w - a[1].w) || pname(a[0]).localeCompare(pname(b[0]));
    }).map(function (e) {
      var r = e[1], n = r.w + r.l;
      tw += r.w; tl += r.l;
      var cls = r.w > r.l ? "up" : r.w < r.l ? "down" : "";
      return '<tr data-search="' + esc(pname(e[0]).toLowerCase()) + '"><td class="player">' + plink(e[0]) + "</td>" +
        '<td class="num">' + r.w + "</td>" +
        '<td class="num">' + r.l + "</td>" +
        '<td class="num"><span class="' + cls + '">' + pct(r.w, n) + "</span></td>" +
        '<td class="num muted">' + r.gw + "-" + r.gl + "</td></tr>";
    }).join("");
    return "<h2>Record vs. every opponent</h2>" +
      '<p class="muted small">All-time: ' + keys.length + " opponents, " + tw + " wins, " + tl + " losses (" + pct(tw, tw + tl) +
      "). Forfeits are not included.</p>" +
      '<p><input type="search" id="hq" placeholder="Find an opponent" aria-label="Find an opponent"></p>' +
      '<div class="card table-wrap"><table id="h2h"><thead><tr><th>Opponent</th><th class="num">Wins</th><th class="num">Losses</th>' +
      '<th class="num">Win %</th><th class="num">Games</th></tr></thead><tbody>' + rows + "</tbody></table></div>";
  }

  function wireFilter(inputId, scope) {
    var q = document.getElementById(inputId);
    if (!q) return;
    q.addEventListener("input", function () {
      var v = q.value.trim().toLowerCase();
      app.querySelectorAll(scope + " tbody tr[data-search]").forEach(function (tr) {
        tr.style.display = !v || tr.getAttribute("data-search").indexOf(v) !== -1 ? "" : "none";
      });
    });
  }

  function roundLabel(r) {
    if (r == null) return "-";
    return r < 0 ? "Losers R" + -r : "R" + r;
  }

  function eloChart(st) {
    var h = st.history;
    if (!h.length) return '<p class="muted">No rated events yet.</p>';
    var pts = [{ label: "Start", v: h[0].rating_before }].concat(h.map(function (x) {
      var ev = (eventsById[seasonId] || {})[x.event_id];
      return { label: ev ? ev.name : x.date, v: x.rating_after };
    }));
    var W = 720, H = 220, pl = 44, pr = 12, pt = 12, pb = 24;
    var vals = pts.map(function (p) { return p.v; });
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
    if (hi - lo < 20) { lo -= 10; hi += 10; }
    var pad = (hi - lo) * 0.1; lo -= pad; hi += pad;
    function x(i) { return pl + (pts.length === 1 ? 0 : (i * (W - pl - pr)) / (pts.length - 1)); }
    function y(v) { return pt + ((hi - v) * (H - pt - pb)) / (hi - lo); }
    var path = pts.map(function (p, i) { return (i ? "L" : "M") + x(i).toFixed(1) + " " + y(p.v).toFixed(1); }).join(" ");
    var grid = [lo + pad, (lo + hi) / 2, hi - pad].map(function (v) {
      return '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + y(v) + '" y2="' + y(v) + '" stroke="currentColor" stroke-opacity="0.12"/>' +
        '<text x="' + (pl - 6) + '" y="' + (y(v) + 4) + '" text-anchor="end" font-size="11" fill="currentColor" fill-opacity="0.6">' + Math.round(v) + "</text>";
    }).join("");
    var dots = pts.map(function (p, i) {
      return '<circle cx="' + x(i) + '" cy="' + y(p.v) + '" r="4" fill="var(--accent)"><title>' + esc(p.label) + ": " + fmt(p.v, 1) + "</title></circle>";
    }).join("");
    return '<div class="chart" style="color:var(--text)"><svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Elo rating over the season">' +
      grid + '<path d="' + path + '" fill="none" stroke="var(--accent)" stroke-width="2.5"/>' + dots + "</svg></div>";
  }

  function renderEvents() {
    setNav("rankings");
    var s = season();
    document.title = "Events - " + D.league.name;
    if (!s) { app.innerHTML = sampleBanner() + emptySeason(); return; }
    var hasRegions = s.events.some(function (e) { return e.region; });
    var rows = s.events.slice().reverse().map(function (ev) {
      var winner = (ev.placements || []).find(function (p) { return p.placement === 1; });
      return "<tr><td>" + fmtDate(ev.date) + "</td><td>" + elink(ev) + "</td>" +
        '<td class="num">' + fmt(ev.num_players) + "</td><td>" + esc(ev.points_tier || "-") + "</td>" +
        '<td class="num">' + fmt(ev.points_multiplier, 2) + "x</td>" +
        "<td>" + (winner ? plink(winner.player_id) : "-") + "</td>" +
        (hasRegions ? "<td>" + esc(ev.region || "") + (ev.club_event_type ? ' <span class="muted small">' + esc(EVENT_TYPE_LABEL[ev.club_event_type] || "") + "</span>" : "") + "</td>" : "") + "</tr>";
    }).join("");
    app.innerHTML = sampleBanner() +
      '<div class="page-head"><div><h1>State Ranking</h1><div class="muted">' + esc(s.name) + " &middot; " + s.events.length + " events</div></div>" + seasonPicker() + "</div>" + stateTabs("events") +
      '<div class="card table-wrap"><table><thead><tr><th>Date</th><th>Event</th><th class="num">Players</th><th>Tier</th><th class="num">Elo mult.</th><th>Winner</th>' + (hasRegions ? "<th>Region</th>" : "") + "</tr></thead><tbody>" +
      (rows || '<tr><td colspan="6" class="muted">No events yet this season.</td></tr>') + "</tbody></table></div>";
    wireSeasonPicker();
  }

  function renderEvent(id) {
    setNav("rankings");
    var s = season();
    var ev = s && (eventsById[s.id] || {})[id];
    if (!ev) {
      // event might be in another season
      var other = D.seasons.find(function (x) { return (eventsById[x.id] || {})[id]; });
      if (other && other.id !== seasonId) { seasonId = other.id; return renderEvent(id); }
      app.innerHTML = '<a class="back" href="' + href("events") + '">&larr; Events</a><div class="notice">Event not found.</div>';
      return;
    }
    document.title = ev.name + " - " + D.league.name;
    var src = ev.source || {};
    var info = [
      { label: "Date", value: fmtDate(ev.date) },
      { label: "Players", value: fmt(ev.num_players) },
      { label: "Size tier", value: ev.points_tier || "-", sub: ev.points_tier_first != null ? "1st place base " + fmt(ev.points_tier_first, 1) : "" },
      { label: "Points multiplier", value: fmt(ev.points_multiplier, 2) + "x", sub: ev.points_top_avg_rating != null ? "top-8 avg Elo " + fmt(ev.points_top_avg_rating, 0) : "" },
      { label: "Elo K multiplier", value: fmt(ev.multiplier, 2) + "x" }
    ].map(function (x) {
      return '<div class="stat"><div class="label">' + esc(x.label) + '</div><div class="value">' + esc(x.value) + "</div>" +
        (x.sub ? '<div class="sub">' + esc(x.sub) + "</div>" : "") + "</div>";
    }).join("");
    var isRvba = !!ev.club_event_type;
    var pRows = (ev.placements || []).slice().sort(function (a, b) { return a.placement - b.placement; }).map(function (p) {
      return "<tr><td>" + placeBadge(p.placement) + "</td><td>" + plink(p.player_id) + '</td><td class="num">' + fmt(p.points, 1) + "</td>" +
        (isRvba ? "<td>" + clink(p.club_id) + '</td><td class="num">' + fmtPts(p.club_points) + "</td>" : "") + "</tr>";
    }).join("");
    var mRows = (ev.matches || []).map(function (m) {
      var score = m.player1_games != null && m.player2_games != null ? m.player1_games + "-" + m.player2_games : "no score";
      function who(pid, ch) {
        var w = m.winner_id === pid;
        return (w ? "<strong>" : "") + plink(pid) + (w ? "</strong>" : "") +
          (m.counted ? ' <span class="small">' + signed(ch, 2) + "</span>" : "");
      }
      return "<tr><td>" + roundLabel(m.round) + "</td><td>" + who(m.player1_id, m.player1_change) + "</td>" +
        "<td>" + esc(score) + (m.counted ? "" : ' <span class="muted small">(not counted)</span>') + "</td>" +
        "<td>" + who(m.player2_id, m.player2_change) + "</td></tr>";
    }).join("");
    app.innerHTML = sampleBanner() + '<a class="back" href="' + href("events") + '">&larr; Events</a>' +
      '<div class="page-head"><div><h1>' + esc(ev.name) + "</h1>" +
      '<div class="muted small">' + esc(s.name) + (ev.region ? " &middot; " + esc(ev.region) : "") +
      (isRvba ? " &middot; " + esc(EVENT_TYPE_LABEL[ev.club_event_type] || ev.club_event_type) : "") + (src.tournament_type ? " &middot; " + esc(src.tournament_type) : "") +
      (src.url && /^https:\/\//.test(src.url) ? ' &middot; <a href="' + esc(src.url) + '" rel="noopener" target="_blank">View bracket</a>' : "") +
      "</div></div></div>" +
      '<div class="stats">' + info + "</div>" +
      "<h2>Final placements</h2>" +
      '<div class="card table-wrap"><table><thead><tr><th>Place</th><th>Player</th><th class="num">Points</th>' +
      (isRvba ? '<th>Club at event</th><th class="num">Club points</th>' : "") + "</tr></thead><tbody>" + pRows + "</tbody></table></div>" +
      (mRows ? "<h2>Matches</h2>" + '<div class="card table-wrap"><table><thead><tr><th>Round</th><th>Player 1</th><th>Score</th><th>Player 2</th></tr></thead><tbody>' + mRows + "</tbody></table></div>" : "");
  }

  function renderAbout() {
    setNav("rankings");
    document.title = "How it works - " + D.league.name;
    var c = D.elo_config || {};
    var tiers = c.points_tiers || [];
    var tierRows = tiers.map(function (t, i) {
      var next = tiers[i + 1];
      var range = next ? t[1] + "-" + (next[1] - 1) : t[1] + "+";
      var first = (c.points_min_tier_first || 100) * Math.pow(c.points_tier_ratio || 1.25, i);
      return "<tr><td>" + esc(t[0]) + '</td><td class="num">' + range + '</td><td class="num">' + fmt(first, 1) + "</td></tr>";
    }).join("");
    // Same rule as the app (elo.py curve_share): 3rd place is always 1 / tier ratio,
    // so winning a tier equals 3rd place one tier up.
    var curve = (c.points_curve || []).slice().sort(function (a, b) { return a[0] - b[0]; });
    var bands = [];
    curve.forEach(function (cv, i) {
      var from = i ? curve[i - 1][0] + 1 : 1, to = cv[0];
      if (from <= 3 && to >= 3) {
        if (from < 3) bands.push([from, 2, cv[1]]);
        bands.push([3, 3, 1 / (c.points_tier_ratio || 1.25)]);
        if (to > 3) bands.push([4, to, cv[1]]);
      } else bands.push([from, to, cv[1]]);
    });
    var curveRows = bands.map(function (b) {
      var label = b[0] === b[1] ? ordinal(b[0]) : (b[1] >= 100000 ? ordinal(b[0]) + " and lower" : ordinal(b[0]) + "-" + ordinal(b[1]));
      return "<tr><td>" + label + '</td><td class="num">' + Math.round(b[2] * 100) + "%</td></tr>";
    }).join("");
    var start = c.initial_rating != null ? fmt(c.initial_rating) : "500";
    app.innerHTML = sampleBanner() + '<div class="page-head"><div><h1>State Ranking</h1></div></div>' + stateTabs("about") +
      '<div class="prose"><h2>How the rankings work</h2>' +
      "<p>Players are ranked by <strong>placement points</strong>. Every tournament awards points based on how big it was, " +
      "where you finished, and how strong the field was. Only your best " + esc(c.points_best_n || "all") + " results in a season count. " +
      "Each season is a fresh start.</p>" +
      "<h2>1. Size tier</h2><p>Each tier's 1st place is worth " + fmt(c.points_tier_ratio || 1.25, 2) + "x the tier below.</p>" +
      '<div class="card table-wrap"><table><thead><tr><th>Tier</th><th class="num">Players</th><th class="num">1st place base</th></tr></thead><tbody>' + tierRows + "</tbody></table></div>" +
      "<h2>2. Placement share</h2><p>You get this share of the tier's 1st place base.</p>" +
      '<div class="card table-wrap"><table><thead><tr><th>Finish</th><th class="num">Share</th></tr></thead><tbody>' + curveRows + "</tbody></table></div>" +
      "<h2>3. Field strength</h2><p>Points are multiplied by <code>1 + (average Elo of the " + esc(c.points_elo_top_n || 8) +
      " highest-rated players there - " + start + ") / " + fmt(c.points_elo_divisor || 500) + "</code>, kept between " +
      fmt(c.points_elo_min, 1) + "x and " + fmt(c.points_elo_max, 1) + "x. The smallest tier (" + esc(tiers[0] ? tiers[0][0] : "Minimum") + ") always uses 1.0x.</p>" +
      "<h2>Tiebreakers</h2>" +
      "<p>When two or more players have exactly the same placement points, they are ordered by these rules, one at a time. " +
      "A rule only matters if the players are still tied after the rule before it.</p>" +
      "<ol>" +
      "<li><strong>Swiss wins.</strong> The player with more Swiss-round wins goes higher. Only the same best " + esc(c.points_best_n || "") +
      " events that count for points are used. In a Swiss tournament every win counts; in a two-stage tournament only group-stage wins count; " +
      "elimination-only events (single or double elimination) add no Swiss wins.</li>" +
      "<li><strong>Head-to-head.</strong> If they are still tied, the player with the better win % in matches against the other tied players this season goes higher. " +
      "With three or more players tied, each player's wins and losses against <em>all</em> of the other tied players are added together, " +
      "so a circle like A beat B, B beat C, C beat A can't go round forever. Players who never played each other count as 50%. Forfeits don't count.</li>" +
      "<li><strong>Elo.</strong> If head-to-head is even, or they never played each other, the player with the higher Elo rating goes higher.</li>" +
      "</ol>" +
      "<p>On a player's page, the Swiss wins box shows which tiebreaker decided their spot when it was needed " +
      "(for example \"H2H 2-1\" means they went 2-1 against the players they were tied with).</p>" +
      "<h2>Elo rating</h2><p>Every player also has an Elo skill rating, shown on their page. Everyone starts each season at " + start +
      ". A 2-0 win is worth more than a 2-1 win, bigger and stronger events move ratings more, and new players' ratings move faster for their first " +
      esc(c.provisional_matches || 10) + " matches. Elo does not decide the ranking order except as the last tiebreaker.</p></div>";
  }

  // ------------------------------------------------------------ RVBA clubs (clubs)
  // Data comes from the app's club export (app 1.10.0+, scoring as of 1.11.0):
  // top-level "clubs" and "club_config", per season "club_standings" and "club_free_agents",
  // and on RVBA events each placement's club_* fields.
  var CLUB_DEFAULTS = {   // same as the app's clubs.DEFAULT_CONFIG; used only if the file has none
    participation: 1,
    placement_bonus: { "1": 5, "2": 4, "3": 3, "4": 2, "5": 1, "6": 1, "7": 1, "8": 1 },
    tier_size: 4,
    tier_multipliers: { "1": { silly: 1, "1x": 1, "2x": 1.5 }, "2": { silly: 1, "1x": 1.25, "2x": 2 }, "3": { silly: 1, "1x": 1.5, "2x": 2.5 } },
    plain_multipliers: { silly: 1, "1x": 1, "2x": 2 },
    free_agent_points: 1
  };
  var EVENT_TYPE_LABEL = { "2x": "River Valley Showdown", "1x": "Saturday Showdown", silly: "Silly" };

  function clubCfg() {
    var c = {}, k;
    for (k in CLUB_DEFAULTS) c[k] = CLUB_DEFAULTS[k];
    var given = D.club_config || {};
    for (k in given) c[k] = given[k];
    return c;
  }
  function hasClubData() { return !!(D.clubs && D.clubs.length); }
  function clubDot(cid) {
    var c = clubsById[cid];
    var col = c && c.color && /^#[0-9a-fA-F]{3,8}$/.test(c.color) ? c.color : "var(--line)";
    return '<span class="dot" style="background:' + col + '"></span>';
  }
  function clubName(cid) { var c = clubsById[cid]; return c ? c.name : "Free agent"; }
  function clink(cid) {
    if (!cid || !clubsById[cid]) return '<span class="muted">Free agent</span>';
    return clubDot(cid) + '<a href="' + href("club/" + encodeURIComponent(cid)) + '">' + esc(clubName(cid)) + "</a>";
  }
  function tierBadge(t) {
    return t ? '<span class="tier t' + esc(t) + '">Tier ' + esc(t) + "</span>" : '<span class="muted">-</span>';
  }
  function fmtPts(n) {
    if (n == null || isNaN(n)) return "-";
    return String(Math.round(n * 100) / 100);
  }
  function stateTabs(active) {
    return '<div class="subnav"><a href="' + href("") + '"' + (active === "rank" ? ' class="active"' : "") + ">Rankings</a>" +
      '<a href="' + href("events") + '"' + (active === "events" ? ' class="active"' : "") + ">Events</a>" +
      '<a href="' + href("about") + '"' + (active === "about" ? ' class="active"' : "") + ">How it works</a></div>";
  }
  function teamTabs(active) {
    return '<div class="subnav"><a href="' + href("clubs") + '"' + (active === "rank" ? ' class="active"' : "") + ">Club rankings</a>" +
      '<a href="' + href("clubs/dates") + '"' + (active === "dates" ? ' class="active"' : "") + ">Season Dates</a>" +
      '<a href="' + href("clubs/about") + '"' + (active === "about" ? ' class="active"' : "") + ">How it works</a></div>";
  }
  function noClubData() {
    return '<div class="notice"><strong>Club rankings are coming soon.</strong> They appear after the rankings are published ' +
      "from version 1.11.1 or newer of the ArkansasBeyRank app.</div>";
  }
  function rvbaEvents(s) {
    return s.events.filter(function (e) { return e.club_event_type; });
  }

  function renderTeams() {
    setNav("clubs");
    document.title = "RVBA Clubs - " + D.league.name;
    var s = season();
    var head = sampleBanner() + '<div class="page-head"><div><h1>RVBA Clubs</h1>' +
      (s ? '<div class="muted">' + esc(s.name) + "</div>" : "") + "</div>" + seasonPicker() + "</div>" + teamTabs("rank");
    if (!hasClubData() || !s || !s.club_standings) { app.innerHTML = head + noClubData(); wireSeasonPicker(); return; }
    var rows = s.club_standings.map(function (c) {
      return '<tr class="clickable" data-href="' + href("club/" + encodeURIComponent(c.club_id)) + '">' +
        '<td class="rank">' + esc(c.rank) + "</td>" +
        '<td class="player">' + clink(c.club_id) + "</td>" +
        "<td>" + tierBadge(c.tier) + "</td>" +
        '<td class="num">' + fmtPts(c.points) + "</td>" +
        '<td class="num">' + (c.members || []).length + "</td></tr>";
    }).join("");
    var fa = (s.club_free_agents || []).map(function (f) {
      return "<tr><td class=\"player\">" + plink(f.player_id) + '</td><td class="num">' + fmtPts(f.points) + "</td></tr>";
    }).join("");
    var n = rvbaEvents(s).length;
    app.innerHTML = head +
      '<p class="muted small">' + n + " RVBA event" + (n === 1 ? "" : "s") + " this season. Tap a club for its members and results.</p>" +
      '<div class="card table-wrap"><table id="teamtable"><thead><tr><th>Rank</th><th>Club</th><th>Tier</th>' +
      '<th class="num">Points</th><th class="num">Members</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="5" class="muted">No clubs yet.</td></tr>') + "</tbody></table></div>" +
      (fa ? "<h2>Free agents</h2>" +
        '<p class="muted small">Players with RVBA points who are not in a club. Their points count for a club if they join one.</p>' +
        '<div class="card table-wrap"><table><thead><tr><th>Player</th><th class="num">Points</th></tr></thead><tbody>' + fa + "</tbody></table></div>" : "") +
      '<p class="muted small">Ties on points are broken by 1st place finishes, then 2nd, 3rd, 4th, 5th, then top 8 finishes. ' +
      '<a href="' + href("clubs/about") + '">How club points work</a></p>';
    wireSeasonPicker();
    wireRowLinks("#teamtable");
  }

  function wireRowLinks(scope) {
    app.querySelectorAll(scope + " tbody tr[data-href]").forEach(function (tr) {
      tr.addEventListener("click", function (e) {
        if (e.target.closest("a")) return;
        location.hash = tr.getAttribute("data-href").slice(1);
      });
    });
  }

  function renderTeam(cid) {
    setNav("clubs");
    var c = clubsById[cid];
    var s = season();
    var back = sampleBanner() + '<a class="back" href="' + href("clubs") + '">&larr; Club rankings</a>';
    if (!c) { app.innerHTML = back + '<div class="notice">Club not found.</div>'; return; }
    document.title = c.name + " - RVBA Clubs - " + D.league.name;
    var st = s && (s.club_standings || []).find(function (x) { return x.club_id === cid; });
    var head = back + '<div class="page-head"><div><h1>' + clubDot(cid) + esc(c.name) + "</h1>" +
      '<div class="muted">RVBA club' + (s ? " &middot; " + esc(s.name) : "") + "</div></div>" + seasonPicker() + "</div>";
    if (!st) { app.innerHTML = head + '<div class="notice">' + esc(c.name) + " has no standing in this season.</div>"; wireSeasonPicker(); return; }

    var memberIds = (st.members || []).map(function (m) { return m.player_id; });
    var isMember = {};
    memberIds.forEach(function (id) { isMember[id] = true; });
    // every RVBA result of the current members this season (points follow the player)
    var results = [], perPlayer = {}, perEvent = [];
    rvbaEvents(s).forEach(function (ev) {
      var evPts = 0, entered = 0, best = null;
      (ev.placements || []).forEach(function (pl) {
        if (!isMember[pl.player_id]) return;
        results.push({ ev: ev, pl: pl });
        var pp = perPlayer[pl.player_id] || (perPlayer[pl.player_id] = { events: 0, best: null });
        pp.events++;
        if (pl.placement != null && (pp.best == null || pl.placement < pp.best)) pp.best = pl.placement;
        evPts += pl.club_points || 0; entered++;
        if (pl.placement != null && (best == null || pl.placement < best)) best = pl.placement;
      });
      if (entered) perEvent.push({ ev: ev, pts: evPts, entered: entered, best: best });
    });

    var total = (s.club_standings || []).length;
    var stats = [
      { label: "Rank", value: "#" + st.rank, sub: "of " + total + " clubs", hero: true },
      { label: "Points", value: fmtPts(st.points), sub: st.tiebreak ? "Tiebreak: " + st.tiebreak : "this season", hero: true },
      { label: "Tier", value: "Tier " + st.tier, sub: tierMultText(st.tier) },
      { label: "Members", value: String(memberIds.length) },
      { label: "RVBA events entered", value: String(perEvent.length), sub: results.length + " player entries" },
      { label: "1st place finishes", value: String(st.firsts) },
      { label: "2nd / 3rd", value: st.seconds + " / " + st.thirds },
      { label: "4th / 5th", value: st.fourths + " / " + st.fifths },
      { label: "Top 8 finishes", value: String(st.top8) }
    ].map(function (x) {
      return '<div class="stat' + (x.hero ? " hero" : "") + '"><div class="label">' + esc(x.label) +
        '</div><div class="value">' + esc(x.value) + "</div>" +
        (x.sub ? '<div class="sub">' + esc(x.sub) + "</div>" : "") + "</div>";
    }).join("");

    var standingById = {};
    s.standings.forEach(function (x) { standingById[x.player_id] = x; });
    var showSince = (st.members || []).some(function (m) { return playersById[m.player_id] && "club_since" in playersById[m.player_id]; });
    var mRows = (st.members || []).map(function (m) {
      var pp = perPlayer[m.player_id] || { events: 0, best: null };
      var share = st.points ? Math.round((m.points / st.points) * 100) + "%" : "-";
      var sr = standingById[m.player_id];
      return '<tr><td class="player">' + plink(m.player_id) + "</td>" +
        '<td class="num">' + fmtPts(m.points) + "</td>" +
        '<td class="num muted">' + share + "</td>" +
        '<td class="num">' + pp.events + "</td>" +
        "<td>" + (pp.best != null ? placeBadge(pp.best) : "-") + "</td>" +
        '<td class="num">' + (sr ? "#" + sr.rank : "-") + "</td>" +
        (showSince ? "<td>" + memberSince(m.player_id) + "</td>" : "") + "</tr>";
    }).join("");

    var eRows = perEvent.slice().reverse().map(function (x) {
      return "<tr><td>" + fmtDate(x.ev.date) + "</td><td>" + elink(x.ev) + "</td><td>" + esc(EVENT_TYPE_LABEL[x.ev.club_event_type] || x.ev.club_event_type) + "</td>" +
        '<td class="num">' + x.entered + "</td><td>" + (x.best != null ? placeBadge(x.best) : "-") + "</td>" +
        '<td class="num">' + fmtPts(x.pts) + "</td></tr>";
    }).join("");

    var rRows = results.slice().reverse().map(function (r) {
      var pl = r.pl, ev = r.ev;
      var other = pl.club_id && pl.club_id !== cid ? ' <span class="muted small">(was ' + esc(clubName(pl.club_id)) + ")</span>"
        : (!pl.club_id ? ' <span class="muted small">(free agent then)</span>' : "");
      return "<tr><td>" + fmtDate(ev.date) + "</td><td>" + elink(ev) + "</td><td>" + plink(pl.player_id) + other + "</td>" +
        "<td>" + placeBadge(pl.placement) + "</td>" +
        '<td class="num">' + fmtPts(pl.club_base_points) + "</td>" +
        '<td class="num">x' + fmtPts(pl.club_multiplier) + (pl.club_tier ? ' <span class="muted small">T' + esc(pl.club_tier) + "</span>" : "") + "</td>" +
        '<td class="num"><strong>' + fmtPts(pl.club_points) + "</strong></td></tr>";
    }).join("");

    app.innerHTML = head +
      '<div class="stats">' + stats + "</div>" +
      "<h2>Members</h2>" +
      '<p class="muted small">A club\'s points are the season RVBA points of its current members.</p>' +
      '<div class="card table-wrap"><table><thead><tr><th>Player</th><th class="num">Points</th><th class="num">Share</th>' +
      '<th class="num">RVBA events</th><th>Best finish</th><th class="num">State rank</th>' + (showSince ? "<th>Member since</th>" : "") + "</tr></thead><tbody>" +
      (mRows || '<tr><td colspan="6" class="muted">No members.</td></tr>') + "</tbody></table></div>" +
      (eRows ? "<h2>Events</h2>" +
        '<div class="card table-wrap"><table><thead><tr><th>Date</th><th>Event</th><th>Type</th><th class="num">Members entered</th>' +
        '<th>Best finish</th><th class="num">Club points</th></tr></thead><tbody>' + eRows + "</tbody></table></div>" : "") +
      (rRows ? '<details class="matches"><summary>Show every member result (' + results.length + ")</summary>" +
        '<div class="card table-wrap"><table><thead><tr><th>Date</th><th>Event</th><th>Player</th><th>Place</th>' +
        '<th class="num">Base</th><th class="num">Multiplier</th><th class="num">Points</th></tr></thead><tbody>' + rRows +
        "</tbody></table></div></details>" : "");
    wireSeasonPicker();
  }

  function memberSince(pid) {
    var p = playersById[pid];
    return p && p.club_since ? fmtDate(p.club_since) : '<span class="muted">Start</span>';
  }

  function tierMultText(t) {
    var m = (clubCfg().tier_multipliers || {})[String(t)];
    if (!m) return "";
    return "Saturday Showdown x" + fmtPts(m["1x"]) + ", River Valley Showdown x" + fmtPts(m["2x"]);
  }

  function renderTeamsAbout() {
    setNav("clubs");
    document.title = "How club points work - RVBA Clubs - " + D.league.name;
    var c = clubCfg();
    var part = Number(c.participation) || 0;
    var bonus = c.placement_bonus || {};
    function base(rank, type) {
      var b = Number(bonus[String(rank)] || 0);
      return part + (type === "silly" ? b / 2 : b);
    }
    // group finishes that share the same bonus (e.g. 5th-8th)
    var ranks = Object.keys(bonus).map(Number).sort(function (a, b) { return a - b; });
    var bands = [];
    ranks.forEach(function (r) {
      var last = bands[bands.length - 1];
      if (last && Number(bonus[String(last[1])]) === Number(bonus[String(r)]) && last[1] === r - 1) last[1] = r;
      else bands.push([r, r]);
    });
    var baseRows = bands.map(function (b) {
      var label = b[0] === b[1] ? ordinal(b[0]) : ordinal(b[0]) + "-" + ordinal(b[1]);
      return "<tr><td>" + label + '</td><td class="num">' + fmtPts(base(b[0], "1x")) + '</td><td class="num">' + fmtPts(base(b[0], "silly")) + "</td></tr>";
    }).join("") + "<tr><td>Everyone else</td><td class=\"num\">" + fmtPts(part) + '</td><td class="num">' + fmtPts(part) + "</td></tr>";
    var tm = c.tier_multipliers || {}, pm = c.plain_multipliers || {};
    var fap = c.free_agent_points != null ? Number(c.free_agent_points) : 1;
    var size = Number(c.tier_size) || 4;
    var tierDesc = { "1": "top " + size + " clubs", "2": "next " + size + " clubs", "3": "all other clubs" };
    function fmtX(n) { return n == null ? "-" : Number(n).toFixed(n * 100 % 10 ? 2 : 1); }
    var tierCards = ["1", "2", "3"].map(function (t) {
      var m = tm[t] || {};
      return '<div class="tier-card"><div class="tier-card-head">' + tierBadge(t) + ' <span class="muted small">' + tierDesc[t] + "</span></div>" +
        '<table><tbody>' +
        '<tr><td>Silly tournament</td><td class="num">x' + fmtX(m.silly) + "</td></tr>" +
        '<tr><td>Saturday Showdown</td><td class="num">x' + fmtX(m["1x"]) + "</td></tr>" +
        '<tr><td>River Valley Showdown</td><td class="num">x' + fmtX(m["2x"]) + "</td></tr>" +
        "</tbody></table></div>";
    }).join("");
    app.innerHTML = sampleBanner() +
      '<div class="page-head"><div><h1>RVBA Clubs</h1></div></div>' + teamTabs("about") +
      '<div class="prose">' +
      "<h2>How club points work</h2>" +
      "<p>Every RVBA tournament gives points to every player who enters. A club's score is the total of its members' points for the season. " +
      "These points are separate from the state rankings: RVBA events still count for the state rankings in the normal way.</p>" +
      "<h2>1. Points for your finish</h2>" +
      "<p>Club members get " + fmtPts(part) + " point" + (part === 1 ? "" : "s") + " for entering. The top 8 also get a bonus for where they finished. " +
      "At a Silly tournament the bonus is cut in half.</p>" +
      '<div class="card table-wrap"><table><thead><tr><th>Finish</th><th class="num">Saturday Showdown and River Valley Showdown</th><th class="num">Silly tournament</th></tr></thead><tbody>' +
      baseRows + "</tbody></table></div>" +
      '<div class="notice"><strong>Free agents</strong> (players not in a club) get ' + fmtPts(fap) + " point" + (fap === 1 ? "" : "s") +
      " for each RVBA event they enter, no matter where they finish or what type of event it is. " +
      "Placement points start on the day a player joins a club.</div>" +
      "<h2>2. Club tier multipliers</h2>" +
      '<div class="tier-cards">' + tierCards + "</div>" +
      '<p class="muted small">At the season\'s first RVBA event there are no tiers yet, so every club member gets: Silly tournament x' + fmtX(pm.silly) +
      ", Saturday Showdown x" + fmtX(pm["1x"]) + ", River Valley Showdown x" + fmtX(pm["2x"]) + ".</p>" +
      "<h2>3. Club totals</h2>" +
      "<ul><li>A club's total is the sum of the season points of its <strong>current</strong> members.</li>" +
      "<li>Points follow the player. If a player switches clubs, their points go with them. " +
      "Points a player earned as a free agent count for the club they join.</li></ul>" +
      "<h2>Tiebreakers</h2>" +
      "<p>If two or more clubs have the same points, they are ordered by these rules, one at a time:</p>" +
      "<ol><li>Most <strong>1st place</strong> finishes by the club's members (at RVBA events this season).</li>" +
      "<li>Then most <strong>2nd place</strong> finishes.</li><li>Then most <strong>3rd</strong>, then <strong>4th</strong>, then <strong>5th</strong> place finishes.</li>" +
      "<li>Then most <strong>top 8</strong> finishes.</li></ol>" +
      "<p>Clubs that are still tied after all of these share the same rank, and both get the better tier.</p>" +
      "</div>";
  }

  // ------------------------------------------------------------ RVBA club season dates
  // From "club_season_dates" (app 1.13.0+). Until a push includes it, show the same defaults the app starts with.
  var DEFAULT_CLUB_DATES = {
    season: "2027",
    items: [
      { section: "Club Season", name: "Club Season Start", start: "2027-01-01", end: "", tbd: "" },
      { section: "Club Season", name: "1st Club Draft", start: "2027-03-28", end: "2027-04-09", tbd: "" },
      { section: "Club Season", name: "Midseason Invitational Points Cutoff", start: "2027-05-29", end: "", tbd: "" },
      { section: "Club Season", name: "Midseason Invitational", start: "2027-06-30", end: "", tbd: "End of June (date TBD)" },
      { section: "Club Season", name: "2nd Club Draft", start: "2027-08-29", end: "2027-09-10", tbd: "" },
      { section: "Club Season", name: "End of Season Points Cutoff", start: "2027-10-30", end: "", tbd: "" },
      { section: "Club Season", name: "End of Season Invitational", start: "2027-11-30", end: "", tbd: "November (date TBD)" }
    ].concat(["2027-01-09", "2027-02-06", "2027-03-06", "2027-04-03", "2027-05-01", "2027-06-05",
              "2027-07-03", "2027-08-07", "2027-09-04", "2027-10-02"].map(function (d, i) {
      return { section: "River Valley Showdown Events", name: "River Valley Showdown #" + (i + 1), start: d, end: "", tbd: "" };
    }))
  };
  var DATE_SECTIONS = ["Club Season", "River Valley Showdown Events"];

  function todayIso() {
    var t = new Date();
    return t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0") + "-" + String(t.getDate()).padStart(2, "0");
  }
  function isoDays(a, b) {   // whole days from a to b
    function d(s) { var p = s.split("-"); return Date.UTC(+p[0], +p[1] - 1, +p[2]); }
    return Math.round((d(b) - d(a)) / 86400000);
  }
  function dayParts(iso) {
    var p = iso.split("-"), d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]));
    return {
      wd: d.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" }),
      mon: d.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" }),
      day: d.getUTCDate(), year: d.getUTCFullYear()
    };
  }
  function longDay(iso) {
    var x = dayParts(iso);
    return x.wd + ", " + x.mon + " " + x.day + ", " + x.year;
  }
  function dateText(it) {
    if (it.tbd) return it.tbd;
    if (!it.start) return "";
    if (!it.end || it.end === it.start) return longDay(it.start);
    var a = dayParts(it.start), b = dayParts(it.end);
    if (a.year === b.year) return a.wd + ", " + a.mon + " " + a.day + " to " + b.wd + ", " + b.mon + " " + b.day + ", " + b.year;
    return longDay(it.start) + " to " + longDay(it.end);
  }
  function dateStatus(it, today) {   // same wording as the app
    if (!/^\d{4}-\d\d-\d\d$/.test(it.start || "")) return { cls: "", text: "" };
    var end = it.end || it.start;
    if (it.tbd) return isoDays(end, today) > 0 ? { cls: "past", text: "Done" } : { cls: "tbd", text: "Date TBD" };
    if (it.start <= today && today <= end) return { cls: "now", text: end > it.start ? "Happening now" : "Today" };
    if (end < today) return { cls: "past", text: "Done" };
    var n = isoDays(today, it.start);
    return { cls: "soon", text: n === 1 ? "Tomorrow" : "In " + n + " days" };
  }

  function renderClubDates() {
    setNav("clubs");
    document.title = "Season Dates - RVBA Clubs - " + D.league.name;
    var cal = D.club_season_dates && (D.club_season_dates.items || []).length ? D.club_season_dates : DEFAULT_CLUB_DATES;
    var today = todayIso();
    var items = cal.items.slice();
    var sections = DATE_SECTIONS.slice();
    items.forEach(function (it) { if (sections.indexOf(it.section) < 0) sections.push(it.section); });
    // the next thing coming up (not done, has a real date)
    var next = items.filter(function (it) { return !it.tbd && (it.end || it.start) >= today; })
      .sort(function (a, b) { return a.start.localeCompare(b.start); })[0];

    var html = sections.map(function (sec) {
      var list = items.filter(function (it) { return it.section === sec; })
        .sort(function (a, b) { return (a.start || "9999").localeCompare(b.start || "9999") || a.name.localeCompare(b.name); });
      if (!list.length) return "";
      var isRvs = /River Valley Showdown/i.test(sec);
      if (isRvs) {
        return "<h2>" + esc(sec) + "</h2>" + '<div class="date-grid">' + list.map(function (it) {
          var st = dateStatus(it, today), x = it.start && !it.tbd ? dayParts(it.start) : null;
          return '<div class="date-chip ' + st.cls + (it === next ? " next" : "") + '">' +
            (x ? '<div class="cal"><div class="mon">' + esc(x.mon) + '</div><div class="d">' + x.day + "</div></div>" : '<div class="cal"><div class="d">?</div></div>') +
            '<div><div class="nm">' + esc(it.name) + '</div><div class="muted small">' + esc(x ? x.wd + ", " + x.mon + " " + x.day + ", " + x.year : dateText(it)) + "</div>" +
            (st.text ? '<div class="status">' + esc(st.text) + "</div>" : "") + "</div></div>";
        }).join("") + "</div>";
      }
      return "<h2>" + esc(sec) + "</h2>" + '<ol class="timeline">' + list.map(function (it) {
        var st = dateStatus(it, today);
        return '<li class="' + st.cls + (it === next ? " next" : "") + '"><div class="when">' + esc(dateText(it)) + "</div>" +
          '<div class="what">' + esc(it.name) + "</div>" +
          (st.text ? '<span class="status">' + esc(st.text) + "</span>" : "") + "</li>";
      }).join("") + "</ol>";
    }).join("");

    app.innerHTML = sampleBanner() +
      '<div class="page-head"><div><h1>RVBA Clubs</h1><div class="muted">' + esc(cal.season ? cal.season + " club season" : "Club season") + "</div></div></div>" +
      teamTabs("dates") +
      (next ? '<div class="next-up"><div class="label">Next up</div><div class="what">' + esc(next.name) + "</div>" +
        '<div class="when">' + esc(dateText(next)) + " &middot; " + esc(dateStatus(next, today).text) + "</div></div>" : "") +
      html +
      '<p class="muted small">Dates can change. Check back here for the latest.</p>';
  }

  // ------------------------------------------------------------ Android app download
  var APK_URL = "downloads/BeybladeRanks.apk";   // same address for every app version
  var IN_APP = location.hostname === "appassets.androidplatform.net";   // the Android app shows this site itself
  if (IN_APP) { var ga = document.getElementById("getapp"); if (ga) ga.remove(); }

  function renderApp() {
    setNav("app");
    document.title = "Get the app - " + D.league.name;
    if (IN_APP) { app.innerHTML = '<div class="notice">You already have the app.</div>'; return; }
    app.innerHTML = sampleBanner() +
      '<div class="page-head"><div><h1>Get the Android app</h1><div class="muted">Rankings, player stats and RVBA clubs on your phone. Free.</div></div></div>' +
      '<p><a class="button" href="' + APK_URL + '" download>Download for Android</a></p>' +
      '<p class="muted small">Needs Android 8 or newer. Not available for iPhone; iPhone users can add this website to their home screen instead.</p>' +
      '<div class="prose"><h2>How to install</h2>' +
      "<p>The app isn't on the Google Play Store, so Android will ask you to allow it the first time.</p>" +
      "<ol><li>Open this page on your Android phone and tap <strong>Download for Android</strong>.</li>" +
      "<li>When the download finishes, tap the file (or find <strong>BeybladeRanks.apk</strong> in your Downloads).</li>" +
      "<li>If your phone says it can't install apps from this source, tap <strong>Settings</strong>, turn on <strong>Allow from this source</strong>, then go back.</li>" +
      "<li>Tap <strong>Install</strong>, then <strong>Open</strong>.</li></ol>" +
      "<p>If Google Play Protect warns that it doesn't recognize the app, tap <strong>More details</strong> and then <strong>Install anyway</strong>. " +
      "This happens with apps that aren't from the Play Store.</p>" +
      "<p>The app updates the rankings by itself. To get a new version of the app, download and install it again from this page; your phone keeps it as the same app.</p></div>";
  }

  // ------------------------------------------------------------ router
  function parseHash() {
    var h = location.hash.replace(/^#\/?/, "");
    var parts = h.split("?");
    var params = {};
    (parts[1] || "").split("&").forEach(function (kv) {
      if (!kv) return;
      var i = kv.indexOf("=");
      params[decodeURIComponent(i < 0 ? kv : kv.slice(0, i))] = i < 0 ? "" : decodeURIComponent(kv.slice(i + 1));
    });
    return { path: parts[0].split("/").filter(Boolean).map(decodeURIComponent), params: params };
  }

  function route() {
    var r = parseHash();
    var wanted = r.params.season;
    if (wanted && D.seasons.some(function (s) { return s.id === wanted; })) seasonId = wanted;
    else seasonId = defaultSeason();
    var p = r.path;
    // older links used "teams"/"team"
    if (p[0] === "teams") p[0] = "clubs";
    if (p[0] === "team") p[0] = "club";
    if (p[0] === "player" && p[1]) renderPlayer(p[1]);
    else if (p[0] === "events") renderEvents();
    else if (p[0] === "event" && p[1]) renderEvent(p[1]);
    else if (p[0] === "about") renderAbout();
    else if (p[0] === "app") renderApp();
    else if (p[0] === "clubs" && p[1] === "about") renderTeamsAbout();
    else if (p[0] === "clubs" && p[1] === "dates") renderClubDates();
    else if (p[0] === "clubs") renderTeams();
    else if (p[0] === "club" && p[1]) renderTeam(p[1]);
    else renderRankings();
    window.scrollTo(0, 0);
  }

  function defaultSeason() {
    if (D.current_season_id && D.seasons.some(function (s) { return s.id === D.current_season_id; })) return D.current_season_id;
    var s = seasonsSorted()[0];
    return s ? s.id : null;
  }

  // Old tier names from earlier app versions -> current display names.
  var TIER_RENAMES = { "Holy Shit": "Too Many" };
  function tierName(n) { return TIER_RENAMES[n] || n; }

  function index() {
    (D.elo_config.points_tiers || []).forEach(function (t) { t[0] = tierName(t[0]); });
    (D.seasons || []).forEach(function (s) {
      (s.events || []).forEach(function (e) { if (e.points_tier) e.points_tier = tierName(e.points_tier); });
    });
    playersById = {};
    (D.players || []).forEach(function (p) { playersById[p.id] = p; });
    clubsById = {};
    (D.clubs || []).forEach(function (c) { clubsById[c.id] = c; });
    eventsById = {};
    (D.seasons || []).forEach(function (s) {
      var m = {};
      (s.events || []).forEach(function (e) { m[e.id] = e; });
      eventsById[s.id] = m;
      s.standings = s.standings || [];
      s.events = s.events || [];
    });
  }

  function showError(html) {
    app.innerHTML = '<div class="notice">' + html + "</div>";
  }

  function load(url) {
    return fetch(url, { cache: "no-cache" }).then(function (r) {
      if (!r.ok) throw { status: r.status };
      return r.json();
    });
  }

  function start(data) {
    if (!data || data.schema !== "arkansas-beyblade-ranking") {
      showError("The rankings file is not in the expected format.");
      return;
    }
    if (data.schema_version > SUPPORTED_SCHEMA) {
      showError("The rankings file was made by a newer version of the app. This website needs an update to show it.");
      return;
    }
    D = data;
    D.league = D.league || { name: "Arkansas State Beyblade Ranking" };
    D.seasons = D.seasons || [];
    D.elo_config = D.elo_config || {};
    index();
    document.getElementById("brand").textContent = D.league.name;
    var updated = D.generated_at ? new Date(D.generated_at) : null;
    footer.innerHTML = (updated && !isNaN(updated)
      ? "Last updated " + esc(updated.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })) + ". "
      : "") + "Results from tournaments run on Challonge.";
    window.addEventListener("hashchange", route);
    route();
  }

  var wantSample = /[?&]sample\b/.test(location.search);
  if (wantSample) {
    usingSample = true;
    load(SAMPLE_URL).then(start).catch(function () { showError("Could not load the sample data."); });
  } else {
    load(DATA_URL).then(start).catch(function (e) {
      if (e && e.status === 404) {
        showError("<strong>Rankings are coming soon.</strong> No results have been published yet. " +
          '<a href="?sample">Preview the site with sample data</a>.');
      } else {
        showError("Could not load the rankings. Please refresh the page in a moment.");
      }
    });
  }
})();
