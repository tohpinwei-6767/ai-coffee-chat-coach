/* Report extras powered by ElevenLabs (kept out of report.js so the core report stays simple).
 *  - Spoken report card: a coach voice reads the top takeaways + the one fix (script built from the verified report).
 *  - ElevenLabs second opinion: ElevenLabs' own post-call analysis. Shown separately and never used for the score.
 *  - How you sounded: speaking pace, filler words, hesitations from ElevenLabs Scribe ("Not measured" if unavailable).
 * Everything degrades to a labelled, silent version without an ElevenLabs key. NOT LIVE-TESTED.
 */
window.ReportExtras = (() => {
  const id = (r) => (r.is_sample ? "sample" : r.session_id);

  // ---------- the coach, spoken: one Listen button under the coach's line ----------
  async function mountListen(r, slot) {
    if (!slot) return;
    const sid = id(r);
    let card;
    try { card = await api(`/api/report/${sid}/coach`, { speak: false }); } catch { return; }
    if (!card.live && /SAMPLE/.test(card.label)) return;   // nothing to play without the key; the written line stands
    slot.innerHTML = `<button class="listen" id="coachPlay">Listen to the coach</button>`;
    const btn = $("coachPlay");
    let audio = card.audio_b64 ? new Audio("data:audio/mpeg;base64," + card.audio_b64) : null;
    btn.onclick = async () => {
      if (audio) { audio.currentTime = 0; audio.play(); return; }
      btn.disabled = true; btn.textContent = "Making the audio…";
      try {
        const res = await api(`/api/report/${sid}/coach`, { speak: true });
        if (res.audio_b64) { audio = new Audio("data:audio/mpeg;base64," + res.audio_b64); audio.play(); }
        btn.textContent = "Listen to the coach";
      } catch (e) { btn.textContent = "Couldn't play it"; btn.title = e.message || ""; }
      finally { btn.disabled = false; }
    };
  }

  // ---------- ElevenLabs' own post-call analysis: one line under the rubric, nothing when there is none ----------
  const RESULT = { success: ["✓", "ok"], failure: ["✗", "bad"], unknown: ["?", "na"] };
  async function mountOpinion(r, slot, tries = 0) {
    if (!slot || r.channel !== "voice" || r.is_sample) return;
    let d;
    try { d = await api(`/api/report/${id(r)}/elevenlabs`, {}); } catch { return; }
    if (d.status === "processing") { if (tries < 6) setTimeout(() => document.contains(slot) && mountOpinion(r, slot, tries + 1), 5000); return; }
    const crit = d.criteria || [];
    if (!crit.length && !d.summary) return;
    const ok = crit.filter((c) => c.result === "success").length;
    const rows = crit.map((c) => { const [icon, cls] = RESULT[c.result] || RESULT.unknown; return `<li class="${cls}"><span class="mark">${icon}</span><span>${esc(c.name)}${c.rationale ? ` <span class="why">${esc(c.rationale)}</span>` : ""}</span></li>`; }).join("");
    slot.innerHTML = `<details class="el-line"><summary>ElevenLabs' own analysis of the call${crit.length ? ` agreed on ${ok} of ${crit.length} points` : ""}</summary>
      <div class="el-body">${rows ? `<ul class="el-list">${rows}</ul>` : ""}${d.summary ? `<p class="honest">${esc(d.summary)}</p>` : ""}<p class="honest">Not part of your score.</p></div></details>`;
  }

  function mount(r, slots) {
    if (!slots) return;
    mountListen(r, slots.listen);
    mountOpinion(r, slots.el);
  }

  return { mount };
})();
