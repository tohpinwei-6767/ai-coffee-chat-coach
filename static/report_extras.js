/* Report extras powered by ElevenLabs (kept out of report.js so the core report stays simple).
 *  - Spoken report card: a coach voice reads the top takeaways + the one fix (script built from the verified report).
 *  - ElevenLabs second opinion: ElevenLabs' own post-call analysis. Shown separately and never used for the score.
 *  - How you sounded: speaking pace, filler words, hesitations from ElevenLabs Scribe ("Not measured" if unavailable).
 * Everything degrades to a labelled, silent version without an ElevenLabs key. NOT LIVE-TESTED.
 */
window.ReportExtras = (() => {
  const id = (r) => (r.is_sample ? "sample" : r.session_id);

  function coachHtml() {
    return `<section class="flat coach-out" id="coachCard">
      <h2 class="display">Hear it from the coach</h2>
      <div class="coach-actions"><button class="coach-play" id="coachPlay" disabled>Play the debrief</button><span class="coach-msg" id="coachMsg"></span></div>
      <details class="coach-read"><summary>Read it instead</summary><p id="coachScript">Loading the script…</p></details>
    </section>`;
  }

  async function mountCoach(r) {
    const sid = id(r);
    let card;
    try { card = await api(`/api/report/${sid}/coach`, { speak: false }); }
    catch (e) { $("coachScript").textContent = "Couldn't build the coach script: " + e.message; return; }
    $("coachScript").textContent = (card.script || "").replace(/\[[a-z ]+\]\s*/gi, "");   // the audio tags are for the voice, not the eye
    const noKey = !card.live && /SAMPLE/.test(card.label);
    $("coachMsg").textContent = noKey ? "Sample script. The voice plays once the ElevenLabs key is in." : "About thirty seconds, spoken.";
    const btn = $("coachPlay");
    btn.disabled = noKey;
    let audio = card.audio_b64 ? new Audio("data:audio/mpeg;base64," + card.audio_b64) : null;
    btn.onclick = async () => {
      if (audio) { audio.currentTime = 0; audio.play(); return; }
      btn.disabled = true; $("coachMsg").textContent = "Making the audio…";
      try {
        const res = await api(`/api/report/${sid}/coach`, { speak: true });
        $("coachMsg").textContent = "";
        if (res.audio_b64) { audio = new Audio("data:audio/mpeg;base64," + res.audio_b64); audio.play(); }
      } catch (e) { $("coachMsg").textContent = e.message; }
      finally { btn.disabled = false; }
    };
  }

  // ---------- ElevenLabs second opinion ----------
  const RESULT = { success: ["✓", "ok"], failure: ["✗", "bad"], unknown: ["?", "na"] };
  function secondOpinionHtml() {
    return `<section class="flat el-opinion" id="elOpinion">
      <h2 class="display">What ElevenLabs heard</h2>
      <div id="elBody" class="honest">Checking…</div>
      <p class="honest">ElevenLabs' own read of the call. It is not part of your score.</p>
    </section>`;
  }
  function opinionBody(d) {
    if (d.status === "unavailable") return `<p class="honest">Not available: ${esc(d.reason)}</p>`;
    if (d.status === "processing") return `<p class="honest">${esc(d.reason)}</p><button class="hear" id="elRetry">Check again</button>`;
    const crit = (d.criteria || []).map((c) => { const [icon, cls] = RESULT[c.result] || RESULT.unknown;
      return `<li class="${cls}"><span class="mark">${icon}</span><span>${esc(c.name)}${c.rationale ? ` <span class="why">${esc(c.rationale)}</span>` : ""}</span></li>`; }).join("");
    const mood = d.sentiment && typeof d.sentiment === "object" && d.sentiment.overall_label ? String(d.sentiment.overall_label) : typeof d.sentiment === "string" ? d.sentiment : "";
    return `${d.summary ? `<p style="font-size:15px;margin:0 0 12px">${esc(d.summary)}</p>` : ""}
      ${crit ? `<ul class="el-list">${crit}</ul>` : ""}
      ${mood ? `<p class="honest">Mood of the call, as ElevenLabs read it: ${esc(mood)}.</p>` : ""}`;
  }
  async function mountOpinion(r, tries = 0) {
    let d;
    try { d = await api(`/api/report/${id(r)}/elevenlabs`, {}); }
    catch (e) { d = { status: "unavailable", reason: e.message }; }
    $("elBody").innerHTML = opinionBody(d);
    $("elRetry")?.addEventListener("click", () => { $("elBody").textContent = "Checking…"; mountOpinion(r, 0); });
    if (d.status === "processing" && tries < 6) setTimeout(() => $("elOpinion") && mountOpinion(r, tries + 1), 5000);
  }

  // ---------- speech metrics (Scribe) ----------
  function soundedHtml(a) {
    const tile = (v, label) => v == null ? `<div class="tile na"><b>—</b><span>${label}</span><small>Not measured</small></div>` : `<div class="tile"><b>${esc(String(v))}</b><span>${label}</span></div>`;
    return `<section class="flat"><h2 class="display">How you sounded</h2>
      <div class="tiles">${tile(a.speaking_pace_wpm, "words a minute")}${tile(a.filler_words, "filler words")}${tile(a.filler_per_100_words, "fillers per 100 words")}${tile(a.hesitations, "hesitations")}</div>
      <p class="honest">From your microphone. Accent and pronunciation are never measured or judged.</p></section>`;
  }

  function mount(r, el) {
    if (!el) return;
    el.innerHTML = (r.channel === "voice" ? soundedHtml(r.analytics || {}) : "") + coachHtml() + (r.channel === "voice" ? secondOpinionHtml() : "");
    mountCoach(r);
    if ($("elOpinion")) mountOpinion(r);
  }

  return { mount };
})();
