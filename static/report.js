/* Report screen — renders the Assessment Engine's output (or the sample report).
 *
 * Order: score and the ONE fix → receipts (counted in code) → what moved the needle (interest changes tied to
 * your exact words) → group → homework → rubric with quotes → impression, what worked / what to change,
 * replay → ElevenLabs extras → next time → transcript.
 * Everything measured in code also renders in offline demo mode, when there is no scored review.
 *
 * Look: the team's premium corporate direction (charcoal panels, off-white text, champagne gold accent, Inter,
 * small radii, no neon). The styles are scoped to .report and injected from here so style.css stays untouched.
 */
window.Report = (() => {
  const MODE = { elevator: "Elevator pitch", lift: "Elevator pitch (3D lift)", coffee: "Coffee chat", event: "Networking event (rooftop)" };

  const REPORT_CSS = `
    .report { --gold: #a8862f; --gold-soft: color-mix(in srgb, #a8862f 12%, transparent); --gold-line: color-mix(in srgb, #a8862f 45%, transparent);
              --r-radius: 8px; --ink: var(--text); max-width: 1040px; gap: 14px; font-variant-numeric: tabular-nums; }
    @media (prefers-color-scheme: dark) { .report { --gold: #d4b574; --gold-soft: color-mix(in srgb, #d4b574 12%, transparent); --gold-line: color-mix(in srgb, #d4b574 45%, transparent); } }
    .report .card { border-radius: var(--r-radius); box-shadow: none; border: 1px solid var(--line); padding: 22px 24px; }
    .report .card h2 { font-size: 11px; font-weight: 600; letter-spacing: .12em; text-transform: uppercase; color: var(--muted); margin: 0 0 12px; }
    .report .card h2 .n { color: var(--gold); margin-right: 8px; }
    .report .lede { font-size: 13px; color: var(--muted); margin: -6px 0 14px; }
    .report .honest { font-size: 12px; color: var(--muted); margin: 12px 0 0; }
    .report .tag { border-radius: 4px; background: var(--gold-soft); color: var(--gold); font-size: 11px; letter-spacing: .04em; text-transform: uppercase; padding: 2px 7px; }
    .report .turn-link { border-radius: 4px; background: transparent; border: 1px solid var(--line); color: var(--muted); font-size: 11px; padding: 1px 6px; margin-left: 4px; cursor: pointer; }
    .report .turn-link:hover { border-color: var(--gold-line); color: var(--gold); }
    .report .banner { border: 1px solid var(--line); border-left: 3px solid var(--gold); border-radius: var(--r-radius); padding: 10px 14px; font-size: 13px; color: var(--muted); background: var(--panel); }
    .report .banner b { color: var(--ink); font-weight: 600; }
    .report .banner .linkish { color: var(--gold); background: none; border: 0; padding: 0; text-decoration: underline; cursor: pointer; font-size: inherit; }
    .report .report-head { align-items: center; gap: 18px; margin: 6px 0 2px; }
    .report .report-head .ghost { border-radius: var(--r-radius); font-size: 13px; }
    .report .report-head h1 { font-size: 26px; letter-spacing: -.015em; font-weight: 600; }
    .report .report-head p { font-size: 13px; }
    /* hero */
    .report .hero { display: grid; grid-template-columns: 180px 1fr; gap: 28px; align-items: center; }
    .report .hero.noscore { grid-template-columns: 1fr; }
    .report .gauge { width: 170px; }
    .report .g-bg { stroke: var(--line); stroke-width: 8; } .report .g-fg { stroke-width: 8; stroke: var(--gold); }
    .report .g-num { font-size: 44px; font-weight: 600; letter-spacing: -.02em; top: 48px; }
    .report .g-band { color: var(--gold); font-size: 11px; letter-spacing: .12em; text-transform: uppercase; margin-top: 0; }
    .report .hero .summary { font-size: 17px; line-height: 1.5; margin: 0 0 10px; }
    .report .hero .kv { font-size: 14px; margin: 6px 0; } .report .hero .kv b { color: var(--muted); font-weight: 500; margin-right: 6px; }
    .report .since { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 12px; font-size: 12px; color: var(--muted); align-items: center; }
    .report .since span { border: 1px solid var(--line); border-radius: 4px; padding: 3px 8px; } .report .since .up { color: var(--ok); } .report .since .down { color: var(--danger); }
    /* the one fix */
    .report .onefix { border-left: 3px solid var(--gold); background: var(--panel); }
    .report .onefix .fix-problem { font-size: 20px; font-weight: 600; letter-spacing: -.01em; line-height: 1.35; margin: 0 0 16px; }
    .report .onefix .fix-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .report .onefix .fix-box { border: 1px solid var(--line); border-radius: var(--r-radius); padding: 14px 16px; }
    .report .onefix .fix-box.say { border-color: var(--gold-line); background: var(--gold-soft); }
    .report .onefix .fix-box span { display: block; font-size: 11px; letter-spacing: .1em; text-transform: uppercase; color: var(--muted); margin-bottom: 6px; }
    .report .onefix .fix-box p { margin: 0; font-size: 15px; line-height: 1.5; }
    .report .onefix .fix-why { margin: 14px 0 0; font-size: 14px; color: var(--muted); }
    /* receipts ledger */
    .report .big3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin: 4px 0 18px; }
    .report .big { border: 1px solid var(--line); border-radius: var(--r-radius); padding: 14px 16px; }
    .report .big b { display: block; font-size: 32px; font-weight: 600; letter-spacing: -.02em; line-height: 1.1; }
    .report .big span { display: block; font-size: 12px; color: var(--muted); margin-top: 6px; }
    .report .big .sub { font-size: 12px; color: var(--muted); margin-top: 4px; }
    .report .big.yes b { color: var(--ok); font-size: 22px; } .report .big.no b { color: var(--danger); font-size: 22px; }
    .report .ledger { display: grid; grid-template-columns: 1fr 1fr; gap: 0 28px; margin: 0; padding: 0; list-style: none; }
    .report .ledger li { display: flex; justify-content: space-between; gap: 12px; padding: 8px 0; border-bottom: 1px solid var(--line); font-size: 14px; }
    .report .ledger li span:first-child { color: var(--muted); } .report .ledger li b { font-weight: 600; white-space: nowrap; }
    .report .ledger li b.yes { color: var(--ok); } .report .ledger li b.no { color: var(--danger); }
    .report .balance-bar { height: 6px; gap: 1px; margin-top: 6px; } .report .b-you { background: var(--gold); } .report .b-them { background: var(--line); }
    .report .balance-legend { font-size: 12px; margin-top: 6px; } .report .balance-legend .sw.you { background: var(--gold); } .report .balance-legend .sw.them { background: var(--line); }
    /* moments */
    .report .moments { list-style: none; padding: 0; margin: 0; }
    .report .moment { display: grid; grid-template-columns: 56px 1fr; gap: 12px; padding: 10px 0; border-bottom: 1px solid var(--line); align-items: start; }
    .report .moment:last-child { border-bottom: 0; }
    .report .moment .delta { font-weight: 600; font-size: 16px; text-align: center; border: 1px solid var(--line); border-radius: 4px; padding: 6px 0; }
    .report .moment .delta.up { color: var(--ok); border-color: color-mix(in srgb, var(--ok) 40%, transparent); } .report .moment .delta.down { color: var(--danger); border-color: color-mix(in srgb, var(--danger) 40%, transparent); }
    .report .moment .delta small { display: block; font-size: 10px; color: var(--muted); font-weight: 500; }
    .report .moment q { display: block; font-size: 14px; line-height: 1.45; } .report .moment q::before { content: "\\201C"; } .report .moment q::after { content: "\\201D"; }
    .report .moment .reason { font-size: 12px; color: var(--muted); margin-top: 3px; }
    /* group + homework */
    .report .people { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 12px; }
    .report .person { border: 1px solid var(--line); border-radius: var(--r-radius); padding: 14px; }
    .report .person.left-out { border-color: color-mix(in srgb, var(--danger) 55%, transparent); }
    .report .person .p-head { display: flex; flex-wrap: wrap; gap: 6px 8px; align-items: center; font-size: 14px; }
    .report .person .p-bar { height: 4px; background: var(--line); border-radius: 2px; margin: 10px 0 8px; overflow: hidden; }
    .report .person .p-bar span { display: block; height: 100%; background: var(--gold); }
    .report .person .p-stats { display: flex; flex-direction: column; gap: 3px; font-size: 13px; color: var(--muted); } .report .person .warn { color: var(--danger); }
    .report .facts { display: flex; flex-wrap: wrap; gap: 6px; }
    .report .fact { font-size: 13px; border-radius: 4px; padding: 4px 9px; border: 1px solid var(--line); color: var(--muted); }
    .report .fact.hit { border-color: var(--gold-line); color: var(--ink); } .report .fact.hit::before { content: "\\2713 "; color: var(--gold); }
    .report .fact i { font-style: normal; opacity: .7; margin-right: 4px; }
    .report .wrong { margin-top: 12px; border-left: 3px solid var(--danger); padding: 6px 12px; font-size: 14px; } .report .wrong p { margin: 4px 0; }
    /* rubric */
    .report .crit { border-radius: var(--r-radius); margin-top: 8px; }
    .report .crit summary { padding: 12px 14px; }
    .report .crit-name { font-size: 14px; } .report .crit-score { font-weight: 600; } .report .crit-bar { background: var(--line); border-radius: 2px; height: 6px; }
    .report .crit-bar span { background: var(--gold) !important; }
    .report .ev-count { font-size: 11px; color: var(--muted); margin-right: 10px; white-space: nowrap; }
    .report .crit-na { border-radius: 4px; }
    .report .evidence { border-left: 2px solid var(--gold); border-radius: 0 4px 4px 0; }
    .report .improve { border-top: 1px solid var(--line); padding-top: 10px; }
    /* lists */
    .report .points { list-style: none; padding: 0; } .report .points li { padding: 8px 0; border-bottom: 1px solid var(--line); margin: 0; } .report .points li:last-child { border-bottom: 0; }
    .report .impression blockquote { border-left: 2px solid var(--gold); background: transparent; padding: 4px 16px; font-size: 16px; line-height: 1.55; }
    .report .better { border-top: 1px solid var(--line); } .report .b-sugg { border: 1px solid var(--gold-line); background: var(--gold-soft); border-radius: var(--r-radius); padding: 10px 12px; }
    .report .b-orig { border: 1px solid var(--line); border-radius: var(--r-radius); padding: 10px 12px; } .report .b-arrow { color: var(--gold); align-self: center; }
    .report .recs { padding-left: 22px; } .report .recs li { padding: 6px 0; } .report .recs li::marker { color: var(--gold); font-weight: 600; }
    .report .grid2 { margin-top: 0; }
    .report .captions.full .line.ev { outline: 1px solid var(--gold-line); }
    @media (max-width: 760px) { .report .hero, .report .onefix .fix-grid, .report .report-grid, .report .big3, .report .ledger, .report .grid2 { grid-template-columns: 1fr; } }
  `;
  function ensureCss() {
    if (document.getElementById("reportCss")) return;
    const s = document.createElement("style"); s.id = "reportCss"; s.textContent = REPORT_CSS; document.head.appendChild(s);
  }

  const turnBtn = (t) => (t == null ? "" : `<button class="turn-link" data-turn="${t}">turn ${t}</button>`);
  const h2 = (n, label) => `<h2>${n ? `<span class="n">${String(n).padStart(2, "0")}</span>` : ""}${label}</h2>`;

  function gauge(score, band) {
    const r = 64, c = 2 * Math.PI * r, frac = score == null ? 0 : score / 100;
    return `<div class="gauge" role="img" aria-label="Overall score ${score ?? "not available"} out of 100">
      <svg viewBox="0 0 160 160"><circle cx="80" cy="80" r="${r}" class="g-bg"/>
        <circle cx="80" cy="80" r="${r}" class="g-fg" style="stroke-dasharray:${c};stroke-dashoffset:${c * (1 - frac)}"/></svg>
      <div class="g-num">${score ?? "—"}<span>/100</span></div>
      <div class="g-band">${esc(band || "")}</div>
    </div>`;
  }

  function evidenceHtml(ev) {
    const who = ev.speaker === "user" ? "You" : ev.speaker_name ? esc(ev.speaker_name) : "Them";
    return `<button class="evidence" data-turn="${ev.turn}" title="Show in transcript">
      <span class="ev-turn">${who} · turn ${ev.turn}</span>“${esc(ev.quote)}”${ev.note ? `<span class="ev-note">${esc(ev.note)}</span>` : ""}</button>`;
  }

  function criterionHtml(c, open) {
    const insufficient = c.score == null;
    const n = c.evidence_count ?? c.evidence.length;
    return `<details class="crit${insufficient ? " insufficient" : ""}"${open ? " open" : ""}>
      <summary>
        <span class="crit-name">${esc(c.name)}${c.weight != null ? `<span class="muted small"> · ${c.weight}%</span>` : ""}</span>
        ${n ? `<span class="ev-count">${n} quote${n === 1 ? "" : "s"}</span>` : ""}
        ${insufficient ? `<span class="crit-na">Insufficient evidence</span>`
          : `<span class="crit-bar"><span style="width:${c.score}%"></span></span><b class="crit-score">${c.score}</b>`}
      </summary>
      <div class="crit-body">
        ${c.band ? `<span class="tag">${esc(c.band)}</span>` : ""}
        <p>${esc(c.explanation)}</p>
        ${c.evidence.length ? `<div class="ev-list">${c.evidence.map(evidenceHtml).join("")}</div>` : ""}
        ${c.improvement ? `<p class="improve"><b>Do this:</b> ${esc(c.improvement)}</p>` : ""}
      </div>
    </details>`;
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
  function groupHtml(r, n) {
    const g = r.receipts?.group;
    if (!g) return "";
    const rows = g.participants.map((p) => `<div class="person${p.addressed ? "" : " left-out"}">
        <div class="p-head"><b>${esc(p.name)}</b>${p.lead ? `<span class="tag">you walked up to</span>` : ""}<span class="muted small">${esc(p.title)}${p.company ? " · " + esc(p.company) : ""}</span></div>
        <div class="p-bar" title="share of what the characters said"><span style="width:${Math.round((p.share || 0) * 100)}%"></span></div>
        <div class="p-stats"><span>spoke ${p.share != null ? Math.round(p.share * 100) + "%" : "—"} of their side</span>
          <span>${p.addressed ? `you addressed them ${p.addressed}× ${p.addressed_turns.map(turnBtn).join(" ")}` : `<b class="warn">never addressed by name</b>`}</span>
          <span>${p.questions_to} question${p.questions_to === 1 ? "" : "s"} to them</span></div></div>`).join("");
    return `<section class="card group">${h2(n, "Who was in the group")}
      <p class="lede">${g.size} people. ${g.everyone_addressed ? "You spoke to everyone by name." : `You never spoke to <b>${g.left_out.map(esc).join(" or ")}</b> by name.`} Counted in code; the "Including everyone" criterion judges how well you brought each person in.</p>
      <div class="people">${rows}</div>
      <p class="honest">${esc(g.note)}</p></section>`;
  }

  // ---------- blocks ----------
  function oneFixHtml(f, n) {
    if (!f) return "";
    return `<section class="card onefix">${h2(n, "The one thing to fix")}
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
      return `<span>${label} ${fmt(before)} → <b class="${cls}">${fmt(now)}</b></span>`;
    };
    const pct = (x) => Math.round(x * 100) + "%";
    const chips = [
      chip("Score", r.overall_score, prev.overall_score),
      chip("Follow-ups", rc.follow_up_questions, prev.follow_up_questions),
      chip("Questions", rc.questions, prev.questions),
      chip("Your share of words", a.user_word_share, prev.user_word_share, pct, false),
    ].filter(Boolean);
    if (!chips.length) return "";
    return `<div class="since"><span style="border:0;padding:0">Since your last ${esc(MODE[r.mode] || "session").toLowerCase()}${prev.character ? ` with ${esc(prev.character)}` : ""}:</span>${chips.join("")}</div>`;
  }

  function balanceBar(share) {
    if (share == null) return "";
    const you = Math.round(share * 100), them = 100 - you;
    return `<div class="balance"><div class="balance-bar"><span class="b-you" style="width:${you}%"></span><span class="b-them" style="width:${them}%"></span></div>
      <div class="balance-legend"><span><i class="sw you"></i>You ${you}%</span><span><i class="sw them"></i>Them ${them}%</span></div></div>`;
  }

  function receiptsHtml(r, n) {
    const a = r.analytics || {}, rc = r.receipts || {};
    const row = (label, value, cls = "") => value == null ? "" : `<li><span>${label}</span><b class="${cls}">${value}</b></li>`;
    const yn = (v, yes = "Yes", no = "No") => (v == null ? null : v ? yes : no);
    const share = a.user_word_share;
    const notMeasured = [["Silences before you answered", rc.silences], ["Your speaking time", a.user_speaking_s], ["Time before you answered", a.avg_response_latency_s], ["Topic changes", rc.topic_changes]]
      .filter(([, v]) => v == null).map(([l]) => l);
    return `<section class="card receipts">${h2(n, "Receipts")}
      <p class="lede">Counted in code from the transcript and timestamps. Not judged by an AI.</p>
      <div class="big3">
        <div class="big"><b>${rc.questions ?? a.user_questions ?? "—"}</b><span>questions you asked</span>${rc.questions ? `<span class="sub">${rc.open_questions ?? 0} open · ${rc.closed_questions ?? 0} yes/no</span>` : ""}</div>
        <div class="big"><b>${rc.follow_up_questions ?? "—"}</b><span>follow-ups on what they just said</span></div>
        <div class="big"><b>${share != null ? Math.round(share * 100) + "%" : "—"}</b><span>of the words were yours</span>${balanceBar(share)}</div>
      </div>
      <ul class="ledger">
        ${row("Duration", a.duration_s != null ? Math.round(a.duration_s) + "s" : null)}
        ${row("Your turns", rc.user_turns ?? a.user_turns)}
        ${row("Longest thing you said", rc.longest_turn_words != null ? `${rc.longest_turn_words} words ${turnBtn(rc.longest_turn)}` : null)}
        ${row("Things you shared about yourself", rc.shared_about_self)}
        ${row("Used their name", rc.used_their_name == null ? null : (rc.used_their_name ? `Yes ${turnBtn(rc.used_their_name_turn)}` : "No"), rc.used_their_name ? "yes" : "no")}
        ${row("Asked for a next step", rc.asked_next_step == null ? null : (rc.asked_next_step ? `${rc.coffee === "accepted" ? "Yes, and they said yes" : rc.coffee === "declined" ? "Yes, declined" : "Yes"} ${turnBtn(rc.next_step_turn)}` : "No"), rc.asked_next_step ? "yes" : "no")}
        ${row("Interruptions by you", rc.interruptions ?? a.interruptions_by_user)}
        ${row("Topic changes", rc.topic_changes)}
        ${row("Silences before you answered", rc.silences == null ? null : `${rc.silences}${rc.silence_list?.length ? ` (${rc.silence_list.map((s) => s.seconds + "s").join(", ")})` : ""}`)}
        ${row("Your speaking time", a.user_speaking_s != null ? a.user_speaking_s + "s" : null)}
        ${row("Time before you answered", a.avg_response_latency_s != null ? a.avg_response_latency_s + "s" : null)}
        ${row("Speaking pace", a.speaking_pace_wpm != null ? a.speaking_pace_wpm + " words/min" : null)}
        ${row("Filler words", a.filler_words)}
      </ul>
      ${rc.follow_ups?.length ? `<p class="honest">Follow-ups: ${rc.follow_ups.map((f) => `“${esc(f.text)}” (${esc(f.picked_up.join(", "))}) ${turnBtn(f.turn)}`).join(" · ")}</p>` : ""}
      ${notMeasured.length ? `<p class="honest">Not measured ${r.channel === "voice" ? "this time" : "in text mode"}: ${notMeasured.join(", ").toLowerCase()}.</p>` : ""}
    </section>`;
  }

  function momentsHtml(r, firstC, n) {
    const ms = r.receipts?.moments || [];
    const list = ms.length ? `<ul class="moments">${ms.map((m) => `<li class="moment">
        <div class="delta ${m.delta > 0 ? "up" : m.delta < 0 ? "down" : ""}">${m.delta > 0 ? "+" : ""}${m.delta}<small>to ${m.value}/10</small></div>
        <div><q>${esc(m.quote)}</q><div class="reason">${esc(m.reason)} · ${turnBtn(m.turn)}</div></div></li>`).join("")}</ul>`
      : `<p class="muted small">${esc(firstC)}'s interest never moved. Nothing you said changed how they felt about the conversation.</p>`;
    return `<section class="card">${h2(n, `What moved the needle for ${esc(firstC)}`)}
      <p class="lede">Each time the Conversation Manager changed ${esc(firstC)}'s interest (1 = looking for an exit, 10 = fully engaged), tied to the line of yours that did it.</p>
      ${list}</section>`;
  }

  function homeworkHtml(r, firstC, n) {
    const hw = r.receipts?.homework;
    const wrong = r.wrong_assumptions || [];
    if (!hw && !wrong.length) return "";
    const facts = hw ? hw.facts.map((f) => `<span class="fact${f.mentioned ? " hit" : ""}" title="${esc(f.kind)}"><i>${esc(f.kind)}:</i>${esc(f.fact)}${f.mentioned ? ` ${turnBtn(f.turn)}` : ""}</span>`).join("") : "";
    return `<section class="card homework">${h2(n, "Homework check")}
      <p class="lede">${hw ? `You brought up <b>${hw.used} of ${hw.total}</b> things from ${r.receipts?.group ? "their profiles" : esc(firstC) + "'s profile"}.` : ""} ${wrong.length ? `The review found <b>${wrong.length}</b> thing${wrong.length === 1 ? "" : "s"} you got wrong about them.` : r.status === "ok" ? "Nothing you said about them contradicted their profile." : ""}</p>
      <div class="facts">${facts}</div>
      ${hw?.hooks_total ? `<p class="honest">You asked <b>${hw.hooks_used.length} of ${hw.hooks_total}</b> questions from your prep card.${hw.hooks_used.length ? " " + hw.hooks_used.map((h) => `“${esc(h.question)}” ${turnBtn(h.turn)}`).join(" · ") : ""}</p>` : ""}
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
    const scored = r.status === "ok";
    const banners = [];
    if (r.is_sample) banners.push(`<div class="banner"><b>Sample report.</b> Hand-written for the scripted demo, not generated from a live conversation.</div>`);
    if (r.rubric?.is_placeholder) banners.push(`<div class="banner"><b>Placeholder rubric.</b> The team's rubric will replace it.</div>`);
    if (!scored) banners.push(`<div class="banner"><b>No AI review for this session.</b> ${esc(r.unavailable_reason || r.overall_note || "")} Everything below was counted in code from your conversation. <button class="linkish" id="seeSample">See a sample scored report</button></div>`);
    const backLabel = { lift3d: r.mode === "event" ? "← Back to the party" : "← Back to the lobby", world: "← Back to the event", setup: "← Practise again", dashboard: "← Home", reports: "← All reports" }[backTo] || "← Back";
    const when = r.generated_at ? new Date(r.generated_at * 1000).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "";
    let n = 0;
    const next = () => ++n;

    $("reportBody").innerHTML = `
      ${banners.join("")}
      <div class="report-head">
        <button class="ghost" id="reportBack">${backLabel}</button>
        <div><h1>${esc(title)}</h1>
        <p class="muted">${isGroup ? `Group of ${parts.length}` : `${esc(r.character?.title || "")}${r.character?.company ? " · " + esc(r.character.company) : ""}`} · ${esc(MODE[r.mode] || r.mode || "")}${r.coffee === "accepted" ? " · coffee chat agreed" : r.coffee === "declined" ? " · coffee chat declined" : ""} · ${esc(r.personality || "")} · ${esc(when)}</p></div>
      </div>

      ${scored ? `<section class="card hero">
        ${gauge(r.overall_score, r.overall_band)}
        <div>${h2(next(), "Overall")}<p class="summary">${esc(r.overall_summary || r.overall_note || "")}</p>
          ${r.overall_note && r.overall_summary ? `<p class="muted small">${esc(r.overall_note)}</p>` : ""}
          ${r.what_you_were_asking_for ? `<p class="kv"><b>What ${esc(firstC)} thought you wanted</b> ${esc(r.what_you_were_asking_for)}</p>` : ""}
          ${sinceHtml(r.previous, r)}
          <p class="honest">Rubric: ${esc(r.rubric?.name || "")}. Overall score is the weighted average of the criteria below, computed in code.</p></div>
      </section>` : ""}

      ${oneFixHtml(r.headline_fix, scored ? next() : null)}

      ${receiptsHtml(r, next())}
      ${momentsHtml(r, firstC, next())}
      ${groupHtml(r, isGroup ? next() : null)}
      ${homeworkHtml(r, firstC, next())}

      ${scored ? `<section class="card">${h2(next(), "Rubric breakdown")}<p class="lede">Every score rests on quotes from your transcript; quotes the engine could not find were thrown out${r.evidence_dropped ? ` (${r.evidence_dropped} dropped this time)` : ""}. Open a criterion for the reasoning; click a quote to find it below.</p>
          ${r.criteria.map((c, i) => criterionHtml(c, i === 0)).join("")}</section>` : ""}

      ${r.character_impression ? `<section class="card impression">${h2(next(), `${esc(firstC)}'s impression of you`)}<blockquote>${esc(r.character_impression)}</blockquote>
        <p class="honest">Written from the character's point of view by the Assessment Engine, from the conversation and the moments above.</p></section>` : ""}

      ${r.strengths?.length || r.areas_to_improve?.length ? `<div class="grid2">
        <section class="card">${h2(next(), "What worked")}<ul class="points">${(r.strengths || []).map((p) => `<li>${esc(p.point)} ${turnBtn(p.turn)}</li>`).join("")}</ul></section>
        <section class="card">${h2(next(), "What to change")}<ul class="points">${(r.areas_to_improve || []).map((p) => `<li>${esc(p.point)} ${turnBtn(p.turn)}</li>`).join("")}</ul></section>
      </div>` : ""}

      ${r.better_responses?.length ? `<section class="card">${h2(next(), "Replay these lines")}
        ${r.better_responses.map((b) => `<div class="better">
          <div class="b-orig"><span class="muted small">You said · turn ${b.turn}</span><p>“${esc(b.original)}”</p></div>
          <div class="b-arrow">→</div>
          <div class="b-sugg"><span class="muted small">Try instead</span><p>“${esc(b.suggested)}”</p></div>
          <p class="b-why"><b>Why it works:</b> ${esc(b.why)}</p></div>`).join("")}</section>` : ""}

      <div id="reportExtras"></div>

      ${r.next_time?.length ? `<section class="card">${h2(next(), "Next time")}<ol class="recs">${r.next_time.map((t) => `<li>${esc(t.tip)} ${turnBtn(t.turn)}</li>`).join("")}</ol></section>`
        : r.recommendations?.length ? `<section class="card">${h2(next(), "Next time")}<ol class="recs">${r.recommendations.map((x) => `<li>${esc(x)}</li>`).join("")}</ol></section>` : ""}

      <section class="card">${h2(next(), "Transcript")}<p class="lede">Outlined lines are quoted above.</p>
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
  }

  function jumpTo(turn) {
    const el = document.getElementById(`line-${turn}`);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash");
  }

  return { render };
})();
