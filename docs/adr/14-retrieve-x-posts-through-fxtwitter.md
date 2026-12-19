# 14. Retrieve X posts through FxTwitter

## Status

Accepted (2026-12-19). Adds a third retriever to
[ADR 12](12-retrieve-links-through-their-sites-apis.md), the first that does
not ask the site's own API.

## Context

A post on X (`x.com/{handle}/status/{id}`, or the same on `twitter.com`) is a
poor page to fetch: X builds it with script, so the fetcher gets little more
than a generic title, no text, and nothing of who wrote it or when. ADR 12's
answer for such sites is to ask the site's API, but X's API is paid (its free
level only writes), unlike GitHub's and YouTube's.

The ways to read a post without X's API are:

- **Scraping libraries** (`@the-convocation/twitter-scraper`, `rettiwt-api`,
  `twitter-openapi-typescript`) call X's internal GraphQL API as its website
  does. Most of what they read needs an X account's cookies, which X may ban;
  they break whenever X changes its website; and they depend on Node
  libraries (cookie jars, axios, proxy agents) that do not belong in a Worker.
- **X's syndication endpoint** (`cdn.syndication.twimg.com/tweet-result`), which
  embedded posts and Vercel's `react-tweet` use, needs no account. But it cuts
  a long post's text short, leaves links as `t.co` addresses, has no reply or
  repost count, and knows nothing of X Articles.
- **FxTwitter's API** (`api.fxtwitter.com`, from the FxEmbed project, MIT,
  itself a Cloudflare Worker) reads X for its callers and answers with a
  documented JSON shape (`GET /2/status/{id}`): the whole text of a long
  post with its links expanded, an X Article's title and body, the quoted
  post, the author, the counts of likes, replies, reposts and views, and the
  media. It needs no key, and a deleted, suspended or protected post answers
  404 or 401.

## Decision

- **The `x` retriever asks FxTwitter's API** (`src/worker/retrievers/x.ts`)
  for posts on `x.com` and `twitter.com` (with `www.` and `mobile.`), by the
  post's id: `/{handle}/status/{id}`, `/i/status/{id}` and
  `/i/web/status/{id}`, with anything after the id. Profiles, lists and other
  pages are not claimed.
- **No library.** The retriever is one module over `callApi`, like the others,
  and reads FxTwitter's answer defensively: a field missing or of another type
  is left out, and an answer without a post or its author is unusable.
- **A post is stored as** `kind: post`, titled "Name (@handle): " and the first
  100 characters of its text, its text (with the text of a post it quotes) as
  the link's text; **an X Article** as `kind: article`, titled with its title,
  its body as text. Its facts are Likes, Replies and Posted on the card, and
  Author, Reposts, Views, Reply to, Quoting and Media.
- **`X_API_URL` names the API** (`https://api.fxtwitter.com` in
  `wrangler.jsonc`), so a deployment can use a self-hosted FxEmbed instead, or
  set it empty to turn the retriever off. It needs no secret.
- **The site is named "FxTwitter"** in the link's note and in the reasons of
  its history ("FxTwitter API: not found; fetched as the page"), so that they
  say who was asked; the detail page's section reads "From X".
- **"Not found" includes a protected post**: `ApiRules` gains `notFound`, which
  FxTwitter's rules set for its 401, so that it is not read as a refused key.

## Consequences

- The id of every X post a user adds, and of those already in the library (the
  one-time retrieval of ADR 12), is sent to FxTwitter, a third party, with
  Alexandria's User-Agent. A self-hosted FxEmbed avoids that.
- FxTwitter promises nothing: it may change its answer, limit Alexandria, or
  stop. Each of those falls back to fetching X's page, which is no worse than
  before the retriever, and shows in the link's history.
- Images of a post are not shown: the detail page loads no image from X's
  hosts, and the thumbnail stays YouTube's alone.
