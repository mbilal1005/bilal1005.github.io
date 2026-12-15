(function () {
  var root = document.getElementById("parcel");
  if (!root) return;
  var $ = function (id) { return document.getElementById(id); };
  var air = $("pk-air"), road = $("pk-road"), box = $("pk-box"), stamp = $("pk-stamp");
  var track = $("pk-track"), countEl = $("pk-count"), again = $("pk-again");
  var COUNTER = "https://abacus.jasoncameron.dev";
  var NS = "bilalhussain-no", KEY = "packages";
  var still = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var playing = false, counted = null;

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

  function count() {
    if (counted) return counted;
    var seen = false;
    try { seen = sessionStorage.getItem("pk-seen") === "1"; } catch (e) {}
    var url = COUNTER + (seen ? "/get/" : "/hit/") + NS + "/" + KEY;
    counted = fetch(url).then(function (r) { return r.json(); }).then(function (d) {
      try { sessionStorage.setItem("pk-seen", "1"); } catch (e) {}
      return d && typeof d.value === "number" ? d.value : null;
    }).catch(function () { return null; });
    return counted;
  }

  async function run() {
    if (playing) return;
    playing = true;
    again.hidden = true;
    countEl.textContent = "";
    reset();
    var n = count();

    stops[0].classList.add("done");
    addLine(clock(0), "Picked up in Shenzhen");
    await pause(500);
    addLine(clock(0), "On a flight to Norway");
    await tween(2200, function (k) { place(air, ease(k)); });
    air.classList.add("done"); stops[1].classList.add("done");

    addLine(clock(1), "Arrived at customs in Oslo");
    await pause(700);
    await tween(300, function (k) { setStamp(1.8 - .8 * k, k); });
    addLine(clock(1), "Checked by Bilal. Nothing to declare.");
    await pause(900);

    addLine(clock(2), "Out for delivery");
    await tween(1700, function (k) { place(road, ease(k)); });
    road.classList.add("done"); stops[2].classList.add("done");
    addLine(clock(2), "Delivered");

    var value = await n;
    if (value) {
      countEl.innerHTML = "Package no. <strong></strong> delivered to this site";
      countEl.querySelector("strong").textContent = value.toLocaleString("en").replace(/,/g, " ");
    } else {
      countEl.textContent = "Your package has been delivered";
    }
    again.hidden = false;
    playing = false;
  }

  again.addEventListener("click", run);
  reset();

  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      if (entries[0].isIntersecting) { io.disconnect(); run(); }
    }, { threshold: .4 });
    io.observe(root);
  } else run();
})();
