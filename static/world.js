/* The event world — a 2D top-down rooftop networking reception (Phaser 3).
 *
 * Walk with WASD / arrow keys or by clicking the floor. Walk up to a guest and
 * press E (or click them) to open the talk panel, which starts a normal Rapport
 * conversation (voice or text). All art is drawn in code — no downloaded assets.
 */
window.World = (() => {
  const W = 1900, H = 1300, TALK_RANGE = 95, OVERHEAR_RANGE = 260, SPEED = 230;
  const FONT = "Inter, system-ui, sans-serif";
  let game = null, scene = null, ready = false, pendingWalk = null, panelFor = null;
  const met = loadMet();

  function loadMet() { try { return JSON.parse(localStorage.getItem("rapport.met") || "{}"); } catch { return {}; } }
  function saveMet() { try { localStorage.setItem("rapport.met", JSON.stringify(met)); } catch {} }

  // ---------------- Phaser scene ----------------
  const EventScene = window.Phaser && class extends Phaser.Scene {
    constructor() { super("event"); }

    create() {
      scene = this;
      this.physics.world.setBounds(0, 0, W, H);
      this.cameras.main.setBounds(0, 0, W, H).setBackgroundColor("#0b1220");
      this.obstacles = this.physics.add.staticGroup();
      this.drawVenue();
      this.makePlayer();
      this.makeGuests();
      this.physics.add.collider(this.player, this.obstacles);
      this.cameras.main.startFollow(this.player, true, 0.12, 0.12);

      this.keys = this.input.keyboard.addKeys("W,A,S,D,UP,DOWN,LEFT,RIGHT,E,SPACE", false);
      this.input.keyboard.on("keydown-E", () => this.tryTalk());
      this.input.keyboard.on("keydown-SPACE", () => this.tryTalk());
      this.input.on("pointerdown", (p, targets) => {
        if (panelFor || targets.length) return;
        this.target = { x: p.worldX, y: p.worldY }; this.walkToGuest = null;
        this.marker.setPosition(p.worldX, p.worldY).setVisible(true);
      });
      ready = true;
      if (pendingWalk) { walkTo(pendingWalk); pendingWalk = null; }
    }

    // ---- venue art (all drawn with shapes) ----
    drawVenue() {
      // deck floor first, so everything else is drawn on top of it
      const fg = this.make.graphics({ add: false });
      fg.fillStyle(0x3b2f26, 1).fillRect(0, 0, 128, 32);
      fg.fillStyle(0x45372c, 1).fillRect(0, 0, 128, 15);
      fg.lineStyle(1, 0x2a211b, 1).strokeRect(0, 0, 128, 16).strokeRect(64, 16, 128, 16).strokeRect(-64, 16, 128, 16);
      fg.generateTexture("deck", 128, 32); fg.destroy();
      this.add.tileSprite(W / 2, (H + 170) / 2, W, H - 170, "deck");
      const g = this.add.graphics();
      // sky + skyline behind the glass railing
      g.fillGradientStyle(0x1e1b4b, 0x1e1b4b, 0x7c2d12, 0x7c2d12, 1).fillRect(0, 0, W, 170);
      let x = 0; const rnd = new Phaser.Math.RandomDataGenerator(["rapport"]);
      while (x < W) {
        const bw = rnd.between(50, 120), bh = rnd.between(50, 150);
        g.fillStyle(0x0f172a, 1).fillRect(x, 170 - bh, bw, bh);
        for (let wy = 170 - bh + 10; wy < 160; wy += 16) for (let wx = x + 8; wx < x + bw - 8; wx += 14)
          if (rnd.frac() > 0.55) g.fillStyle(0xfde68a, 0.7).fillRect(wx, wy, 5, 7);
        x += bw + rnd.between(4, 18);
      }
      // glass railing
      g.fillStyle(0x93c5fd, 0.25).fillRect(0, 160, W, 16);
      g.lineStyle(2, 0xbfdbfe, 0.6).lineBetween(0, 168, W, 168);
      this.block(W / 2, 85, W, 190);
      // side walls
      g.fillStyle(0x1f2937, 1).fillRect(0, 170, 14, H).fillRect(W - 14, 170, 14, H).fillRect(0, H - 14, W, 14);
      this.block(7, H / 2, 14, H); this.block(W - 7, H / 2, 14, H); this.block(W / 2, H - 7, W, 14);

      // bar (top-left)
      g.fillStyle(0x111827, 1).fillRoundedRect(70, 205, 520, 70, 10);
      g.fillStyle(0x92400e, 1).fillRoundedRect(70, 255, 520, 26, 8);
      for (let i = 0; i < 14; i++) g.fillStyle([0x22c55e, 0xf59e0b, 0x60a5fa, 0xf43f5e][i % 4], 0.9).fillRect(95 + i * 35, 215, 8, 22);
      this.block(330, 243, 520, 76);
      for (let i = 0; i < 6; i++) { g.fillStyle(0x6b7280, 1).fillCircle(120 + i * 85, 305, 13); }
      this.label(330, 192, "Bar");

      // banner / stage (top-center)
      g.fillStyle(0x4f46e5, 0.9).fillRoundedRect(720, 190, 460, 50, 12);
      this.add.text(950, 215, S.event?.name || "Networking Night", { fontFamily: FONT, fontSize: "20px", fontStyle: "bold", color: "#ffffff", resolution: 2 }).setOrigin(0.5);
      this.block(950, 215, 460, 50);

      // standing cocktail tables
      [[1060, 330], [1390, 560], [880, 600], [1180, 820], [520, 560]].forEach(([tx, ty]) => {
        g.fillStyle(0x000000, 0.25).fillEllipse(tx + 4, ty + 6, 60, 26);
        g.fillStyle(0xe5e7eb, 1).fillCircle(tx, ty, 26); g.fillStyle(0xd1d5db, 1).fillCircle(tx, ty, 18);
        g.fillStyle(0x0ea5e9, 1).fillCircle(tx - 6, ty - 4, 5); g.fillStyle(0xf59e0b, 1).fillCircle(tx + 7, ty + 3, 5);
        this.block(tx, ty, 50, 50);
      });

      // café corner (bottom-left)
      g.fillStyle(0x7c2d12, 0.35).fillRoundedRect(60, 930, 760, 330, 24);
      this.label(440, 950, "Café corner");
      [[200, 1060], [430, 1180], [560, 1020], [200, 1200]].forEach(([tx, ty]) => {
        g.fillStyle(0x000000, 0.25).fillEllipse(tx + 4, ty + 6, 76, 30);
        g.fillStyle(0xfef3c7, 1).fillCircle(tx, ty, 30);
        g.fillStyle(0x78350f, 1).fillCircle(tx - 46, ty, 12).fillCircle(tx + 46, ty, 12);
        g.fillStyle(0xffffff, 1).fillCircle(tx + 8, ty - 6, 6);
        this.block(tx, ty, 58, 58);
      });

      // lounge (bottom-right)
      g.fillStyle(0x1e3a8a, 0.3).fillRoundedRect(1300, 960, 540, 300, 24);
      this.label(1570, 980, "Lounge");
      [[1420, 1200, 200, 44], [1720, 1040, 44, 170]].forEach(([sx, sy, sw, sh]) => {
        g.fillStyle(0x334155, 1).fillRoundedRect(sx - sw / 2, sy - sh / 2, sw, sh, 12);
        this.block(sx, sy, sw, sh);
      });
      g.fillStyle(0x0f172a, 1).fillRoundedRect(1460, 1080, 110, 60, 10); this.block(1515, 1110, 110, 60);

      // plants
      [[40, 200], [640, 210], [1860, 200], [1860, 700], [40, 700], [930, 1250], [1260, 1250], [40, 900]].forEach(([px, py]) => {
        g.fillStyle(0x713f12, 1).fillCircle(px, py, 14);
        g.fillStyle(0x15803d, 1).fillCircle(px - 8, py - 6, 13).fillCircle(px + 8, py - 4, 12).fillCircle(px, py - 14, 12);
        this.block(px, py, 30, 30);
      });

      // entrance mat
      g.fillStyle(0x4f46e5, 0.35).fillRoundedRect(880, 1230, 170, 50, 10);
      this.label(965, 1255, "Entrance");

      // click-to-walk marker
      this.marker = this.add.circle(0, 0, 8, 0xffffff, 0.5).setStrokeStyle(2, 0xffffff, 0.9).setVisible(false).setDepth(5);
    }

    block(x, y, w, h) {
      const r = this.add.rectangle(x, y, w, h, 0x000000, 0);
      this.physics.add.existing(r, true);
      this.obstacles.add(r);
    }

    label(x, y, text) {
      this.add.text(x, y, text.toUpperCase(), { fontFamily: FONT, fontSize: "12px", color: "#cbd5e1", letterSpacing: 2, resolution: 2 }).setOrigin(0.5).setAlpha(0.8);
    }

    // ---- player ----
    makePlayer() {
      const g = this.make.graphics({ add: false });
      g.fillStyle(0x000000, 0.3).fillEllipse(22, 38, 30, 10);
      g.fillStyle(0xffffff, 1).fillCircle(22, 20, 18);
      g.fillStyle(0x6366f1, 1).fillCircle(22, 20, 15);
      g.fillStyle(0xffffff, 1).fillCircle(22, 12, 4);
      g.generateTexture("player", 44, 44); g.destroy();
      this.player = this.physics.add.sprite(965, 1180, "player");
      this.player.body.setCircle(16, 6, 4);
      this.player.setCollideWorldBounds(true);
      this.youTag = this.add.text(0, 0, "You", { fontFamily: FONT, fontSize: "12px", fontStyle: "bold", color: "#c7d2fe", resolution: 2 }).setOrigin(0.5);
    }

    // ---- guests ----
    makeGuests() {
      this.guests = (S.characters || []).map((c, i) => {
        const color = Phaser.Display.Color.HexStringToColor(c.color || "#0d9488").color;
        const { x, y } = c.spot;
        const shadow = this.add.ellipse(x + 3, y + 22, 40, 12, 0x000000, 0.3);
        const ring = this.add.circle(x, y, 25, 0x000000, 0).setStrokeStyle(4, 0xe2e8f0, 0.8);
        const body = this.add.circle(x, y, 21, color);
        const ini = this.add.text(x, y, initials(c.profile.full_name), { fontFamily: FONT, fontSize: "14px", fontStyle: "bold", color: "#ffffff", resolution: 2 }).setOrigin(0.5);
        const name = this.add.text(x, y + 38, c.profile.preferred_name || c.profile.full_name.split(" ")[0], { fontFamily: FONT, fontSize: "13px", fontStyle: "bold", color: "#f8fafc", resolution: 2, backgroundColor: "#0f172acc", padding: { x: 6, y: 2 } }).setOrigin(0.5);
        const role = this.add.text(x, y + 56, c.profile.current_title, { fontFamily: FONT, fontSize: "11px", color: "#cbd5e1", resolution: 2 }).setOrigin(0.5);
        const check = this.add.text(x + 20, y - 26, "✓", { fontFamily: FONT, fontSize: "14px", color: "#4ade80", resolution: 2 }).setOrigin(0.5);
        const bubble = this.add.text(x, y - 52, `“${c.ambient || "…"}”`, { fontFamily: FONT, fontSize: "12px", fontStyle: "italic", color: "#0f172a", backgroundColor: "#f8fafc", padding: { x: 8, y: 5 }, wordWrap: { width: 220 }, resolution: 2, align: "center" }).setOrigin(0.5, 1).setAlpha(0);
        const prompt = this.add.text(x, y - 52, `E  ·  Talk to ${c.profile.preferred_name || c.profile.full_name.split(" ")[0]}`, { fontFamily: FONT, fontSize: "13px", fontStyle: "bold", color: "#ffffff", backgroundColor: "#4f46e5", padding: { x: 10, y: 6 }, resolution: 2 }).setOrigin(0.5, 1).setVisible(false);
        [shadow, ring, body, ini, name, role, check].forEach((o) => o.setDepth(y));
        bubble.setDepth(2000); prompt.setDepth(2001);
        // idle "breathing"
        this.tweens.add({ targets: [body, ini, ring], y: `-=3`, duration: 1400 + i * 170, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
        body.setInteractive(new Phaser.Geom.Circle(21, 21, 30), Phaser.Geom.Circle.Contains).on("pointerdown", () => walkTo(c.id));
        const blocker = this.add.circle(x, y, 22, 0x000000, 0); this.physics.add.existing(blocker, true); this.obstacles.add(blocker);
        const guest = { c, i, x, y, ring, check, bubble, prompt };
        this.paintMood(guest);
        return guest;
      });
    }

    paintMood(guest) {
      const m = met[guest.c.id];
      if (!m) { guest.ring.setStrokeStyle(4, 0xe2e8f0, 0.5); guest.check.setVisible(false); return; }
      const v = m.interest ?? 5;
      const col = v >= 7 ? 0x4ade80 : v <= 3 ? 0xf59e0b : 0x93c5fd;
      guest.ring.setStrokeStyle(4, col, 1);
      guest.check.setVisible(true);
    }

    nearestGuest() {
      let best = null, bestD = Infinity;
      for (const g of this.guests) {
        const d = Phaser.Math.Distance.Between(this.player.x, this.player.y, g.x, g.y);
        if (d < bestD) { best = g; bestD = d; }
      }
      return { guest: best, dist: bestD };
    }

    tryTalk() {
      if (panelFor || S.screen !== "world") return;
      const { guest, dist } = this.nearestGuest();
      if (guest && dist <= TALK_RANGE) openPanel(guest);
    }

    update() {
      if (!this.player || panelFor) { this.player?.setVelocity(0, 0); return; }
      const k = this.keys;
      let vx = (k.D.isDown || k.RIGHT.isDown ? 1 : 0) - (k.A.isDown || k.LEFT.isDown ? 1 : 0);
      let vy = (k.S.isDown || k.DOWN.isDown ? 1 : 0) - (k.W.isDown || k.UP.isDown ? 1 : 0);
      if (vx || vy) { this.target = null; this.walkToGuest = null; this.marker.setVisible(false); }
      else if (this.target) {
        const dx = this.target.x - this.player.x, dy = this.target.y - this.player.y, d = Math.hypot(dx, dy);
        const g = this.walkToGuest;
        const arrived = g
          ? Phaser.Math.Distance.Between(this.player.x, this.player.y, g.x, g.y) <= TALK_RANGE - 20
          : d <= 6;
        if (arrived || (this.player.body.blocked.none === false && d < 60)) {
          this.target = null; this.marker.setVisible(false);
          if (this.walkToGuest) { const g = this.walkToGuest; this.walkToGuest = null; if (this.nearestGuest().dist <= TALK_RANGE) openPanel(g); }
        } else { vx = dx / d; vy = dy / d; }
      }
      const len = Math.hypot(vx, vy) || 1;
      this.player.setVelocity((vx / len) * SPEED, (vy / len) * SPEED);
      this.player.setDepth(this.player.y);
      this.youTag.setPosition(this.player.x, this.player.y + 30).setDepth(this.player.y);

      // proximity: overheard lines + talk prompt (Façade-style ambience)
      const { guest: near, dist } = this.nearestGuest();
      for (const g of this.guests) {
        const d = Phaser.Math.Distance.Between(this.player.x, this.player.y, g.x, g.y);
        const canTalk = g === near && dist <= TALK_RANGE;
        g.prompt.setVisible(canTalk);
        g.bubble.setAlpha(!canTalk && d <= OVERHEAR_RANGE ? Math.min(1, (OVERHEAR_RANGE - d) / 80) : 0);
      }
    }
  }

  // ---------------- talk panel (HTML overlay) ----------------
  function openPanel(guest) {
    const c = guest.c, p = c.profile;
    panelFor = guest;
    scene?.player.setVelocity(0, 0);
    $("tpAvatar").textContent = initials(p.full_name);
    $("tpAvatar").style.cssText = `background:${c.color}22;color:${c.color}`;
    $("tpName").textContent = p.full_name;
    $("tpTitle").textContent = `${p.current_title} · ${p.current_company}`;
    const vibes = { busy: "Glancing at their phone — seems short on time.", friendly: "Smiling, looks easy to approach.", curious: "Animated, mid-way through an idea.",
      formal: "Composed and polished.", difficult: "Arms folded, a little hard to read." };
    const m = met[c.id];
    $("tpVibe").textContent = (vibes[c.personality] || "") + (m ? ` You've spoken before${m.score != null ? ` (last score ${m.score})` : ""}.` : "");
    let mode = c.default_mode || "elevator";
    let channel = S.status.voice_ready ? "voice" : "text";
    const paint = () => {
      document.querySelectorAll("#tpMode button").forEach((b) => b.classList.toggle("sel", b.dataset.v === mode));
      document.querySelectorAll("#tpChannel button").forEach((b) => b.classList.toggle("sel", b.dataset.v === channel));
      $("tpNote").textContent = !S.status.voice_ready ? "Voice isn't set up yet (needs the ElevenLabs key) — text mode works now."
        : channel === "voice" ? "Headphones recommended. Speak naturally — you can interrupt them." : "Text mode saves voice minutes.";
    };
    document.querySelectorAll("#tpMode button").forEach((b) => (b.onclick = () => { mode = b.dataset.v; paint(); }));
    document.querySelectorAll("#tpChannel button").forEach((b) => (b.onclick = () => { channel = b.dataset.v === "voice" && !S.status.voice_ready ? "text" : b.dataset.v; paint(); }));
    paint();
    $("tpMsg").textContent = "";
    $("tpStart").disabled = false;
    $("tpStart").onclick = async () => {
      $("tpStart").disabled = true; $("tpMsg").textContent = "";
      try {
        closePanel();
        await startConversation({ profile: p, personality: c.personality, mode, channel, voice_id: voiceFor(c, guest.i), origin: "world", npcId: c.id, gender: c.voice_hint?.gender || c.look?.body });
      } catch (e) { openPanel(guest); $("tpMsg").textContent = e.message; }
    };
    $("tpClose").onclick = closePanel;
    $("talkPanel").classList.remove("hidden");
  }

  function closePanel() { panelFor = null; $("talkPanel").classList.add("hidden"); }
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && panelFor) closePanel(); });

  // ---------------- public API ----------------
  function enter() {
    if (!window.Phaser) { $("worldMsg").textContent = "The game engine didn't load — check your internet connection."; $("worldMsg").classList.remove("hidden"); return; }
    closePanel();
    if (!game) {
      game = new Phaser.Game({
        type: Phaser.AUTO, parent: "game", backgroundColor: "#0b1220",
        // Sizing is handled by the ResizeObserver below (it skips zero sizes while the world is hidden).
        scale: { mode: Phaser.Scale.NONE, width: $("game").clientWidth || 800, height: $("game").clientHeight || 600 },
        physics: { default: "arcade", arcade: { debug: false } },
        scene: [EventScene],
      });
      // Keep the canvas exactly the size of its box (window resizes, projector changes, etc.)
      new ResizeObserver(() => {
        const el = $("game");
        if (game && el.clientWidth && el.clientHeight) game.scale.resize(el.clientWidth, el.clientHeight);
      }).observe($("game"));
    } else {
      const el = $("game");
      if (el.clientWidth && el.clientHeight) game.scale.resize(el.clientWidth, el.clientHeight);
      scene?.scene.resume();
      if (game.input.keyboard) game.input.keyboard.enabled = true;
      scene?.guests?.forEach((g) => scene.paintMood(g));
    }
    game.input?.keyboard?.addCapture("UP,DOWN,LEFT,RIGHT,SPACE");
  }

  function leave() {
    closePanel();
    if (!game) return;
    game.input?.keyboard?.clearCaptures();
    if (game.input?.keyboard) game.input.keyboard.enabled = false;
    scene?.scene.pause();
  }

  function walkTo(id) {
    if (!ready) { pendingWalk = id; return; }
    const g = scene.guests.find((x) => x.c.id === id);
    if (!g) return;
    scene.walkToGuest = g;
    scene.target = { x: g.x, y: g.y + 70 };
    scene.marker.setVisible(false);
  }

  function recordMeeting(id, interest, score) {
    met[id] = { ...(met[id] || {}), ...(interest !== undefined ? { interest } : {}), ...(score !== undefined ? { score } : {}), at: Date.now() };
    saveMet();
    const g = scene?.guests?.find((x) => x.c.id === id);
    if (g) scene.paintMood(g);
  }

  return { enter, leave, walkTo, recordMeeting, met };
})();
