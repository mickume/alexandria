# Configuration

The Worker reads its configuration from the variables and bindings in
`wrangler.jsonc`. Variables can be overridden per environment in
`wrangler.jsonc`, with `wrangler dev --var NAME:value`, or in a `.dev.vars` file
for local development.

## Variables

`wrangler.jsonc` holds the settings every deployment shares. The settings of
one deployment are not in it: set them all at once from a `.env` file with
`npm run configure` (see [Setting a deployment's settings](#setting-a-deployments-settings)),
one by one with `wrangler secret put <NAME>` (or as variables in the
dashboard; `keep_vars` keeps those across deploys), and in `.dev.vars` for
local development. Without `ALLOWED_EMAILS` and `GOOGLE_CLIENT_ID` (and the secrets below) nobody can sign in.

| Name               | Where                       | Meaning |
| ------------------ | --------------------------- | ------- |
| `ALLOWED_EMAILS`   | per deployment              | Comma-separated email addresses that may sign in. Compared case-insensitively; whitespace around each entry is ignored. Read on every request that needs it, so a change takes effect at once. Unset: nobody. |
| `GOOGLE_CLIENT_ID` | per deployment              | The OAuth 2.0 client id of the Google Cloud project. |
| `AI_PROVIDER`      | per deployment, optional    | The AI provider that enriches links, answers Ask and splits topics, for every owner: `anthropic` (the default) or `openrouter`. See [The AI provider and Firecrawl](#the-ai-provider-and-firecrawl). |
| `AI_MODEL`         | per deployment, optional    | The provider's model identifier. Unset with Anthropic, `claude-opus-5-5`; OpenRouter needs one (such as `anthropic/claude-sonnet-5.5`), and without it the deployment has no AI. |
| `PUBLIC_ORIGIN`    | per deployment, optional    | The site's own origin, such as `https://alexandria.example.com`. Used for the OAuth redirect URI (`<origin>/auth/google/callback`), to check that changes made with the session cookie come from the site, for the export's content URLs and in the fetcher's User-Agent. Unset, the origin each request reached is used (such as the Worker's workers.dev address), and the User-Agent names no address. Set it when the site has more than one address, so that Google always gets the same callback. |
| `GOOGLE_AUTH_URL`  | `wrangler.jsonc`            | Google's authorization endpoint, `https://accounts.google.com/o/oauth2/v2/auth`. Changed only to run against a local fake provider in tests. |
| `GOOGLE_TOKEN_URL` | `wrangler.jsonc`            | Google's token endpoint, `https://oauth2.googleapis.com/token`. Changed only for tests, as above. |
| `ANTHROPIC_BASE_URL`, `OPENROUTER_BASE_URL` | `wrangler.jsonc` | The AI providers' API base URLs; changed only for tests. |
| `FIRECRAWL_API_URL` | `wrangler.jsonc` | Firecrawl's API base URL, `https://api.firecrawl.dev`, used for pages behind a bot check when the deployment has `FIRECRAWL_API_KEY`; changed only for tests. |
| `GITHUB_API_URL` | `wrangler.jsonc` | The GitHub REST API's base URL, `https://api.github.com`, which the GitHub retriever asks (see [Retrievers](#retrievers)); changed only for tests. |
| `YOUTUBE_API_URL` | `wrangler.jsonc` | The YouTube Data API's base URL, `https://www.googleapis.com/youtube/v3`, which the YouTube retriever asks; changed only for tests. |
| `X_API_URL` | `wrangler.jsonc` | FxTwitter's API base URL, `https://api.fxtwitter.com`, which the X retriever asks for posts on X (see [ADR 14](adr/14-retrieve-x-posts-through-fxtwitter.md)). Point it at a self-hosted FxEmbed to keep post ids off the public instance; set it empty to turn the X retriever off, so that X's pages are fetched as pages. |
| `MEANING_FAKE_URL` | end-to-end tests only | When set, embeddings and the vector index are served by the fake at this URL (`e2e/fake-meaning.ts`) instead of the `AI` and `VECTORIZE` bindings. Never set in a deployment. |

## Secrets

| Name                   | Meaning                                                                                                                                  |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `GOOGLE_CLIENT_SECRET` | The OAuth 2.0 client secret of the Google Cloud project. Set with `wrangler secret put GOOGLE_CLIENT_SECRET`, or in `.dev.vars` locally. |
| `GITHUB_TOKEN` | Optional. A GitHub token the GitHub retriever sends with every request to GitHub's API, for its limit of 5,000 requests an hour; a fine-grained token with no repository access will do, as only public data is read. Unset, GitHub's API is called without a token (60 requests an hour per client address, often spent), and a spent limit means the page is fetched instead. |
| `YOUTUBE_API_KEY` | Optional. A Google Cloud API key with the YouTube Data API v3 enabled. Unset, the YouTube retriever is off and YouTube's pages are fetched as other pages are. |
| `AI_API_KEY` | Optional. The AI provider's API key (Anthropic's, or OpenRouter's with `AI_PROVIDER=openrouter`). Every owner's enrichment, Ask and topic splits run with it, billed to it. Unset, no link is enriched (`no_key`) and Ask and splitting a topic answer `no_ai_key`. |
| `FIRECRAWL_API_KEY` | Optional. A Firecrawl API key: a page whose site answers Alexandria with a bot check is fetched again through Firecrawl, using its credits. Unset, such links stay unreachable. |

## Bindings

| Binding  | Kind          | Meaning                                                                                                     |
| -------- | ------------- | ----------------------------------------------------------------------------------------------------------- |
| `DB`     | D1 database   | Every user's data. The schema is in `migrations/`; apply it with `wrangler d1 migrations apply alexandria`. |
| `ASSETS` | static assets | The website, built by `make build` into `dist/client/`.                                                     |
| `SNAPSHOTS` | R2 bucket | Snapshots (a page's article with its images, or a PDF), under `u/{user_id}/l/{link_id}/`. |
| `HOST_GATE` | Durable Object | One per host: spaces Alexandria's requests to a host a second apart. |
| `FETCH_QUEUE` | Queue `alexandria-fetch` | One message per link to fetch. |
| `ENRICH_QUEUE` | Queue `alexandria-enrich` | One message per link to enrich. |
| `LIVENESS_QUEUE` | Queue `alexandria-liveness` | One message per weekly liveness check. |
| `INDEX_QUEUE` | Queue `alexandria-index` | One message per link to index by meaning (batch size 10, 5 retries). |
| `AI` | Workers AI | Computes the embeddings of a link's passages and of a question, with `@cf/baai/bge-m3`. Paid by the deployment's account. `wrangler dev` reaches the real service for it (and so needs a Cloudflare login); `wrangler dev --local` does not, and the call then fails. |
| `VECTORIZE` | Vectorize index `alexandria-passages` | The embeddings of every user's passages, 1,024 dimensions, cosine, one namespace per user, with a metadata index on `kind`. `scripts/provision.sh` creates both. |
| `ACCOUNT_QUEUE` | Queue `alexandria-account` | One message per run of an account's deletion job; the job queues its next run until nothing of the account remains (batch size 1, 10 retries). |

## Cron Triggers

- `0 * * * *`: the hourly run that evaluates decay and enqueues the weekly
  liveness checks.
- `* * * * *`: the every-minute run that sends imported links waiting for
  their turn to the fetch worker, deletes the vectors of removed passages from
  the Vectorize index (at most 20 calls of 1,000 ids a run), and queues up to 60
  links per user that have no up-to-date passages (the backfill) on
  `alexandria-index`, the most recently used first and none twice within 10
  minutes, and cleans the stored titles once after the title rules changed
  (see [Title rules](#title-rules)), sweeps the copies stored before snapshots,
  and sends up to 20 links that a retriever claims but has never retrieved to
  the fetch worker (see [Retrievers](#retrievers)), and, once the deployment
  has an AI key its provider has not refused, queues up to 20 links that wait
  for one (see [The AI provider and Firecrawl](#the-ai-provider-and-firecrawl)).
  They are independent: one failing does not stop the others.
- `*/5 * * * *`: the sweep that runs the deletion job of every account marked
  for deletion more than 5 minutes ago.

The `scheduled` handler tells them apart by `controller.cron`.

## Title rules

`src/worker/fetcher/title-rules.json` says, per host, which parts of a page's
title are the site's name rather than the page's, such as GitHub's
`GitHub - owner/repo: description · GitHub`, and how a long title is
shortened. It is bundled with the Worker, so a change to it deploys like any
change to the code:

```json
{
  "rules": [
    {
      "description": "what the rule is for (optional)",
      "hosts": ["github.com"],
      "paths": ["^/[^/]+/[^/]+/(issues|pull)/\\d+"],
      "remove": ["^GitHub\\s+-\\s+", "\\s+·\\s+GitHub$"],
      "replace": [
        { "pattern": "^(.+) · Issue #(\\d+) · ([\\w.-]+/[\\w.-]+)$", "with": "$1 · $3#$2" }
      ]
    }
  ]
}
```

A rule applies to a page whose host is one of `hosts` or a subdomain of one,
and, when it has `paths`, whose path matches one of them, both read from the
address the fetch ended at. Every pattern is a JavaScript regular expression
(without delimiters or flags; `remove` and `replace` patterns run with `gu`,
`paths` with `u`). Each rule that applies, in the file's order, removes every
match of its `remove` patterns from the title and then replaces every match of
its `replace` patterns with `with`, where `$1`, `$2`… are the pattern's groups;
a rule needs at least one of the two. Whitespace is then collapsed and trimmed.
A title the rules would leave empty is kept as it is. A rules file of another
shape, or with an invalid pattern, stops the Worker from starting, so the deploy
fails rather than the titles.

The GitHub rules turn a repository's page into `repo: description`, an
issue's into `Title · owner/repo#123` and a pull request's (without its
author) into the same form; other GitHub pages only lose `GitHub - ` and
` · GitHub`.
The YouTube rule removes the trailing ` - YouTube` from the pages of
`youtube.com` and its subdomains (a `youtu.be` link ends at `youtube.com`).

The rules clean the title every fetch stores and a snapshot's title as it is
served. Titles stored before a change are cleaned once by the every-minute
run: it compares the hash of the rules file with the one recorded in
`title_rules_state`, and when they differ, cleans the title of every link (in
pages of 500), records the new hash, and is done until the rules change again.
A title the owner edited is never changed. Removing a rule does not restore
the titles it cleaned; a refresh of a link fetches its title again.

## The AI provider and Firecrawl

The AI provider and the Firecrawl key belong to the deployment, not to its
owners: `AI_PROVIDER`, `AI_MODEL`, `AI_API_KEY` and `FIRECRAWL_API_KEY` (see
[Variables](#variables) and [Secrets](#secrets)), set with
`npm run configure` or `wrangler secret put`. The settings page has no AI or
Firecrawl section; the statistics page shows whether the AI key is set,
working or refused. A key is read on every use, so a new one takes effect at
once, without a deploy. Neither key is tested when it is set.

When the provider refuses the AI key (HTTP 401, 402 or 403), its message is
recorded in `key_rejections` by the key's SHA-256 (never the key itself), and
enrichment pauses: links that reach it wait (`waiting_for_key`), and Ask and
splitting a topic answer `ai_key_rejected` with the provider's message. The
refusal is lifted by a different key, or after an hour, when the key is tried
again (so that a key whose account was topped up comes back on its own). The
every-minute run then queues the links that waited for a key, those left
`no_key` while the deployment had none among them, 20 a minute across all
owners, the longest waiting first. A refused Firecrawl key is recorded and
lifted the same way; until then, pages behind a bot check stay unreachable.

Each provider call is still recorded for the owner it was made for, with its
tokens, in the daily AI usage of the statistics.

## Retrievers

For some sites, a link is retrieved through the site's API instead of
fetched as a page: its title, description, text and facts come from the API
(see [architecture.md](architecture.md#retrievers)). Each retriever is a
module of `src/worker/retrievers/`, listed in `registry.ts`, and is bundled
with the Worker:

| Retriever | Addresses it claims | API | Needs |
| --------- | ------------------- | --- | ----- |
| `github` | `github.com/{owner}/{repo}`, `…/issues/{n}`, `…/pull/{n}` (and `www.github.com`) | GitHub REST API (`GITHUB_API_URL`) | nothing; `GITHUB_TOKEN` for its higher limit |
| `youtube` | `youtube.com/watch?v={id}`, `/shorts/{id}`, `/live/{id}`, `/embed/{id}` (and `www.`, `m.`, `music.`), `youtu.be/{id}` | YouTube Data API v3 (`YOUTUBE_API_URL`) | `YOUTUBE_API_KEY`; off without it |
| `x` | `x.com/{handle}/status/{id}` (with anything after the id, such as `/photo/1`), `/i/status/{id}`, `/i/web/status/{id}`, `…/statuses/{id}` (and `www.`, `mobile.`, and the same on `twitter.com`) | FxTwitter API v2, `GET /2/status/{id}` (`X_API_URL`) | nothing; off when `X_API_URL` is empty |

FxTwitter is a third party, not X: it reads X for its callers, needs no key,
and promises nothing; when it fails, X's page is fetched (which, built by
script, gives little more than a title). A protected, deleted or suspended
post reads as "not found". Neither key is checked when it is set: a key the API refuses shows only as
the reason "GitHub API: key refused; fetched as the page" (or YouTube's) in
the history of each link it affected. When a retriever is first deployed, or
its key is set, the every-minute run retrieves the links already stored that
it claims, once, at most 20 a minute across all users and only while no
import has links waiting; it waits an hour whenever the API says its rate
limit or quota is spent.

To add a retriever, write its module (its hosts, which addresses it claims,
and how it turns the API's answer into a title, description, text and facts),
list it in `RETRIEVERS` in `registry.ts`, and give its base URL a variable
here. The fetcher, the one-time retrieval, the API's `site` field and the
website take it from there.

## Deploying

Two ways deploy the same Worker:

- **Workers Builds, or a plain `npx wrangler deploy`.** `wrangler.jsonc` has a
  custom build, `scripts/build.sh`: it builds the website into `dist/client`
  and, inside Workers Builds (`WORKERS_CI=1`), gets the account ready with
  `scripts/provision.sh`. Wrangler then bundles the Worker itself. The default
  Workers Builds settings (no build command, deploy command
  `npx wrangler deploy`, and `npx wrangler preview` for other branches) work
  as they are.
- **`npm run deploy`** (`scripts/deploy.sh`) from a checkout, with
  `CLOUDFLARE_API_TOKEN` set (and `CLOUDFLARE_ACCOUNT_ID` when the token cannot
  list its accounts): builds with Vite, runs `scripts/provision.sh`, and deploys
  the Worker bundle Vite built (`dist/alexandria/`).

`scripts/provision.sh` checks that the token can manage D1, Queues, R2 and
Vectorize (and names the permissions it lacks), creates the D1 database
`alexandria`, the five queues, the R2 bucket and the Vectorize index
`alexandria-passages` (1,024 dimensions, cosine) with its metadata index on
the string property `kind` when they do not exist, and
applies the D1 migrations, before the deploy. Every step is a no-op when there
is nothing to do. The token needs Account > Workers Scripts, D1, Queues, Workers
R2 Storage and Vectorize, each Edit. Workers AI is used through its binding
and is billed to the account; the script does not check it.

Set the per-deployment settings once (above), with the secrets, and add
`<the site's origin>/auth/google/callback` (for example
`https://alexandria.<subdomain>.workers.dev/auth/google/callback`) as an
authorised redirect URI of the Google OAuth client.

### Setting a deployment's settings

`npm run configure` (`scripts/configure.sh`) sets the per-deployment settings
from a `.env` file in the checkout, or from the file named after it
(`npm run configure -- prod.env`). Copy `.env.example` to `.env` (git ignores
`.env` and `.env.*`) and fill it in. The script stores each of
`ALLOWED_EMAILS`, `GOOGLE_CLIENT_ID`, `PUBLIC_ORIGIN`, `GOOGLE_CLIENT_SECRET`,
`AI_PROVIDER`, `AI_MODEL`, `AI_API_KEY`, `FIRECRAWL_API_KEY`, `GITHUB_TOKEN` and
`YOUTUBE_API_KEY` that the file holds as a secret of the Worker, in one
`wrangler secret bulk` call, so that every deploy keeps them; a setting the
file leaves out is left as it is. `CLOUDFLARE_API_TOKEN` and
`CLOUDFLARE_ACCOUNT_ID` may be in the file too: they are used to reach the
account when the environment does not set them, and are never uploaded.

The file is read as wrangler reads a `.env` file: one `NAME=value` a line,
blank lines and lines starting with `#` skipped, the quotes around a value
removed, and an unquoted value ending at its first `#` (so a value holding
`#` or spaces needs quotes). Any other name, an empty value or a line that is
not `NAME=value` stops the script before anything is sent, naming the line.
It prints the names it sets, never the values. When the Worker does not exist
yet, wrangler creates it as a draft to hold the secrets. The token needs
Account > Workers Scripts > Edit.

### Previews

Workers Builds builds every branch other than `main` with
`npx wrangler preview`, which runs only when `wrangler.jsonc` has a `previews`
block. A Preview gets only what that block lists: the public endpoints of
`vars`, and none of the production D1 database, R2 bucket, queues or Durable
Object, so that a branch never touches real data. A Preview therefore serves
the website, but signing in and the API do not work in it.

## Development environment

`make` keeps wrangler's logs in `.wrangler/logs` (`WRANGLER_LOG_PATH`) and turns
its telemetry off (`WRANGLER_SEND_METRICS=false`).

## End-to-end tests

`e2e/fake-google.ts` signs in `FAKE_GOOGLE_EMAIL` (default `owner@example.test`)
named `FAKE_GOOGLE_NAME` (default `Ada Owner`).

`e2e/fake-ai.ts` stands in for Anthropic and OpenRouter; `wrangler dev` runs
with `AI_PROVIDER=anthropic` and the `AI_API_KEY` it accepts.

`e2e/fake-origin.ts` also fakes GitHub's, YouTube's and FxTwitter's APIs: the
Worker is given `GITHUB_API_URL`, `YOUTUBE_API_URL` and `X_API_URL` pointing
at it, and a `YOUTUBE_API_KEY`.

`e2e/fake-meaning.ts` stands in for Workers AI and Vectorize (the Worker is
given its address as `MEANING_FAKE_URL`), and `wrangler dev` runs with
`--local`, since an `ai` binding is otherwise always remote and would need a
Cloudflare login. `npx vite dev` and `wrangler dev` without `--local` reach the
real services through the `AI` and `VECTORIZE` bindings.

## Per-user settings

Each user sets on the settings page (or with `PUT /api/v1/settings/decay`)
how fast their unused links decay: `start_points` (default 60), the points a
link starts from, plus one per use, and `remove_days` (default 180), the days
from a link's expiry to its removal, each a whole number from 7 to 3650; and
`use_boost` (default 50), a whole number from 10 to 100, the percent of the
time a link has decayed that its first use on a UTC day wins back (at 100, a
use gives back every lost point). They are stored on the user, not in the
deployment's configuration. A change of `start_points` or `remove_days`
applies to every link of the user at once; a change of `use_boost` applies to
the uses recorded after it.
