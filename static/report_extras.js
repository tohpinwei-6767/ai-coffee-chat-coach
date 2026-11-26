/* Report extras powered by ElevenLabs (kept out of report.js so the core report stays simple).
 *  - Spoken report card: a coach voice reads the top takeaways + the one fix (script built from the verified report).
 *  - ElevenLabs second opinion: ElevenLabs' own post-call analysis. Shown separately and never used for the score.
 *  - How you sounded: speaking pace, filler words, hesitations from ElevenLabs Scribe ("Not measured" if unavailable).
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

  // ---------- ElevenLabs second opinion ----------
  const RESULT = { success: ["✓", "ok"], failure: ["✗", "bad"], unknown: ["?", "na"] };
  function secondOpinionHtml() {
    return `<section class="card el-opinion" id="elOpinion">
      <h2>🔎 ElevenLabs second opinion</h2>
      <p class="muted small">ElevenLabs' own post-call analysis of this voice call (success evaluation + data collection). It is <b>not</b> used for your score and its judgements are <b>not quote-checked</b>. The Assessment Engine above is the only scorer.</p>
      <div id="elBody" class="muted small">Checking…</div>
    </section>`;
  }
  function opinionBody(d) {
    if (d.status === "unavailable") return `<p class="muted small">Not available: ${esc(d.reason)}</p>`;
    if (d.status === "processing") return `<p class="muted small">${esc(d.reason)}</p><button class="ghost" id="elRetry">Check again</button>`;
    const crit = (d.criteria || []).map((c) => { const [icon, cls] = RESULT[c.result] || RESULT.unknown;
      return `<li class="el-crit ${cls}"><b>${icon} ${esc(c.name)}</b>${c.rationale ? `<span class="muted small"> · ${esc(c.rationale)}</span>` : ""}</li>`; }).join("");
    const data = (d.data || []).map((x) => `<li><b>${esc(x.id.replace(/_/g, " "))}:</b> ${esc(x.value == null ? "—" : String(x.value))}</li>`).join("");
    const sentiment = d.sentiment == null ? "Not measured (turn on Sentiment analysis in the agent's Analysis tab)"
      : typeof d.sentiment === "object" ? JSON.stringify(d.sentiment).slice(0, 200) : String(d.sentiment);
    return `${d.summary ? `<p>${esc(d.summary)}</p>` : ""}
      ${crit ? `<h3>Success criteria</h3><ul class="el-list">${crit}</ul>` : ""}
      ${data ? `<h3>What ElevenLabs picked up</h3><ul class="el-list">${data}</ul>` : ""}
      <p class="muted small"><b>Sentiment:</b> ${esc(sentiment)}${d.conversation_id ? ` · conversation ${esc(d.conversation_id)}` : ""}</p>`;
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
    const st = (label, v) => (v == null ? `<div class="stat na"><b>Not measured</b><span>${label}</span></div>` : `<div class="stat"><b>${esc(String(v))}</b><span>${label}</span></div>`);
    return `<section class="card"><h2>🗣 How you sounded</h2>
      <p class="muted small">From your microphone, via ElevenLabs Scribe word timestamps. Accent and pronunciation are never measured or judged.</p>
      <div class="stats">${st("Speaking pace (words/min)", a.speaking_pace_wpm)}${st("Filler words (um, uh…)", a.filler_words)}
        ${st("Fillers per 100 words", a.filler_per_100_words)}${st("Hesitations (1–2.5 s gaps)", a.hesitations)}
        ${st("Sounds detected", a.audio_events?.length ? a.audio_events.join(", ") : a.audio_events ? "none" : null)}</div></section>`;
  }

  function mount(r, el) {
    if (!el) return;
    el.innerHTML = coachHtml() + (r.channel === "voice" ? soundedHtml(r.analytics || {}) : "") + (r.channel === "voice" || r.is_sample ? secondOpinionHtml() : "");
    mountCoach(r);
    if ($("elOpinion")) mountOpinion(r);
  }

  return { mount };
})();
