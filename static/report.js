/* Report screen: a conversation reviewed like a chess game.
 *
 * Left: the transcript, every line you said carrying a label (Brilliant, Great, Good, Miss, Mistake, Blunder).
 * Right: the review panel. Summary mode shows the coach line, the interest graph, your score next to the
 * character's final interest, the label counts, the four phases and one button. Step mode walks through your
 * turns one at a time with the coach's note, what the character had just said, the better line on the worst
 * turn, and Retry. Everything measured in code (receipts, moments, group, homework) sits below in collapsed
 * sections, then the rubric, the character's impression and the ElevenLabs extras.
 *
 * Offline (no model key) the labels come from how the character's interest moved, so the panel is never empty.
 * Styles are scoped to .report and injected from here so style.css stays untouched.
 */
window.Report = (() => {
  const MODE = { elevator: "Elevator pitch", lift: "Elevator pitch", coffee: "Coffee chat", event: "Networking event" };
  const LABEL = {
    brilliant: { c: "#3fd0a0", icon: "!!", name: "Brilliant", help: "a line only they could answer" },
    great: { c: "#5b9bd5", icon: "!", name: "Great", help: "changed where it was going" },
    good: { c: "#8fc26b", icon: "✓", name: "Good", help: "kept it moving" },
    miss: { c: "#e6b84a", icon: "?!", name: "Miss", help: "an opening you walked past" },
    mistake: { c: "#e8803a", icon: "?", name: "Mistake", help: "cost you their interest" },
    blunder: { c: "#e05252", icon: "??", name: "Blunder", help: "they looked for the exit" },
  };
  const VERDICT = { good: { c: "#8fc26b", icon: "✓" }, mixed: { c: "#e6b84a", icon: "!" }, bad: { c: "#e8803a", icon: "?" } };

  const REPORT_CSS = `
    @import url('https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,800&family=Inter:wght@400;500;600;700&display=swap');
    .report { --paper: #151310; --card: #24211c; --ink: #f5f1e8; --mute: #c2bbae; --rule: #443e36; --green: #3fd0a0; --cream: #f5f1e8; --cream-ink: #1b1813;
              --panel-bg: #2e2a25; --panel-ink: #f5f1e8; --panel-mute: #c2bbae; --panel-rule: #443e36;
              max-width: 1180px; gap: 16px; background: var(--paper); color: var(--ink); padding: 8px 0 32px; font-family: Inter, system-ui, sans-serif; }
    .report .display { font-family: 'Bricolage Grotesque', Inter, sans-serif; font-weight: 800; letter-spacing: -0.03em; }
    body:has(:is(#dashboard, #report, #reports, #setup):not(.hidden)) { --bg: #151310; --panel: #24211c; --text: #f5f1e8; --muted: #c2bbae; --line: #443e36; --accent: #3fd0a0; --accent-soft: rgba(63, 208, 160, .12); --ok: #3fd0a0; --shadow: none; background: #151310; color: #f5f1e8; }
    body:has(:is(#dashboard, #report, #reports, #setup):not(.hidden)) .topbar { background: #151310; backdrop-filter: none; border-bottom-color: #443e36; }
    body:has(:is(#dashboard, #report, #reports, #setup):not(.hidden)) .brand .logo { color: #c8a96a; }   /* the mark stays gold, as in the game */
    body:has(:is(#dashboard, #report, #reports, #setup):not(.hidden)) .pills { display: none; }   /* no status chips on these pages; the terminal says what is connected */
    body:has(:is(#dashboard, #report, #reports, #setup):not(.hidden)) .brand { font-family: 'Bricolage Grotesque', Inter, sans-serif; font-weight: 800; font-size: 20px; letter-spacing: -0.02em; }
    body:has(:is(#dashboard, #report, #reports, #setup):not(.hidden)) .nav button.active { box-shadow: inset 0 -2px 0 #3fd0a0; }
    body:has(:is(#dashboard, #report, #reports, #setup):not(.hidden)) .primary { background: #3fd0a0; color: #16130f; } body:has(:is(#dashboard, #report, #reports, #setup):not(.hidden)) .primary:hover { background: #5ddbb0; }
    body:has(:is(#dashboard, #report, #reports, #setup):not(.hidden)) .ghost { color: #3fd0a0; border-color: #443e36; }
    body:has(#dashboard:not(.hidden)) .hero, body:has(#dashboard:not(.hidden)) .action, body:has(#dashboard:not(.hidden)) .guest { background: #24211c; border-color: #443e36; box-shadow: none; }
    body:has(#dashboard:not(.hidden)) .hero .hero-sky { opacity: .35; }
    body:has(#dashboard:not(.hidden)) .hero-cta, body:has(#dashboard:not(.hidden)) .primary-card { background: #3fd0a0; color: #16130f; }
    body:has(#dashboard:not(.hidden)) .primary-card span, body:has(#dashboard:not(.hidden)) .primary-card b { color: #16130f; }
    body:has(#dashboard:not(.hidden)) .section-title, body:has(#dashboard:not(.hidden)) .card h2 { font-family: 'Bricolage Grotesque', Inter, sans-serif; font-weight: 800; letter-spacing: -0.02em; }
    body:has(:is(#dashboard, #reports, #setup):not(.hidden)) .hero h1, body:has(:is(#dashboard, #reports, #setup):not(.hidden)) .card h2 { font-family: 'Bricolage Grotesque', Inter, sans-serif; font-weight: 800; letter-spacing: -0.02em; }
    .report details { border: 0; border-radius: 0; padding: 0; margin: 0; background: none; }   /* style.css draws dashed boxes around every details */
    .report details summary { color: inherit; font-size: inherit; font-weight: inherit; }
    .report .banner { border: 1px solid var(--rule); border-left: 3px solid var(--green); border-radius: 8px; padding: 10px 14px; font-size: 14px; color: var(--mute); background: #fffdf8; }
    .report .banner b { color: var(--ink); } .report .banner .linkish { color: var(--green); background: none; border: 0; padding: 0; text-decoration: underline; cursor: pointer; font-size: inherit; }
    .report .head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; padding: 6px 4px 0; }
    .report .head .ghost { border-radius: 999px; font-size: 14px; border: 1.5px solid var(--ink); color: var(--ink); background: transparent; padding: 10px 18px; }
    .report .head h1 { margin: 0; font-size: 34px; line-height: 1.05; }
    .report .head p { margin: 6px 0 0; font-size: 14px; color: var(--mute); }
    /* the review: transcript + panel */
    .report .review { display: grid; grid-template-columns: minmax(0, 1fr) 480px; border: 1px solid var(--rule); border-radius: 14px; background: var(--card); min-height: 640px; align-items: start; }
    .report .script { padding: 22px 26px; display: flex; flex-direction: column; gap: 10px; }
    /* chat bubbles shaped like WhatsApp's: rounded, a small tail at the top outer corner, theirs on the left, yours on
     * the right, no name next to each one (names only inside group chats, like WhatsApp groups). Colours are ours. */
    .report .script .line { display: flex; flex-direction: column; align-items: flex-start; font-size: 16px; line-height: 1.5; transition: opacity .2s; max-width: 78%;
      background: none; padding: 0; border: 0; border-radius: 0; box-shadow: none; }   /* style.css gives .line a tinted box; not here */
    .report .script .line.ai, .report .script .line.user { background: none; border-radius: 0; }
    .report .script .line + .line.ai, .report .script .line + .line.user { margin-top: 2px; }
    .report .script .line.ai + .line.user, .report .script .line.user + .line.ai { margin-top: 12px; }
    .report .script .line .txt { position: relative; padding: 8px 12px; border-radius: 14px; }
    .report .script .line .txt::before { content: ""; position: absolute; top: 0; width: 0; height: 0; border-style: solid; }
    .report .script .line .who { display: none; }
    .report .script.group .line.ai .who { display: block; font-size: 13px; font-weight: 700; color: var(--green); margin: 0 0 2px 10px; }
    .report .script .line.ai .txt { background: #3a352e; color: var(--ink); border-top-left-radius: 0; margin-left: 8px; }
    .report .script .line.ai .txt::before { left: -8px; border-width: 0 8px 9px 0; border-color: transparent #3a352e transparent transparent; }
    .report .script .line.user { align-self: flex-end; align-items: flex-end; }
    .report .script .line.user .txt { background: var(--cream); color: var(--cream-ink); border-top-right-radius: 0; margin-right: 8px; }
    .report .script .line.user .txt::before { right: -8px; border-width: 0 0 9px 8px; border-color: transparent transparent transparent var(--cream); }
    /* the label under your bubble is plain text, not a chip (.tag elsewhere in the report is a chip) */
    .report .script .line.user .tag { background: none; padding: 0; border-radius: 0; text-transform: none; letter-spacing: 0; font-size: 13px; font-weight: 700; margin: 4px 10px 0 0; }
    .report .script .line.user .tag small { display: none; }
    .report .script.stepping .line { opacity: .3; } .report .script.stepping .line.focus { opacity: 1; }
    .report .script .line.focus .txt { box-shadow: 0 8px 22px rgba(0, 0, 0, .45); }
    .report .panel { background: var(--panel-bg); color: var(--panel-ink); border-left: 1px solid var(--rule); display: flex; flex-direction: column; position: sticky; top: 80px; align-self: start; min-height: 640px; max-height: calc(100vh - 96px); overflow: auto; border-radius: 0 13px 13px 0; }
    .report .panel .ptitle { display: flex; align-items: center; justify-content: center; gap: 8px; padding: 16px; border-bottom: 1px solid var(--panel-rule); font-size: 18px; }
    .report .panel .ptitle .star { color: var(--green); } .report .panel .ptitle .back { position: absolute; left: 16px; color: var(--panel-mute); font-size: 13px; font-weight: 500; background: none; border: 0; cursor: pointer; }
    .report .panel .ptitle { position: relative; }
    .report .coach { padding: 20px 22px 0; display: flex; align-items: flex-start; gap: 12px; }
    .report .coach .face { width: 54px; height: 54px; border-radius: 50%; background: #d9cdb6; display: flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 700; color: var(--panel-bg); flex-shrink: 0; }
    .report .coach .say { background: #ffffff; color: var(--cream-ink); border-radius: 12px; padding: 12px 14px; font-size: 15px; line-height: 1.5; }
    .report .coach .say .lbl { display: flex; align-items: center; gap: 8px; font-weight: 700; margin-bottom: 6px; }
    .report .graph { margin: 16px 22px 0; background: #221f1b; border-radius: 6px; height: 72px; overflow: hidden; }
    .report .graph svg { width: 100%; height: 100%; display: block; }
    .report .cols { display: grid; grid-template-columns: 120px 1fr 1fr; align-items: center; row-gap: 8px; padding: 16px 22px 0; font-size: 14px; }
    .report .cols .c { text-align: center; } .report .cols b.name { font-weight: 700; }
    .report .cols .score { display: inline-block; background: #ffffff; color: var(--cream-ink); font-weight: 700; font-size: 20px; padding: 6px 14px; border-radius: 6px; min-width: 44px; }
    .report .cols .score.them { background: var(--panel-rule); color: var(--panel-ink); } .report .cols .score small { font-size: 12px; font-weight: 500; color: var(--panel-mute); }
    .report .cols .under { color: var(--panel-mute); font-size: 13px; }
    .report .counts, .report .phases { margin: 14px 22px 0; border-top: 1px solid var(--panel-rule); padding-top: 12px; display: grid; row-gap: 11px; font-size: 14px; align-items: center; }
    .report .counts { grid-template-columns: 96px 1fr 32px 1fr; } .report .phases { grid-template-columns: 96px 1fr; }
    .report .counts .k, .report .phases .k { color: var(--panel-mute); } .report .counts .n { text-align: center; font-weight: 700; } .report .counts .h { color: var(--panel-mute); }
    .report .dot { display: inline-flex; width: 22px; height: 22px; border-radius: 50%; color: #fff; align-items: center; justify-content: center; font-size: 11px; font-weight: 700; flex-shrink: 0; }
    .report .phases .v { display: flex; align-items: center; gap: 8px; color: var(--panel-ink); }
    .report .panel .foot { margin-top: auto; padding: 18px 22px 22px; display: flex; flex-direction: column; gap: 10px; }
    .report .bigbtn { display: flex; align-items: center; justify-content: center; height: 54px; background: var(--green); color: #16130f; border-radius: 8px; font-size: 18px; font-weight: 700; border: 0; cursor: pointer; width: 100%; }
    .report .bigbtn.quiet { background: #3a3733; color: var(--panel-ink); font-size: 15px; height: 46px; }
    .report .note-block { margin: 18px 22px 0; display: flex; flex-direction: column; gap: 6px; }
    .report .note-block .t { font-size: 14px; font-weight: 600; } .report .note-block .b { font-size: 15px; line-height: 1.5; color: var(--panel-ink); }
    .report .best { margin: 18px 22px 0; background: #1f1d1a; border: 1px solid var(--panel-rule); border-radius: 10px; padding: 14px 16px; display: flex; flex-direction: column; gap: 8px; }
    .report .best .t { display: flex; align-items: center; gap: 8px; font-size: 12px; color: #3fd0a0; font-weight: 700; }
    .report .best .q { font-size: 15px; line-height: 1.5; } .report .best .w { font-size: 14px; color: var(--panel-mute); line-height: 1.5; }
    .report .nav { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
    .report .nav .arrows { display: flex; gap: 8px; } .report .nav .arrows button { width: 40px; height: 40px; border: 1px solid #5a564f; border-radius: 8px; background: transparent; color: var(--panel-ink); font-size: 18px; cursor: pointer; }
    .report .nav .arrows button:disabled { opacity: .35; cursor: default; }
    .report .nav .dots { display: flex; gap: 6px; align-items: center; } .report .nav .dots span { width: 10px; height: 10px; border-radius: 50%; display: block; cursor: pointer; } .report .nav .dots span.on { width: 14px; height: 14px; outline: 2px solid var(--panel-ink); outline-offset: 2px; }
    .report .retry-note { font-size: 13px; color: var(--panel-mute); text-align: center; }
    /* secondary sections */
    .report details.sec { border: 1px solid var(--rule); border-radius: 12px; background: var(--card); }
    .report details.sec > summary { list-style: none; cursor: pointer; padding: 16px 20px; font-size: 16px; display: flex; justify-content: space-between; align-items: center; }
    .report details.sec > summary::-webkit-details-marker { display: none; } .report details.sec > summary::after { content: "+"; color: var(--mute); font-size: 20px; } .report details.sec[open] > summary::after { content: "–"; }
    .report details.sec .body { padding: 0 20px 20px; font-size: 14px; }
    .report details.sec h2 { display: none; }
    .report .lede, .report .honest { font-size: 14px; color: var(--mute); margin: 0 0 12px; } .report .honest { margin: 12px 0 0; }
    .report .big3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin: 4px 0 16px; }
    .report .big { border: 1px solid var(--rule); border-radius: 8px; padding: 14px 16px; } .report .big b { display: block; font-size: 30px; font-weight: 700; letter-spacing: -0.02em; line-height: 1.1; } .report .big span { display: block; font-size: 12px; color: var(--mute); margin-top: 6px; }
    .report .ledger { display: grid; grid-template-columns: 1fr 1fr; gap: 0 28px; margin: 0; padding: 0; list-style: none; }
    .report .ledger li { display: flex; justify-content: space-between; gap: 12px; padding: 8px 0; border-bottom: 1px solid var(--rule); font-size: 14px; } .report .ledger li span:first-child { color: var(--mute); } .report .ledger li b { font-weight: 600; white-space: nowrap; }
    .report .ledger li b.yes { color: var(--green); } .report .ledger li b.no { color: #e07a62; }
    .report .turn-link { border-radius: 4px; background: transparent; border: 1px solid var(--rule); color: var(--mute); font-size: 11px; padding: 1px 6px; margin-left: 4px; cursor: pointer; }
    .report .moments { list-style: none; padding: 0; margin: 0; } .report .moment { display: grid; grid-template-columns: 56px 1fr; gap: 12px; padding: 10px 0; border-bottom: 1px solid var(--rule); align-items: start; } .report .moment:last-child { border-bottom: 0; }
    .report .moment .delta { font-weight: 600; font-size: 16px; text-align: center; border: 1px solid var(--rule); border-radius: 4px; padding: 6px 0; } .report .moment .delta.up { color: var(--green); } .report .moment .delta.down { color: #e07a62; } .report .moment .delta small { display: block; font-size: 10px; color: var(--mute); font-weight: 500; }
    .report .moment q { display: block; font-size: 14px; line-height: 1.45; } .report .moment .reason { font-size: 12px; color: var(--mute); margin-top: 3px; }
    .report .people { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 12px; } .report .person { border: 1px solid var(--rule); border-radius: 8px; padding: 14px; } .report .person.left-out { border-color: #e07a62; }
    .report .person .p-head { display: flex; flex-wrap: wrap; gap: 6px 8px; align-items: center; font-size: 14px; } .report .person .p-bar { height: 4px; background: var(--rule); border-radius: 2px; margin: 10px 0 8px; overflow: hidden; } .report .person .p-bar span { display: block; height: 100%; background: var(--green); }
    .report .person .p-stats { display: flex; flex-direction: column; gap: 3px; font-size: 13px; color: var(--mute); } .report .person .warn { color: #e07a62; }
    .report .facts { display: flex; flex-wrap: wrap; gap: 6px; } .report .fact { font-size: 13px; border-radius: 4px; padding: 4px 9px; border: 1px solid var(--rule); color: var(--mute); } .report .fact.hit { border-color: var(--green); color: var(--ink); } .report .fact.hit::before { content: "\\2713 "; color: var(--green); } .report .fact i { font-style: normal; opacity: .7; margin-right: 4px; }
    .report .wrong { margin-top: 12px; border-left: 3px solid #e07a62; padding: 6px 12px; font-size: 14px; } .report .wrong p { margin: 4px 0; }
    .report .crit { border-top: 1px solid var(--rule); } .report .crit:last-of-type { border-bottom: 1px solid var(--rule); } .report .crit summary { display: flex; align-items: center; gap: 16px; padding: 14px 4px; cursor: pointer; list-style: none; } .report .crit summary::-webkit-details-marker { display: none; }
    .report .crit-name { flex: 1; font-weight: 600; font-size: 15px; } .report .crit-bar { width: 140px; height: 6px; border-radius: 3px; background: var(--rule); overflow: hidden; } .report .crit-bar span { display: block; height: 100%; background: var(--green); } .report .crit-score { width: 30px; text-align: right; font-weight: 700; font-size: 16px; }
    .report .crit-na { font-size: 13px; color: var(--mute); } .report .crit-body { padding: 0 4px 16px; font-size: 15px; } .report .crit-body p { margin: 0 0 10px; } .report .crit-body .ev-list { margin: 0 0 12px; }
    .report .ev-list { display: flex; flex-direction: column; gap: 8px; }
    .report .evidence { display: block; width: 100%; text-align: left; background: none; border: 0; border-left: 2px solid var(--rule); border-radius: 0; padding: 4px 12px; font-size: 15px; font-style: italic; cursor: pointer; color: var(--ink); } .report .evidence:hover { border-left-color: var(--green); } .report .ev-note { display: block; font-style: normal; color: var(--mute); font-size: 14px; margin-top: 2px; }
    .report .tag { border-radius: 4px; background: rgba(63, 208, 160, .15); color: var(--green); font-size: 11px; letter-spacing: .04em; text-transform: uppercase; padding: 2px 7px; }
    .report .points { list-style: none; padding: 0; margin: 0; } .report .points li { padding: 8px 0; border-bottom: 1px solid var(--rule); font-size: 14px; } .report .points li:last-child { border-bottom: 0; }
    .report .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; }
    .report blockquote.imp { margin: 0; border-left: 2px solid var(--green); padding: 4px 16px; font-size: 16px; line-height: 1.55; font-style: italic; }
    .report .swap { padding: 14px 0; border-top: 1px solid var(--rule); } .report .swap:first-child { border-top: 0; padding-top: 0; } .report .swap p { margin: 0; font-size: 15px; }
    .report .swap-orig { color: var(--mute); } .report .swap-new { margin: 6px 0 !important; padding-left: 14px; border-left: 3px solid var(--green); font-size: 17px !important; } .report .swap-why { color: var(--mute); }
    .report .next { padding: 8px 4px 0; max-width: 720px; } .report .next h2 { margin: 0 0 10px; font-size: 24px; } .report .next .recs li { font-size: 15px; padding: 7px 0; }
    .report details.more > summary { list-style: none; cursor: pointer; color: var(--green); font-weight: 600; font-size: 15px; padding: 10px 4px 18px; width: fit-content; text-decoration: underline; text-underline-offset: 3px; }
    .report details.more > summary::-webkit-details-marker { display: none; } .report details.more[open] > summary { text-decoration: none; }
    .report .more-body { display: flex; flex-direction: column; gap: 40px; padding-bottom: 24px; }
    .report .tiles { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; }
    .report .tile { background: var(--card); border: 1px solid var(--rule); border-radius: 14px; padding: 18px 18px 16px; }
    .report .tile b { display: block; font-family: 'Bricolage Grotesque', Inter, sans-serif; font-weight: 800; font-size: 36px; line-height: 1; letter-spacing: -0.02em; } .report .tile b i { font-style: normal; font-size: 20px; color: var(--mute); }
    .report .tile span { display: block; margin-top: 8px; font-size: 14px; color: var(--ink); } .report .tile small { display: block; font-size: 13px; color: var(--mute); margin-top: 2px; }
    .report .flat { max-width: 760px; }
    .report .coach-script { margin: 0 0 14px; padding: 0 0 0 14px; border-left: 3px solid var(--green); background: none; border-radius: 0; font-size: 16px; line-height: 1.55; }
    .report .coach-actions { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; }
    .report .coach-play { font: inherit; font-weight: 600; font-size: 15px; height: 44px; padding: 0 22px; border-radius: 999px; border: 0; background: var(--green); color: #16130f; cursor: pointer; } .report .coach-play:disabled { opacity: .45; cursor: default; }
    .report .coach-msg { font-size: 14px; color: var(--mute); }
    .report .tile.na b { color: var(--mute); }
    .report .el-list { list-style: none; padding: 0; margin: 0; } .report .el-list li { padding: 8px 0; border-top: 1px solid var(--rule); font-size: 15px; display: flex; gap: 10px; align-items: baseline; }
    .report .el-list li .mark { width: 20px; flex-shrink: 0; font-weight: 700; } .report .el-list li.ok .mark { color: var(--green); } .report .el-list li.bad .mark { color: #e07a62; } .report .el-list li.na .mark { color: var(--mute); }
    .report .el-list li .why { color: var(--mute); font-size: 14px; }
    .report .coach-read { margin: 12px 0 8px; } .report .coach-read summary { cursor: pointer; color: var(--green); font-weight: 600; font-size: 14px; list-style: none; } .report .coach-read summary::-webkit-details-marker { display: none; }
    .report .coach-read p { margin: 10px 0 0; font-size: 15px; line-height: 1.55; color: var(--ink); }
    .report .hear { font: inherit; font-size: 14px; font-weight: 600; margin-top: 8px; padding: 8px 14px; border-radius: 999px; border: 1.5px solid var(--green); background: transparent; color: var(--green); cursor: pointer; width: fit-content; }
    .report .hear:hover { background: rgba(29, 107, 69, .08); } .report .hear:disabled { opacity: .6; cursor: default; }
    .report .panel .hear { background: #3fd0a0; border-color: #3fd0a0; color: #16130f; align-self: flex-start; margin-top: 4px; } .report .panel .hear:hover { background: #5ddbb0; } .report .flat h2 { margin: 0 0 12px; font-size: 24px; }
    @media (max-width: 900px) { .report .tiles { grid-template-columns: 1fr 1fr; } }
    .report .recs { padding-left: 22px; margin: 0; } .report .recs li { padding: 6px 0; } .report .recs li::marker { color: var(--green); font-weight: 600; }
    .report .flash .txt { animation: rflash 1.2s ease; } @keyframes rflash { 0% { box-shadow: 0 0 0 4px rgba(63, 208, 160, .7); } 100% { box-shadow: 0 0 0 0 transparent; } }
    @media (max-width: 900px) { .report .review { grid-template-columns: 1fr; } .report .big3, .report .ledger, .report .grid2 { grid-template-columns: 1fr; } }
  `;
  function ensureCss() {
    if (document.getElementById("reportCss")) return;
    const s = document.createElement("style"); s.id = "reportCss"; s.textContent = REPORT_CSS; document.head.appendChild(s);
  }  ensureCss();   // at load, not at first render: the sheet also themes Home, Reports and Custom practice


  const turnBtn = (t) => (t == null ? "" : `<button class="turn-link" data-turn="${t}">turn ${t}</button>`);
  const SPEAKER_TAG = /<([A-Za-z][\w' -]{0,30})>([\s\S]*?)<\/\1>/g;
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
  const plain = (text, lead) => segments(text, lead).map(([, t]) => t).join(" ");

  // ---------- state for the step-through ----------
  let cur = null;   // { r, firstC, turns, step: { on, i }, backTo }

  // ---------- the transcript ----------
  function scriptHtml(r, firstC) {
    const labelOf = Object.fromEntries((r.turns || []).map((t) => [t.turn, t]));
    const speakers = new Set((r.transcript || []).filter((l) => l.role !== "user").flatMap((l) => segments(l.text, firstC).map(([who]) => who)));
    scriptHtml.group = speakers.size > 1;
    return (r.transcript || []).map((l) => {
      if (l.role === "user") {
        const t = labelOf[l.turn], L = t && t.rated !== false ? LABEL[t.label] : null;
        return `<div class="line user" id="line-${l.turn}" data-turn="${l.turn}"><span class="txt">${esc(l.text)}</span>
          <span class="tag" style="color:${L ? L.c : "var(--mute)"}">${L ? `${L.icon} ${L.name}` : ""}<small>turn ${l.turn}</small></span></div>`;
      }
      return segments(l.text, firstC).map(([who, txt], i) =>
        `<div class="line ai"${i === 0 ? ` id="line-${l.turn}"` : ""}><span class="who">${esc(who)}</span><span class="txt">${tagHtml(txt)}${l.interrupted && i === 0 ? " <i style='color:var(--mute)'>(cut off)</i>" : ""}</span></div>`).join("");
    }).join("");
  }

  // ---------- the panel, summary mode ----------
  function graphHtml(r) {
    const traj = r.analytics?.interest_trajectory || [];
    const turns = r.turns || [];
    if (!traj.length || !turns.length) return "";
    const W = 436, H = 72, n = turns.length;
    const valueAfter = (i) => { let v = traj[0].value; for (const p of traj) if (p.turn <= i) v = p.value; return v; };
    const pts = turns.map((t, idx) => { const i = idx + 1; const x = n === 1 ? W / 2 : (i - 1) / (n - 1) * (W - 20) + 10; const y = H - 10 - (valueAfter(i) - 1) / 9 * (H - 20); return { x, y, c: t.rated === false ? "#b9b2a4" : LABEL[t.label].c }; });
    const start = { x: 0, y: H - 10 - (traj[0].value - 1) / 9 * (H - 20) };
    const path = [start, ...pts].map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
    const area = `${path} L${pts[pts.length - 1].x.toFixed(1)},${H} L0,${H} Z`;
    return `<div class="graph"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="How their interest moved across your turns">
      <path d="${area}" fill="rgba(240, 236, 228, .16)"/><path d="${path}" fill="none" stroke="#f0ece4" stroke-width="2"/>
      ${pts.map((p) => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="5" fill="${p.c}"/>`).join("")}</svg></div>`;
  }

  function summaryHtml(r, firstC) {
    const traj = r.analytics?.interest_trajectory || [];
    const finalInterest = traj.length ? traj[traj.length - 1].value : null;
    const counts = r.counts || {};
    const scored = r.status === "ok";
    return `
      <div class="ptitle display"><span class="star">★</span> Conversation Review</div>
      <div class="coach"><div class="face">Coach</div><div class="say">${esc(r.coach_line || r.overall_summary || "")}</div></div>
      ${graphHtml(r)}
      <div class="cols">
        <span></span><b class="name c">You</b><b class="name c">${esc(firstC)}</b>
        <span class="k">${scored ? "Score" : "Review"}</span>
        <span class="c"><span class="score">${scored && r.overall_score != null ? r.overall_score : "<small>No score</small>"}</span></span>
        <span class="c"><span class="score them">${finalInterest != null ? `${finalInterest}<small>/10</small>` : "—"}</span></span>
        <span></span><span class="c under">${scored ? "out of 100" : "needs a key"}</span><span class="c under">interest at the end</span>
      </div>
      <div class="counts">
        ${Object.entries(LABEL).map(([k, L]) => `<span class="k">${L.name}</span><span class="n" style="color:${L.c}">${counts[k] ?? 0}</span><span class="dot" style="background:${L.c}">${L.icon}</span><span class="h">${L.help}</span>`).join("")}
      </div>
      ${(r.phases || []).length ? `<div class="phases">${r.phases.map((p) => { const V = VERDICT[p.verdict] || VERDICT.mixed; return `<span class="k">${esc(p.label === "Close" ? "Ending" : p.label)}</span><span class="v"><span class="dot" style="background:${V.c};width:20px;height:20px">${V.icon}</span><span>${esc(p.note)}</span></span>`; }).join("")}</div>` : ""}
      ${(r.turns || []).length ? `<div class="foot"><button class="bigbtn display" id="stepStart">Review each turn</button></div>` : ""}`;
  }

  // ---------- the panel, step mode ----------
  function prevCharacterLine(r, turn, firstC) {
    const lines = r.transcript || [];
    for (let i = lines.length - 1; i >= 0; i--) if (lines[i].turn < turn && lines[i].role === "ai") return plain(lines[i].text, firstC).replace(/\[[^\]]+\]\s*/g, "").trim();
    return "";
  }
  function stepHtml(r, firstC, i) {
    const turns = r.turns || [], t = turns[i], L = t.rated === false ? { c: "#b9b2a4", icon: "–", name: "Not rated", help: "" } : LABEL[t.label];
    const said = prevCharacterLine(r, t.turn, firstC);
    const hf = r.headline_fix;
    const best = hf && hf.turn === t.turn && hf.try_instead ? hf : null;
    return `
      <div class="ptitle display"><button class="back" id="stepBack">← Summary</button><span class="star">★</span> Turn ${i + 1} of ${turns.length}</div>
      <div class="coach"><div class="face">Coach</div><div class="say"><div class="lbl"><span class="dot" style="background:${L.c}">${L.icon}</span>${L.name}</div>${esc(t.note || L.help[0].toUpperCase() + L.help.slice(1) + ".")}</div></div>
      ${said ? `<div class="note-block"><div class="t">What ${esc(firstC)} had just said</div><div class="b">“${esc(said)}”</div></div>` : ""}
      ${best ? `<div class="best"><div class="t"><span class="dot" style="background:#3fd0a0;width:20px;height:20px">★</span>Try this instead</div><div class="q">“${esc(best.try_instead)}”</div>${best.why ? `<div class="w">${esc(best.why)}</div>` : ""}${hearBtn(t.turn)}</div>` : ""}
      <div class="foot">
        <div class="nav">
          <div class="arrows"><button id="stepPrev" aria-label="Previous turn" ${i === 0 ? "disabled" : ""}>‹</button><button id="stepNext" aria-label="Next turn" ${i === turns.length - 1 ? "disabled" : ""}>›</button></div>
          <div class="dots">${turns.map((x, j) => `<span data-i="${j}" class="${j === i ? "on" : ""}" style="background:${x.rated === false ? "#b9b2a4" : LABEL[x.label].c}"></span>`).join("")}</div>
        </div>
        ${LABEL[t.label] && (t.label === "miss" || t.label === "mistake" || t.label === "blunder") ? `<button class="bigbtn display" id="stepRetry">Retry this turn</button><div class="retry-note" id="retryNote"></div>` : ""}
      </div>`;
  }

  function setStep(on, i = 0) {
    if (!cur) return;
    if (on && !cur.turns.length) return;
    cur.step = { on, i };
    const panel = $("reviewPanel"), script = $("reviewScript");
    if (!panel || !script) return;
    script.classList.toggle("stepping", on);
    script.querySelectorAll(".line").forEach((el) => el.classList.remove("focus"));
    if (on) {
      const t = cur.turns[i];
      panel.innerHTML = stepHtml(cur.r, cur.firstC, i);
      bindHear(panel);
      const el = script.querySelector(`.line.user[data-turn="${t.turn}"]`);
      if (el) { el.classList.add("focus"); el.scrollIntoView({ behavior: "smooth", block: "center" }); }
      $("stepBack").onclick = () => setStep(false);
      $("stepPrev").onclick = () => setStep(true, i - 1);
      $("stepNext").onclick = () => setStep(true, i + 1);
      panel.querySelectorAll(".dots span").forEach((d) => (d.onclick = () => setStep(true, +d.dataset.i)));
      const retry = $("stepRetry");
      if (retry) retry.onclick = () => { $("retryNote").textContent = "Retry comes with the voice build."; };
    } else {
      panel.innerHTML = summaryHtml(cur.r, cur.firstC);
      const first = cur.turns.findIndex((t) => t.label !== "good" && t.label !== "great" && t.label !== "brilliant");
      if ($("stepStart")) $("stepStart").onclick = () => setStep(true, first >= 0 ? first : 0);
    }
  }

  // ---------- secondary sections (measured in code, the rubric, the extras) ----------
  function evidenceHtml(ev) {
    return `<button class="evidence" data-turn="${ev.turn}" title="Show in transcript">“${esc(ev.quote)}”${ev.note ? `<span class="ev-note">${esc(ev.note)}</span>` : ""}</button>`;
  }
  function criterionHtml(c, open) {
    const insufficient = c.score == null;
    return `<details class="crit"${open ? " open" : ""}><summary>
        <span class="crit-name">${esc(c.name)}</span>
        ${insufficient ? `<span class="crit-na">Insufficient evidence</span>` : `<span class="crit-bar"><span style="width:${c.score}%"></span></span><b class="crit-score">${c.score}</b>`}
      </summary><div class="crit-body"><p>${esc(c.explanation)}</p>
        ${c.evidence.length ? `<div class="ev-list">${c.evidence.map(evidenceHtml).join("")}</div>` : ""}
        ${c.improvement ? `<p>${esc(c.improvement)}</p>` : ""}</div></details>`;
  }
  function balanceBar(share) {
    if (share == null) return "";
    const you = Math.round(share * 100);
    return `<div style="margin-top:12px"><div style="display:flex;height:6px;gap:1px"><span style="width:${you}%;background:var(--green)"></span><span style="width:${100 - you}%;background:var(--rule)"></span></div><div style="font-size:12px;color:var(--mute);margin-top:6px">You ${you}%, them ${100 - you}%</div></div>`;
  }
  function receiptsHtml(r) {
    const a = r.analytics || {}, rc = r.receipts || {};
    const row = (label, value, cls = "") => value == null ? "" : `<li><span>${label}</span><b class="${cls}">${value}</b></li>`;
    const share = a.user_word_share;
    const notMeasured = [["silences", rc.silences], ["your speaking time", a.user_speaking_s], ["time before you answered", a.avg_response_latency_s], ["topic changes", rc.topic_changes]].filter(([, v]) => v == null).map(([l]) => l);
    return `<p class="lede">Counted in code from the transcript and timestamps, not judged by an AI.</p>
      <div class="big3">
        <div class="big"><b>${rc.questions ?? a.user_questions ?? "—"}</b><span>questions you asked${rc.questions ? `, ${rc.open_questions ?? 0} open and ${rc.closed_questions ?? 0} yes or no` : ""}</span></div>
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
        ${row("Speaking pace", a.speaking_pace_wpm != null ? a.speaking_pace_wpm + " words a minute" : null)}
        ${row("Filler words", a.filler_words)}
      </ul>
      ${notMeasured.length ? `<p class="honest">Not measured ${r.channel === "voice" ? "this time" : "in text mode"}: ${notMeasured.join(", ")}.</p>` : ""}`;
  }
  function momentsHtml(r, firstC) {
    const ms = r.receipts?.moments || [];
    if (!ms.length) return `<p class="lede">${esc(firstC)}'s interest never moved. Nothing you said changed how they felt about the conversation.</p>`;
    return `<p class="lede">Each time ${esc(firstC)}'s interest changed (1 means looking for an exit, 10 means fully engaged), tied to the line of yours that did it.</p>
      <ul class="moments">${ms.map((m) => `<li class="moment"><div class="delta ${m.delta > 0 ? "up" : m.delta < 0 ? "down" : ""}">${m.delta > 0 ? "+" : ""}${m.delta}<small>to ${m.value}/10</small></div><div><q>${esc(m.quote)}</q><div class="reason">${esc(m.reason)} ${turnBtn(m.turn)}</div></div></li>`).join("")}</ul>`;
  }
  function groupHtml(r) {
    const g = r.receipts?.group;
    if (!g) return "";
    return `<p class="lede">${g.size} people. ${g.everyone_addressed ? "You spoke to everyone by name." : `You never spoke to <b>${g.left_out.map(esc).join(" or ")}</b> by name.`}</p>
      <div class="people">${g.participants.map((p) => `<div class="person${p.addressed ? "" : " left-out"}">
        <div class="p-head"><b>${esc(p.name)}</b>${p.lead ? `<span class="tag">you walked up to</span>` : ""}<span style="color:var(--mute);font-size:13px">${esc(p.title)}${p.company ? ", " + esc(p.company) : ""}</span></div>
        <div class="p-bar"><span style="width:${Math.round((p.share || 0) * 100)}%"></span></div>
        <div class="p-stats"><span>spoke ${p.share != null ? Math.round(p.share * 100) + "%" : "—"} of their side</span><span>${p.addressed ? `you addressed them ${p.addressed} time${p.addressed === 1 ? "" : "s"} ${p.addressed_turns.map(turnBtn).join(" ")}` : `<b class="warn">never addressed by name</b>`}</span><span>${p.questions_to} question${p.questions_to === 1 ? "" : "s"} to them</span></div></div>`).join("")}</div>
      <p class="honest">${esc(g.note)}</p>`;
  }
  function homeworkHtml(r, firstC) {
    const hw = r.receipts?.homework, wrong = r.wrong_assumptions || [];
    if (!hw && !wrong.length) return "";
    return `<p class="lede">${hw ? `You brought up <b>${hw.used} of ${hw.total}</b> things from ${r.receipts?.group ? "their profiles" : esc(firstC) + "'s profile"}.` : ""} ${wrong.length ? `The review found <b>${wrong.length}</b> thing${wrong.length === 1 ? "" : "s"} you got wrong about them.` : r.status === "ok" ? "Nothing you said about them contradicted their profile." : ""}</p>
      <div class="facts">${(hw?.facts || []).map((f) => `<span class="fact${f.mentioned ? " hit" : ""}"><i>${esc(f.kind)}:</i>${esc(f.fact)}${f.mentioned ? ` ${turnBtn(f.turn)}` : ""}</span>`).join("")}</div>
      ${hw?.hooks_total ? `<p class="honest">You asked <b>${hw.hooks_used.length} of ${hw.hooks_total}</b> questions from your prep card.${hw.hooks_used.length ? " " + hw.hooks_used.map((h) => `“${esc(h.question)}” ${turnBtn(h.turn)}`).join(", ") : ""}</p>` : ""}
      ${wrong.map((w) => `<div class="wrong"><p>You said “${esc(w.quote)}” ${turnBtn(w.turn)}</p><p style="color:var(--mute)">Their profile says: ${esc(w.what_profile_says)}</p></div>`).join("")}`;
  }
  // "Hear it in your voice": the suggested line spoken in the presenter's own cloned voice (tools/clone_voice.py)
  const ownVoice = () => typeof S !== "undefined" && !!(S.status && S.status.own_voice_ready);
  const hearBtn = (turn) => ownVoice() ? `<button class="hear" data-hear="${turn}">Hear it in your voice</button>` : "";
  const hearAudio = {};
  function bindHear(root) {
    root.querySelectorAll("button[data-hear]").forEach((b) => (b.onclick = async (e) => {
      e.preventDefault(); e.stopPropagation();
      const turn = +b.dataset.hear, key = `${cur.r.is_sample ? "sample" : cur.r.session_id}-${turn}`;
      if (hearAudio[key]) { hearAudio[key].currentTime = 0; hearAudio[key].play(); return; }
      b.disabled = true; const was = b.textContent; b.textContent = "Making the audio…";
      try {
        const res = await api(`/api/report/${cur.r.is_sample ? "sample" : cur.r.session_id}/say`, { turn });
        hearAudio[key] = new Audio("data:audio/mpeg;base64," + res.audio_b64);
        hearAudio[key].play();
        b.textContent = was;
      } catch (err) { b.textContent = "Couldn't play it"; b.title = err.message || ""; setTimeout(() => { b.textContent = was; }, 4000); }
      finally { b.disabled = false; }
    }));
  }
  const flat = (title, body) => (body ? `<section class="flat"><h2 class="display">${title}</h2>${body}</section>` : "");
  function tilesHtml(r) {
    const a = r.analytics || {}, rc = r.receipts || {}, hw = rc.homework;
    const share = a.user_word_share;
    const tile = (big, label, sub = "") => `<div class="tile"><b>${big}</b><span>${label}</span>${sub ? `<small>${sub}</small>` : ""}</div>`;
    return `<div class="tiles">
      ${tile(rc.questions ?? a.user_questions ?? "—", "questions you asked", rc.questions ? `${rc.open_questions ?? 0} open` : "")}
      ${tile(rc.follow_up_questions ?? "—", "follow-ups on their words")}
      ${tile(hw && hw.total ? `${hw.used}<i>/${hw.total}</i>` : "—", "profile facts you used")}
      ${tile(share != null ? Math.round(share * 100) + "%" : "—", "of the words were yours")}
    </div>`;
  }
  function wrongHtml(r) {
    const wrong = r.wrong_assumptions || [];
    return wrong.map((w) => `<div class="wrong"><p>You said “${esc(w.quote)}” ${turnBtn(w.turn)}</p><p style="color:var(--mute)">Their profile says: ${esc(w.what_profile_says)}</p></div>`).join("");
  }
  const sec = (title, body, open = false) => (body ? `<details class="sec"${open ? " open" : ""}><summary class="display">${title}</summary><div class="body">${body}</div></details>` : "");

  // ---------- render ----------
  function render(r, { backTo = "reports" } = {}) {
    ensureCss();
    const firstC = r.character?.preferred_name || r.character?.name?.split(" ")[0] || "Them";
    const parts = r.receipts?.participants || [];
    const isGroup = parts.length > 1;
    const who = isGroup ? parts.map((p) => p.name).join(", ").replace(/, ([^,]*)$/, " and $1") : (r.character?.name || "—");
    const scored = r.status === "ok";
    const banners = [];
    if (r.is_sample) banners.push(`<div class="banner"><b>Sample report.</b> Hand-written for the scripted demo, not generated from a live conversation.</div>`);
    if (!scored) banners.push(`<div class="banner"><b>No AI review for this session.</b> ${esc(r.unavailable_reason || "")} The labels below come from how ${esc(firstC)}'s interest moved, counted in code. <button class="linkish" id="seeSample">See a sample with the full review</button></div>`);
    const backLabel = { lift3d: r.mode === "event" ? "Back to the party" : "Back to the lobby", world: "Back to the event", setup: "Practise again", dashboard: "Home", reports: "All reviews" }[backTo] || "Back";
    const title = r.character?.title ? `${esc(r.character.title)}${r.character.company ? ", " + esc(r.character.company) : ""}` : "";
    const showBack = !["dashboard", "reports", "report"].includes(backTo);   // the nav already has Home and Reports
    cur = { r, firstC, turns: r.turns || [], step: { on: false, i: 0 }, backTo };

    $("reportBody").innerHTML = `
      ${banners.join("")}
      <div class="head">
        <div><h1 class="display">${esc(MODE[r.mode] || "Conversation")} with ${esc(who)}</h1>${title && !isGroup ? `<p>${title}</p>` : ""}</div>
        ${showBack ? `<button class="ghost" id="reportBack">${backLabel}</button>` : ""}
      </div>
      <div class="review">
        <div class="script${(scriptHtml.html = scriptHtml(r, firstC), scriptHtml.group ? " group" : "")}" id="reviewScript">${scriptHtml.html}</div>
        <aside class="panel" id="reviewPanel"></aside>
      </div>
      ${r.next_time?.length ? `<section class="next"><h2 class="display">Next time</h2><ol class="recs">${r.next_time.map((t) => `<li>${esc(t.tip)} ${turnBtn(t.turn)}</li>`).join("")}</ol></section>` : r.recommendations?.length ? `<section class="next"><h2 class="display">Next time</h2><ol class="recs">${r.recommendations.map((x) => `<li>${esc(x)}</li>`).join("")}</ol></section>` : ""}
      <details class="more"><summary>See the full breakdown</summary><div class="more-body">
      ${tilesHtml(r)}
      ${flat(`What you got wrong about ${esc(firstC)}`, wrongHtml(r))}
      ${scored ? flat("Rubric", r.criteria.map((c) => criterionHtml(c, false)).join("") + `<p class="honest">Every score rests on quotes from your transcript${r.evidence_dropped ? `; ${r.evidence_dropped} quote${r.evidence_dropped === 1 ? "" : "s"} the engine could not find ${r.evidence_dropped === 1 ? "was" : "were"} thrown out` : ""}.</p>`) : ""}
      ${r.better_responses?.length ? flat("Try these instead", r.better_responses.map((b) => `<div class="swap"><p class="swap-orig">You said “${esc(b.original)}” ${turnBtn(b.turn)}</p><p class="swap-new">“${esc(b.suggested)}”</p><p class="swap-why">${esc(b.why)}</p>${hearBtn(b.turn)}</div>`).join("")) : ""}
      ${flat("Who was in the group", groupHtml(r))}
      <div id="reportExtras"></div>
      </div></details>
    `;
    setStep(false);
    window.ReportExtras?.mount(r, $("reportExtras"));
    if ($("reportBack")) $("reportBack").onclick = () => go(backTo);
    $("seeSample")?.addEventListener("click", () => openReport("sample", { backTo }));
    $("reportBody").querySelectorAll("[data-turn].turn-link, [data-turn].evidence").forEach((b) => (b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); jumpTo(b.dataset.turn); }));
    bindHear($("reportBody"));
  }

  function jumpTo(turn) {
    const el = document.getElementById(`line-${turn}`);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash");
  }

  return { render };
})();
