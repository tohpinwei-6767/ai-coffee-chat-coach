Build the frontend for "Rapport" — an AI-powered networking simulator where university students practise professional conversations by SPEAKING with an AI character based on a real professional's LinkedIn profile. Afterwards they get an evidence-based performance report.

This first version is FRONTEND ONLY. Do not add a backend, database, authentication or any API calls yet. Use clearly labelled sample data. Keep all sample data in one file: src/data/sampleData.ts. Keep TypeScript types in src/types/index.ts so a developer can later replace the sample data with real data.

DESIGN
- Premium AI SaaS look (think Linear / Vercel / Granola): minimal, generous white space, clean typography (Inter), subtle borders, soft shadows, smooth transitions.
- Colours: near-white background, deep navy text, one accent colour (indigo #4F46E5), with green/amber/red used only for scores.
- Must NOT look like a chatbot. Fully responsive (works on a laptop and a phone).
- Full dark mode support.

NAVIGATION
Left sidebar (it becomes a top bar on mobile) with the logo "Rapport" and three sections: 1) Profile Setup  2) Practice  3) Reports. Home route "/" is a short dashboard: a welcome message, 3 quick-action cards linking to each section, and a "Recent sessions" list.

Show a small persistent notice in the footer: "AI simulation for practice only — not a real conversation with the person in the profile."

PAGE 1 — PROFILE SETUP (/profile)
- Input tabs: "Paste LinkedIn text" (large textarea), "Upload PDF / document" (drag-and-drop zone that accepts .pdf, .docx, .txt, max 5 MB; show the file name after you drop it), and "Enter manually".
- An "Extract profile" button. For now it shows a 1.5-second loading state, then fills the form with the sample profile.
- An editable "Extracted profile" form with these fields: Full name, Current job title, Current company, Previous employment (repeatable rows: title, company, dates), Education (repeatable rows: institution, degree, years), Relevant experiences / highlights (repeatable text rows). Each row can be added and removed.
- A "Character settings" card with:
  - Personality: selectable cards for Friendly & approachable / Busy & reserved / Curious & engaged / Formal & professional / Hard to engage. Each card has a one-line description.
  - Voice: a dropdown with placeholder options.
- A "Confirm & save profile" button. Saving shows a success toast and shows the profile as a "character card" (initials avatar, name, title @ company, personality badge).
- A note: "We never scrape LinkedIn. Only information you provide is used. Missing details stay missing — the AI will say it doesn't know."

PAGE 2 — PRACTICE (/practice)
- Two large selectable mode cards:
  - "Elevator Pitch": 1–2 min. Networking event, they're short on time.
  - "Coffee Chat": ~15 min. Relaxed, two-way conversation.
- A "Selected character" preview showing the saved character card (or a prompt to set up a profile first).
- A "Start conversation" button that leads to the live session screen (/practice/session).

LIVE SESSION SCREEN (/practice/session)
- A distraction-free, centred layout with a large circular animated "voice orb" or waveform in the middle. It has 4 visual states:
  - Idle
  - Listening (user speaking, accent colour, waveform reacts)
  - Thinking (subtle pulse)
  - AI speaking (different colour, animated)
- Above the orb: the character name, their title, and a mode badge.
- Status chips: Microphone (on/muted), "You're speaking", "[Name] is speaking".
- A conversation timer (mm:ss). For Elevator Pitch show a progress ring up to 2:00; for Coffee Chat show it up to 15:00.
- Controls: mute/unmute microphone button and a red "End session" button with a confirmation dialog.
- A collapsible live captions panel at the bottom showing the last few lines (user lines on the right, AI lines on the left, different styles).
- For now add a "Demo mode" toggle that cycles through the states with sample captions, so the UI can be previewed. Put all session state in one React hook, src/hooks/useConversationSession.ts, with functions start(), end(), toggleMute() and state fields status ('idle'|'connecting'|'listening'|'thinking'|'speaking'|'ended'), isMuted, elapsedSeconds, captions[], so it can be swapped for a real voice integration later.
- When the session ends, show "Generating your report…", then go to the report.

PAGE 3 — REPORTS (/reports and /reports/:id)
- The list view shows a session history table/cards: date, character, mode, duration, overall score badge.
- The report detail page (a dashboard) shows a large yellow banner "SAMPLE REPORT — illustrative data only" whenever the report has isSample: true. It contains:
  1. Overall score, shown prominently (large radial gauge out of 100) with a one-sentence summary.
  2. Rubric breakdown: one expandable card per criterion with score, weight, explanation, evidence quotes (styled as quoted transcript snippets with timestamps) and an improvement suggestion. If a criterion has evidence status "insufficient", show an "Insufficient evidence" grey state instead of a score.
  3. Character impression: written in first person from the character's view, in a styled quote card.
  4. Conversation analytics as small stat tiles: your speaking time, AI speaking time, turns, average response time, interruptions, questions you asked, duration. Plus one simple bar showing speaking balance (you vs AI).
  5. Three strengths and three areas to improve (two columns).
  6. "Better responses": cards showing Original → Suggested response, each with a "Why this works" explanation.
  7. Transcript review: the full conversation with different styles for user vs AI, timestamps, and highlighted lines that are referenced as evidence (clicking an evidence quote scrolls to and flashes that line).
  8. Specific recommendations for next time (a numbered list).

SAMPLE DATA (in src/data/sampleData.ts)
- One sample professional:
  - Name: "Sarah Lim (sample)"
  - Role: Vice President, Investment Banking at a fictional bank, "Meridian Capital Asia"
  - Previous jobs: Associate at "Harbourline Partners"; Analyst at "Meridian Capital Asia"
  - Education: BBA Finance, a fictional "Lakeside University"
- Two sample reports: one Coffee Chat and one Elevator Pitch, both with isSample: true. Each has realistic transcripts of about 12–20 turns about a student interested in investment banking.
- Rubric criteria for the sample: Quality of questions, Active listening, Building rapport, Communication clarity, Professional self-presentation. Give them equal weights and mark them with rubricIsPlaceholder: true. The REAL datathon rubric will replace these later, so make the criteria list data-driven (render whatever criteria array is supplied, with any number of criteria and weights).

Use React + TypeScript + Tailwind + shadcn/ui, React Router, lucide-react icons, and Recharts for charts. Keep components small and well named in src/components/<section>/.
