# kingbot

A Discord bot that runs as a Cloudflare Worker.

It is an **interaction webhook**, not a Gateway bot. Discord POSTs each slash-command interaction to the Worker's public URL, and the Worker answers in the HTTP response. There is no persistent connection. The one piece of state is a D1 database (binding `DB`): `/charge` and `/setsens` write to it, and `/chargeleaderboard` and `/sens` read from it. Every other command is a pure function of its interaction payload.

The request pipeline, signature check and command registration come from [`@noctis-sys/discord-bot-core`](https://github.com/Noctis-Sys/discord-bot-core), installed from GitHub by tag. This repo holds kingbot's own commands, data and routes.

## Commands

| Command              | Options                                      | What it does                                                                                                                                         |
| -------------------- | -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/ping`              | —                                            | Replies `Pong`. Developer-only, so it is never registered globally.                                                                                  |
| `/aura`              | `target` (user, optional)                    | Rolls an "aura" number from 1–1000 for you or someone else.                                                                                          |
| `/duel`              | `target` (user, required)                    | Simulates a shootout between you and the target; the winner is a coin flip.                                                                          |
| `/sens`              | `character` (string, autocomplete, optional) | Prints a Marvel Rivals sensitivity profile, read from D1. With no argument, returns the `All Characters` profile.                                    |
| `/setsens`           | `character` (string, autocomplete, optional) | Edits a sensitivity profile through buttons and a modal. Staff only: everyone else is refused. With no argument, edits the `All Characters` profile. |
| `/charge`            | —                                            | Posts an embed of you charging into battle, with the global charge number in the footer. Each charge is counted per user in D1.                      |
| `/chargeleaderboard` | —                                            | Shows the top 10 chargers and the global charge total. Read-only — viewing it does not count as a charge.                                            |

## Getting started

### Prerequisites

- Node.js 20.6+ and npm (the `register:*` scripts use Node's `--env-file` flag, added in 20.6)
- A Cloudflare account (`wrangler` prompts you to log in on first deploy)
- Two Discord applications — a **dev** app for local work and a **prod** app for the deployed bot — https://discord.com/developers/applications

### Install

```sh
npm install
```

### Secrets

The dev and prod Discord applications use the same four keys, stored in different places:

```
DISCORD_PUBLIC_KEY="discord_public_key_here"
DISCORD_APPLICATION_ID="discord_application_id_here"
DISCORD_TOKEN="discord_token_here"
DISCORD_TEST_GUILD_ID="discord_test_guild_id_here"
```

- **Dev: `.dev.vars`** (gitignored). Copy the template with `cp .dev.vars.example .dev.vars` and fill in the **dev** app's values. It is read twice: `wrangler dev` injects it into the local Worker, which uses `DISCORD_PUBLIC_KEY` for signature verification, and Node reads it for the `register:dev:*` scripts, which use `DISCORD_APPLICATION_ID`, `DISCORD_TOKEN`, and `DISCORD_TEST_GUILD_ID`.
- **Prod: Bitwarden Secrets Manager.** Run the `register:prod:*` scripts through `bws run`, which injects the **prod** app's values as environment variables. This needs the `bws` CLI on `PATH` and `BWS_ACCESS_TOKEN` set:

  ```sh
  bws run --project-id 032fda11-d238-4a6b-bd78-b4f60151e58c -- npm run register:prod:guild
  ```

  The scripts still pass `--env-file=.env`, so an **empty** `.env` file must exist. Don't put secrets in it.

The Worker also reads three IDs that decide who may use `/setsens`: `OWNER_ID` (a user, allowed anywhere), and `KINGSMAN265_HQ` (a server) with `KINGSMAN265_HQ_STAFF` (a role, allowed inside that server). Without them, `/setsens` refuses everyone. Set them in `.dev.vars` for dev and with `wrangler secret put` for prod.

Find the four app keys in Discord: the public key and application ID under **General Information**, and the token under **Bot** in the [Developer Portal](https://discord.com/developers/applications), and the test guild ID by right-clicking your server with Developer Mode on.

`wrangler types` derives the `Env` type from `.dev.vars`, so after adding a var there run `npm run cf-typegen` to make it visible to TypeScript. For production, set values with `wrangler secret put <NAME>` — `wrangler.jsonc` declares no `vars`. The deployed Worker's `DISCORD_PUBLIC_KEY` must be the prod app's.

### Run it

```sh
npm run db:migrate:local   # first run, and after pulling new migrations — see Database
npm run dev                # wrangler dev on http://localhost:8787
```

`GET /health` returns `OK`, and `GET /legal/*` serves the legal pages (see [Legal](#legal)). Any other request without a valid Discord signature gets a `401`.

Discord has to be able to reach the endpoint, so point a public tunnel at it (e.g. `cloudflared tunnel --url http://localhost:8787`) and paste that URL into the dev app's **Interactions Endpoint URL** in the Discord Developer Portal. Discord probes the endpoint when you save it, including with a deliberately bad signature, and rejects it unless the Worker fails that request correctly.

Then register the commands to your test guild so they show up:

```sh
npm run register:dev:guild
```

If the commands are not immediately present, reload Discord (`ctrl+r` in both the desktop app and the web client) to surface them.

## Database

The D1 database `kingbot-db` is bound as `env.DB` (`wrangler.jsonc`). Its schema and seed data live in `migrations/` as numbered `.sql` files:

| Migration                  | Contents                                                            |
| -------------------------- | ------------------------------------------------------------------- |
| `0001_charge_counts.sql`   | `counters` and `user_charges` — the `/charge` counts                |
| `0002_hero_roster.sql`     | `hero_roster` — hero slugs and display names                        |
| `0003_sens_table.sql`      | `sens_data` (per hero) and `global_sens_data` (All Characters)      |
| `0004_seed_data.sql`       | Seed rows for the roster and sens tables                            |
| `0005_add_dpi.sql`         | Nullable `dpi` column on both sens tables (M&K rows only)           |
| `0006_seed_dpi.sql`        | DPI values and the All Characters Mouse & Keyboard row              |
| `0007_season_11_5.sql`     | Nightcrawler and Dracula, plus the Season 11.5 sens values          |
| `0008_require_mkb_dpi.sql` | Rebuilds both sens tables to require a DPI on Mouse & Keyboard rows |

Apply migrations yourself — the push-to-deploy build does **not** run them:

```sh
npm run db:migrate:local    # the local database used by `npm run dev`
npm run db:migrate:remote   # production — run BEFORE deploying code that depends on a new migration
```

To change sens values, use `/setsens`. To change the roster, or sens values in bulk, add a **new** migration (never edit one that has already been applied) or write directly with `npx wrangler d1 execute`. The data is read at request time, so no re-registering or redeploy is needed.

## Deploying and registering are independent steps

Shipping the Worker updates the _handler_. It does not tell Discord the command _exists_. After changing any `definition` you need both:

```sh
# ships the handler
npm run deploy

# PUTs the definitions to Discord
bws run --project-id 032fda11-d238-4a6b-bd78-b4f60151e58c -- npm run register:prod:global
```

The registration PUT is a **full replace**: a command dropped from the `commands` array disappears from Discord on the next run.

Each script picks its Discord app by where its variables come from: `register:dev:*` read `.dev.vars` (the dev app), and `register:prod:*` get theirs from `bws run` (the prod app, see [Secrets](#secrets)). The script prints the target application ID before doing anything. There is deliberately no `register:dev:global` — the dev app only ever registers to the test guild.

`scripts/register.ts` passes the commands to the core's `runRegister`. It requires the scope as its one positional argument — there is no default, and an unrecognized scope throws listing the valid ones rather than guessing a target, since a wrong guess here is destructive.

| Script                               | Variables   | Scope          | Effect                                                                                                    |
| ------------------------------------ | ----------- | -------------- | --------------------------------------------------------------------------------------------------------- |
| `npm run register:dev:guild`         | `.dev.vars` | `guild`        | PUTs every command to the dev app's `DISCORD_TEST_GUILD_ID`. Instant — use this while developing.         |
| `npm run register:dev:clear-guild`   | `.dev.vars` | `clear-guild`  | PUTs `[]` to the dev app's test guild, removing its commands. Prompts to confirm.                         |
| `npm run register:prod:guild`        | `bws run`   | `guild`        | PUTs every command to the prod app's `DISCORD_TEST_GUILD_ID`. Instant.                                    |
| `npm run register:prod:global`       | `bws run`   | `global`       | PUTs to every guild, **excluding** `developerOnly` commands. Propagation can take up to an hour.          |
| `npm run register:prod:clear-guild`  | `bws run`   | `clear-guild`  | PUTs `[]` to the prod app's test guild, removing its commands. Prompts to confirm.                        |
| `npm run register:prod:clear-global` | `bws run`   | `clear-global` | PUTs `[]` globally, removing every global command. Prompts to confirm; guild registrations are untouched. |

`guild` and `clear-guild` throw when `DISCORD_TEST_GUILD_ID` is unset — there is no fallback to global. The clearing scopes prompt on stdin; pass `-- --yes` (or `-- -y`) to skip the prompt, which is **required** without a TTY — the script refuses to run unconfirmed rather than proceeding.

Other scripts:

| Script                      | Effect                                                                       |
| --------------------------- | ---------------------------------------------------------------------------- |
| `npm run dev`               | `wrangler dev` on http://localhost:8787                                      |
| `npm run deploy`            | Deploy the Worker to Cloudflare                                              |
| `npm run db:migrate:local`  | `wrangler d1 migrations apply DB --local`                                    |
| `npm run db:migrate:remote` | `wrangler d1 migrations apply DB --remote`                                   |
| `npm run cf-typegen`        | Regenerate `worker-configuration.d.ts` from `wrangler.jsonc` and `.dev.vars` |
| `npm run typecheck`         | `tsc --noEmit` over `src/` and `scripts/`                                    |
| `npm run format`            | Prettier, write (`format:check` to verify)                                   |

## Legal

The Worker serves the bot's legal pages, for the **Terms of Service URL** and **Privacy Policy URL** fields in the Discord Developer Portal:

- `GET /legal/terms-of-service`
- `GET /legal/privacy-policy`

Both proxy the pages hosted on the Cloudflare Pages site `https://kingbot-c36.pages.dev` (`/terms-of-service` and `/privacy-policy`). Their sources are `docs/terms-of-service.html` and `docs/privacy-policy.html`.

## Project layout

```
src/
  index.ts                calls createBot with the commands and routes
  routes.ts               unsigned GET routes: /health and the legal pages
  commands/
    index.ts              the commands array — the single registration point
    types.ts              the core's Command type, bound to this bot's Env
    ping.ts aura.ts duel.ts sens.ts setsens.ts
    charge.ts             /charge — embed + recordCharge
    chargeLeaderboard.ts  /chargeleaderboard — read-only top 10
  db/
    charges.ts            recordCharge, getChargeLeaderboard
    query.ts              sens and hero-roster queries
  util/
    allCharacters.ts      the All Characters pseudo-entry for /sens and /setsens
    formatting.ts         sens types and the shared sens message layout
    math.ts               randInt(min, max), inclusive on both ends
    verification.ts       staffRule(env) — who may use staff-only commands
scripts/
  register.ts             calls runRegister to PUT the definitions to Discord (runs in Node, not workerd)
migrations/               numbered D1 schema + seed .sql files
docs/                     legal page sources (terms-of-service.html, privacy-policy.html)
```

`src/index.ts` calls the core's `createBot`, which handles each request in this order:

1. **GET routes** — `/health`, `/legal/terms-of-service`, `/legal/privacy-policy` — are matched first and served without a signature check.
2. Everything else has its Ed25519 signature verified; a missing or invalid signature returns `401`.
3. `InteractionType.Ping` gets a Pong.
4. `ApplicationCommand` is dispatched to the command's `handler` via `commandMap`. An unknown name gets an ephemeral `Unknown command`.
5. `ApplicationCommandAutocomplete` is dispatched to the command's `autocomplete` handler. A missing command, a command without `autocomplete`, or a thrown error all return an empty `choices` list.
6. `MessageComponent` and `ModalSubmit` are dispatched to the command named before the first `:` in the `custom_id`, through its `componentHandler` or `modalHandler`.
7. Anything else falls through to a `400`.

## Adding a command

One module plus one line:

1. Create `src/commands/<name>.ts` exporting a `Command` — a `definition` (what Discord registers) paired with a `handler` returning a `Promise<APIInteractionResponse>`. Optionally add an `autocomplete` handler (for options declared with `autocomplete: true`) and `developerOnly: true` to keep it out of global registration.
2. Append it to the `commands` array in `src/commands/index.ts`. Nothing else discovers commands.
3. `npm run deploy` **and** `npm run register:dev:guild` (or the `register:prod:*` equivalent).

```ts
import { InteractionResponseType } from 'discord-api-types/v10';
import type { Command } from './types';

export const hello: Command = {
	definition: { name: 'hello', description: 'Say hello' },
	handler: async () => ({
		type: InteractionResponseType.ChannelMessageWithSource,
		data: { content: 'Hello' },
	}),
};
```

Handlers are called with `(interaction, env, ctx)` and receive the broad `APIApplicationCommandInteraction`; existing commands narrow it with a local `const i = interaction as APIChatInputApplicationCommandInteraction` before touching `i.data.options`. A handler that needs storage uses `env.DB` (see `charge.ts` and `src/db/`); `ctx` is the seam for `waitUntil`.

A few payload idioms worth knowing: the invoker is `interaction.member?.user ?? interaction.user` (`member` in a guild, `user` in DMs). Option values for user options are _IDs_ — the user object comes from `i.data.resolved.users[option.value]`. Options are found by matching both `name` and `type`.

## Design notes

**Cloudflare Workers rule out the usual discord.js model.** Workers are request-scoped and cannot hold a persistent WebSocket, so a Gateway connection is not available. The interaction-webhook model is what makes the Worker viable: Discord calls us, we answer, the request ends.

**Slash commands are the only option, not a preference.** Catching a prefix like `!duel` means listening for `MESSAGE_CREATE`, which needs both a Gateway connection and the `MESSAGE_CONTENT` privileged intent. Neither is available here. Slash commands also hand back typed, pre-validated options, so handlers never parse raw text.

**Ed25519 signature verification is the only trust boundary for interactions.** The Worker URL is public and unauthenticated, so every interaction POST is verified with `verifyKey` against `DISCORD_PUBLIC_KEY` before anything else runs; a missing or invalid signature returns `401`. The only exceptions are the fixed GET routes (`/health`, `/legal/*`), which are matched before verification and touch no interaction data. The raw body is read as **text first** — the signature covers the exact bytes, so parsing before verifying would break it. Never call `request.json()` ahead of verification.

**D1 is the only state, and it degrades rather than fails.** Charge counts are stored per Discord user across every server and DM, so the leaderboard can list users from other servers (they render as unknown `<@id>` mentions). The account is on the Workers Free plan — 100,000 D1 row writes/day, and queries fail once a daily limit is hit until midnight UTC. A charge costs 2 row writes, and every index on a written column would add one more, which is why `user_charges.count` is unindexed. D1 calls are wrapped so a failure degrades the reply instead of breaking it: if `recordCharge` fails, `/charge` still replies, just without the footer count. Keep new D1 calls on that path.

**One array feeds both consumers.** The `commands` array in `src/commands/index.ts` goes to `createBot` for runtime dispatch and supplies `scripts/register.ts` with the definitions PUT to Discord.

**Guild scope for development, global for release.** Guild registrations propagate instantly; global ones can take up to an hour. `developerOnly` is a _registration-time_ filter that holds a command out of the global PUT — which is why `/ping` exists in the test guild and nowhere else. It does not gate dispatch: a developer-only command still runs wherever it is already registered.

**Command failures are returned, not thrown.** Handlers return an ephemeral `errorReply` so the user gets a specific message; a thrown error would surface as "The application did not respond". The `try`/`catch` in the core's `createBot` is a backstop that logs and returns a generic reply, not the intended path.

**Mentions render but never ping.** Every message that interpolates a user sets `allowed_mentions: { parse: [], users: [] }`, so `<@id>` displays as a name without generating a notification. Content is assembled from user-supplied targets, so allow-nothing is the safe default.

**`/sens` data lives in the database, not the definition.** Heroes are in `hero_roster`, per-hero values in `sens_data`, and the All Characters profile in `global_sens_data`. The `character` option uses autocomplete instead of a fixed `choices` list: suggestions match the typed text against hero name or slug, capped at `LIMIT 25` to match Discord's limit on autocomplete results. The handler accepts either a picked suggestion (a slug) or a freely typed character name, matched case-insensitively; typing `All Characters` gives the same global profile as a bare `/sens`. An unknown character gets an `errorReply`, and a known character with no `sens_data` rows shows "No sens data available for this character." with a hint to try `/sens` or `/sens All Characters` — it deliberately does not fall back to the global values. Because the option definition never lists the heroes, editing the data is a database write (see [Database](#database)) — not a re-register.

## Verification

There is no test suite. After changing `src/` or `scripts/`, run:

```sh
npm run typecheck        # tsc --noEmit — covers src/ and scripts/
npm run format:check     # prettier --check .
```

Both are fast. To bundle without deploying:

```sh
npx wrangler deploy --dry-run --outdir .wrangler/dryrun
```

Use a _relative_ `--outdir` — an absolute Windows path gets joined onto the project root and fails.

`scripts/register.ts` runs in **Node**, not workerd — via `tsx --env-file=.dev.vars` for the `register:dev:*` scripts or `tsx --env-file=.env` for `register:prod:*` — and imports `src/commands/index` for real, so every command module is evaluated under Node at registration time. Keep module scope free of workerd-only globals, or `register:*` breaks even though the Worker deploys fine.

## Formatting

Prettier owns the whole tree — tabs, LF, single quotes, 140 columns, configured in `.prettierrc` and mirrored in `.editorconfig` for editors that read it.

```sh
npm run format           # write
npm run format:check     # verify, for CI or a pre-commit hook
```

The version is pinned exactly in `devDependencies`, so everyone gets identical output. `.prettierignore` excludes the generated `worker-configuration.d.ts`, npm-owned `package-lock.json`, build directories, and `migrations/` (applied migrations are immutable — see [Database](#database)). Don't hand-format — just run `npm run format`.
