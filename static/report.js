/* Report screen — renders the Assessment Engine's output (or the sample report).
 *
 * Layout, top to bottom: the score and the ONE fix → receipts (counted in code) → what moved the needle
 * (interest changes tied to your exact words) → homework → rubric with quotes → impression, strengths,
 * better responses → ElevenLabs extras → next time → transcript.
 * Everything measured in code also renders in offline demo mode, when there is no scored review.
 * Styles for the new blocks live in REPORT_CSS below so style.css (3D/UI owner) is untouched.
 */
window.Report = (() => {
  const MODE = { elevator: "Elevator pitch", lift: "Elevator pitch (3D lift)", coffee: "Coffee chat", event: "Networking event (rooftop)" };
  const scoreColor = (s) => (s == null ? "var(--muted)" : s >= 85 ? "var(--ok)" : s >= 70 ? "var(--accent)" : s >= 50 ? "var(--warn)" : "var(--danger)");

  const REPORT_CSS = `
    .onefix { border: 2px solid var(--accent); background: linear-gradient(180deg, var(--accent-soft), var(--panel) 70%); }
    .onefix h2 { color: var(--accent); }
    .onefix .fix-problem { font-size: 17px; font-weight: 600; margin: 4px 0 12px; }
    .onefix .fix-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
    .onefix .fix-box { background: var(--panel); border: 1px solid var(--line); border-radius: 12px; padding: 12px 14px; }
    .onefix .fix-box span { display: block; font-size: 11px; color: var(--muted); text-transform: uppercase; letter-spacing: .04em; margin-bottom: 4px; }
    .onefix .fix-box p { margin: 0; font-size: 15px; }
    .onefix .fix-box.say p { font-style: italic; }
    .onefix .fix-why { margin: 12px 0 0; font-size: 14px; color: var(--muted); }
    .asking { margin-top: 10px; font-size: 14px; } .asking b { color: var(--muted); font-weight: 500; }
    .since { display: inline-flex; gap: 10px; flex-wrap: wrap; margin-top: 10px; font-size: 13px; }
    .since span { background: var(--bg); border: 1px solid var(--line); border-radius: 999px; padding: 3px 10px; }
    .since .up { color: var(--ok); } .since .down { color: var(--danger); }
    .receipts .stats { margin-top: 10px; }
    .stat.yes b, .stat.no b { font-size: 16px; } .stat.no b { color: var(--danger); } .stat.yes b { color: var(--ok); }
    .stat .sub { display: block; font-size: 11px; color: var(--muted); margin-top: 2px; }
    .moments { list-style: none; padding: 0; margin: 10px 0 0; display: flex; flex-direction: column; gap: 10px; }
    .moment { display: grid; grid-template-columns: 54px 1fr; gap: 10px; align-items: start; }
    .moment .delta { font-weight: 700; font-size: 15px; text-align: center; border-radius: 10px; padding: 6px 0; background: var(--bg); }
    .moment .delta.up { color: var(--ok); } .moment .delta.down { color: var(--danger); }
    .moment .delta small { display: block; font-size: 10px; color: var(--muted); font-weight: 500; }
    .moment q { display: block; font-style: italic; font-size: 14px; } .moment q::before, .moment q::after { content: "\\201C"; } .moment q::after { content: "\\201D"; }
    .moment .reason { font-size: 12px; color: var(--muted); margin-top: 2px; }
    .homework .facts { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
    .fact { font-size: 13px; border-radius: 999px; padding: 4px 11px; border: 1px solid var(--line); background: var(--bg); color: var(--muted); max-width: 100%; }
    .fact.hit { border-color: var(--ok); color: var(--ok); background: transparent; }
    .fact i { font-style: normal; opacity: .7; margin-right: 4px; }
    .wrong { margin-top: 14px; border-left: 3px solid var(--danger); padding: 6px 12px; background: var(--bg); border-radius: 0 10px 10px 0; font-size: 14px; }
    .wrong p { margin: 4px 0; }
    .ev-count { font-size: 11px; color: var(--muted); margin-right: 8px; white-space: nowrap; }
    .recs li { margin: 8px 0; }
    .honest { font-size: 12px; color: var(--muted); margin-top: 10px; }
    .people { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 12px; margin-top: 10px; }
    .person { border: 1px solid var(--line); border-radius: 12px; padding: 12px; }
    .person.left-out { border-color: var(--danger); }
    .person .p-head { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
    .person .p-bar { height: 8px; background: var(--line); border-radius: 4px; margin: 10px 0 8px; overflow: hidden; }
    .person .p-bar span { display: block; height: 100%; background: var(--ai); border-radius: 4px; }
    .person .p-stats { display: flex; flex-direction: column; gap: 3px; font-size: 13px; color: var(--muted); }
    .person .warn { color: var(--danger); }
    @media (max-width: 760px) { .onefix .fix-grid, .report-grid { grid-template-columns: 1fr; } }
  `;
  function ensureCss() {
    if (document.getElementById("reportCss")) return;
    const s = document.createElement("style"); s.id = "reportCss"; s.textContent = REPORT_CSS; document.head.appendChild(s);
  }

  function gauge(score, band) {
    const r = 64, c = 2 * Math.PI * r, frac = score == null ? 0 : score / 100;
    return `<div class="gauge" role="img" aria-label="Overall score ${score ?? "not available"} out of 100">
      <svg viewBox="0 0 160 160"><circle cx="80" cy="80" r="${r}" class="g-bg"/>
        <circle cx="80" cy="80" r="${r}" class="g-fg" style="stroke:${scoreColor(score)};stroke-dasharray:${c};stroke-dashoffset:${c * (1 - frac)}"/></svg>
      <div class="g-num">${score ?? "—"}<span>/100</span></div>
      <div class="g-band" style="color:${scoreColor(score)}">${esc(band || (score == null ? "No score" : ""))}</div>
    </div>`;
  }

  const turnBtn = (t) => (t == null ? "" : `<button class="turn-link" data-turn="${t}">turn ${t}</button>`);

  function evidenceHtml(ev) {
    const who = ev.speaker === "user" ? "You" : ev.speaker_name ? esc(ev.speaker_name) : "Them";
    return `<button class="evidence" data-turn="${ev.turn}" title="Show in transcript">
      <span class="ev-turn">${who} · turn ${ev.turn}</span>“${esc(ev.quote)}”${ev.note ? `<span class="ev-note">${esc(ev.note)}</span>` : ""}</button>`;
  }

  // ---------- group chats ----------
  const SPEAKER_TAG = /<([A-Za-z][\w' -]{0,30})>([\s\S]*?)<\/\1>/g;
  /** Splits a character line into [speaker, words]; untagged words belong to the lead character. */
  function segments(text, lead) {
    const out = []; let pos = 0, m;
    SPEAKER_TAG.lastIndex = 0;
    while ((m = SPEAKER_TAG.exec(text || ""))) {
      const before = text.slice(pos, m.index).trim(); if (before) out.push([lead, before]);
      out.push([m[1].trim(), m[2].trim()]); pos = m.index + m[0].length;
    }
    const tail = (text || "").slice(pos).trim(); if (tail) out.push([lead, tail]);
    return out.length ? out : [[lead, text || ""]];
  }
  function groupCaption(l, lead) {
    return segments(l.text, lead).map(([who, txt], i) =>
      `<div class="line ai${l.interrupted && i === 0 ? " cut" : ""}"${i === 0 ? ` id="line-${l.turn}"` : ""}><span class="meta">${esc(who)} · turn ${l.turn}</span><span class="txt">${tagHtml(txt)}</span></div>`).join("");
  }
  function groupHtml(r) {
    const g = r.receipts?.group;
    if (!g) return "";
    const rows = g.participants.map((p) => `<div class="person${p.addressed ? "" : " left-out"}">
        <div class="p-head"><b>${esc(p.name)}</b>${p.lead ? `<span class="tag">you walked up to</span>` : ""}<span class="muted small">${esc(p.title)}${p.company ? " · " + esc(p.company) : ""}</span></div>
        <div class="p-bar" title="share of what the characters said"><span style="width:${Math.round((p.share || 0) * 100)}%"></span></div>
        <div class="p-stats"><span>spoke ${p.share != null ? Math.round(p.share * 100) + "%" : "—"}</span>
          <span>${p.addressed ? `you addressed them ${p.addressed}× ${p.addressed_turns.map(turnBtn).join(" ")}` : `<b class="warn">never addressed by name</b>`}</span>
          <span>${p.questions_to} question${p.questions_to === 1 ? "" : "s"} to them</span></div></div>`).join("");
    return `<section class="card group"><h2>Who was in the group</h2>
      <p class="muted small">${g.size} people. ${g.everyone_addressed ? "You spoke to everyone by name." : `You never spoke to <b>${g.left_out.map(esc).join(" or ")}</b> by name.`} Counted in code; the rubric's "Including everyone" criterion judges how well you brought each person in.</p>
      <div class="people">${rows}</div>
      <p class="honest">${esc(g.note)}</p></section>`;
  }

  function criterionHtml(c, open) {
    const insufficient = c.score == null;
    const n = c.evidence_count ?? c.evidence.length;
    return `<details class="crit${insufficient ? " insufficient" : ""}"${open ? " open" : ""}>
      <summary>
        <span class="crit-name">${esc(c.name)}${c.weight != null ? `<span class="muted small"> · weight ${c.weight}%</span>` : ""}</span>
        ${n ? `<span class="ev-count">${n} quote${n === 1 ? "" : "s"}</span>` : ""}
        ${insufficient ? `<span class="crit-na">Insufficient evidence</span>`
          : `<span class="crit-bar"><span style="width:${c.score}%;background:${scoreColor(c.score)}"></span></span><b class="crit-score">${c.score}</b>`}
      </summary>
      <div class="crit-body">
        ${c.band ? `<span class="tag">${esc(c.band)}</span>` : ""}
        <p>${esc(c.explanation)}</p>
        ${c.evidence.length ? `<div class="ev-list">${c.evidence.map(evidenceHtml).join("")}</div>` : ""}
        ${c.improvement ? `<p class="improve"><b>Do this:</b> ${esc(c.improvement)}</p>` : ""}
      </div>
    </details>`;
  }

  function interestChart(traj) {
    if (!traj || traj.length < 1) return `<p class="muted small">No interest data.</p>`;
    const w = 520, h = 130, pad = { l: 28, r: 12, t: 10, b: 24 };
    const maxTurn = Math.max(1, ...traj.map((p) => p.turn));
    const X = (turn) => pad.l + (turn / maxTurn) * (w - pad.l - pad.r);
    const Y = (v) => pad.t + (1 - (v - 1) / 9) * (h - pad.t - pad.b);
    const pts = traj.map((p) => [X(p.turn), Y(p.value), p]);
    const path = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
    const grid = [1, 5, 10].map((v) => `<line x1="${pad.l}" x2="${w - pad.r}" y1="${Y(v)}" y2="${Y(v)}" class="grid"/><text x="${pad.l - 6}" y="${Y(v) + 4}" class="axis" text-anchor="end">${v}</text>`).join("");
    const dots = pts.map(([x, y, p], i) => `<circle cx="${x}" cy="${y}" r="5" class="dot"/><circle cx="${x}" cy="${y}" r="14" class="hit" data-i="${i}"/>`).join("");
    return `<svg class="line-chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="Character interest from 1 to 10 across the conversation">
      ${grid}<text x="${w - pad.r}" y="${h - 6}" class="axis" text-anchor="end">your turns →</text>
      <path d="${path}" class="line"/>${dots}</svg>`;
  }

  function balanceBar(share) {
    if (share == null) return "";
    const you = Math.round(share * 100), them = 100 - you;
    return `<div class="balance"><div class="balance-bar"><span class="b-you" style="width:${you}%"></span><span class="b-them" style="width:${them}%"></span></div>
      <div class="balance-legend"><span><i class="sw you"></i>You ${you}% of words</span><span><i class="sw them"></i>Them ${them}%</span></div></div>`;
  }

  function stat(label, value, sub) {
    if (value == null) return `<div class="stat na"><b>Not measured</b><span>${label}</span></div>`;
    return `<div class="stat"><b>${esc(String(value))}</b><span>${label}</span>${sub ? `<span class="sub">${sub}</span>` : ""}</div>`;
  }
  function yesno(label, v, turn, yesWord = "Yes", noWord = "No") {
    if (v == null) return `<div class="stat na"><b>Not measured</b><span>${label}</span></div>`;
    return `<div class="stat ${v ? "yes" : "no"}"><b>${v ? yesWord : noWord}</b><span>${label}</span>${v && turn != null ? `<span class="sub">${turnBtn(turn)}</span>` : ""}</div>`;
  }

  // ---------- blocks ----------
  function oneFixHtml(f, firstC) {
    if (!f) return "";
    return `<section class="card onefix"><h2>The one thing to fix</h2>
      <p class="fix-problem">${esc(f.problem)}</p>
      <div class="fix-grid">
        <div class="fix-box"><span>You said · ${turnBtn(f.turn)}</span><p>“${esc(f.original)}”</p></div>
        ${f.try_instead ? `<div class="fix-box say"><span>Say this instead</span><p>“${esc(f.try_instead)}”</p></div>` : `<div class="fix-box"><span>Do this</span><p>${esc(f.why)}</p></div>`}
      </div>
      ${f.try_instead && f.why ? `<p class="fix-why">${esc(f.why)}</p>` : ""}
      ${f.source !== "model" ? `<p class="honest">Picked in code from your weakest criterion, because the review did not name one fix.</p>` : ""}
    </section>`;
  }

  function sinceHtml(prev, r) {
    if (!prev) return "";
    const rc = r.receipts || {}, a = r.analytics || {};
    const chip = (label, now, before, fmt = (x) => x, higherIsBetter = true) => {
      if (now == null || before == null) return "";
      const d = now - before, cls = d === 0 ? "" : (d > 0) === higherIsBetter ? "up" : "down";
      return `<span>${label}: ${fmt(before)} → <b class="${cls}">${fmt(now)}</b></span>`;
    };
    const pct = (x) => Math.round(x * 100) + "%";
    const chips = [
      chip("Score", r.overall_score, prev.overall_score),
      chip("Follow-up questions", rc.follow_up_questions, prev.follow_up_questions),
      chip("Questions", rc.questions, prev.questions),
      chip("Your share of words", a.user_word_share, prev.user_word_share, pct, false),
    ].filter(Boolean);
    if (!chips.length) return "";
    return `<div class="since"><span class="muted">Since your last ${esc(MODE[r.mode] || "session").toLowerCase()}${prev.character ? ` (with ${esc(prev.character)})` : ""}:</span>${chips.join("")}</div>`;
  }

  function receiptsHtml(r) {
    const a = r.analytics || {}, rc = r.receipts || {};
    const qSub = rc.questions ? `${rc.open_questions ?? 0} open · ${rc.closed_questions ?? 0} yes/no` : "";
    return `<section class="card receipts"><h2>Receipts</h2>
      <p class="muted small">Counted in code from the transcript and timestamps, not judged by an AI. "Not measured" means exactly that.</p>
      <div class="stats">
        ${stat("Duration", a.duration_s != null ? Math.round(a.duration_s) + "s" : null)}
        ${stat("Your turns", rc.user_turns ?? a.user_turns)}
        ${stat("Questions you asked", rc.questions ?? a.user_questions, qSub)}
        ${stat("Follow-up questions", rc.follow_up_questions, "built on what they just said")}
        ${stat("Longest thing you said", rc.longest_turn_words != null ? rc.longest_turn_words + " words" : null, rc.longest_turn != null ? turnBtn(rc.longest_turn) : "")}
        ${stat("Times you shared something about yourself", rc.shared_about_self)}
        ${yesno("Used their name", rc.used_their_name, rc.used_their_name_turn)}
        ${yesno("Asked for a next step", rc.asked_next_step, rc.next_step_turn, rc.coffee === "accepted" ? "Yes, and they said yes" : rc.coffee === "declined" ? "Yes, declined" : "Yes")}
        ${stat("Interruptions by you", rc.interruptions ?? a.interruptions_by_user)}
        ${stat("Silences before you answered", rc.silences, rc.silence_list?.length ? rc.silence_list.map((s) => s.seconds + "s").join(", ") : "")}
        ${stat("Topic changes", rc.topic_changes)}
        ${stat("Your speaking time", a.user_speaking_s != null ? a.user_speaking_s + "s" : null)}
        ${stat("Avg. time before you answered", a.avg_response_latency_s != null ? a.avg_response_latency_s + "s" : null)}
      </div>
      ${balanceBar(a.user_word_share)}
      ${rc.follow_ups?.length ? `<p class="honest">Follow-ups: ${rc.follow_ups.map((f) => `“${esc(f.text)}” (${esc(f.picked_up.join(", "))}) ${turnBtn(f.turn)}`).join(" · ")}</p>` : ""}
      ${[...(a.notes || []), ...(rc.notes || [])].map((n) => `<p class="honest">${esc(n)}</p>`).join("")}
    </section>`;
  }

  function momentsHtml(r, firstC) {
    const rc = r.receipts || {}, a = r.analytics || {};
    const ms = rc.moments || [];
    const list = ms.length ? `<ul class="moments">${ms.map((m) => `<li class="moment">
        <div class="delta ${m.delta > 0 ? "up" : m.delta < 0 ? "down" : ""}">${m.delta > 0 ? "+" : ""}${m.delta}<small>to ${m.value}/10</small></div>
        <div><q>${esc(m.quote)}</q><div class="reason">${esc(m.reason)} · ${turnBtn(m.turn)}</div></div></li>`).join("")}</ul>`
      : `<p class="muted small">${esc(firstC)}'s interest never moved. Nothing you said changed how they felt about the conversation.</p>`;
    return `<section class="card"><h2>What moved the needle for ${esc(firstC)}</h2>
      <p class="muted small">Each time the Conversation Manager changed ${esc(firstC)}'s interest (1 = looking for an exit, 10 = fully engaged), tied to the exact line of yours that did it.</p>
      ${list}
      <div class="chart-wrap" id="interestWrap">${interestChart(a.interest_trajectory)}</div></section>`;
  }

  function homeworkHtml(r, firstC) {
    const hw = r.receipts?.homework;
    const wrong = r.wrong_assumptions || [];
    if (!hw && !wrong.length) return "";
    const facts = hw ? hw.facts.map((f) => `<span class="fact${f.mentioned ? " hit" : ""}" title="${esc(f.kind)}">${f.mentioned ? "✓" : "·"} <i>${esc(f.kind)}:</i>${esc(f.fact)}${f.mentioned ? ` ${turnBtn(f.turn)}` : ""}</span>`).join("") : "";
    return `<section class="card homework"><h2>Homework check</h2>
      <p class="muted small">${hw ? `You brought up <b>${hw.used} of ${hw.total}</b> things from ${r.receipts?.group ? "their profiles" : esc(firstC) + "'s profile"}.` : ""} ${wrong.length ? `The review found <b>${wrong.length}</b> thing${wrong.length === 1 ? "" : "s"} you got wrong about them.` : r.status === "ok" ? "Nothing you said about them contradicted their profile." : ""}</p>
      <div class="facts">${facts}</div>
      ${hw?.hooks_total ? `<p class="muted small" style="margin-top:12px">You asked <b>${hw.hooks_used.length} of ${hw.hooks_total}</b> questions from your prep card.${hw.hooks_used.length ? " " + hw.hooks_used.map((h) => `“${esc(h.question)}” ${turnBtn(h.turn)}`).join(" · ") : ""}</p>` : ""}
      ${wrong.map((w) => `<div class="wrong"><p>You said “${esc(w.quote)}” ${turnBtn(w.turn)}</p><p class="muted">Their profile says: ${esc(w.what_profile_says)}</p></div>`).join("")}
      ${hw ? `<p class="honest">${esc(hw.note)}</p>` : ""}
    </section>`;
  }

  function render(r, { backTo = "reports" } = {}) {
    ensureCss();
    const a = r.analytics || {};
    const evTurns = new Set(r.criteria.flatMap((c) => c.evidence.map((e) => e.turn)));
    const firstC = r.character?.preferred_name || r.character?.name?.split(" ")[0] || "Them";
    const parts = r.receipts?.participants || [];
    const isGroup = parts.length > 1;
    const title = isGroup ? parts.map((p) => p.name).join(", ").replace(/, ([^,]*)$/, " and $1") : (r.character?.name || "—");
    const banners = [];
    if (r.is_sample) banners.push(`<div class="demo-banner">SAMPLE REPORT — illustrative, hand-written for the scripted demo. Not generated from a live conversation.</div>`);
    if (r.rubric?.is_placeholder) banners.push(`<div class="demo-banner subtle">Scored with a PLACEHOLDER rubric. The official hackathon rubric will replace it.</div>`);
    if (r.status === "unavailable") banners.push(`<div class="demo-banner subtle">${esc(r.unavailable_reason)} Everything below was counted in code from your conversation. <button class="linkish" id="seeSample">See a sample scored report</button></div>`);
    const backLabel = { lift3d: r.mode === "event" ? "← Back to the party" : "← Back to the lobby", world: "← Back to the event", setup: "← Practise again", dashboard: "← Home", reports: "← All reports" }[backTo] || "← Back";
    const when = r.generated_at ? new Date(r.generated_at * 1000).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "";
    const scored = r.status === "ok";

    $("reportBody").innerHTML = `
      ${banners.join("")}
      <div class="report-head">
        <button class="ghost" id="reportBack">${backLabel}</button>
        <div><h1>Conversation with ${esc(title)}</h1>
        <p class="muted">${isGroup ? `group of ${parts.length}` : `${esc(r.character?.title || "")}${r.character?.company ? " · " + esc(r.character.company) : ""}`} · ${esc(MODE[r.mode] || r.mode || "")}${r.coffee === "accepted" ? " → coffee chat ☕" : r.coffee === "declined" ? " (coffee chat declined)" : ""} · ${esc(r.personality || "")} · ${esc(when)}</p></div>
      </div>

      <section class="card hero-score">
        ${gauge(r.overall_score, r.overall_band)}
        <div><h2>${scored ? "Overall" : "No scored review for this session"}</h2><p>${esc(r.overall_summary || r.overall_note || "")}</p>
          ${r.overall_note && r.overall_summary ? `<p class="muted small">${esc(r.overall_note)}</p>` : ""}
          ${r.what_you_were_asking_for ? `<p class="asking"><b>What ${esc(firstC)} thought you wanted:</b> ${esc(r.what_you_were_asking_for)}</p>` : ""}
          ${sinceHtml(r.previous, r)}
          <p class="muted small">Rubric: ${esc(r.rubric?.name || "")}</p></div>
      </section>

      ${oneFixHtml(r.headline_fix, firstC)}

      <div class="report-grid">
        ${receiptsHtml(r)}
        <div class="col">
          ${momentsHtml(r, firstC)}
        </div>
      </div>

      ${groupHtml(r)}

      ${homeworkHtml(r, firstC)}

      ${scored ? `<section class="card"><h2>Rubric breakdown</h2><p class="muted small">Every score rests on quotes from your transcript; quotes the engine could not find were thrown out${r.evidence_dropped ? ` (${r.evidence_dropped} dropped this time)` : ""}. Click a quote to find it below.</p>
          ${r.criteria.map((c, i) => criterionHtml(c, i === 0)).join("")}</section>` : ""}

      ${r.character_impression ? `<section class="card impression"><h2>${esc(firstC)}'s impression of you</h2><blockquote>${esc(r.character_impression)}</blockquote>
        <p class="muted small">Written from the character's point of view by the Assessment Engine, from the conversation and the interest moments above.</p></section>` : ""}

      ${r.strengths?.length || r.areas_to_improve?.length ? `<div class="grid2">
        <section class="card"><h2>✓ What worked</h2><ul class="points">${(r.strengths || []).map((p) => `<li>${esc(p.point)} ${turnBtn(p.turn)}</li>`).join("")}</ul></section>
        <section class="card"><h2>↗ What to change</h2><ul class="points">${(r.areas_to_improve || []).map((p) => `<li>${esc(p.point)} ${turnBtn(p.turn)}</li>`).join("")}</ul></section>
      </div>` : ""}

      ${r.better_responses?.length ? `<section class="card"><h2>Replay these lines</h2>
        ${r.better_responses.map((b) => `<div class="better">
          <div class="b-orig"><span class="muted small">You said (turn ${b.turn})</span><p>“${esc(b.original)}”</p></div>
          <div class="b-arrow">→</div>
          <div class="b-sugg"><span class="muted small">Try instead</span><p>“${esc(b.suggested)}”</p></div>
          <p class="b-why"><b>Why it works:</b> ${esc(b.why)}</p></div>`).join("")}</section>` : ""}

      <div id="reportExtras"></div>

      ${r.next_time?.length ? `<section class="card"><h2>Next time</h2><ol class="recs">${r.next_time.map((t) => `<li>${esc(t.tip)} ${turnBtn(t.turn)}</li>`).join("")}</ol></section>`
        : r.recommendations?.length ? `<section class="card"><h2>Next time</h2><ol class="recs">${r.recommendations.map((x) => `<li>${esc(x)}</li>`).join("")}</ol></section>` : ""}

      <section class="card"><h2>Transcript</h2><p class="muted small">Highlighted lines are quoted above.</p>
        <div class="captions full" id="reportTranscript">${(r.transcript || []).map((l) =>
          (isGroup && l.role === "ai" ? groupCaption(l, firstC) : captionHtml(l.role, l.text, l.interrupted, l.turn))
            .replace('class="line', `class="line${evTurns.has(l.turn) ? " ev" : ""}`)).join("")}</div></section>
    `;
    // the transcript speaker label should be the character's first name (group lines already carry each speaker's name)
    if (!isGroup) $("reportTranscript").querySelectorAll(".line.ai .meta").forEach((m) => (m.textContent = m.textContent.replace(/^[^·]+/, firstC + " ")));

    window.ReportExtras?.mount(r, $("reportExtras"));   // ElevenLabs extras: spoken coach card, second opinion
    $("reportBack").onclick = () => go(backTo === "report" ? "reports" : backTo);
    $("seeSample")?.addEventListener("click", () => openReport("sample", { backTo }));
    $("reportBody").querySelectorAll("[data-turn]").forEach((b) => (b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); jumpTo(b.dataset.turn); }));
    const traj = a.interest_trajectory || [];
    $("interestWrap")?.querySelectorAll(".hit").forEach((h) => {
      h.onmouseenter = (e) => { const p = traj[+h.dataset.i]; showTip(`<b>${p.value}/10</b> · your turn ${p.turn}<br>${esc(p.reason || "")}`, e.clientX, e.clientY); };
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
