/* Scripted demo — plays a pre-written coffee chat to show how a Rapport session
 * works (memory, Conversation Manager, interest changes, honesty about unknown
 * facts, barge-in). Pre-recorded ElevenLabs voices (static/voice_lines/): no API calls at runtime.
 * Clearly labelled as scripted: these lines are NOT generated live.
 */
const DEMO_PROFILE = {
  full_name: "Sarah Lim", current_title: "Vice President, Investment Banking", current_company: "Meridian Capital Asia",
};

// d = Director view update applied when the line starts. cutAfter = user barges in after N ms.
const DEMO_SCRIPT = [
  { who: "ai", text: "Hi. Sorry, I've only got a bit of time today, but go ahead, have a seat.",
    d: { phase: "opening", topic: "greetings", interest: 4, direction: "Personality: busy & reserved. Start polite but guarded." } },
  { who: "user", text: "Thanks so much for making the time, Sarah. I'm Jun, I'm a second-year finance student at NTU." },
  { who: "ai", text: "Nice to meet you, Jun. Finance at NTU, okay. So what can I help you with?",
    d: { phase: "introductions", topic: "who Jun is", interest: 4, facts: ["Name: Jun", "Second-year finance student at NTU"],
         direction: "Neutral intro. Keep it short; let them lead." } },
  { who: "user", text: "I read that you moved from Harbourline Partners back to Meridian. I was curious what made you go from a boutique back to a bigger bank?" },
  { who: "ai", text: "Ha, you did your homework. Honestly? At a boutique you do everything yourself, which is great for learning. But I missed working on the bigger cross-border deals, and Meridian offered me a path to VP. It was a hard call, though.",
    d: { phase: "career_discussion", topic: "boutique vs bulge bracket", interest: 6,
         direction: "They asked a specific, well-researched question. Open up a bit and share a real reason from your background." } },
  { who: "user", text: "That makes sense. What did you study before banking, did you do an MBA?" },
  { who: "ai", text: "No MBA, actually. I did a BBA in finance at Lakeside. And if you're asking about anything after that, it's not something I've got in my background here, so I won't guess.",
    d: { phase: "career_discussion", topic: "education", interest: 6,
         direction: "Only state facts in your profile. No MBA is listed, so say so honestly." } },
  { who: "user", text: "Got it. I'm hoping to break into M&A, maybe through a summer analyst internship." },
  { who: "ai", text: "Okay so M&A, that's a good fit with what we do. The summer programme is competitive, and the thing I always tell interns is that the technicals matter, but what really separates people is whether they can explain why a deal makes sense for the client, in plain English, in under a minute, because that's",
    cutAfter: 6500,
    d: { phase: "deep_dive", topic: "breaking into M&A", interest: 7, facts: ["Name: Jun", "Second-year finance student at NTU", "Wants to break into M&A", "Interested in a summer analyst internship"],
         direction: "Shared interest: they want M&A, which is your field and you mentor interns. Become more engaged; give real advice." } },
  { who: "user", text: "Sorry, can I ask, how would you practise that?", interrupt: true },
  { who: "ai", text: "Good question. Pick a deal from the news every week and pitch it to a friend in sixty seconds. Since you're at NTU, find people from the investment club and grill each other.",
    d: { phase: "deep_dive", topic: "how to practise deal pitching", interest: 8,
         direction: "They interrupted with a relevant, focused question. Answer it directly and refer back to what you know about them." } },
  { who: "user", text: "That's really helpful. I know you're busy, so I won't keep you. Would it be okay to connect on LinkedIn?" },
  { who: "ai", text: "Sure, go ahead. Send me a note about the deal you pitch first. I'd be curious. Good luck, Jun.",
    d: { phase: "closing", topic: "wrapping up", interest: 8,
         direction: "They closed politely and respected your time. End warmly and leave the door open." } },
];

let demoRun = 0; // bumping this cancels a running demo
let demoTranscript = [];

// Pre-recorded Singaporean ElevenLabs voices (static/voice_lines.js): Sarah speaks in her own call voice, the student
// "Jun" in a staff voice. No clip = silent (the caption still shows), never the browser's robotic voices.
function pickVoices() { return { ai: "sarah", user: "jun" }; }
let demoAudio = null;

