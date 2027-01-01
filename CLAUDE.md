# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

`kingbot` — a Discord bot that runs as a Cloudflare Worker. It is an _interaction webhook_, not a gateway bot: Discord POSTs slash-command interactions to the Worker's public URL and the Worker replies synchronously in the HTTP response. There is no persistent connection. The main state is a D1 database (binding `DB`) holding `/charge` counts and the `/sens` hero roster and sensitivity values (which `/setsens` edits) — see _D1_ below. `/aura` also reads one KV namespace (see _Rigged aura_); every other command is a pure function of its interaction payload.

`AGENTS.md` holds the Cloudflare-specific guidance (docs links, error codes, product references). Read it before any Workers/KV/R2/D1/Durable Objects/Queues work rather than relying on recalled API knowledge.

## Commands

| Command                              | Purpose                                                                                       |
| ------------------------------------ | --------------------------------------------------------------------------------------------- |
| `npm run dev`                        | Local dev server (`wrangler dev`) on http://localhost:8787                                    |
| `npm run register:dev:guild`         | PUT the command definitions to the **dev** app's test guild (reads `.dev.vars`)               |
| `npm run register:dev:clear-guild`   | PUT `[]` to the dev app's test guild, removing its commands (reads `.dev.vars`; prompts)      |
| `npm run register:prod:guild`        | PUT the command definitions to the **prod** app's test guild (via `bws run`)                  |
| `npm run register:prod:global`       | PUT the definitions globally for the prod app, minus `developerOnly` ones (via `bws run`)     |
| `npm run register:prod:clear-guild`  | PUT `[]` to the prod app's test guild (via `bws run`; prompts to confirm)                     |
| `npm run register:prod:clear-global` | PUT `[]` globally for the prod app, removing every global command (via `bws run`; prompts)    |
| `npm run db:migrate:local`           | `wrangler d1 migrations apply DB --local` — apply pending migrations to the `wrangler dev` DB |
| `npm run db:migrate:remote`          | `wrangler d1 migrations apply DB --remote` — apply pending migrations to production D1        |
| `npm run deploy`                     | Deploy to Cloudflare                                                                          |
| `npm run cf-typegen`                 | Regenerate `worker-configuration.d.ts` from `wrangler.jsonc` **and `.dev.vars`**              |

There is deliberately no `register:dev:global` — the dev app is only ever registered to its test guild.

`package.json` declares `"engines": { "node": ">=20.6" }` — the floor for Node's `--env-file`, which every `register:*` script relies on via `tsx`.

Typecheck: `npm run typecheck` (`tsc --noEmit`, covers `src/` _and_ `scripts/`). It currently passes.
Bundle without deploying: `npx wrangler deploy --dry-run --outdir .wrangler/dryrun` (use a _relative_ outdir — an absolute Windows path gets joined onto the project root and fails).

There is **no test suite** — no `npm test`, nothing under `test/`. `npm run typecheck` and `npm run format:check` are the whole verification story; run both after changing `src/` or `scripts/`.

## Architecture

