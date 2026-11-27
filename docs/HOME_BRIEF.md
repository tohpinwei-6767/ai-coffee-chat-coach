# Home page restyle: brief for Pin Wei

Two new files restyle the Home screen without touching `index.html`, `style.css`, `app.js` or `dashboard.js`:

- `static/home.css` (styles, scoped to `#dashboard` and the topbar brand)
- `static/home.js` (swaps the hero and the three action cards for one headline, two buttons and the bubble)
- `static/brand/` (the bubble, the key as a separate layer, and `mark.png` for the nav and favicon)

## The two lines to add to `static/index.html`

After the `style.css` link:

```html
<link rel="stylesheet" href="/home.css" />
```

After the `dashboard.js` script:

```html
<script src="/home.js" defer></script>
```

Optional, for the tab icon: `<link rel="icon" href="/brand/mark.png" />` in place of the empty `data:` icon.

## Tokens

- Page: `#f6f1e7` (cream). Everything on the non-game screens sits on this, including behind images.
- Ink: `#1b1813`. Muted text: `#4f4a41`.
- Green (buttons, the word "before", the Brilliant label in reports): `#1d6b45`.
- Display font: Bricolage Grotesque 800 (Google Fonts, imported in `home.css`). Body: Inter.
- Buttons: pills, 52px tall, filled green with cream text, or outlined ink.
- Radii: 999px for pills, 8 to 12px for cards. No shadows except under the bubble (it is in the image).

## Rules

- No middle-dot separators. Use commas or full stops.
- No small helper captions under buttons or numbers. If a line is worth saying, say it at normal size.
- Nothing decorative: no eyebrow labels, no numbered cards, no gradients, no glow.

## Where this sits against PR #8

Your charcoal and gold tokens stay for the 3D game HUD (loading screen, nameplates, timer, subtitles); nothing there changes. For the non-game screens (Home, Custom practice, Reports, the report itself) the team's direction is now this cream page with the green accent, so the `:root` tokens in `style.css` would eventually move to these values. `home.css` only overrides what the Home screen needs, so you can decide when to change the root tokens.

## How to test

```bash
.venv/bin/python server.py
```

Open http://localhost:8765. The Home screen should show the headline, the two buttons and the bubble with its key slowly turning. "Enter Skyline Tower" and "Watch the 90-second demo" call the same functions the old cards called (`go("lift3d")` and `startDemo()`). "Tonight's guests" and "Your recent sessions" are unchanged below. Check it at phone width too; the headline drops to 44px.
