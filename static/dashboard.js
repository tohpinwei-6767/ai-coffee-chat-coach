/* Dashboard (start screen) + session history list. */
window.Dashboard = (() => {
  const MODE = { elevator: "Elevator pitch", lift: "Elevator pitch (3D lift)", coffee: "Coffee chat", event: "Networking event (rooftop)" };

  function init() {
    $("eventName").textContent = S.event?.name || "Practise networking out loud.";
    $("eventTagline").textContent = S.event?.tagline || "Tonight";
    if ($("goWorld")) $("goWorld").onclick = () => go("world");   // 2D event retired from the menu (code kept)
    $("goLift").onclick = () => go("lift3d");
    if ($("heroGo")) $("heroGo").onclick = () => go("lift3d");
    $("goSetup").onclick = () => go("setup");
    $("demoBtn").onclick = () => startDemo();
    $("openSample").onclick = () => openReport("sample", { backTo: "dashboard" });
    $("openSample2").onclick = () => openReport("sample", { backTo: "reports" });
    renderRoster();
  }

  function renderRoster() {
    const met = window.World?.met || {};
    $("roster").innerHTML = (S.characters || []).map((c) => {
      const p = c.profile, pers = S.status.personalities[c.personality];
      const m = met[c.id];
      return `<button class="guest" data-id="${esc(c.id)}">
        <div class="guest-top"><div class="avatar" style="background:${esc(c.color)}22;color:${esc(c.color)}">${esc(initials(p.full_name))}</div>
          ${m ? `<span class="met">✓ Met${m.score != null ? ` · ${m.score}` : ""}</span>` : ""}</div>
        <b>${esc(p.full_name)}</b>
        <span class="muted small">${esc(p.current_title)}</span>
        <span class="muted small">${esc(p.current_company)}</span>
        <span class="tag">${esc(pers?.label || c.personality)}</span>
      </button>`;
    }).join("");
    $("roster").querySelectorAll(".guest").forEach((b) => (b.onclick = () => go("lift3d")));
  }

  async function loadSessions() {
    try { return (await api("/api/sessions")).sessions; } catch { return []; }
  }

  function rowHtml(s) {
    const when = s.started_at ? new Date(s.started_at * 1000).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "";
    const score = s.score != null ? `<span class="score-pill">${s.score}</span>` : `<span class="score-pill na">·</span>`;
    return `<button class="session-row" data-id="${esc(s.id)}">
      ${score}
      <span><b>${esc(s.character || "Unknown")}</b><span class="muted small"> · ${esc(MODE[s.mode] || s.mode)} · ${esc(s.channel)}</span><br>
      <span class="muted small">${esc(when)} · ${Math.round(s.duration_s || 0)}s · ${s.user_turns || 0} turns</span></span>
      <span class="chev">›</span></button>`;
  }

  async function refresh() {
    renderRoster();
    const sessions = await loadSessions();
    $("recent").innerHTML = sessions.length
      ? sessions.slice(0, 5).map(rowHtml).join("")
      : `<p class="muted">No sessions yet. Enter the event and talk to someone, or open the sample report to see what you will get.</p>`;
    bindRows("recent", "dashboard");
  }

  async function renderReportList() {
    const sessions = await loadSessions();
    $("reportList").innerHTML = sessions.length ? sessions.map(rowHtml).join("") : `<p class="muted">No sessions yet.</p>`;
    bindRows("reportList", "reports");
  }

  function bindRows(elId, backTo) {
    $(elId).querySelectorAll(".session-row").forEach((b) => (b.onclick = () => openReport(b.dataset.id, { backTo })));
  }

  return { init, refresh, renderReportList, renderRoster };
})();
