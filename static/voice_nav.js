/* Hold M to record; release to submit. Submitted navigation runs hands-free. */
window.VoiceNav = (() => {
  const commands = { forward: "forward", "move forward": "forward", "walk forward": "forward", back: "back", backward: "back", "move back": "back", "move backward": "back", "step left": "left", "move left": "left", "step right": "right", "move right": "right", "turn left": "turnLeft", "turn right": "turnRight", "turn around": "turnAround", stop: "stop", "stop moving": "stop" };
  let held = false, recording = null, captureSeq = 0, requestSeq = 0, pending = null;
  let context = null, conversation = false, hidden = false, helpPinned = false, arrivalPrompt = false;
  let announcement = null, announcementQueue = [], announcementTimer = null, announcementUnavailable = false;
  function stopAnnouncement() {
    clearTimeout(announcementTimer);
    const old = announcement; announcement = null;
    if (old) { old.pause(); old.removeAttribute("src"); old.load(); }
  }
  function nextAnnouncement() {
    if (announcement) return;
    const item = announcementQueue.shift();
    if (!item) return;
    if (item.seq !== requestSeq || blocked()) {
      nextAnnouncement(); return;
    }
    if (item.kind === "moving" && window.Lift3D?.navigationTarget() !== item.target) {
      const outcome = window.Lift3D?.navigationOutcome();
      if (outcome?.id === item.target && outcome.status === "arrived") item.kind = "arrived";
      else { nextAnnouncement(); return; }
    }
    const audio = new Audio(); announcement = audio;
    audio.volume = Math.max(0, Math.min(1, window.Settings?.voice ?? 1));
    audio.src = `/api/navigation/announcement?${new URLSearchParams({ kind: item.kind, target: item.target || "" })}`;
    const finish = () => {
      if (announcement !== audio) return;
      stopAnnouncement(); nextAnnouncement();
    };
    audio.onended = finish;
    audio.onerror = () => { announcementUnavailable = true; finish(); };
    announcementTimer = setTimeout(finish, 15000);
    audio.play().catch(() => { if (announcement === audio) { announcementUnavailable = true; finish(); } });
  }
  function announce(kind, seq, target = "") {
    announcementQueue.push({ kind, seq, target }); nextAnnouncement();
  }
  const parse = (text) => commands[String(text).toLowerCase().replace(/[.,!?]/g, "").replace(/\s+/g, " ").trim()] || null;
  function status(text) {
    for (const id of ["voiceNavStatus", "voiceNavFeedback"]) {
      const el = document.getElementById(id); if (el && el.textContent !== text) el.textContent = text;
    }
  }
  function showHelp(open) {
    const panel = document.getElementById("voiceNavHelp"); if (panel) panel.hidden = !open;
    document.getElementById("voiceNavHelpToggle")?.setAttribute("aria-expanded", String(open));
  }
  function blocked() {
    if (hidden || document.hidden) return "Paused while tab is inactive";
    if (conversation) return "Paused during conversation — WASD available";
    return window.Lift3D?.navigationContext().reason || "";
  }
  function render() {
    const controls = document.getElementById("voiceNavControls"); if (!controls) return;
    controls.hidden = !window.Lift3D?.navigationContext().showIndicator;
    if (controls.hidden) { helpPinned = false; showHelp(false); }
    const indicator = document.getElementById("voiceNavIndicator"), active = held && !blocked();
    indicator.dataset.active = String(active);
    indicator.textContent = `Voice Navigation: ${active ? "on" : "off"}`;
    const prompt = document.getElementById("voiceNavPrompt");
    if (prompt) prompt.hidden = !arrivalPrompt || controls.hidden;
  }
  function stopCapture() {
    captureSeq++; held = false;
    const old = recording; recording = null;
    if (old) {
      clearTimeout(old.limit);
      try { if (old.rec.state !== "inactive") old.rec.stop(); }
      finally { old.stream.getTracks().forEach((track) => track.stop()); }
    }
    render(); return old;
  }
  function cancel() {
    requestSeq++; pending?.abort(); pending = null;
    announcementQueue = []; stopAnnouncement();
    stopCapture(); window.Lift3D?.cancelVoiceMovement();
  }
  async function beginHold() {
    cancel(); arrivalPrompt = false; held = true;
    context = window.Lift3D.navigationContext().key;
    render(); status("Connecting microphone…");
    const generation = captureSeq;
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) throw new Error("Microphone recording unavailable. Use localhost or HTTPS.");
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      if (generation !== captureSeq || !held || blocked()) { stream.getTracks().forEach((t) => t.stop()); return; }
      let rec;
      try {
        const mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus") ? "audio/webm;codecs=opus" : "";
        rec = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 64000 } : {});
      } catch (error) { stream.getTracks().forEach((t) => t.stop()); throw error; }
      const chunks = [], capture = { stream, rec };
      capture.done = new Promise((resolve) => { rec.onstop = () => resolve(new Blob(chunks, { type: rec.mimeType || "audio/webm" })); });
      rec.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
      rec.onerror = () => { if (recording === capture) { cancel(); status("Recording failed. Hold M to retry."); } };
      recording = capture; rec.start();
      capture.limit = setTimeout(release, 30000);
      status("Listening — release M to submit your instruction");
    } catch (error) {
      if (generation === captureSeq) { cancel(); status(`${error.message || "Microphone unavailable."} Hold M again to retry; WASD still works.`); }
    }
  }
  async function release() {
    if (!held) return;
    const capture = stopCapture();
    if (!capture) { status("Hold M again and allow microphone access before speaking."); return; }
    const seq = ++requestSeq, controller = new AbortController(); pending = controller;
    const valid = () => seq === requestSeq && !blocked();
    status("Processing your instruction…");
    announce("processing", seq);
    const timer = setTimeout(() => controller.abort(), 65000);
    try {
      const blob = await capture.done;
      if (!valid()) return;
      if (blob.size < 100 || blob.size > 4e6) { status("No usable instruction recorded. Hold M and try again."); announce("retry", seq); return; }
      const data = await new Promise((resolve, reject) => {
        const reader = new FileReader(); reader.onload = () => resolve(String(reader.result).split(",")[1]);
        reader.onerror = () => reject(new Error("Could not read microphone audio.")); reader.readAsDataURL(blob);
      });
      if (!valid()) return;
      const post = async (path, body) => {
        const response = await fetch(path, { method: "POST", signal: controller.signal, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
        const result = await response.json(); if (!response.ok) throw new Error(result.error || "Navigation request failed."); return result;
      };
      status("Transcribing your instruction…");
      const transcript = await post("/api/navigation/speech", { data, mime: blob.type });
      if (!valid()) return;
      const text = String(transcript.text || "").trim();
      if (!text) { status("No speech recognized. Hold M and try again."); announce("retry", seq); return; }
      const action = parse(text);
      if (action) { const accepted = window.Lift3D.voiceCommand(action); status(accepted ? `Heard “${text.slice(0, 60)}”` : "Movement unavailable here — WASD available"); announce(accepted ? "received" : "retry", seq); return; }
      status("Understanding where you want to go…");
      const result = await post("/api/navigation/resolve", { text, targets: window.Lift3D.navigationTargets() });
      if (!valid()) return;
      if (!result.target_id) { status(result.message || "Which destination do you mean?"); announce("retry", seq); return; }
      const outcome = window.Lift3D.navigateTo(result.target_id);
      status(outcome.message);
      announce(outcome.ok ? "moving" : "retry", seq, outcome.targetId);
    } catch (error) {
      if (valid()) { status(error.name === "AbortError" ? "Navigation request timed out. Hold M and try again." : error.message); announce("retry", seq); }
    } finally { clearTimeout(timer); if (pending === controller) pending = null; }
  }
  function sync() {
    const ctx = window.Lift3D?.navigationContext(), next = ctx?.key || "outside";
    if (next !== context) { cancel(); context = next; }
    if (blocked() && (held || pending)) cancel();
    render();
  }
  function mountHelp() {
    const controls = document.getElementById("voiceNavControls"), button = document.getElementById("voiceNavHelpToggle");
    if (!controls || !button) return;
    controls.addEventListener("pointerenter", () => showHelp(true));
    controls.addEventListener("pointerleave", () => { if (!helpPinned) showHelp(false); });
    button.addEventListener("click", () => { helpPinned = !helpPinned; showHelp(helpPinned); });
    document.addEventListener("pointerdown", (event) => {
      if (!controls.contains(event.target)) { helpPinned = false; showHelp(false); }
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") { helpPinned = false; showHelp(false); }
    });
    controls.addEventListener("focusout", (event) => {
      if (!controls.contains(event.relatedTarget)) { helpPinned = false; showHelp(false); }
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mountHelp);
  else mountHelp();
  document.addEventListener("keydown", (event) => {
    if (event.code !== "KeyM" || event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
    if (event.target?.closest?.('input, textarea, select, [contenteditable]:not([contenteditable="false"])') || blocked() || !window.Lift3D) return;
    event.preventDefault(); beginHold();
  });
  document.addEventListener("keyup", (event) => { if (event.code === "KeyM") release(); });
  window.addEventListener("blur", () => { hidden = true; cancel(); });
  window.addEventListener("focus", () => { hidden = false; sync(); });
  document.addEventListener("visibilitychange", () => { if (document.hidden) cancel(); else sync(); });
  window.addEventListener("pagehide", cancel);
  return { sync, parse, status,
    isAnnouncing: () => !!announcement && !announcement.paused,
    keyboard() { cancel(); },
    pauseConversation() { conversation = true; cancel(); },
    resumeConversation() { conversation = false; sync(); },
    leave() { cancel(); },
    onRoofArrival() { arrivalPrompt = true; render(); },
    _debug: () => ({ enabled: held, listening: !!recording, connecting: held && !recording, pending: !!pending, conversation, context, arrivalPrompt, announcing: !!announcement, announcementUnavailable }),
  };
})();
