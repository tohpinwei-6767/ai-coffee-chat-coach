/* Prep card on the Custom practice screen: what to ask this person, built only from the document you uploaded.
 *
 * The profile form shows six fields; the extractor returns more (headline, About, skills, talking points, hooks).
 * This file keeps those extras so they travel with the profile into the session (the character prompt and the
 * review's homework check read them), and draws the card. Loaded by app.js; the card sits under the profile card.
 */
window.ProfilePrep = (() => {
  const KEEP = ["headline", "location", "summary", "skills", "languages", "certifications", "talking_points", "hooks",
                "years_experience", "source_format", "first_name", "notes"];
  let extra = {};

  const CSS = `
    .prep { border: 1px solid var(--ai); background: linear-gradient(180deg, var(--ai-soft), var(--panel) 60%); margin-top: 16px; }
    .prep h2 { color: var(--ai); }
    .prep .prep-grid { display: grid; grid-template-columns: 1.2fr 1fr; gap: 16px; }
    .prep h3 { font-size: 13px; margin: 10px 0 6px; color: var(--muted); }
    .prep ol, .prep ul { margin: 0; padding-left: 18px; } .prep li { margin: 6px 0; font-size: 14px; }
    .prep .src { display: block; font-size: 12px; color: var(--muted); font-style: italic; }
    .prep .chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 4px; }
    .prep .chip { font-size: 12px; border: 1px solid var(--line); border-radius: 999px; padding: 2px 9px; background: var(--panel); }
    .prep .about { font-size: 13px; color: var(--muted); margin: 6px 0 0; }
    .prep .honest { font-size: 12px; color: var(--muted); margin-top: 12px; }
    @media (max-width: 760px) { .prep .prep-grid { grid-template-columns: 1fr; } }
  `;
  function ensureCss() {
    if (document.getElementById("prepCss")) return;
    const s = document.createElement("style"); s.id = "prepCss"; s.textContent = CSS; document.head.appendChild(s);
  }

  /** Remembers the extra fields and draws the card. Called by fillProfile(). */
  function show(p) {
    extra = {};
    KEEP.forEach((k) => { const v = p?.[k]; if (v != null && v !== "" && !(Array.isArray(v) && !v.length)) extra[k] = v; });
    const host = document.getElementById("profileCard");
    if (!host) return;
    let el = document.getElementById("prepCard");
    if (!el) { el = document.createElement("section"); el.id = "prepCard"; host.insertAdjacentElement("afterend", el); }
    const hooks = p?.hooks || [], points = p?.talking_points || [];
    if (!hooks.length && !points.length && !p?.summary) { el.className = "hidden"; el.innerHTML = ""; return; }
    ensureCss();
    el.className = "card prep";
    const first = p.first_name || (p.full_name || "them").split(/\s+/)[0];
    const offline = typeof S !== "undefined" && S?.status?.mock_mode;   // S = app state (app.js)
    const facts = [p.years_experience ? `${p.years_experience} of experience` : "", p.location || ""].filter(Boolean).join(" · ");
    el.innerHTML = `
      <h2>Do your homework on ${esc(first)}</h2>
      ${facts ? `<p class="muted small">${esc(facts)}</p>` : ""}
      <div class="prep-grid">
        <div>
          <h3>Questions only ${esc(first)} can answer</h3>
          <ol>${hooks.map((h) => `<li>${esc(h.question)}<span class="src">from: “${esc(h.source)}”</span></li>`).join("")}</ol>
        </div>
        <div>
          ${points.length ? `<h3>${esc(first)} would happily talk about</h3><ul>${points.map((t) => `<li>${esc(t.point)}</li>`).join("")}</ul>` : ""}
          ${p.skills?.length ? `<h3>Top skills</h3><div class="chips">${p.skills.map((s) => `<span class="chip">${esc(s)}</span>`).join("")}</div>` : ""}
          ${p.summary ? `<h3>In their words</h3><p class="about">${esc(p.summary.length > 320 ? p.summary.slice(0, 317) + "…" : p.summary)}</p>` : ""}
        </div>
      </div>
      <p class="honest">${offline ? "Offline mode: these questions are templates filled with facts from the document." : "Every question is tied to a quote from the document; anything the AI could not source was dropped."}
        ${p.source_format === "linkedin_pdf" ? " Read from LinkedIn's PDF export in code." : ""} After the conversation, the report checks which of these you actually used.</p>`;
  }

  /** Extra profile fields to send with the form. Called by readProfile(). */
  function extras() { return extra; }

  return { show, extras };
})();
