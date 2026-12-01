(function () {
  const root = document.getElementById("puzzle");
  if (!root) return;

  const $ = (id) => document.getElementById(id);
  const boardEl = $("pz-board"), statusEl = $("pz-status"), promoEl = $("pz-promo");
  const FILES = "abcdefgh";
  const THEMES = {
    mateIn1: "Mate in 1", mateIn2: "Mate in 2", mateIn3: "Mate in 3",
    fork: "Find the fork", pin: "Use the pin", skewer: "Find the skewer",
    discoveredAttack: "Discovered attack", sacrifice: "There's a sacrifice",
    hangingPiece: "Something is hanging", trappedPiece: "Trap a piece",
    deflection: "Deflection", attraction: "Attraction", promotion: "Promotion",
    backRankMate: "Back-rank mate", endgame: "Endgame",
  };

  let puzzle, board, turn, step, playerColor, selected, lastMove, done, busy;

  function parseFen(fen) {
    const [placement, side, castling, ep] = fen.split(" ");
    const b = {};
    placement.split("/").forEach((row, i) => {
      let f = 0;
      for (const ch of row) {
        if (/\d/.test(ch)) { f += +ch; continue; }
        const color = ch === ch.toUpperCase() ? "w" : "b";
        b[FILES[f] + (8 - i)] = color + ch.toUpperCase();
        f++;
      }
    });
    return { b, side, castling, ep };
  }

  function apply(uci) {
    const from = uci.slice(0, 2), to = uci.slice(2, 4), promo = uci[4];
    const piece = board[from];
    if (!piece) return;
    // castling moves the rook too
    if (piece[1] === "K" && Math.abs(FILES.indexOf(from[0]) - FILES.indexOf(to[0])) === 2) {
      const rank = from[1];
      const kingSide = to[0] === "g";
      const rFrom = (kingSide ? "h" : "a") + rank, rTo = (kingSide ? "f" : "d") + rank;
      board[rTo] = board[rFrom];
      delete board[rFrom];
    }
    // en passant: a pawn moving diagonally to an empty square
    if (piece[1] === "P" && from[0] !== to[0] && !board[to]) delete board[to[0] + from[1]];
    delete board[from];
    board[to] = promo ? piece[0] + promo.toUpperCase() : piece;
    lastMove = [from, to];
    turn = turn === "w" ? "b" : "w";
  }

  function squares() {
    const ranks = playerColor === "w" ? [8, 7, 6, 5, 4, 3, 2, 1] : [1, 2, 3, 4, 5, 6, 7, 8];
    const files = playerColor === "w" ? FILES.split("") : FILES.split("").reverse();
    const out = [];
    ranks.forEach((r, ri) => files.forEach((f, fi) => out.push({ sq: f + r, ri, fi })));
    return out;
  }

  function render(hint) {
    boardEl.innerHTML = "";
    for (const { sq, ri, fi } of squares()) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "sq" + ((FILES.indexOf(sq[0]) + +sq[1]) % 2 === 0 ? " dark" : "");
      if (lastMove && lastMove.includes(sq)) btn.classList.add("last");
      if (selected === sq) btn.classList.add("sel");
      if (hint === sq) btn.classList.add("hint");
      const p = board[sq];
      btn.setAttribute("aria-label", sq + (p ? " " + (p[0] === "w" ? "white " : "black ") + NAMES[p[1]] : ""));
      if (p) {
        const img = document.createElement("img");
        img.src = "/assets/pieces/" + p + ".svg";
        img.alt = "";
        btn.appendChild(img);
      }
      if (fi === 0) btn.insertAdjacentHTML("beforeend", '<span class="coord r">' + sq[1] + "</span>");
      if (ri === 7) btn.insertAdjacentHTML("beforeend", '<span class="coord f">' + sq[0] + "</span>");
      btn.addEventListener("click", () => onSquare(sq));
      boardEl.appendChild(btn);
    }
  }
  const NAMES = { P: "pawn", N: "knight", B: "bishop", R: "rook", Q: "queen", K: "king" };

  function say(text, kind) {
    statusEl.textContent = text;
    statusEl.className = "status" + (kind ? " " + kind : "");
  }

  function expected() { return puzzle.moves[step]; }

  function onSquare(sq) {
    if (done || busy || turn !== playerColor) return;
    const p = board[sq];
    if (p && p[0] === playerColor) { selected = sq; promoEl.hidden = true; render(); return; }
    if (!selected) return;
    const piece = board[selected];
    const lastRank = playerColor === "w" ? "8" : "1";
    if (piece[1] === "P" && sq[1] === lastRank) { askPromotion(selected, sq); return; }
    tryMove(selected + sq);
  }

  function askPromotion(from, to) {
    promoEl.innerHTML = "";
    for (const k of ["q", "r", "b", "n"]) {
      const b = document.createElement("button");
      b.type = "button";
      b.setAttribute("aria-label", "Promote to " + NAMES[k.toUpperCase()]);
      b.innerHTML = '<img alt="" src="/assets/pieces/' + playerColor + k.toUpperCase() + '.svg">';
      b.addEventListener("click", () => { promoEl.hidden = true; tryMove(from + to + k); });
      promoEl.appendChild(b);
    }
    promoEl.hidden = false;
  }

  function tryMove(uci) {
    selected = null;
    if (uci === expected()) {
      apply(uci);
      step++;
      if (step >= puzzle.moves.length) {
        done = true;
        say("Solved! Come back tomorrow for a new one.", "good");
        render();
        return;
      }
      say("Good move. Keep going.", "good");
      render();
      busy = true;
      setTimeout(() => { apply(expected()); step++; busy = false; render(); }, 450);
    } else {
      say("Not that one. Try again.", "bad");
      render();
    }
  }

  function start() {
    const s = parseFen(puzzle.fen);
    board = s.b; turn = s.side; step = 0; selected = null; lastMove = null; done = false; busy = false;
    playerColor = turn === "w" ? "b" : "w";
    promoEl.hidden = true;
    say("");
    render();
    busy = true;
    setTimeout(() => { apply(expected()); step = 1; busy = false; render(); }, 500);
  }

  function showSolution() {
    if (busy) return;
    selected = null;
    busy = true;
    const next = () => {
      if (step >= puzzle.moves.length) {
        busy = false; done = true;
        say("That's the solution.");
        render();
        return;
      }
      apply(expected()); step++; render();
      setTimeout(next, 650);
    };
    next();
  }

  function title(themes, nPlayer) {
    const list = themes.split(" ");
    for (const t of ["mateIn1", "mateIn2", "mateIn3"]) if (list.includes(t)) return THEMES[t];
    for (const t of list) if (THEMES[t] && t !== "endgame") return THEMES[t];
    return nPlayer === 1 ? "Find the best move" : "Find the best line";
  }

  fetch("/assets/data/puzzles.json")
    .then((r) => r.json())
    .then((all) => {
      const now = new Date();
      const day = Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000);
      const [id, fen, moves, rating, themes] = all[day % all.length];
      puzzle = { id, fen, moves: moves.split(" "), rating, themes };
      const side = parseFen(fen).side === "w" ? "Black" : "White";
      $("pz-title").textContent = title(themes, Math.floor(puzzle.moves.length / 2));
      $("pz-move").innerHTML = side + " to move · rated " + rating +
        ' · <a href="https://lichess.org/training/' + id + '">puzzle ' + id + "</a>";
      $("pz-hint").addEventListener("click", () => {
        if (done || busy || turn !== playerColor) return;
        selected = null;
        render(expected().slice(0, 2));
        say("Look at the highlighted piece.");
      });
      $("pz-reset").addEventListener("click", () => { if (!busy) start(); });
      $("pz-show").addEventListener("click", showSolution);
      start();
    })
    .catch(() => { root.closest("section").hidden = true; });
})();