**The request pipeline lives in a package.** [`@noctis-sys/discord-bot-core`](https://github.com/Noctis-Sys/discord-bot-core) holds everything that is not specific to kingbot: `createBot` (routing, signature check, dispatch), the generic `Command<E>` type, `errorReply`, the option helpers, `isAllowed`, and `runRegister` (from the separate `/register` entry point, which is Node code and must never be imported from `src/`). It is installed from GitHub by tag (`github:Noctis-Sys/discord-bot-core#v0.1.0` in `package.json`) and ships TypeScript source. To change that behavior, change it in the core repo, tag a release there, and reinstall with the new tag; never edit `node_modules`. `discord-interactions` comes in through the core, while `discord-api-types` is a peer dependency: kingbot and the core must share one copy.

**One handler, one dispatch table.** `src/index.ts` only calls `createBot<Env>({ commands, routes })`; the pipeline below is the core's `createBot`. First, a `GET` whose path is in the `routes` record (`src/routes.ts`) is served _before_ signature verification: `/health` returns `"OK"`, and `/legal/terms-of-service` / `/legal/privacy-policy` proxy to the Pages site (see _Legal pages_). Every other request — including a `GET` to any other path; there is no liveness string any more — must carry a valid Ed25519 signature, checked with `verifyKey` against `env.DISCORD_PUBLIC_KEY` (401 on a missing or bad signature). Then: `InteractionType.Ping` gets a Pong; `ApplicationCommand` is looked up in `commandMap`, which `createBot` builds once from the `commands` array (an unknown name returns an ephemeral `"Unknown command"` reply); `ApplicationCommandAutocomplete` is routed to that command's `autocomplete`, and returns an empty `choices` list when the command is unknown, has no `autocomplete`, or the `autocomplete` throws; `MessageComponent` and `ModalSubmit` are routed to `componentHandler` / `modalHandler` (see _Component and modal routing_); anything else falls through to a 400. The raw body must be read as text _before_ parsing — `verifyKey` signs the exact bytes, so never `request.json()` first.

**`src/commands/index.ts` is the single registration point.** The `commands` array there (currently `[ping, duel, aura, sens, charge, setsens, chargeLeaderboard]`) feeds two consumers: `createBot` (which keys its `commandMap` on `definition.name` for runtime dispatch) and `scripts/register.ts` (the definitions PUT to Discord). Adding a command means creating the module and appending it to that array — nothing else discovers commands.

**The `Command` type (`src/commands/types.ts`)** is the core's `Command<E>` bound to kingbot's `Env`; command modules import it from `./types`, not from the core, or `env` loses its bindings. It pairs a `definition` (`RESTPostAPIApplicationCommandsJSONBody`, what Discord registers) with a `handler` returning a `Promise<APIInteractionResponse>`, plus three optional handlers: `autocomplete(interaction, env, ctx)` taking an `APIApplicationCommandAutocompleteInteraction` and returning a `Promise<APIApplicationCommandAutocompleteResponse>` (`sens` and `setsens` have one; the option itself must also set `autocomplete: true` in the `definition`), and `componentHandler` / `modalHandler` for button clicks and modal submits (only `setsens` has them). Handlers are called with `(interaction, env, ctx)` — `aura`, `charge`, `chargeleaderboard`, `sens` and `setsens` use `env` (`aura` for `env.RIGGED_AURA`, the rest for `env.DB`, and `setsens` also for the `isAllowed` IDs); nothing uses `ctx` yet, but it is the seam for `waitUntil`. Handlers receive the broad `APIApplicationCommandInteraction`; existing commands narrow it with a local `const i = interaction as APIChatInputApplicationCommandInteraction` before touching `i.data.options`. An optional `developerOnly: true` (currently on `ping`) holds the command back from global registration; it is a _registration-time_ filter only — `commandMap` still dispatches it wherever it is already registered.

**Doc comments are full JSDoc.** Every summary block is multi-line and tagged: `@export` on exports, `@param {T} name` and `@returns {T}` on functions, `@type {T}` on values, `@interface` + `@property {T} name` (optional as `[name]`) on interfaces, `@typedef` / `@callback` on type aliases. Use `@export`, not `@exports`. Follow this on anything new or edited.

**Interaction payload idioms.** The invoker is `interaction.member?.user ?? interaction.user` — `member` in a guild, `user` in DMs, so both must be checked. Option values for user options are _IDs_; the user object comes from `i.data.resolved.users[option.value]`. Options are found by matching both `name` and `type` — `aura`/`duel` inline a type predicate for their `User` option, while `sens` goes through `getStringOption` (from the core) for its `String` one. In `autocomplete`, the typed-so-far text comes from `getAutocompleteOption`. Every message that mentions a user sets `allowed_mentions: { parse: [], users: [] }` so the bot renders `<@id>` without pinging.

**Failure replies go through `errorReply`** (from the core), which produces an ephemeral message. Handlers return these instead of throwing — a thrown error would surface to the user as "The application did not respond". `createBot` does wrap the dispatch in a `try`/`catch` that logs `[createBot:command:<name>] Error handling command:` and returns a generic `errorReply`, but that is a backstop, not the intended path.

**Rigged aura.** `/aura` looks up the target's user ID in the `RIGGED_AURA` KV namespace; the exact value `TRUE` makes the roll 800–1000 instead of 1–1000, and a failed lookup is logged and falls back to the normal roll. It is a joke, and the maintainer manages the entries by hand in the Cloudflare dashboard. It is deliberately left out of the README, so don't document it there. Each entry is a stored Discord user ID, so a data deletion request must check this namespace as well as D1.

**`sens` is D1-driven.** All data lives in three tables (migrations `0002`/`0003`, queried from `src/db/query.ts`):

- `hero_roster(slug PK, name UNIQUE)` — the heroes; `sens_data.slug` references it.
- `sens_data(slug, type, x_axis, y_axis, updated_at, dpi)` — PK `(slug, type)`, `type` CHECK-constrained to `'Controller'` | `'Mouse & Keyboard'`, axes stored as `TEXT`, `updated_at` Unix seconds or `NULL` when unknown. `dpi` (added by `0005`, tightened by `0008`) is an `INTEGER` CHECK-constrained to be a positive value on Mouse & Keyboard rows and `NULL` on Controller rows; the handler appends ` @ <dpi> DPI` to a row's line when it is set.
- `global_sens_data(type PK, x_axis, y_axis, updated_at, dpi)` — the "All Characters" row set, same `dpi` rule.

A bare `/sens` — or `All Characters`, since that is not a `hero_roster` row — calls `getGlobalSensProfile` (rows labelled `ALL_CHARACTERS.name`). `src/util/allCharacters.ts` owns that pseudo-entry: `ALL_CHARACTERS` is `{ name: 'All Characters', value: 'all_characters' }` (snake_case, like the roster slugs), `isAllCharacters` accepts the value _or_ the name in any case (a picked suggestion submits the value, a free-typed entry arrives as the name), and `suggestsAllCharacters` decides whether autocomplete offers it. Otherwise the handler lowercases the argument and calls `getSensProfile`, which matches `r.slug = ?1` (a picked suggestion submits the slug) **or** `r.name = ?1 COLLATE NOCASE` (free-typed name). That query `LEFT JOIN`s `sens_data`, so a character with no sens rows still returns one row with `type` `NULL`, rendered with a "No profile available." line per input type plus a small footer hint to try `/sens` or `/sens All Characters` (the `emptyFooter` argument of `buildSensContainer`; `/setsens` omits it, since its Set buttons already say what to do); zero rows (no such character) goes to `errorReply`. **No fallback, by decision:** migration `0003`'s comment (and `0004`'s) describes `global_sens_data` as the default for heroes with a missing profile, but the maintainer chose _not_ to fall back — a hero without rows gets the message and hint, never the global values. Don't add a fallback. (The migration comments stay as they are — applied migrations are immutable.)

