# Loudycat

Loudycat, an AI speaking tutor. **V1** teaches Spanish to English speakers,
level A1: three units of 4–5 lessons, each unit ending in a spoken
checkpoint. Mobile-first, responsive on desktop, installable as a PWA.

What's real in V1: lessons that teach six phrases purely through practice,
from easy to hard (choose, listen, match, fill the gap, tap
what you hear, write the sentence) with four short spoken turns in between, bring the
missed ones back at the end, then have the learner say the last sentence out
loud; speech recognition with the browser's own recogniser or Gemini, spaced review
(missed phrases come back tomorrow, known ones later), streak and daily goal,
an English → Spanish translator, accounts, one free lesson (the rest needs Premium) and the
install prompt. Screens outside V1 (`/conversation`, `/paywall`, `/report`,
`/welcome`, `/level-test`) are still mock data.

## Run it

```bash
npm install
npm run dev          # http://localhost:3000
```

**Setup** (once):

1. `.env` needs `DATABASE_URL`, `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL`.
2. Create the tables: `npm run db:migrate`.
3. The translator calls Claude: set `ANTHROPIC_API_KEY` in `.env` (or run
   `ant auth login` on your own machine). Without it, everything else works
   and the translator says it isn't set up.
4. Google sign-in (optional): set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`
   in `.env`. Without them, the "Continue with Google" button is hidden.

**Google sign-in:** in Google Cloud Console → APIs & Services → Credentials,
create an *OAuth client ID* of type *Web application*. Add these:

- Authorized JavaScript origins: `http://localhost:3000` and your live site
  (e.g. `https://ai-speaking-tutor-ten.vercel.app`).
- Authorized redirect URIs: `http://localhost:3000/api/auth/callback/google`
  and `https://<your live site>/api/auth/callback/google`.

Put the client ID and secret in `.env`, and in Vercel's environment variables
for the live site (where `BETTER_AUTH_URL` must be the live address). Google
won't redirect to a phone's network address (`192.168.x.x`), so test Google
sign-in on `localhost` or the live site.

**Free learners cost nothing to serve:** they get one lesson, reviews and the phrasebook. Every
paid route goes through `aiGate` (`src/lib/usage.ts`), which refuses anyone
without Premium. To test Premium, give your account Premium in the admin
console. Free learners hear recordings and the browser's voice, and speak only
in Chrome and Edge (not on iPhone or iPad).

**Speech** (for Premium) runs on Gemini and needs `GEMINI_API_KEY` (or `GOOGLE_API_KEY`) and an
internet connection. In Chrome and Edge the browser's own recogniser listens;
elsewhere Gemini writes down what learners say (`/api/transcribe`). Gemini also
speaks lines that have no recording, in the characters' voices (`/api/speak`).
Each is the other's backup for listening, except on iPhones and iPads, where only
Gemini listens. The browser's voice is the backup for speaking. Gemini's
listening and speaking each have a daily allowance per learner, three times the
AI limit, and count towards the daily AI budget. Where nothing can listen, lessons let you skip the speaking
step and checkpoints let you type answers.

**Course recordings** live in `public/audio` and in a Cloudflare R2 bucket. The live site
plays them from the bucket (`rewrites` in `next.config.ts`) and `.vercelignore` keeps
them out of the deployment. After `npm run audio`, run `npm run audio:upload` **before**
deploying, or the new lines play in the browser's voice. It needs the `R2_…` keys in
`.env` and only sends what is missing (`-- --status` counts it).

Other scripts:

```bash
npm run lint         # ESLint
npm run typecheck    # Next route types + tsc
npm run build && npm start   # production build (faster on a phone)
```

**On your phone:** run `npm run dev`, then open the "Network" URL Next prints
(e.g. `http://192.168.1.20:3000`) on a phone on the same Wi-Fi. On Windows,
allow Node through the firewall the first time it asks.

**Links for a theme or language:** add `?theme=dark` or `?lang=vi` (or both)
to any URL, e.g. `/course?theme=dark&lang=pt`. It applies to that
visit only and doesn't change your saved choice.

