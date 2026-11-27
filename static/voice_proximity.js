/**
 * Auto voice by proximity (owner: Marcus). Walk up to someone and the voice call starts by itself: no Talk panel,
 * no Start button. Walk away and it ends. The ElevenLabs call is already open-mic (no push-to-talk); this removes
 * the clicks around it.
 *
 * Contract with the 3D world (Pin Wei's code calls these):
 *   VoiceProximity.onPlayerNear(characterId, start, { onEnded } = {})
 *       Call it whenever the player is in talking range of (and facing) a guest. Calling it every frame is fine.
 *       `start` is an async function that starts the VOICE conversation with that guest (what the Talk panel's
 *       Start button does with channel "voice"). Returns true while auto voice is handling this guest, so the
 *       caller can show "🎙 Saying hi…" instead of "E · Talk". Returns false if auto voice is off/unavailable:
 *       then keep the normal E → panel flow.
 *       `onEnded(reason)` (optional) runs after a call this module ended itself ("walked_away" or "no_reply").
 *   VoiceProximity.onPlayerLeave(characterId)
 *       Call it when the player goes out of range of that guest.
 *   VoiceProximity.setEnabled(bool) / isEnabled() / available()
 *       For an "Auto voice: on/off" toggle. Saved in localStorage.
 *
 * Pin Wei's PR #7 ("walk-up talking in 3D") starts walk-up chats itself and calls onPlayerNear(id) /
 * onPlayerNear(id, [groupIds]) and onPlayerLeave(id) only as NOTIFICATIONS (no start function). Those calls are
 * safe no-ops here: this module never starts a second call. It only starts one when given a start function.
 *
 * Credit guards (live voice is about 950 ElevenLabs credits a minute):
 *   - only when voice is set up (S.status.voice_ready) and not in the scripted demo;
 *   - you must stay near for DWELL_MS, so walking past someone doesn't start a call;
 *   - an auto-started call where you never speak hangs up after NO_REPLY_MS;
 *   - after a call with someone ends, no auto call with them for COOLDOWN_MS (press E to talk again sooner).
 * NOT LIVE-TESTED.
 */
window.VoiceProximity = (() => {
  const DWELL_MS = 900;          // stay in range this long before the call starts
  const LEAVE_GRACE_MS = 1500;   // out of range this long during a call = you walked away, the call ends
  const COOLDOWN_MS = 20000;     // no auto call with the same person for this long after a call ends
  const NO_REPLY_MS = 25000;     // auto-started call and you haven't spoken: hang up
  const KEY = "rapport.autoVoice";

  let enabled = (() => { try { return localStorage.getItem(KEY) !== "off"; } catch { return true; } })();
  let pending = null;            // { id, timer }          waiting out the dwell time
  let active = null;             // { id, connectedAt, spoke, leaveTimer, watch, onEnded }
  const endedAt = {};            // characterId -> ms timestamp of the last auto call ending
  let micAsked = false;

  const now = () => Date.now();
  const st = () => (typeof S !== "undefined" ? S : {});   // app.js state (a top-level const, not on window)
  function available() { return enabled && !!st().status?.voice_ready && !st().demo; }
  // a call is on: the conversation screen, or a 3D walk-up chat that stays in the world (S.inWorld, PR #7)
  function inCall() { const s = st(); return !!s.session && !s.ended && (s.screen === "live" || !!s.inWorld); }
  function coolingDown(id) { return endedAt[id] && now() - endedAt[id] < COOLDOWN_MS; }

  /** Ask for the microphone once, during the dwell, so the permission prompt doesn't delay the call later. */
  function warmMic() {
    if (micAsked || !navigator.mediaDevices?.getUserMedia) return;
    micAsked = true;
    navigator.mediaDevices.getUserMedia({ audio: true }).then((m) => m.getTracks().forEach((t) => t.stop())).catch(() => { micAsked = false; });
  }

  function cancelPending() { if (pending) { clearTimeout(pending.timer); pending = null; } }

  function onPlayerNear(id, start, { onEnded } = {}) {
    if (!id || typeof start !== "function" || !available()) return false;   // notification-only call (PR #7): nothing to do
    if (active) {
      if (active.id !== id) return false;
      clearTimeout(active.leaveTimer); active.leaveTimer = null;   // came back within the grace period
      return true;
    }
    if (inCall() || coolingDown(id)) return false;
    if (pending?.id === id) return true;
    cancelPending();
    warmMic();
    pending = { id, timer: setTimeout(() => begin(id, start, onEnded), DWELL_MS) };
    return true;
  }

  async function begin(id, start, onEnded) {
    pending = null;
    if (!available() || inCall()) return;
    active = { id, connectedAt: 0, spoke: false, leaveTimer: null, watch: null, onEnded };
    try {
      await start();
    } catch (e) {
      console.warn("[auto voice] couldn't start:", e?.message || e);
      endedAt[id] = now(); active = null;
      return;
    }
    if (!active || active.id !== id) return;
    active.connectedAt = now();
    active.watch = setInterval(watch, 500);
  }

  function watch() {
    const a = active, s = st();
    if (!a) return;
    if (!inCall()) return done(null);                                  // ended some other way (End button, they left)
    if (s.userSpeaking || (s.userTurnSeq || 0) > 0) a.spoke = true;
    if (!a.spoke && now() - a.connectedAt > NO_REPLY_MS) hangUp("no_reply");
  }

  function hangUp(reason) {
    const a = active;
    if (!a) return;
    const cb = a.onEnded;
    done(reason);
    if (typeof finish === "function") Promise.resolve(finish(reason, { quiet: true })).then(() => cb?.(reason)).catch(() => {});
  }

  function done() {
    if (!active) return;
    clearInterval(active.watch); clearTimeout(active.leaveTimer);
    endedAt[active.id] = now();
    active = null;
  }

  function onPlayerLeave(id) {
    if (pending?.id === id) cancelPending();
    if (active?.id === id && active.connectedAt && !active.leaveTimer) {
      active.leaveTimer = setTimeout(() => { if (active?.id === id && inCall()) hangUp("walked_away"); }, LEAVE_GRACE_MS);
    }
  }

  function setEnabled(on) {
    enabled = !!on;
    try { localStorage.setItem(KEY, enabled ? "on" : "off"); } catch {}
    if (!enabled) cancelPending();
  }

  return {
    onPlayerNear, onPlayerLeave, setEnabled,
    isEnabled: () => enabled, available,
    // for automated checks
    _state: () => ({ enabled, pending: pending?.id || null, active: active && { id: active.id, spoke: active.spoke, leaving: !!active.leaveTimer }, endedAt: { ...endedAt } }),
    _config: { DWELL_MS, LEAVE_GRACE_MS, COOLDOWN_MS, NO_REPLY_MS },
  };
})();