**Component and modal routing.** A button click or modal submit carries only the `custom_id` its component was given, not the command name, so `createBot` routes on the `custom_id` text before the first `:` and looks that up in `commandMap`. Every component or modal a command creates must therefore use a `custom_id` of the form `<definition.name>:…`; the rest is the command's own payload. An unknown prefix, or a command with no matching handler, gets an ephemeral reply; a thrown error is logged as `[createBot:component:<name>]` / `[createBot:modal:<name>]` and returns an ephemeral generic message. Inside a modal, the text inputs' own `custom_id`s (`x_axis`, `y_axis`, `dpi`) are read with `getStringById` and are never routed.

**`/setsens` flow.** The handler replies with an ephemeral Components V2 message: `buildSensContainer` with a Set button per sens type, each with `custom_id` `setsens:<slug>:<code>` — `<slug>` is the hero's slug or `ALL_CHARACTERS.value`, `<code>` is the `SensType` code (`mkb` or `controller`, `sensTypeFromCode` maps it back). A click hits `componentHandler`, which opens a modal with the same `custom_id`, prefilled from the current row. Submitting it hits `modalHandler`, which validates (X and Y required; on Mouse & Keyboard, DPI must be a positive integer, which the schema's CHECK also enforces since `0008`), upserts with `setSensProfile` or `setGlobalSensProfile`, and answers with `UpdateMessage` to redraw the original message. The core's `isAllowed`, called with `staffRule(env)` (`src/util/verification.ts`), gates the handler, `componentHandler` and `modalHandler` — that rule passes `OWNER_ID` anywhere, or a member holding the `KINGSMAN265_HQ_STAFF` role inside the `KINGSMAN265_HQ` guild. `autocomplete` is **not** gated (the roster is public). `setsens` is `developerOnly: false`, so a global registration exposes it everywhere, while `isAllowed` keeps it staff-only. Known quirk, left as is by decision: Discord restores an unsubmitted modal draft when the same modal (same `custom_id`) reopens, so a cancelled edit can reappear prefilled; the fix would be a per-open nonce in the modal's `custom_id`.

