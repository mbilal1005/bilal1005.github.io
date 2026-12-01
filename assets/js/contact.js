(function () {
  const form = document.getElementById("contact-form");
  if (!form) return;
  const status = document.getElementById("c-status");
  const send = document.getElementById("c-send");
  const key = form.dataset.key;

  function say(text, err) {
    status.textContent = text;
    status.className = "form-status" + (err ? " err" : "");
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!key) {
      say("The form isn't connected yet. Please reach me on LinkedIn for now.", true);
      return;
    }
    if (form.botcheck.checked) return;
    const data = Object.fromEntries(new FormData(form));
    data.access_key = key;
    delete data.botcheck;
    send.disabled = true;
    say("Sending…");
    try {
      const r = await fetch("https://api.web3forms.com/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(data),
      });
      const out = await r.json();
      if (!r.ok || !out.success) throw new Error(out.message || "failed");
      form.reset();
      say("Thanks! Your message is on its way.");
    } catch (err) {
      say("Something went wrong and the message wasn't sent. Please try again in a moment, or reach me on LinkedIn.", true);
    } finally {
      send.disabled = false;
    }
  });
})();
