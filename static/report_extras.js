/* Report extras powered by ElevenLabs (kept out of report.js so the core report stays simple).
 *  - Spoken report card: a coach voice reads the top takeaways + the one fix (script built from the verified report).
 * Everything degrades to a labelled, silent version without an ElevenLabs key. NOT LIVE-TESTED.
 */
window.ReportExtras = (() => {
  const id = (r) => (r.is_sample ? "sample" : r.session_id);

  function coachHtml() {
    return `<section class="card coach" id="coachCard">
      <h2>🎧 Your coach, out loud</h2>
      <p class="muted small">A coach voice (ElevenLabs Text to Speech) reads your top takeaways and one fix. It only reads what this evidence-checked report says. No voice cloning.</p>
      <div id="coachBanner"></div>
      <blockquote class="coach-script" id="coachScript">Loading the script…</blockquote>
      <div class="coach-actions"><button class="primary" id="coachPlay" disabled>▶ Play coach</button><span class="muted small" id="coachMsg"></span></div>
    </section>`;
  }

  async function mountCoach(r) {
    const sid = id(r);
    let card;
    try { card = await api(`/api/report/${sid}/coach`, { speak: false }); }
    catch (e) { $("coachScript").textContent = "Couldn't build the coach script: " + e.message; return; }
    $("coachScript").innerHTML = tagHtml(card.script);
    const noKey = !card.live && /SAMPLE/.test(card.label);
    $("coachBanner").innerHTML = noKey ? `<div class="demo-banner">SAMPLE – voice plays live. ${esc(card.label.replace(/^SAMPLE – voice plays live ?/, ""))}</div>` : "";
    $("coachMsg").textContent = noKey ? "" : card.label;
    const btn = $("coachPlay");
    btn.disabled = noKey;
    let audio = card.audio_b64 ? new Audio("data:audio/mpeg;base64," + card.audio_b64) : null;
    btn.onclick = async () => {
      if (audio) { audio.currentTime = 0; audio.play(); return; }
      btn.disabled = true; $("coachMsg").textContent = "Generating the coach voice…";
      try {
        const res = await api(`/api/report/${sid}/coach`, { speak: true });
        $("coachMsg").textContent = res.label;
        if (res.audio_b64) { audio = new Audio("data:audio/mpeg;base64," + res.audio_b64); audio.play(); }
      } catch (e) { $("coachMsg").textContent = e.message; }
      finally { btn.disabled = false; }
    };
  }

  function mount(r, el) {
    if (!el) return;
    el.innerHTML = coachHtml();
    mountCoach(r);
  }

  return { mount };
})();