Autocomplete (`getRosterData`) runs `LIKE '%…%'` on `name` and `slug`, ranks exact > prefix > word-start (after a space or hyphen) > substring, then by name, `LIMIT 25` — Discord's cap on autocomplete choices. It is a full scan of the ~54-row `hero_roster` on **every keystroke**, which counts against the D1 rows-read quota. Changing heroes or sens values is a DB write (a new migration, or `wrangler d1 execute`), not a re-register — the definition carries no choice list.

**Shared helpers come from the core or `src/util/`.** In `src/util/`, `math.ts` exports `randInt(min, max)` (inclusive on both ends), used by `aura` and `duel` for their rolls; `formatting.ts` holds `SENS_TYPES` / `SensType`, `sensTypeFromCode`, `DEFAULT_DPI` (the modal's DPI placeholder) and `buildSensContainer`, shared by `/sens` and `/setsens`; `verification.ts` holds `staffRule(env)`, the `AccessRule` naming who counts as staff. The core exports `errorReply`, `isAllowed(interaction, rule)` (fails closed: an unset ID never matches), `getStringOption(options, name)`, returning a `String` option's value **trimmed**, or `undefined`, `getAutocompleteOption(options)`, returning the focused `String` option's trimmed value, or `''`, and `getStringById(components, id)`, returning a modal text input's value by its `custom_id`. There is no user-option equivalent — `aura` and `duel` each still hand-roll that lookup.

## Shipping a command (two independent steps)

Deploying the Worker does **not** tell Discord the command exists. After changing any `definition`:

1. `npm run deploy` — ships the handler.
2. One of the `npm run register:*` scripts below — PUTs all definitions. The PUT is a full replace, so a command dropped from the `commands` array disappears from Discord.

`scripts/register.ts` only passes `commands` to the core's `runRegister`, which reads the command line and the environment. It **requires** the target scope as its one positional argument — there is no default. Which Discord app it targets is decided by where the variables come from: `register:dev:*` run `tsx --env-file=.dev.vars` (dev app), `register:prod:*` run `tsx --env-file=.env` with the prod values injected by `bws run` (see _Secrets_). Scopes:

- `guild` (`register:dev:guild`, `register:prod:guild`): PUTs to `DISCORD_TEST_GUILD_ID`. Instant — use this while developing.
- `global` (`register:prod:global` only): PUTs to every guild, **excluding** `developerOnly` commands; propagation can take up to an hour.
- `clear-guild` (`register:dev:clear-guild`, `register:prod:clear-guild`): PUTs `[]` to the test guild, removing its commands. Prompts to confirm, same as `clear-global` below.
- `clear-global` (`register:prod:clear-global` only): PUTs `[]` to the global scope, removing every global command. Prompts for confirmation on stdin; pass `-- --yes` (or `-- -y`) to skip the prompt, which is **required** without a TTY — it refuses to run rather than proceeding unconfirmed. Guild-scoped registrations are untouched.

`guild` and `clear-guild` **throw** when `DISCORD_TEST_GUILD_ID` is unset — there is no fallback to global. A missing or unrecognized scope throws listing the valid ones rather than picking a target — so a bare `npx tsx --env-file=.env scripts/register.ts` is safe and self-documenting.

Scopes are defined in the core (`src/register.ts` there), so adding one is a core release. Each scope is one entry in the `scopeHandlers` record, returning the `{ url, payload, summary }` for that scope — plus an optional `confirm` prompt, which is what marks a scope destructive enough to ask first. Adding a scope means adding it to `SCOPES` _and_ to that record — the `Record<Scope, …>` type makes a missing handler a compile error.

`scripts/register.ts` runs in **Node**, not workerd (`tsx --env-file=…`), which is why it reads `process.env` and why `scripts/` is in the root tsconfig's `include`. It imports `src/commands/index` for real, so every command module is evaluated under Node at registration time: keep module scope free of workerd-only globals, or `register:*` breaks even though the Worker deploys fine. (The `discord-api-types` runtime enums do resolve correctly under `tsx` — verified.)

## D1

`kingbot-db` is bound as `env.DB` (`wrangler.jsonc`). Schema lives in `migrations/` as numbered `.sql` files: `0001` charge counts, `0002` `hero_roster`, `0003` `sens_data` + `global_sens_data`, `0004` seeds the roster and the known sens values, `0005` adds `dpi` to both sens tables, `0006` seeds DPI and the All Characters Mouse & Keyboard row, `0007` adds Nightcrawler and Dracula and the Season 11.5 sens values, `0008` rebuilds both sens tables so the DB requires a DPI on Mouse & Keyboard rows. Queries live in `src/db/`:

- `charges.ts` — `recordCharge` upserts `user_charges` and bumps the `'charge'` row in `counters` in one `batch`, which D1 runs as a transaction; `getChargeLeaderboard` reads the top N plus the total. `/chargeleaderboard` (`chargeLeaderboard.ts`) shows it and only reads, so viewing it never counts as a charge. Counts are per user across every server, so the leaderboard can list users from other servers, who render as unknown `<@id>` mentions.
- `query.ts` — the `/sens` reads (`getRosterData`, `getSensProfile`, `getGlobalSensProfile`, see _`sens` is D1-driven_) and the `/setsens` writes (`setSensProfile`, `setGlobalSensProfile`): upserts on the table's primary key that set `updated_at` to now and throw on failure, which `modalHandler` catches. Each edit costs 1 row write.

**Migrations are not applied by the push-to-deploy build.** Apply them yourself — `npm run db:migrate:remote` — _before_ pushing code that depends on them, and `npm run db:migrate:local` for `wrangler dev`. **Never edit an applied migration** — not even its formatting; D1 tracks applied files by name and won't re-run them, so an edit just makes the file lie about the schema. Fix forward with a new numbered file. (`migrations/` is in `.prettierignore` for exactly this reason — Prettier used to rewrite applied migrations and mangle their comments.)

The account is on the Workers Free plan: 100,000 D1 row writes/day, and since 2026-09-01 queries **fail** once a daily limit is hit (until midnight UTC). A charge costs 2 row writes, and every index on a written column adds one more — which is why `user_charges.count` is unindexed. `charge` catches a failed `recordCharge` and still replies, just without the footer count; `sens` catches a failed read and returns an `errorReply` (and its autocomplete returns empty choices). Keep new D1 calls on a degrade-don't-throw path.

## Secrets

Two Discord apps (dev and prod) share the same four keys — `DISCORD_PUBLIC_KEY`, `DISCORD_APPLICATION_ID`, `DISCORD_TOKEN`, `DISCORD_TEST_GUILD_ID` — and they are stored differently. The Worker also reads three IDs for `staffRule`, the rule `/setsens` passes to `isAllowed`: `OWNER_ID`, `KINGSMAN265_HQ` (guild) and `KINGSMAN265_HQ_STAFF` (role). They live in `.dev.vars` for dev and are set with `wrangler secret put` for prod; Bitwarden holds a backup copy under the same unprefixed names (one set, shared by both apps). Without them nobody passes `isAllowed`, so `/setsens` is locked for everyone.

- **Prod — Bitwarden Secrets Manager.** The `kingbot` project (id `032fda11-d238-4a6b-bd78-b4f60151e58c`) holds the prod app's `DISCORD_PUBLIC_KEY`, `DISCORD_APPLICATION_ID`, `DISCORD_TOKEN` and `DISCORD_TEST_GUILD_ID` under those exact names, plus the dev app's `DEV_DISCORD_PUBLIC_KEY`, `DEV_DISCORD_APPLICATION_ID` and `DEV_DISCORD_TOKEN`, and the `isAllowed` IDs `OWNER_ID`, `KINGSMAN265_HQ` and `KINGSMAN265_HQ_STAFF`. The test guild ID and the `isAllowed` IDs are shared by both apps, so they have no `DEV_` copy. Run the `register:prod:*` scripts through `bws run`, which injects the secrets as environment variables:

  ```
  bws run --project-id 032fda11-d238-4a6b-bd78-b4f60151e58c -- npm run register:prod:guild
  ```

  This needs the `bws` CLI on `PATH` and `BWS_ACCESS_TOKEN` set (a machine-account token, not tied to one device — keep it in the regular Bitwarden vault). The key names must match what `runRegister` reads from `process.env`, so don't rename the unprefixed ones.

  The npm scripts still pass `--env-file=.env`, and Node's `--env-file` never overrides variables already in the environment, so the injected values win. `.env` is kept as an **empty** gitignored file only because `--env-file` errors when the file is missing. Only `DISCORD_APPLICATION_ID`, `DISCORD_TOKEN` and `DISCORD_TEST_GUILD_ID` are consumed by registration; `DISCORD_PUBLIC_KEY` in Bitwarden is a backup, since the deployed Worker gets its copy from `wrangler secret put` and never reads `.env`. Running a `register:prod:*` script _without_ `bws run` fails on the missing variables.

- **Dev — `.dev.vars`** (gitignored). The dev app's four keys, plus the three `isAllowed` IDs. Injected into workerd by `wrangler dev` (where `DISCORD_PUBLIC_KEY` is the one the Worker uses) and loaded by `register:dev:*`. Dev is not injected via `bws`; the `DEV_` secrets in Bitwarden are a backup for restoring this file on a new device (`bws secret list <project-id>`).

Templates are committed (`.env.example`, `.dev.vars.example`, whitelisted in `.gitignore`); `.dev.vars.example` is copied and filled in with the dev app's values.

`wrangler types` derives the `Env` members from `.dev.vars` (they land in `__BaseEnv_Env`), so a var added there stays untyped until `npm run cf-typegen` is re-run. `wrangler.jsonc` declares no `vars`, so production values must be set with `wrangler secret put`.

## Legal pages

The Terms of Service and Privacy Policy are static HTML in `docs/` (`terms-of-service.html`, `privacy-policy.html`), hosted on Cloudflare Pages at https://kingbot-c36.pages.dev. The Worker proxies `GET /legal/terms-of-service` and `GET /legal/privacy-policy` to it (the `routes` record in `src/routes.ts`), so the bot's own domain can serve them unsigned.

The `kingbot` Pages project is Git-connected to this repo, so pushing to `main` redeploys the legal pages alongside the Worker — editing `docs/` and pushing is enough.

## The tsconfig

`tsconfig.json` includes `src/**/*.ts` + `scripts/**/*.ts` + `worker-configuration.d.ts` with `types: ["./worker-configuration.d.ts", "node"]`. `Env` is ambient from `worker-configuration.d.ts`; it is never imported.

`noUnusedLocals` is on, so an unused import is a typecheck failure, and `strict` is on.

## Configuration notes

- `compatibility_flags: ["nodejs_compat"]` is on, so `node:*` imports are available.
- `observability` and `upload_source_maps` are enabled — logs and stack traces are usable in the Cloudflare dashboard.
- `wrangler.jsonc` ships with commented-out blocks for smart placement, vars, static assets, and service bindings; uncomment in place rather than re-deriving the syntax.
- Formatting is Prettier-owned across the whole tree: tabs / LF / single quotes / 140 columns (`.prettierrc`, mirrored in `.editorconfig`). Run `npm run format` to write and `npm run format:check` to verify; the version is pinned exactly so output is identical everywhere. `prettier-plugin-sql` (also pinned) formats `*.sql` as SQLite with uppercase keywords. `.prettierignore` excludes the generated `worker-configuration.d.ts`, `package-lock.json`, build dirs, and `migrations/` (see _D1_ — applied migrations are immutable). Don't hand-format or match a file's local style — just run the formatter.
