/* Report screen — renders the Assessment Engine's output (or the sample report). */
window.Report = (() => {
  const MODE = { elevator: "Elevator pitch", lift: "Elevator pitch (3D lift)", coffee: "Coffee chat", event: "Networking event (rooftop)" };
  const FOCUS = { quality_of_questions: "Quality of questions", active_listening: "Active listening", rapport: "Building rapport", clarity: "Communication clarity", self_presentation: "Professional self-presentation" };
  const scoreColor = (s) => (s == null ? "var(--muted)" : s >= 85 ? "var(--ok)" : s >= 70 ? "var(--accent)" : s >= 50 ? "var(--warn)" : "var(--danger)");

  function gauge(score, band) {
    const r = 64, c = 2 * Math.PI * r, frac = score == null ? 0 : score / 100;
    return `<div class="gauge" role="img" aria-label="Overall score ${score ?? "not available"} out of 100">
      <svg viewBox="0 0 160 160"><circle cx="80" cy="80" r="${r}" class="g-bg"/>
        <circle cx="80" cy="80" r="${r}" class="g-fg" style="stroke:${scoreColor(score)};stroke-dasharray:${c};stroke-dashoffset:${c * (1 - frac)}"/></svg>
      <div class="g-num">${score ?? "—"}<span>/100</span></div>
      <div class="g-band" style="color:${scoreColor(score)}">${esc(band || (score == null ? "Insufficient evidence" : ""))}</div>
    </div>`;
  }

  function evidenceHtml(ev) {
    return `<button class="evidence" data-turn="${ev.turn}" title="Show in transcript">
      <span class="ev-turn">${ev.speaker === "ai" ? "Them" : "You"} · turn ${ev.turn}</span>“${esc(ev.quote)}”${ev.note ? `<span class="ev-note">${esc(ev.note)}</span>` : ""}</button>`;
  }

  function criterionHtml(c, open) {
    const insufficient = c.score == null;
    return `<details class="crit${insufficient ? " insufficient" : ""}"${open ? " open" : ""}>
      <summary>
        <span class="crit-name">${esc(c.name)}${c.weight != null ? `<span class="muted small"> · weight ${c.weight}%</span>` : ""}</span>
        ${insufficient ? `<span class="crit-na">Insufficient evidence</span>`
          : `<span class="crit-bar"><span style="width:${c.score}%;background:${scoreColor(c.score)}"></span></span><b class="crit-score">${c.score}</b>`}
      </summary>
      <div class="crit-body">
        ${c.band ? `<span class="tag">${esc(c.band)}</span>` : ""}
        <p>${esc(c.explanation)}</p>
        ${c.evidence.length ? `<div class="ev-list">${c.evidence.map(evidenceHtml).join("")}</div>` : ""}
        ${c.improvement ? `<p class="improve"><b>To improve:</b> ${esc(c.improvement)}</p>` : ""}
      </div>
    </details>`;
  }

  function interestChart(traj) {
    if (!traj || traj.length < 1) return `<p class="muted small">No interest data.</p>`;
    const w = 520, h = 150, pad = { l: 28, r: 12, t: 10, b: 24 };
    const maxTurn = Math.max(1, ...traj.map((p) => p.turn));
    const X = (turn) => pad.l + (turn / maxTurn) * (w - pad.l - pad.r);
    const Y = (v) => pad.t + (1 - (v - 1) / 9) * (h - pad.t - pad.b);
    const pts = traj.map((p) => [X(p.turn), Y(p.value), p]);
    const path = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
    const grid = [1, 5, 10].map((v) => `<line x1="${pad.l}" x2="${w - pad.r}" y1="${Y(v)}" y2="${Y(v)}" class="grid"/><text x="${pad.l - 6}" y="${Y(v) + 4}" class="axis" text-anchor="end">${v}</text>`).join("");
    const dots = pts.map(([x, y, p], i) => `<circle cx="${x}" cy="${y}" r="5" class="dot"/><circle cx="${x}" cy="${y}" r="14" class="hit" data-i="${i}"/>`).join("");
    return `<svg class="line-chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="Character interest from 1 to 10 across the conversation">
      ${grid}<text x="${w - pad.r}" y="${h - 6}" class="axis" text-anchor="end">conversation turn →</text>
      <path d="${path}" class="line"/>${dots}</svg>`;
  }

  function balanceBar(share) {
    if (share == null) return "";
    const you = Math.round(share * 100), them = 100 - you;
    return `<div class="balance"><div class="balance-bar"><span class="b-you" style="width:${you}%"></span><span class="b-them" style="width:${them}%"></span></div>
      <div class="balance-legend"><span><i class="sw you"></i>You ${you}% of words</span><span><i class="sw them"></i>Them ${them}%</span></div></div>`;
  }

  function stat(label, value) {
    return value == null ? `<div class="stat na"><b>Not measured</b><span>${label}</span></div>` : `<div class="stat"><b>${esc(String(value))}</b><span>${label}</span></div>`;
  }

  function render(r, { backTo = "reports" } = {}) {
    const a = r.analytics || {};
    const evTurns = new Set(r.criteria.flatMap((c) => c.evidence.map((e) => e.turn)));
    const firstC = r.character?.preferred_name || r.character?.name?.split(" ")[0] || "Them";
    const banners = [];
    if (r.is_sample) banners.push(`<div class="demo-banner">SAMPLE REPORT — illustrative, hand-written for the scripted demo. Not generated from a live conversation.</div>`);
    if (r.rubric?.is_placeholder) banners.push(`<div class="demo-banner subtle">Scored with a PLACEHOLDER rubric. The official datathon rubric will replace it.</div>`);
    if (r.status === "unavailable") banners.push(`<div class="demo-banner subtle">${esc(r.unavailable_reason)} Below is what the system recorded. <button class="linkish" id="seeSample">See a sample report</button></div>`);
    const backLabel = { lift3d: r.mode === "event" ? "← Back to the party" : "← Back to the lobby", world: "← Back to the event", setup: "← Practise again", dashboard: "← Home", reports: "← All reports" }[backTo] || "← Back";
    const when = r.generated_at ? new Date(r.generated_at * 1000).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "";

    $("reportBody").innerHTML = `
      ${banners.join("")}
      <div class="report-head">
        <button class="ghost" id="reportBack">${backLabel}</button>
        <div><h1>Conversation with ${esc(r.character?.name || "—")}</h1>
        <p class="muted">${esc(r.character?.title || "")}${r.character?.company ? " · " + esc(r.character.company) : ""} · ${esc(MODE[r.mode] || r.mode || "")}${r.coffee === "accepted" ? " → coffee chat ☕" : r.coffee === "declined" ? " (coffee chat declined)" : ""} · ${esc(r.personality || "")} · ${esc(when)}</p></div>
      </div>

      <section class="card hero-score">
        ${gauge(r.overall_score, r.overall_band)}
        <div><h2>Overall</h2><p>${esc(r.overall_summary || r.overall_note || "")}</p>
          ${r.overall_note && r.overall_summary ? `<p class="muted small">${esc(r.overall_note)}</p>` : ""}
          <p class="muted small">Rubric: ${esc(r.rubric?.name || "")}</p></div>
      </section>

      <div class="report-grid">
        <section class="card"><h2>Rubric breakdown</h2><p class="muted small">Click a criterion for the explanation and evidence. Click a quote to find it in the transcript.</p>
          ${r.criteria.map((c, i) => criterionHtml(c, i === 0)).join("")}</section>

        <div class="col">
          ${r.character_impression ? `<section class="card impression"><h2>${esc(firstC)}'s impression of you</h2><blockquote>${esc(r.character_impression)}</blockquote>
            <p class="muted small">Written from the character's point of view by the Assessment Engine, based on the conversation.</p></section>` : ""}
          <section class="card"><h2>${esc(firstC)}'s interest over time</h2><p class="muted small">Tracked live by the Conversation Manager (1 = looking for an exit, 10 = fully engaged). Hover a point for the reason.</p>
            <div class="chart-wrap" id="interestWrap">${interestChart(a.interest_trajectory)}</div></section>
        </div>
      </div>

      <section class="card"><h2>Conversation analytics</h2>
        <div class="stats">
          ${stat("Duration", a.duration_s != null ? Math.round(a.duration_s) + "s" : null)}
          ${stat("Your turns", a.user_turns)}${stat("Their turns", a.ai_turns)}${stat("Questions you asked", a.user_questions)}
          ${stat("Interruptions by you", a.interruptions_by_user)}${stat("Your speaking time", a.user_speaking_s != null ? a.user_speaking_s + "s" : null)}
          ${stat("Their speaking time", a.ai_speaking_s != null ? a.ai_speaking_s + "s" : null)}${stat("Avg. response time", a.avg_response_latency_s != null ? a.avg_response_latency_s + "s" : null)}
        </div>
        ${balanceBar(a.user_word_share)}
        ${r.conversation_flow ? `<p class="flow"><b>Conversation flow:</b> ${esc(r.conversation_flow)}</p>` : ""}
        ${(a.notes || []).map((n) => `<p class="muted small">${esc(n)}</p>`).join("")}
      </section>

      ${r.focus_areas && Object.keys(r.focus_areas).length ? `<section class="card"><h2>Focus areas</h2><div class="focus">
        ${Object.entries(FOCUS).filter(([k]) => r.focus_areas[k]).map(([k, label]) => `<div><b>${label}</b><p>${esc(r.focus_areas[k])}</p></div>`).join("")}</div></section>` : ""}

      ${r.strengths?.length || r.areas_to_improve?.length ? `<div class="grid2">
        <section class="card"><h2>✓ Strengths</h2><ul class="points">${(r.strengths || []).map((p) => `<li>${esc(p.point)} <button class="turn-link" data-turn="${p.turn}">turn ${p.turn}</button></li>`).join("")}</ul></section>
        <section class="card"><h2>↗ Areas to improve</h2><ul class="points">${(r.areas_to_improve || []).map((p) => `<li>${esc(p.point)} <button class="turn-link" data-turn="${p.turn}">turn ${p.turn}</button></li>`).join("")}</ul></section>
      </div>` : ""}

      ${r.better_responses?.length ? `<section class="card"><h2>Better responses</h2>
        ${r.better_responses.map((b) => `<div class="better">
          <div class="b-orig"><span class="muted small">You said (turn ${b.turn})</span><p>“${esc(b.original)}”</p></div>
          <div class="b-arrow">→</div>
          <div class="b-sugg"><span class="muted small">Try instead</span><p>“${esc(b.suggested)}”</p></div>
          <p class="b-why"><b>Why it works:</b> ${esc(b.why)}</p></div>`).join("")}</section>` : ""}

      <div id="reportExtras"></div>

      ${r.recommendations?.length ? `<section class="card"><h2>For your next conversation</h2><ol class="recs">${r.recommendations.map((x) => `<li>${esc(x)}</li>`).join("")}</ol></section>` : ""}

      <section class="card"><h2>Transcript</h2><p class="muted small">Highlighted lines are used as evidence above.</p>
        <div class="captions full" id="reportTranscript">${(r.transcript || []).map((l) =>
          captionHtml(l.role, l.text, l.interrupted, l.turn).replace('class="line', `class="line${evTurns.has(l.turn) ? " ev" : ""}`)).join("")}</div></section>
    `;
    // the transcript speaker label should be the character's first name
    $("reportTranscript").querySelectorAll(".line.ai .meta").forEach((m) => (m.textContent = m.textContent.replace(/^[^·]+/, firstC + " ")));

    window.ReportExtras?.mount(r, $("reportExtras"));   // ElevenLabs extras: spoken coach card, second opinion
    $("reportBack").onclick = () => go(backTo === "report" ? "reports" : backTo);
    $("seeSample")?.addEventListener("click", () => openReport("sample", { backTo }));
    $("reportBody").querySelectorAll("[data-turn]").forEach((b) => (b.onclick = (e) => { e.preventDefault(); jumpTo(b.dataset.turn); }));
    const traj = a.interest_trajectory || [];
    $("interestWrap").querySelectorAll(".hit").forEach((h) => {
      h.onmouseenter = (e) => { const p = traj[+h.dataset.i]; showTip(`<b>${p.value}/10</b> · turn ${p.turn}<br>${esc(p.reason || "")}`, e.clientX, e.clientY); };
      h.onmousemove = (e) => showTip($("tooltip").innerHTML, e.clientX, e.clientY);
      h.onmouseleave = hideTip;
    });
  }

  function jumpTo(turn) {
    const el = document.getElementById(`line-${turn}`);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash");
  }

  return { render };
})();
