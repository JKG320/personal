# REV 000

The reviewed production portfolio for **rev000.com**, by Jules Gates.

## Production version

`site/` contains the reviewed portfolio, developed from the Twombly canvas version (**01 + 02 · Hover hero → Project**, frame `d762ea9d73ec`). The bundled React/Three.js scene and interaction helpers are preserved. A private `/admin` content studio now saves and publishes project stories through Vercel Functions and a private Blob store. The portfolio still works with its current placeholders if no content has been published. No Twombly connection is needed in production.

The production version includes the black SD-card collection, collective scrolling with top-anchored bottom-edge lag, stable hover lifts, localized ASCII headline effect, project navigation, the guarded content-to-landing transition, and the updated Archive and About panels.

```sh
npm ci
npm run build
npm run preview:production
```

The build bundles the admin upload client with esbuild, checks site/API/server JavaScript and local imports, and copies `site/` to `dist/`. The static-only preview is available at http://127.0.0.1:5186/. Use the studio preview below to test API-backed content.

## Private content studio

Visit `/admin`. Choose a project, edit its title and landing description, select an Editorial, Gallery, or Case study starting template, and add sections. Sections support text, headings, full-width images, image pairs, galleries, image/text columns, quotes, video embeds, links, and spacing. Drag the dotted handles to reorder sections with a mouse or touch; up/down buttons provide a keyboard-friendly alternative. Drop files into image sections. Alt text and captions are editable. Large still images are resized to at most 2400px on upload; GIFs and videos retain their original files. Direct-to-Blob uploads support files up to 100MB.

**Save draft** preserves edits privately without changing the website. **Publish** saves a separate public snapshot, used by the existing project content section. **Unpublish** keeps the draft and restores placeholder content. Slots A001–A015 correspond to the current cards; more projects can expand the collection to 30. The editor warns before closing with unsaved changes. Unsaved edits remain in memory while switching projects in a tab; save drafts before closing.

Production setup in the `rev000` Vercel project:

1. Connect a **private** Vercel Blob store with the `BLOB` prefix and read-write token enabled. This supplies `BLOB_READ_WRITE_TOKEN` and `BLOB_STORE_ID`. The connected store is `rev000-studio` (IAD1).
2. Privately set `ADMIN_PASSWORD` to a unique password/passphrase of **16–256 characters** in the Production environment. Do not commit it, put it in browser code, or use the local preview password.
3. Redeploy after changing environment variables. Open `/admin` and sign in.

Sessions use signed, eight-hour HttpOnly/Secure/SameSite=Strict cookies. Changing `ADMIN_PASSWORD` invalidates existing sessions. Mutations enforce same-origin requests and a custom request header. Login attempts use an atomic shared limit (eight attempts per ten minutes, keyed by a salted hash of the network address). Private draft assets require the admin session; the public media endpoint serves only paths referenced by published snapshots. Content is rendered as text and structured blocks, never executable HTML. Conditional writes prevent another tab's newer edits from being silently overwritten. Published media may remain in the browser cache for up to 60 seconds after unpublishing.

Local disposable preview:

```sh
npm run dev:studio
```

Visit http://127.0.0.1:5207/admin and use `local-studio-preview-only`. This fixture password and filesystem adapter are only enabled by the development script outside Vercel. Data stays in ignored `.cms-local/`; it never gets deployed or mixed with production content. For a custom local password set the `ADMIN_PASSWORD` environment variable first.

Run `npm run test:admin` for authentication, cross-origin rejection, private/published asset access, validation, stale/concurrent saves, and session expiry/password rotation. `npm run test:production` checks the portfolio interactions. The Blob SDK's schema dependency uses a patched compatible Zod override; keep the dependency audit clean when updating it.

## Site chat

Click the round button at the bottom right of the collection or a project. The chat answers from [the site guide](site/chat-context.md) and published project stories. Edit the guide when site navigation or information changes. Drafts are excluded.

To enable OpenAI answers in production:

1. Open [OpenAI API billing](https://platform.openai.com/settings/organization/billing/overview) and confirm that your API project can make paid requests.
2. Create a secret key in [OpenAI API keys](https://platform.openai.com/api-keys).
3. In [REV 000’s Vercel environment variables](https://vercel.com/jkg320/rev000/settings/environment-variables), add `OPENAI_API_KEY` to **Production** and mark it **Sensitive**. Paste the key directly into the value field.
4. In [Vercel Deployments](https://vercel.com/jkg320/rev000/deployments), redeploy the latest production deployment so it picks up the variable.
5. Open [REV 000](https://rev000.com/) and ask “What is REV 000?” To verify the provider, check the response from `/api/ask-site` in the browser’s Network panel. The response has `"mode": "ai"` when OpenAI answers or `"mode": "guide"` when the site guide answers.

The server uses `gpt-5.4-mini` by default. The optional `OPENAI_MODEL` environment variable can override it. AI requests are limited to 40 per UTC day across the site and 10 per network address. The chat keeps recent messages in memory until the page reloads. The server requests `store: false` on the OpenAI Responses API and uses the existing private Blob store for rate counters.

## Vercel

Import `JKG320/personal` into Vercel with the repository root as the project root. `vercel.json` selects the static production build and `dist/` output. Add `rev000.com` and `www.rev000.com` in the project's Domains settings, then copy the exact DNS records Vercel supplies into Squarespace. Keep existing email records unchanged.

## Editing the reviewed version

The production entry is `site/index.html`. The shared screen and Three.js implementation are in `site/assets/index-DtrH3oks.js` and `site/assets/Gallery-CsqLrdB-.js`. These are the bundled snapshot, not the older prototype's TypeScript sources.

Interaction helpers are readable modules in `site/assets/`: `hero-controls.js` holds design defaults; `home-scroll.js` handles homepage inputs; `project-color-growth.js` handles section scrolling and tint; `headline-scramble.js` handles the localized ASCII effect. Styles are in `site/assets/index-BBJkfuT6.css`.

A small scroll gesture starts 350ms of color growth on the stationary landing and a 500ms hold at full color, followed by an 850ms smooth move to content. Returning to the card takes 650ms without color growth. Article scrolling remains native. Reaching the article's top stops there; a fresh upward gesture returns to the card. Repeated input cannot restart a committed transition. The back-to-card button also works from deeper content, with a 900ms maximum duration. Reduced motion skips the animated travel.

The Three.js render scheduler sleeps when the scene settles or leaves the viewport. Bloom updates use that same scheduler, and article scrolling does not update React scene props. Rendering is capped at the device pixel ratio or 1.75, whichever is lower. Add `?profile` to inspect `canvas.dataset.renderLoop` (`sleeping`, `offscreen`, `animating`, or `settling`).

Run `npm run test:production` for input, momentum, native article scrolling, boundary, reduced-motion, and cleanup regressions; then `npm run build` for bundle checks.

## Earlier prototype

The original React/TypeScript prototype remains under `src/`. It is preserved for reference and is not the production entry point. To work on that earlier version:

```sh
npm ci
npm run dev
npm run build:prototype
npm test
```

Do not replace the production deployment with the older prototype build unless intentionally changing versions.

Project arrows (and left/right keys on the landing) turn the card in place over 900ms, swapping at the edge-on part of the turn. Repeated clicks are ignored during a spin. Reduced motion swaps immediately. A002 is the pink test card. Homepage/archive entries retain their existing behavior. `project-spin.js` holds the shared animation coordinator.
