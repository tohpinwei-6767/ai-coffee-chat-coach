/* Start menu, settings and personalised practice (Pin Wei, 3D world & UI).
 *
 * The menu sits over a slow drone shot of the rooftop party (drawn by lift3d.js). From here:
 *  - Free play: the tower with the concierge (elevator pitch or rooftop party)
 *  - Personalised practice: LinkedIn URL + their "Save to PDF" file -> profile -> recent news with sources ->
 *    elevator pitch (45 s, in the lift) or coffee chat (up to 10 min, seated at a table on the roof)
 *  - Reports, How to play, Settings (volumes, look and microphone sensitivity, subtitles, microphone test)
 *
 * Nothing is scraped from LinkedIn: the URL only opens the profile for the user and helps the news search.
 * Uses globals from app.js: $, api, esc, S, go, show, openReport.
 */
(() => {
  // ---------------- settings (saved in this browser) ----------------
  const DEFAULTS = { music: 0.7, voice: 1, look: 1, mic: 0.5, subs: true };
  const load = () => { try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem("rapport.settings") || "{}") }; } catch { return { ...DEFAULTS }; } };
  window.Settings = load();
  const saveSettings = () => { try { localStorage.setItem("rapport.settings", JSON.stringify(window.Settings)); } catch {} };

  const M = { panel: null, char: null, gender: null, personality: "friendly", ctx: [], sample: false, busy: false };

  function open() {
    $("menu3d").classList.remove("hidden");
    closePanel();
    renderStatus();
    setTimeout(() => $("menuList").querySelector(".menu-item")?.focus({ preventScroll: true }), 60);
  }
  function close() { $("menu3d").classList.add("hidden"); stopMicTest(); }
  function openPanel(id) {
    closePanel();
    M.panel = id; $(id).classList.remove("hidden"); $("menu3d").classList.add("panel-open");
    $(id).querySelector(".mp-body").scrollTop = 0;
  }
  function closePanel() {
    if (M.panel) $(M.panel).classList.add("hidden");
    M.panel = null; $("menu3d").classList.remove("panel-open"); stopMicTest();
  }
  function renderStatus() {
    if (!S.status) return;
    const llm = S.status.llm_provider === "openai" ? "OpenAI" : "Claude";
    $("menuStatus").innerHTML = [
      S.status.mock_mode ? `<span class="ms warn">Offline demo, no ${llm} key</span>` : `<span class="ms ok">${llm} connected</span>`,
      S.status.voice_ready ? `<span class="ms ok">Voice ready</span>` : `<span class="ms warn">Voice not set up, typing mode</span>`,
    ].join("");
  }

  function act(a) {
    if (a === "free") return window.Lift3D?.startFreePlay();
    if (a === "personal") { openPanel("panelPersonal"); renderPersonalities(); return; }
    if (a === "reports") { close(); return go("reports"); }
    if (a === "how") return openPanel("panelHow");
    if (a === "settings") { openPanel("panelSettings"); return paintSettings(); }
  }

  // ---------------- personalised practice ----------------
  const lines = (s) => (s || "").split("\n").map((x) => x.trim()).filter(Boolean);
  const split3 = (l) => l.split("|").map((x) => x.trim());
  function fill(p, { sample = false, text = "" } = {}) {
    $("pName").value = p.full_name || ""; $("pTitle").value = p.current_title || ""; $("pCompany").value = p.current_company || "";
    $("pRoles").value = (p.previous_roles || []).map((r) => [r.title, r.company, r.dates].join(" | ")).join("\n");
    $("pEdu").value = (p.education || []).map((e) => [e.degree, e.institution, e.years].join(" | ")).join("\n");
    $("pHigh").value = (p.highlights || []).join("\n");
    M.sample = sample; $("pSampleBadge").classList.toggle("hidden", !sample);
    // LinkedIn lists pronouns when people add them; otherwise the user picks (we don't guess gender from a name)
    const pro = /\b(she\s*\/\s*her)\b/i.test(text) ? "female" : /\b(he\s*\/\s*him)\b/i.test(text) ? "male" : null;
    setGender(pro || (sample ? "female" : M.gender));
    $("pGenderNote").textContent = pro ? "From the pronouns on their profile. Sets their 3D look and voice." : "Pick one. It sets their 3D look and voice.";
    M.ctx = []; renderCtx();
    $("pReview").scrollIntoView({ behavior: "smooth", block: "start" });
  }
  function setGender(g) {
    M.gender = g;
    $("pGender").querySelectorAll("button").forEach((b) => b.classList.toggle("sel", b.dataset.v === g));
  }
  function readProfile() {
    const manual = lines($("pCtxManual").value);
    const chosen = M.ctx.filter((c) => c.on);
    return {
      full_name: $("pName").value.trim(), current_title: $("pTitle").value.trim(), current_company: $("pCompany").value.trim(),
      previous_roles: lines($("pRoles").value).map((l) => { const [title = "", company = "", dates = ""] = split3(l); return { title, company, dates }; }),
      education: lines($("pEdu").value).map((l) => { const [degree = "", institution = "", years = ""] = split3(l); return { degree, institution, years }; }),
      // recent context becomes allowed talking points (each news item keeps its source)
      highlights: [...lines($("pHigh").value),
        ...chosen.map((c) => `Recent${c.date ? ` (${c.date})` : ""}: ${c.fact}`),
        ...manual.map((m) => `Recent: ${m}`)],
      recent_sources: chosen.map((c) => ({ fact: c.fact, source_url: c.source_url })),   // kept with the session as evidence
      linkedin_url: $("pUrl").value.trim() || undefined,
    };
  }

  async function readFile(file) {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { $("pMsg").textContent = "That file is larger than 5 MB."; return; }
    $("pMsg").textContent = `Reading ${file.name}…`; $("pDropText").textContent = file.name;
    try {
      const b64 = await new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result).split(",")[1] || ""); r.onerror = () => reject(new Error("Couldn't read the file."));
        r.readAsDataURL(file);
      });
      const res = await api("/api/profile/upload", { filename: file.name, data: b64 });
      fill(res.profile, { text: res.text });
      $("pMsg").textContent = S.status.mock_mode
        ? "Read in offline mode: only a rough guess. Add a Claude key for proper reading. Please check the details below."
        : "Done. Please check the details below.";
      if (!S.status.mock_mode) findNews();
    } catch (e) { $("pMsg").textContent = e.message; }
  }
  async function readPasted() {
    const text = $("pPaste").value.trim(); if (!text) return;
    $("pMsg").textContent = "Reading…";
    try { fill(await api("/api/profile/extract", { text }), { text }); $("pMsg").textContent = "Done. Please check the details below."; if (!S.status.mock_mode) findNews(); }
    catch (e) { $("pMsg").textContent = e.message; }
  }
  async function useSample() {
    fill(await api("/api/sample-profile"), { sample: true });
    $("pMsg").textContent = "Sample profile loaded. A fictional person, for demos.";
  }

  async function findNews() {
    const name = $("pName").value.trim();
    if (!name) { $("pCtx").innerHTML = `<p class="mp-fine">Add their name first.</p>`; return; }
    $("pFind").disabled = true; $("pCtx").innerHTML = `<p class="mp-fine">Searching recent public news…</p>`;
    try {
      const r = await api("/api/profile/context", { name, title: $("pTitle").value, company: $("pCompany").value, url: $("pUrl").value });
      M.ctx = (r.items || []).map((x) => ({ ...x, on: true }));
      renderCtx(r.note);
    } catch (e) { $("pCtx").innerHTML = `<p class="mp-fine">${esc(e.message)}</p>`; }
    finally { $("pFind").disabled = false; }
  }
  function renderCtx(note = "") {
    $("pCtx").innerHTML = M.ctx.map((c, i) => `<label class="ctx-item"><input type="checkbox" data-i="${i}" ${c.on ? "checked" : ""} />
      <span><b>${esc(c.fact)}</b><a href="${esc(c.source_url)}" target="_blank" rel="noopener noreferrer">${esc(c.source_title || new URL(c.source_url).hostname)}${c.date ? ` · ${esc(c.date)}` : ""}</a></span></label>`).join("")
      + (note ? `<p class="mp-fine">${esc(note)}</p>` : "");
    $("pCtx").querySelectorAll("input[type=checkbox]").forEach((cb) => (cb.onchange = () => { M.ctx[+cb.dataset.i].on = cb.checked; }));
  }

  function renderPersonalities() {
    const ps = S.status?.personalities || {};
    $("pPers").innerHTML = Object.entries(ps).map(([k, v]) => `<button type="button" class="chip-btn${M.personality === k ? " sel" : ""}" data-k="${k}" title="${esc(v.blurb)}">${esc(v.label)}</button>`).join("");
    $("pPers").querySelectorAll("button").forEach((b) => (b.onclick = () => { M.personality = b.dataset.k; renderPersonalities(); }));
  }

  function startPersonal(mode) {
    const profile = readProfile();
    if (!profile.full_name) { $("pStartMsg").textContent = "Add their name, or load their LinkedIn PDF first."; $("pName").focus(); return; }
    if (!M.gender) { $("pStartMsg").textContent = "Pick their gender so we can set their look and voice."; $("pGender").scrollIntoView({ behavior: "smooth", block: "center" }); return; }
    if (!window.Lift3D?.loaded) { $("pStartMsg").textContent = "The 3D world is still loading."; return; }
    $("pStartMsg").textContent = "";
    try { localStorage.setItem("rapport.personal", JSON.stringify({ profile, gender: M.gender, personality: M.personality, url: $("pUrl").value })); } catch {}
    const female = M.gender === "female";
    const char = {
      id: "personal", profile, personality: M.personality,
      avatar: female ? "business_female_04" : "business_male_02",   // full avatars with facial movement
      voice_hint: { gender: M.gender }, look: { body: M.gender }, color: "#c8a96a",
      ambient_lines: [], connections: [], sample: M.sample,
    };
    window.Lift3D.startPersonal(char, mode);
  }

  function restorePersonal() {
    try {
      const saved = JSON.parse(localStorage.getItem("rapport.personal") || "null"); if (!saved) return;
      const p = saved.profile || {};
      $("pName").value = p.full_name || ""; $("pTitle").value = p.current_title || ""; $("pCompany").value = p.current_company || "";
      $("pRoles").value = (p.previous_roles || []).map((r) => [r.title, r.company, r.dates].join(" | ")).join("\n");
      $("pEdu").value = (p.education || []).map((e) => [e.degree, e.institution, e.years].join(" | ")).join("\n");
      $("pHigh").value = (p.highlights || []).filter((h) => !/^Recent/.test(h)).join("\n");
      $("pUrl").value = saved.url || ""; M.personality = saved.personality || "friendly"; setGender(saved.gender || null);
    } catch {}
  }

  // ---------------- settings panel + microphone test ----------------
  function paintSettings() {
    const s = window.Settings;
    $("sMusic").value = s.music; $("sVoice").value = s.voice; $("sLook").value = s.look; $("sMic").value = s.mic; $("sSubs").checked = s.subs !== false;
    paintMark();
  }
  const paintMark = () => { $("micMark").style.left = `${vadOn() * 100}%`; };
  /** Speech-detection threshold from the sensitivity slider (0 = needs loud speech, 1 = picks up quiet speech). */
  const vadOn = () => 0.85 - 0.6 * (window.Settings.mic ?? 0.5);
  window.Settings.vadOn = vadOn;
  let mic = null;
  async function startMicTest() {
    if (mic) return stopMicTest();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const ctx = new (window.AudioContext || window.webkitAudioContext)(), src = ctx.createMediaStreamSource(stream), an = ctx.createAnalyser();
      an.fftSize = 1024; src.connect(an);
      const buf = new Float32Array(an.fftSize); let heard = 0;
      mic = { stream, ctx, raf: 0 };
      $("micName").textContent = stream.getAudioTracks()[0]?.label || "Default microphone";
      $("micBtn").textContent = "Stop test"; $("micMsg").textContent = "Say something…";
      const loop = () => {
        an.getFloatTimeDomainData(buf);
        let sum = 0; for (const v of buf) sum += v * v;
        const level = Math.min(1, Math.sqrt(sum / buf.length) * 9);
        $("micLevel").style.width = `${(level * 100).toFixed(0)}%`;
        $("micLevel").classList.toggle("on", level >= vadOn());
        if (level >= vadOn()) { heard++; if (heard > 8) $("micMsg").textContent = "We can hear you clearly."; }
        mic.raf = requestAnimationFrame(loop);
      };
      loop();
    } catch { $("micMsg").textContent = "The microphone is blocked. Allow it in your browser's address bar and try again."; }
  }
  function stopMicTest() {
    if (!mic) return;
    cancelAnimationFrame(mic.raf); mic.stream.getTracks().forEach((t) => t.stop()); mic.ctx.close().catch(() => {});
    mic = null; $("micBtn").textContent = "Start test"; $("micLevel").style.width = "0%";
  }

  // ---------------- wiring ----------------
  function init() {
    $("menuList").querySelectorAll(".menu-item").forEach((b) => (b.onclick = () => act(b.dataset.act)));
    document.querySelectorAll("#menu3d [data-back]").forEach((b) => (b.onclick = () => closePanel()));
    // keyboard: arrows move between menu items, Esc closes a panel
    document.addEventListener("keydown", (e) => {
      if ($("menu3d").classList.contains("hidden")) return;
      if (e.key === "Escape" && M.panel) { e.preventDefault(); closePanel(); return; }
      if (M.panel || !["ArrowDown", "ArrowUp"].includes(e.key)) return;
      const items = [...$("menuList").querySelectorAll(".menu-item")], i = items.indexOf(document.activeElement);
      e.preventDefault(); items[(i + (e.key === "ArrowDown" ? 1 : items.length - 1)) % items.length].focus();
    });
    // personalised
    $("pOpenUrl").onclick = () => {
      const u = $("pUrl").value.trim();
      if (!/^https?:\/\/([a-z]+\.)?linkedin\.com\//i.test(u)) { $("pMsg").textContent = "Paste their LinkedIn profile link first (it starts with https://www.linkedin.com/in/)."; return; }
      window.open(u, "_blank", "noopener");
    };
    $("pFile").onchange = (e) => { readFile(e.target.files[0]); e.target.value = ""; };
    const drop = $("pDrop");
    ["dragenter", "dragover"].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add("over"); }));
    ["dragleave", "drop"].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.remove("over"); }));
    drop.addEventListener("drop", (e) => readFile(e.dataTransfer.files[0]));
    $("pSample").onclick = useSample;
    $("pPasteToggle").onclick = () => $("pPasteWrap").classList.toggle("hidden");
    $("pPasteGo").onclick = readPasted;
    $("pFind").onclick = findNews;
    $("pGender").querySelectorAll("button").forEach((b) => (b.onclick = () => setGender(b.dataset.v)));
    document.querySelectorAll("#panelPersonal .mode-card").forEach((b) => (b.onclick = () => startPersonal(b.dataset.mode)));
    restorePersonal();
    // settings
    const bind = (id, key, num = true) => ($(id).oninput = () => { window.Settings[key] = num ? +$(id).value : $(id).checked; saveSettings(); if (key === "mic") paintMark(); });
    bind("sMusic", "music"); bind("sVoice", "voice"); bind("sLook", "look"); bind("sMic", "mic"); bind("sSubs", "subs", false);
    $("micBtn").onclick = startMicTest;
    // the top bar's Home goes to this menu
    document.querySelectorAll('#nav button[data-go="menu"]').forEach((b) => (b.onclick = () => { go("lift3d"); window.Lift3D?.showMenu(); }));
  }
  window.addEventListener("DOMContentLoaded", () => setTimeout(init, 0));
  window.Menu = { open, close, act };
})();
