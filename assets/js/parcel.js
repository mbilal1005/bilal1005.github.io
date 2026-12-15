(function () {
  var root = document.getElementById("parcel");
  if (!root) return;
  var $ = function (id) { return document.getElementById(id); };
  var air = $("pk-air"), road = $("pk-road"), box = $("pk-box"), stamp = $("pk-stamp");
  var track = $("pk-track"), countEl = $("pk-count"), again = $("pk-again");
  var openBtn = $("pk-open"), body = $("pk-body"), sofar = $("pk-sofar"), scan = $("pk-scan");
  var ORIGINS = [
    { city: "Shenzhen", by: "flight" }, { city: "Guangzhou", by: "flight" },
    { city: "Yiwu", by: "flight" }, { city: "Hong Kong", by: "flight" },
    { city: "Seoul", by: "flight" }, { city: "Istanbul", by: "flight" },
    { city: "Venlo", by: "truck" }, { city: "Amsterdam", by: "flight" },
    { city: "Leipzig", by: "flight" }, { city: "Berlin", by: "truck" },
    { city: "Hamburg", by: "ferry" }, { city: "Jönköping", by: "truck" },
    { city: "Malmö", by: "truck" }, { city: "London", by: "flight" }
  ];
  var from = null;

  function pickOrigin() {
    var next;
    do { next = ORIGINS[Math.floor(Math.random() * ORIGINS.length)]; } while (from && next.city === from.city);
    from = next;
    $("pk-from").textContent = from.city;
    $("pk-from-intro").textContent = from.city;
  }

  var CONTENTS = [
    "a chess clock", "two phone cases", "a mechanical keyboard", "one pair of socks",
    "a Rubik's cube", "a USB-C cable (another one)", "a mousepad with a cat on it",
    "three rolls of tape", "a desk lamp", "a book about Java"
  ];
  var COUNTER = "https://abacus.jasoncameron.dev";
  var NS = "bilalhussain-no", KEY = "packages";
  var still = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var playing = false, sent = false;

  function clock(offsetMin) {
    var d = new Date(Date.now() + offsetMin * 60000);
    return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
  }

  function addLine(t, text) {
    var li = document.createElement("li");
    li.innerHTML = "<time></time><span></span>";
    li.firstChild.textContent = t;
    li.lastChild.textContent = text;
    track.appendChild(li);
  }

  var fmt = function (n) { return n.toLocaleString("en").replace(/,/g, " "); };

  function showTotal(v) {
    if (v === null || v === undefined) return;
    sofar.innerHTML = "<strong></strong> " + (v === 1 ? "package" : "packages") + " delivered so far";
    sofar.querySelector("strong").textContent = fmt(v);
  }

  function place(path, frac) {
    var p = path.getPointAtLength(path.getTotalLength() * frac);
    box.setAttribute("transform", "translate(" + p.x + " " + p.y + ")");
  }

  function setStamp(scale, opacity) {
    stamp.setAttribute("transform", "translate(320 40) rotate(-8) scale(" + scale + ")");
    stamp.style.opacity = opacity;
  }

  function tween(ms, fn) {
    return new Promise(function (done) {
      if (still) { fn(1); return done(); }
      var t0 = performance.now();
      (function step(now) {
        var k = Math.min(1, (now - t0) / ms);
        fn(k);
        if (k < 1) requestAnimationFrame(step); else done();
      })(t0);
    });
  }

  var ease = function (k) { return k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; };
  var pause = function (ms) { return new Promise(function (r) { setTimeout(r, still ? 0 : ms); }); };
  var stops = root.querySelectorAll(".stop");

  function reset() {
    track.innerHTML = "";
    air.classList.remove("done"); road.classList.remove("done");
    stops.forEach(function (s) { s.classList.remove("done"); });
    setStamp(1, 0);
    place(air, 0);
  }

  function ask(kind) {
    return fetch(COUNTER + "/" + kind + "/" + NS + "/" + KEY)
      .then(function (r) {
        if (r.status === 404 && kind === "get") return { value: 0 };
        return r.ok ? r.json() : null;
      })
      .then(function (d) { return d && typeof d.value === "number" ? d.value : null; })
      .catch(function () { return null; });
  }

  async function run() {
    if (playing) return;
    playing = true;
    again.hidden = true;
    countEl.textContent = "";
    if (sent) pickOrigin();
    sent = true;
    reset();
    var n = ask("hit");

    stops[0].classList.add("done");
    addLine(clock(0), "Picked up in " + from.city);
    await pause(500);
    addLine(clock(0), "On a " + from.by + " to Norway");
    await tween(2200, function (k) { place(air, ease(k)); });
    air.classList.add("done"); stops[1].classList.add("done");

    addLine(clock(1), "Arrived at customs in Oslo");
    await pause(500);
    addLine(clock(1), "Going through the scanner");
    scan.style.opacity = 1;
    await tween(1500, function (k) {
      var y = 58 + 24 * Math.abs(Math.sin(k * Math.PI * 2));
      scan.setAttribute("y1", y); scan.setAttribute("y2", y);
    });
    scan.style.opacity = 0;
    addLine(clock(1), "Opened for a closer look");
    await tween(700, function (k) {
      var x = 320 + Math.sin(k * Math.PI * 8) * 3 * (1 - k);
      box.setAttribute("transform", "translate(" + x + " 86)");
    });
    await pause(400);
    var what = CONTENTS[Math.floor(Math.random() * CONTENTS.length)];
    addLine(clock(2), "Contents: " + what + ". Checked by Bilal.");
    await tween(300, function (k) { setStamp(1.8 - .8 * k, k); });
    await pause(900);

    addLine(clock(3), "Out for delivery");
    await tween(1700, function (k) { place(road, ease(k)); });
    road.classList.add("done"); stops[2].classList.add("done");
    addLine(clock(3), "Delivered");

    var value = await n;
    if (value) {
      countEl.innerHTML = "Package no. <strong></strong> delivered to this site";
      countEl.querySelector("strong").textContent = fmt(value);
      showTotal(value);
    } else {
      countEl.textContent = "Your package has been delivered";
    }
    again.hidden = false;
    playing = false;
  }

  pickOrigin();
  again.addEventListener("click", run);
  openBtn.addEventListener("click", function () {
    openBtn.hidden = true;
    openBtn.setAttribute("aria-expanded", "true");
    body.hidden = false;
    run();
  });
  reset();

  ask("get").then(function (v) {
    showTotal(v);
  });

})();