function speak(text, speaker, { maxMs } = {}) {
  // Resolves with how many characters were spoken (for cutting the caption on interruption).
  return new Promise((resolve) => {
    const estMs = (text.split(/\s+/).length / 2.7) * 1000;
    let done = false;
    const finish = (chars) => { if (!done) { done = true; resolve(chars); } };
    const a = window.VoiceLines?.play(speaker, text);
    if (!a) {
      // No clip: just wait for a natural reading time.
      const ms = Math.min(estMs, maxMs ?? Infinity);
      setTimeout(() => finish(maxMs && maxMs < estMs ? Math.floor(text.length * ms / estMs) : text.length), ms);
      return;
    }
    demoAudio = a;
    const spoken = () => (a.duration ? Math.floor(text.length * Math.min(1, a.currentTime / a.duration)) : Math.floor(text.length * (maxMs || estMs) / estMs));
    a.onended = () => finish(text.length);
    a.onerror = () => finish(text.length);
    if (maxMs) setTimeout(() => { a.pause(); finish(spoken()); }, maxMs);
    setTimeout(() => finish(text.length), estMs + 8000); // safety net
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function startDemo() {
  const run = ++demoRun;
  S.demo = true; S.ended = false; S.channel = "voice"; S.mode = "coffee"; S.personality = "busy"; S.minutes = 15;
  S.session = null; S.conv = null; S.origin = "dashboard"; S.view = "2d";
  enterLive(DEMO_PROFILE);
  $("modeBadge").textContent = "Scripted demo · Coffee Chat · Busy & reserved";
  $("demoBanner").classList.remove("hidden");
  $("muteBtn").classList.add("hidden");
  // Show the Director view so the audience sees the Conversation Manager working.
  document.querySelector('.side-tabs button[data-tab="director"]').click();
  setStatus("Scripted demo: lines are pre-written to show how a session works.");
  await window.VoiceLines?.ready;
  const voices = pickVoices();
  const transcript = (demoTranscript = []);

  for (const step of DEMO_SCRIPT) {
    if (run !== demoRun) return;
    if (step.d) updateDirector({ phase: step.d.phase, current_topic: step.d.topic, interest: step.d.interest,
      user_facts: step.d.facts || [...$("dFacts").querySelectorAll("li:not(.muted)")].map((li) => li.textContent) },
      "[Stage direction] " + step.d.direction);
    if (step.who === "ai") {
      S.aiSpeaking = true; setOrb("speaking");
      $("chipAi").textContent = "Sarah is speaking"; $("chipAi").classList.add("ai-on");
      addCaption("ai", step.text);
      const chars = await speak(step.text, voices.ai, { maxMs: step.cutAfter });
      if (run !== demoRun) return;
      S.aiSpeaking = false; $("chipAi").textContent = "Listening…"; $("chipAi").classList.remove("ai-on");
      let said = step.text;
      if (step.cutAfter) {
        said = step.text.slice(0, chars).replace(/\s+\S*$/, "") + "…";
        const last = [...$("captions").querySelectorAll(".line.ai")].pop();
        if (last) { last.querySelector(".txt").textContent = said; last.classList.add("cut"); }
      }
      transcript.push({ role: "ai", text: said, interrupted: !!step.cutAfter });
      setOrb("listening");
      await sleep(step.cutAfter ? 0 : 500);
    } else {
      if (step.interrupt) {
        const chip = $("chipInterrupt"); chip.classList.remove("hidden");
        clearTimeout(chip._t); chip._t = setTimeout(() => chip.classList.add("hidden"), 3000);
      }
      setOrb("user"); $("chipUser").classList.add("on");
      addCaption("user", step.text);
      await speak(step.text, voices.user);
      if (run !== demoRun) return;
      $("chipUser").classList.remove("on");
      transcript.push({ role: "user", text: step.text });
      setOrb("thinking"); await sleep(700);
    }
  }
  if (run !== demoRun) return;
  await sleep(800);
  endDemo();
}

function endDemo() {
  demoRun++;
  demoAudio?.pause();
  clearInterval(S.timerId);
  S.demo = false; S.ended = true;
  $("demoBanner").classList.add("hidden");
  document.querySelector('.side-tabs button[data-tab="captions"]').click();
  // The demo ends on the hand-written SAMPLE report for this exact conversation.
  openReport("sample", { backTo: "dashboard" });
}
