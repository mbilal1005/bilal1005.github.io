(function () {
  const cv = document.getElementById("cv");
  if (!cv) return;
  const buttons = cv.querySelectorAll(".lang-switch button");

  function setLang(lang, push) {
    cv.dataset.lang = lang;
    document.documentElement.lang = lang === "no" ? "nb" : "en";
    buttons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.lang === lang)));
    if (push) history.replaceState(null, "", lang === "no" ? "?lang=no" : location.pathname);
  }

  buttons.forEach((b) => b.addEventListener("click", () => setLang(b.dataset.lang, true)));
  setLang(new URLSearchParams(location.search).get("lang") === "no" ? "no" : "en", false);

  document.getElementById("cv-pdf").addEventListener("click", () => {
    const old = document.title;
    // the browser uses the page title as the file name
    document.title = cv.dataset.lang === "no" ? "CV Bilal Hussain" : "Bilal Hussain CV";
    window.print();
    document.title = old;
  });
})();
