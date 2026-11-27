/* Home page restyle (Germaine). Replaces the dashboard hero and the three action cards with one headline, two buttons
 * and the wind-up bubble. Reuses the app's own handlers: go("lift3d") and startDemo(). Keeps the ids dashboard.js
 * binds (goLift, goSetup, demoBtn) so its init never breaks. A no-op if the dashboard is not on the page. */
(() => {
  function mount() {
    const dash = document.getElementById("dashboard");
    const hero = dash && dash.querySelector(".hero");
    if (!hero || hero.querySelector(".home-hero")) return;
    // Keep Pin Wei's hero markup in the DOM, hidden: dashboard.js writes into #eventName, #eventTagline and #heroGo
    // during init, and removing them would throw and stop the whole app from starting.
    hero.querySelectorAll(".hero-in, .hero-sky").forEach((el) => el.setAttribute("hidden", ""));
    hero.insertAdjacentHTML("beforeend", `
      <div class="home-hero">
        <h1>Practise the conversation <span class="before">before</span> it counts.</h1>
        <div class="home-buttons">
          <button type="button" class="fill" id="goLift">Enter Skyline Tower</button>
          <button type="button" class="line" id="demoBtn">Watch the 90-second demo</button>
          <button type="button" class="home-setup" id="goSetup" aria-hidden="true" tabindex="-1">Custom practice</button>
        </div>
        <figure class="home-figure" aria-label="A painted wind-up speech bubble, about to speak">
          <img src="/brand/bubble-nokey.png" alt="">
          <img src="/brand/key.png" alt="" class="key">
        </figure>
      </div>`);
    const actions = dash.querySelector(".actions");
    if (actions) actions.remove();
    const bind = (id, fn) => { const el = document.getElementById(id); if (el) el.onclick = fn; };
    bind("goLift", () => typeof go === "function" && go("lift3d"));
    bind("demoBtn", () => typeof startDemo === "function" && startDemo());
    bind("goSetup", () => typeof go === "function" && go("setup"));
    document.querySelectorAll("#setup .card h2").forEach((h) => { h.textContent = h.textContent.replace(/^(\d)\s*·\s*/, "$1. "); });
    const logo = document.querySelector(".topbar .brand .logo");
    if (logo && !logo.querySelector("img")) {
      const img = document.createElement("img");
      img.src = "/brand/mark.png"; img.alt = ""; img.className = "brand-mark";
      logo.replaceWith(img);
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();
})();