**Payments (Polar):** Premium is sold through [Polar](https://polar.sh). Until its
four values are set, nobody can buy anything and the plan page says so. To switch it on:

1. Make an organization in [Polar's sandbox](https://sandbox.polar.sh) (test cards only)
   and an access token with the scopes for products, webhooks, checkouts, customer sessions
   and customers. Put it in `.env.local` as `POLAR_ACCESS_TOKEN`.
2. Run `npm run db:migrate`, then `npm run polar:setup -- --url https://your-site.com`.
   It makes the two plans and the webhook in Polar, and prints the other three values.
3. Add all four to Vercel, redeploy, and buy a plan with the card `4242 4242 4242 4242`.
4. For real money, do the same in the real Polar with `POLAR_SERVER=production`. Polar
   reviews the business first.

What a learner pays is decided by Polar: [`src/lib/billing.ts`](src/lib/billing.ts)
copies it into the database whenever Polar's webhook says something changed. Polar retires
an API version after about nine months, so `VERSION` in
[`src/lib/polar.ts`](src/lib/polar.ts) has to move on now and then.

**Is the live site ready?** This tries it like a visitor, then asks the site which settings are
there and whether each key works, and says what to do about the rest:

```bash
npm run launch:check -- https://your-site.com
```

It makes no accounts, sends nothing and costs nothing. The second part needs the same
`CRON_SECRET` in Vercel and in `.env.local`. After changing anything in Vercel, redeploy
before you run it again. A new database needs its tables first: put its address in
`DATABASE_URL` in `.env.local`, run `npm run db:migrate`, then put the old address back.

**Admins:** the console at `/admin` opens for the addresses in `ADMIN_EMAILS`, and those
added in its Settings. The address must also be confirmed, since anyone can sign up with
someone else's. It is when the admin signed up with Google, or reset their password by email.
While the site can't send emails, confirm it by hand. This shows the account first:

```bash
npm run admin:confirm -- someone@example.com          # changes nothing
npm run admin:confirm -- someone@example.com --yes    # once you're sure it's their account
```

**Email (Resend):** learners can reset a forgotten password and change their email once
emails can be sent. Until then, neither is offered. To switch it on:

1. Make an account at [Resend](https://resend.com), add the site's domain there, and add
   the DNS records it shows. It can't send to learners from an address on another domain.
2. Make an API key that may only send. Put it in `RESEND_API_KEY`, and the sender in
   `EMAIL_FROM`, e.g. `Loudycat <hello@your-site.com>`. `BETTER_AUTH_URL` must be the
   site's real address, since the links in the emails open it.
3. Add them to Vercel, redeploy, and try "Forgot your password?" on the sign-in page.

The texts are in [`src/lib/emails.ts`](src/lib/emails.ts). The free plan sends 100 emails a day.

**Search engines and shared links:** [`src/lib/site.ts`](src/lib/site.ts) lists
the pages meant to be found (they go in the sitemap); every other page is an app
screen, kept out of results in `next.config.ts`. A new page must go in one of the
two, or `tests/site.test.ts` fails. The site's address,
`SITE_URL`, is in the same file.

## The app: Loudycat

The app is called **Loudycat**. The design system
started as: Instrument Sans (400 and 500 only), a warm off-white page, one blue
for actions, 1px borders instead of shadows, pill buttons with a glassy top
edge, and a halftone dot texture. Mascots (Maya, Pip, Sunny, Momo) and the icon
tiles are drawn in code as 3D clay objects (`buddy/`, `ui/ClayIcon.tsx`).

The layout of the app screens follows a three-part pattern: a left sidebar, a
centre column (the lesson path), and a right rail with stats and goals. On a
phone the sidebar becomes a header and a bottom tab bar.

The learning flow follows the "Learning Process" spec (lessons, a checkpoint at
the end of each unit, spaced-repetition review). Everything is mock data.

| Screen | URL | What to look at |
| --- | --- | --- |
| Landing | `/` | Hero, feelings check-in, features, plans, FAQ |
| Onboarding | `/onboarding` | Language, goal, level, placement, mic check, daily habit, install |
| Course | `/course` | The lesson path, stats panels, daily goals |
| Lesson | `/lesson` | Warm-up, practise (10–15 exercises that also teach the new phrases, missed ones again at the end), speak, wrap-up |
| Free talk | `/free-talk` | Live AI conversation (Premium), and one free role-play that runs from a checkpoint's script (`src/lib/rehearsal.ts`), so it needs no AI model |
| Checkpoint | `/checkpoint` | Role-play with the waiter, tasks, three outcomes, report |
| Review | `/review` | Daily spaced repetition |
| Progress | `/progress` | Minutes, pronunciation trend, can-do goals, certificate |
| Profile | `/profile` | Stats, can-do goals, what Maya remembers |
| Settings | `/settings` | Account, learning, speaking, theme, language, privacy |
| Earlier screens | `/conversation`, `/report`, `/paywall`, `/welcome`, `/level-test`, `/install`, `/open-in-browser` | The first-pass flow |

In the earlier screens the mic and scoring are simulated. The new screens are English-only for now.

## Where things live

```
src/
  app/
    layout.tsx           fonts, theme/lang pre-hydration script, dev corner
    page.tsx             mock marketing landing page
    (screens)/…          course, lesson, checkpoint, review, progress, profile,
                         settings, onboarding, plus the earlier screens (thin routes)
    gallery/             tokens and components (light + dark), /characters
    manifest.ts          PWA manifest (preview only)
  components/
    buddy/               the clay mascots, speech bubble, scenery
    learn/               the learning screens (course, lesson, checkpoint, …)
    landing/             the landing page
    ui/                  Button, Card, Ring, Icon, language picker, plan card,
                         toast, bottom sheet, score and message states
    layout/              AppNav (header, tab bar), FlowHeader, InlineScript
    home/  conversation/  report/  paywall/  onboarding/   one folder per screen
    dev/DevCorner.tsx    theme + language switcher, link to the index (dev only)
  styles/
    tokens.css           ALL design tokens (light + dark)
    fonts.ts             Instrument Sans
    pwaColors.ts         manifest/theme-color hex values (mirror tokens.css)
  lib/
    mock/                JSON mock data + types; data.ts gives typed access;
                         course.ts holds the Spanish A1 course content
    i18n/                en, pt, es, id, vi dictionaries (no library)
    diff.ts              word diff for "what we heard → a better way"
  hooks/                 useTheme, useLocale, useMockConversation
```

## Design tokens

- **Every** colour, font, type size, spacing step, radius, shadow and motion
  value is a CSS variable in [`src/styles/tokens.css`](src/styles/tokens.css).
  Light values sit on `:root` / `[data-theme="light"]`, dark overrides on
  `[data-theme="dark"]`.
- Tailwind is mapped to those variables in
  [`src/app/globals.css`](src/app/globals.css) with
  `@theme inline reference`. Tailwind's default palette, type scale, radii
  and shadows are **cleared**, so `bg-blue-500` won't compile. Use token
  names: `bg-surface`, `text-ink-muted`, `rounded-lg`, `shadow-md`,
  `text-2xl`, `duration-fast`, `min-h-tap`, `max-w-app`, …
- Spacing uses Tailwind's normal numbers on a 4px grid (`p-4` = 16px), driven
  by `--space-unit`.
- To add a token: add it to `tokens.css` (light **and** dark if it's a
  colour), map it in the `@theme` block in `globals.css`, and show it in the
  gallery.
- The theme lives in `data-theme` on `<html>` and the language in `lang`, both
  saved to localStorage. An inline script applies them before first paint (no
  flash). Because overrides are attribute-scoped, any element can force a theme
  for its subtree, which is how the gallery shows light and dark side by side.
- The only colour values outside `tokens.css` are in `src/styles/pwaColors.ts`,
  because the manifest can't read CSS variables. Keep them in sync.

## Adding a component

1. Pick the folder: `ui/` (generic primitive), `buddy/` (characters and
   their scenery) or the screen's own folder (`home/`, `conversation/`, …).
2. One component per file, PascalCase name (`MicButton.tsx`). Expose states
   and variants as props (`state="listening"`, `variant="secondary"`).
3. Style only with token-backed Tailwind classes or `var(--token)`. No raw hex,
   px font sizes or ad-hoc shadows.
4. Design the desktop layout first, then the phone/PWA layout, in one
   responsive component (no phone-sized mockups inside desktop pages).
5. Accessibility: tap targets ≥ 44px (`min-h-tap`), visible labels or
   `aria-label`, captions/transcripts for any audio, and no essential
   motion (durations collapse under `prefers-reduced-motion`).
6. Put user-facing text in the dictionaries: add the key to `src/lib/i18n/en.ts`
   first, and TypeScript will flag the other four locales until you add it there too.
   Keep wording device-neutral ("Start speaking", not "Tap to speak").
7. Add it to `/gallery` with **every** state, so it shows in light and dark.

## Dev corner

The settings tab on the right edge (lower right on desktop) switches **theme**
(light/dark) and **language** (en/pt/es/id/vi), so you can test long
translated strings. Set `NEXT_PUBLIC_DEV_CORNER=off` to hide it. Next's own
"N" dev badge is turned off (`devIndicators: false`) because it covered the mic
dock on phones. Build and runtime errors still show.

## PWA (preview only)

`src/app/manifest.ts` sets `display: "standalone"` so we can preview installed
mode. There's no service worker, offline mode or push. Browsers only offer
"Install" over HTTPS or on `localhost`, so test installs on a desktop with
`localhost`, or on a phone through an HTTPS preview URL.

## Notes

- Next.js 16 (App Router, Turbopack, `cacheComponents` on by default). APIs
  differ from older versions. See `AGENTS.md` and the bundled docs in
  `node_modules/next/dist/docs/`.
- Tailwind CSS 4 (CSS-first config, no `tailwind.config.js`). `src/app/globals.css`
  is the *source* file (it starts with `@import "tailwindcss"`); never overwrite it
  with compiled output.
