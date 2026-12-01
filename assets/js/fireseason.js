(function () {
  const DATA = "/projects/fireseason/data/";
  const M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const ML = ["January", "February", "March", "April", "May", "June", "July", "August", "September",
    "October", "November", "December"];
  const C_HARM = "#2a78d6", C_NAIVE = "#eb6834", C_MODIS = "#199e70";
  const CLASS = {
    "-2": ["#1c5cab", "Much quieter (under a third of normal)"],
    "-1": ["#86b6ef", "Quieter"],
    "1": ["#f0a09a", "More active"],
    "2": ["#c4302b", "Much more active (over 3 times normal)"],
  };
  const SHIFT = {
    "2": ["#c4302b", "Season got longer"],
    "1": ["#f0a09a", "Same length, starts earlier"],
    "-1": ["#86b6ef", "Same length, starts later"],
    "-2": ["#1c5cab", "Season got shorter"],
  };

  const $ = (id) => document.getElementById(id);
  const cache = {};
  let region = "greece", mode = "season", year = null, d = null, map = null, layer = null, outline = null;

  const fmt = (x) => Math.round(x).toLocaleString("en-US");
  const pct = (x) => Math.round(100 * x) + "%";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const ordinal = (n) => n + ((n % 100 >= 10 && n % 100 <= 20) ? "th" : ({ 1: "st", 2: "nd", 3: "rd" }[n % 10] || "th"));

  function vsNormal(v, normal) {
    if (!(normal > 0)) return "no normal level to compare with";
    const p = 100 * (v / normal - 1);
    if (Math.abs(p) < 5) return "about normal";
    return Math.round(Math.abs(p)) + "% " + (p > 0 ? "busier" : "quieter") + " than normal";
  }

  function getJSON(name) {
    if (!cache[name]) cache[name] = fetch(DATA + name + ".json").then((r) => {
      if (!r.ok) throw new Error(name);
      return r.json();
    });
    return cache[name];
  }

  // ------------------------------------------------------------ text
  function renderAnswer() {
    const f = d.facts, L = d.seasons[year];
    const area = d.name;
    $("fs-title").textContent = area + ": the fire season runs " + f.span_long;
    let ans = "That window holds <strong>" + pct(f.share) + " of a normal year's fire activity</strong>. " +
      "The busiest month is " + ML[f.busiest - 1] + ".";
    if (L) ans += " The " + (L.is_latest ? "last full" : "selected") + " season (" + esc(L.label) + ") was <strong>" + esc(L.vs) + "</strong>.";
    if (d.small_fire_note) ans += " " + esc(d.small_fire_note);
    $("fs-ans").innerHTML = ans;
    $("fs-rel").textContent = d.reliability;

    const items = [];
    const shares = f.peak.map((m) => M[m - 1] + " " + pct(f.month_share[m])).join(", ");
    items.push("<strong>When to staff up: " + f.span + ".</strong> Share of a normal year's fire activity by month: " +
      shares + ". Together " + pct(f.share) + ".");
    if (L) {
      items.push("<strong>" + (L.is_latest ? "Last full" : "Selected") + " season (" + esc(L.label) + "): " + fmt(L.value) +
        " fire detections</strong>, " + esc(L.vs) + " (" + fmt(L.normal) + " in a normal season, " + esc(L.hist) +
        "). It was the " + (L.rank > 1 ? ordinal(L.rank) + " " : "") + "busiest of " + L.n + " seasons." +
        (L.caveat ? ' <span class="prelim">' + d.prelim_year + ": preliminary.</span>" : ""));
    }
    if (d.shift) {
      items.push("<strong>Has the season moved?</strong> " + d.shift.p1 + ": " + d.shift.w1 + ". " + d.shift.p2 + ": " +
        d.shift.w2 + ". " + esc(d.shift.verdict));
    }
    const h = d.headline;
    if (h.viirs_x != null && h.inflation != null) {
      items.push("<strong>Why not just count raw satellite detections?</strong> A sharper satellite joined in 2018 and " +
        "reports about " + h.inflation.toFixed(1) + " times as many detections for the same fires. Raw counts make a " +
        "normal year in " + h.post + " look like " + h.viirs_x.toFixed(2) + "× the " + h.pre + " level. Counted the " +
        "same way throughout, it is " + h.harm_x.toFixed(2) + "×. All numbers on this page are counted the same way throughout.");
    }
    $("fs-brief").innerHTML = items.map((x) => "<li>" + x + "</li>").join("");
  }

  // ------------------------------------------------------------ map
  function lastDay() {
    const p = d.calendar.last_data_day.split("-").map(Number);
    return { y: p[0], m: p[1], d: p[2] };
  }

  async function renderMap() {
    if (!window.L) return;
    if (!map) {
      map = L.map("fs-map", { scrollWheelZoom: false, preferCanvas: true, zoomSnap: 0.25 });
      const esri = "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_";
      L.tileLayer(esri + "Base/MapServer/tile/{z}/{y}/{x}", {
        attribution: "Esri, HERE, Garmin, © OpenStreetMap contributors; boundaries: Natural Earth",
        opacity: 0.45, maxZoom: 13,
      }).addTo(map);
      map.createPane("labels");
      map.getPane("labels").style.zIndex = 650;
      map.getPane("labels").style.pointerEvents = "none";
      L.tileLayer(esri + "Reference/MapServer/tile/{z}/{y}/{x}", { pane: "labels", opacity: 0.8, maxZoom: 13 }).addTo(map);
      map.on("focus", () => map.scrollWheelZoom.enable());
      map.on("blur", () => map.scrollWheelZoom.disable());
    }
    let cells, stats, rawHi, styles = CLASS, what, tip;
    const ld = lastDay();
    const rng = "1–" + ld.d + " " + M[ld.m - 1];
    const SQ = Math.round(d.fine * 111);
    if (mode === "season") {
      const all = await getJSON(region + "-seasonmaps");
      const L0 = d.seasons[year];
      cells = all[year] || []; stats = L0.stats; rawHi = L0.raw_hi;
      what = "Each square (about " + SQ + " km) compares the " + L0.label + " fire season with a normal season for that same square (the middle value of all its other years).";
      tip = (c) => CLASS[c[2]][1] + ". " + L0.label + ": " + fmt(c[3]) + " fire detections; normal: " + fmt(c[4]);
    } else if (mode === "mtd") {
      cells = d.maps.mtd.cells; stats = d.maps.mtd.stats; rawHi = d.maps.mtd.raw_hi;
      what = "Each square (about " + SQ + " km) compares fire activity in " + rng + " " + ld.y + " with the same days in earlier years." +
        (ld.y >= d.prelim_year ? " " + ld.y + ": preliminary." : "");
      tip = (c) => CLASS[c[2]][1] + ". " + rng + " " + ld.y + ": " + fmt(c[3]) + " fire detections; normal: " + fmt(c[4]);
    } else {
      cells = d.maps.shift.cells; stats = d.maps.shift.stats; rawHi = d.maps.shift.raw_hi; styles = SHIFT;
      const p1 = d.shift ? d.shift.p1 : "2001–2012", p2 = d.shift ? d.shift.p2 : "2013–2025";
      what = "Each square (about " + SQ + " km) compares when the fire season started and how long it lasted in " + p2 +
        " against " + p1 + ". A change is shown only if it is at least one month and unlikely to be chance.";
      tip = (c) => SHIFT[c[2]][1] + ". " + c[3];
    }

    $("fs-legend").innerHTML = Object.keys(styles).sort((a, b) => b - a)
      .map((k) => '<span><i style="background:' + styles[k][0] + '"></i>' + styles[k][1] + "</span>").join("") +
      '<span class="muted">No colour: ' + (mode === "shift" ? "no clear change" : "about normal") + ", or not enough to judge</span>";

    if (layer) layer.remove();
    if (outline) outline.remove();
    const f = d.fine, renderer = L.canvas({ padding: 0.3 });
    layer = L.layerGroup(cells.map((c) => {
      const la = c[0] * f, lo = c[1] * f, col = styles[c[2]][0];
      return L.rectangle([[la, lo], [la + f, lo + f]], {
        renderer, color: col, weight: 0.6, opacity: 0.95, fillColor: col, fillOpacity: 0.95,
      }).bindTooltip(esc(tip(c)), { sticky: true });
    })).addTo(map);
    if (d.outline) {
      outline = L.geoJSON(d.outline, { interactive: false, style: { color: "#55544f", weight: 1, opacity: 0.9, fill: false } }).addTo(map);
    } else {
      const b = d.box;
      outline = L.rectangle([[b[0], b[2]], [b[1], b[3]]], { interactive: false, color: "#55544f", weight: 1, fill: false }).addTo(map);
    }
    const e = d.extent;
    if (!renderMap.fitted || renderMap.fitted !== region) {
      map.fitBounds([[e[0], e[2]], [e[1], e[3]]], { padding: [8, 8] });
      renderMap.fitted = region;
    }

    const words = mode === "shift"
      ? ["show a longer or earlier season", "a shorter or later season", "no clear change"]
      : ["look more active than normal", "quieter than normal", "about normal"];
    let summary;
    if (stats && stats.known) {
      summary = "Of " + fmt(stats.known) + " squares with enough history, <strong>" + pct(stats.hi) + " " + words[0] + "</strong>, " +
        pct(stats.lo) + " " + words[1] + " and " + pct(1 - stats.hi - stats.lo) + " " + words[2] + ".";
      if (rawHi != null) summary += " <strong>Without correction " + pct(rawHi) + " of squares " + words[0] + "; corrected " + pct(stats.hi) + ".</strong>";
    } else {
      summary = "No squares have enough history for this view.";
    }
    const skip = stats ? stats.skip : 0, lowq = stats ? stats.lowq : 0;
    $("fs-map-cap").innerHTML = esc(what) + " " + summary + " Not drawn: " + fmt(skip) + " squares with too little history" +
      (lowq ? " and " + fmt(lowq) + " where reliability is low" : "") + ".";
  }

  // ------------------------------------------------------------ calendar
  const INFERNO = [[0, "#000004"], [0.13, "#1b0c41"], [0.25, "#4a0c6b"], [0.38, "#781c6d"], [0.5, "#a52c60"],
    [0.63, "#cf4446"], [0.75, "#ed6925"], [0.88, "#fb9b06"], [0.94, "#f7d13d"], [1, "#fcffa4"]];
  function inferno(t) {
    t = Math.max(0, Math.min(1, t));
    for (let i = 1; i < INFERNO.length; i++) {
      if (t <= INFERNO[i][0]) {
        const [t0, c0] = INFERNO[i - 1], [t1, c1] = INFERNO[i];
        const k = (t - t0) / (t1 - t0);
        const a = parseInt(c0.slice(1), 16), b = parseInt(c1.slice(1), 16);
        const ch = (s) => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k);
        return "rgb(" + ch(16) + "," + ch(8) + "," + ch(0) + ")";
      }
    }
    return INFERNO[INFERNO.length - 1][1];
  }

  function renderCalendar() {
    const idx = {};
    d.months.forEach((m, i) => { idx[m] = i; });
    const y0 = +d.months[0].slice(0, 4), y1 = +d.months[d.months.length - 1].slice(0, 4);
    const zmax = Math.max(10, ...d.harmonized);
    const lz = Math.log10(1 + zmax);
    const cw = 44, ch = 20, gap = 2, left = 44, top = 22, legendW = 120;
    const W = left + 12 * cw + 24 + legendW, H = top + (y1 - y0 + 1) * ch + 6;
    let s = '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Calendar of monthly fire detections in ' + esc(d.name) + ', ' + y0 + " to " + y1 + '">';
    M.forEach((m, i) => { s += '<text x="' + (left + i * cw + cw / 2) + '" y="14" font-size="11" text-anchor="middle" fill="#5A6578">' + m + "</text>"; });
    let nAnom = 0;
    for (let y = y0; y <= y1; y++) {
      const ry = top + (y - y0) * ch;
      s += '<text x="' + (left - 8) + '" y="' + (ry + ch / 2 + 4) + '" font-size="11" text-anchor="end" fill="#5A6578">' + y + "</text>";
      for (let m = 1; m <= 12; m++) {
        const key = y + "-" + String(m).padStart(2, "0");
        const i = idx[key];
        if (i === undefined) continue;
        const v = d.harmonized[i];
        const x = left + (m - 1) * cw;
        const fill = inferno(Math.log10(1 + v) / lz);
        const label = M[m - 1] + " " + y + ": " + fmt(v) + " fire detections" + (d.partial[i] ? " so far" : "") + (d.anomaly[i] ? ", unusually active" : "");
        s += '<rect x="' + (x + gap / 2) + '" y="' + (ry + gap / 2) + '" width="' + (cw - gap) + '" height="' + (ch - gap) + '" fill="' + fill + '" rx="2"><title>' + label + "</title></rect>";
        if (d.anomaly[i]) {
          nAnom++;
          s += '<rect x="' + (x + 3) + '" y="' + (ry + 3) + '" width="' + (cw - 6) + '" height="' + (ch - 6) + '" fill="none" stroke="#0b1c24" stroke-width="3.5" rx="2" pointer-events="none"/>';
          s += '<rect x="' + (x + 3) + '" y="' + (ry + 3) + '" width="' + (cw - 6) + '" height="' + (ch - 6) + '" fill="none" stroke="#35e6ff" stroke-width="2" rx="2" pointer-events="none"/>';
        }
        if (d.partial[i]) {
          const bright = Math.log10(1 + v) > 0.6 * lz;
          s += '<text x="' + (x + cw / 2) + '" y="' + (ry + ch / 2 + 3) + '" font-size="9" text-anchor="middle" fill="' + (bright ? "#111" : "#fff") + '" pointer-events="none">so far</text>';
        }
      }
    }
    // colour legend
    const lx = left + 12 * cw + 28, ly = top, lh = Math.min(200, H - top - 10);
    s += '<defs><linearGradient id="fs-grad" x1="0" y1="1" x2="0" y2="0">' +
      INFERNO.map(([t, c]) => '<stop offset="' + t + '" stop-color="' + c + '"/>').join("") + "</linearGradient></defs>";
    s += '<rect x="' + lx + '" y="' + ly + '" width="12" height="' + lh + '" fill="url(#fs-grad)" rx="2"/>';
    s += '<text x="' + lx + '" y="' + (ly - 8) + '" font-size="11" fill="#5A6578">Fire detections</text>';
    for (let t = 0; t <= 6; t++) {
      const v = Math.pow(10, t);
      if (v > zmax * 3) break;
      const ty = ly + lh - (Math.log10(1 + v) / lz) * lh;
      if (ty < ly - 2) break;
      s += '<line x1="' + (lx + 12) + '" x2="' + (lx + 16) + '" y1="' + ty + '" y2="' + ty + '" stroke="#5A6578"/>';
      s += '<text x="' + (lx + 20) + '" y="' + (ty + 4) + '" font-size="11" fill="#5A6578">' + fmt(v) + "</text>";
    }
    s += "</svg>";
    $("fs-cal").innerHTML = s;
    $("fs-cal-cap").innerHTML = "Each square is one month; brighter means more fire activity (each colour step is ten times more). " +
      "<strong>Squares outlined in light blue were unusually active for that time of year</strong> (" + nAnom + " in total). Hover a square for the number.";
  }

  // ------------------------------------------------------------ right now
  function renderNow() {
    const n = d.now, ld = lastDay();
    const lm = n.last_month.split("-").map(Number);
    const tile = (label, v, normal, help) => {
      let delta = "";
      if (normal > 0) {
        const p = Math.round(100 * (v / normal - 1));
        delta = '<em class="' + (p > 0 ? "up" : "down") + '">' + (p > 0 ? "+" : "") + p + "% vs normal (" + fmt(normal) + ")</em>";
      }
      return '<div class="fs-metric"><span>' + label + "</span><strong>" + fmt(v) + "</strong>" + delta +
        '<span style="margin-top:6px">' + help + "</span></div>";
    };
    $("fs-now").innerHTML =
      tile("This month so far (1–" + ld.d + " " + M[ld.m - 1] + " " + ld.y + ")", n.mtd, n.mtd_normal,
        "Compared with the same days in " + n.mtd_from + "–" + n.mtd_to + ". The latest day may be incomplete." +
        (ld.y >= d.prelim_year ? " " + ld.y + ": preliminary." : "")) +
      tile("Last full month (" + M[lm[1] - 1] + " " + lm[0] + ")", n.last_value, n.last_normal,
        "Compared with the same month in earlier years.");
  }

  // ------------------------------------------------------------ yearly chart
  function renderYears() {
    const years = {};
    d.months.forEach((m, i) => {
      const y = +m.slice(0, 4);
      years[y] = years[y] || { n: 0, naive: 0, harm: 0, modis: 0 };
      if (!d.partial[i]) years[y].n++;
      years[y].naive += d.naive[i]; years[y].harm += d.harmonized[i]; years[y].modis += d.modis[i];
    });
    const ys = Object.keys(years).map(Number).filter((y) => years[y].n === 12);
    const max = Math.max(...ys.map((y) => Math.max(years[y].naive, years[y].harm, years[y].modis)));
    const W = 760, H = 300, l = 56, r = 16, t = 16, b = 30;
    const X = (y) => l + (y - ys[0]) / (ys[ys.length - 1] - ys[0]) * (W - l - r);
    const Y = (v) => t + (1 - v / max) * (H - t - b);
    const step = Math.pow(10, Math.floor(Math.log10(max))) * (max / Math.pow(10, Math.floor(Math.log10(max))) > 4 ? 1 : 0.5);
    let s = '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Fire detections per year in ' + esc(d.name) + ', raw against corrected">';
    for (let v = 0; v <= max; v += step) {
      s += '<line x1="' + l + '" x2="' + (W - r) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" stroke="#E6EDF8"/>';
      s += '<text x="' + (l - 8) + '" y="' + (Y(v) + 4) + '" font-size="11" text-anchor="end" fill="#5A6578">' + fmt(v) + "</text>";
    }
    ys.forEach((y) => { if (y % 4 === 1) s += '<text x="' + X(y) + '" y="' + (H - 10) + '" font-size="11" text-anchor="middle" fill="#5A6578">' + y + "</text>"; });
    const x18 = X(2018);
    s += '<line x1="' + x18 + '" x2="' + x18 + '" y1="' + t + '" y2="' + (H - b) + '" stroke="#5A6578" stroke-dasharray="3 3"/>';
    s += '<text x="' + (x18 + 6) + '" y="' + (t + 12) + '" font-size="11" fill="#5A6578">VIIRS joins</text>';
    const line = (k, c, w) => '<polyline fill="none" stroke="' + c + '" stroke-width="' + w + '" stroke-linejoin="round" points="' +
      ys.map((y) => X(y).toFixed(1) + "," + Y(years[y][k]).toFixed(1)).join(" ") + '"/>';
    s += line("modis", C_MODIS, 2) + line("naive", C_NAIVE, 2.5) + line("harm", C_HARM, 2.5);
    ys.forEach((y) => {
      s += '<rect x="' + (X(y) - 8) + '" y="' + t + '" width="16" height="' + (H - t - b) + '" fill="transparent"><title>' + y +
        "\nGlued together: " + fmt(years[y].naive) + "\nCorrected: " + fmt(years[y].harm) + "\nOlder satellite only: " + fmt(years[y].modis) + "</title></rect>";
    });
    s += "</svg>";
    $("fs-years").innerHTML = s;
    $("fs-years-legend").innerHTML =
      '<span><i class="line" style="background:' + C_NAIVE + '"></i>Records glued together</span>' +
      '<span><i class="line" style="background:' + C_HARM + '"></i>Corrected (FireSeason)</span>' +
      '<span><i class="line" style="background:' + C_MODIS + '"></i>Older satellite only (MODIS)</span>';
  }

  // ------------------------------------------------------------ downloads
  function download(name, text, type) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  $("fs-csv").addEventListener("click", () => {
    if (!d) return;
    const ov = d.calendar.overlap_start, nrt = d.calendar.nrt_start;
    const rows = ["month,modis,viirs,naive,harmonized,in_overlap,is_nrt,is_partial"];
    d.months.forEach((m, i) => rows.push([m, d.modis[i], d.viirs[i], d.naive[i], d.harmonized[i],
      m >= ov, nrt ? m >= nrt : false, d.partial[i]].join(",")));
    download("harmonized_monthly_" + region + ".csv", rows.join("\n") + "\n", "text/csv");
  });

  $("fs-profile").addEventListener("click", async () => {
    if (!d) return;
    const p = await getJSON(region + "-profiles");
    if (p[year]) download("fire_profile_" + region + ".html", p[year], "text/html");
  });

  // ------------------------------------------------------------ state
  function setChecked(group, attr, value) {
    group.querySelectorAll("button").forEach((b) => b.setAttribute("aria-checked", String(b.dataset[attr] === value)));
  }

  async function load(r) {
    region = r;
    setChecked($("fs-region"), "region", r);
    $("fs-loading").hidden = false;
    try {
      d = await getJSON(r);
    } catch (e) {
      $("fs-loading").textContent = "Could not load the data. Try reloading the page.";
      return;
    }
    const sel = $("fs-year");
    const seasons = d.facts.seasons.filter((y) => d.seasons[y]);
    sel.innerHTML = seasons.slice().reverse().map((y) => "<option>" + y + "</option>").join("");
    year = String(seasons[seasons.length - 1]);
    sel.value = year;
    $("fs-loading").hidden = true;
    $("fs-body").hidden = false;
    $("fs-until").textContent = (() => { const ld = lastDay(); return ld.d + " " + ML[ld.m - 1] + " " + ld.y; })();
    renderAnswer();
    renderCalendar();
    renderNow();
    renderYears();
    if (map) map.invalidateSize();
    renderMap();
    history.replaceState(null, "", "?region=" + r);
  }

  $("fs-region").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (b && b.dataset.region !== region) load(b.dataset.region);
  });
  $("fs-mode").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || b.dataset.mode === mode) return;
    mode = b.dataset.mode;
    setChecked($("fs-mode"), "mode", mode);
    renderMap();
  });
  $("fs-year").addEventListener("change", (e) => {
    year = e.target.value;
    renderAnswer();
    if (mode === "season") renderMap();
  });

  const start = new URLSearchParams(location.search).get("region");
  load(["greece", "california", "europe", "usa"].includes(start) ? start : "greece");
})();
