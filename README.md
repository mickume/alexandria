# alexandria

My personal library: a private library of web links for one person at a time.
Paste links, keep them in a stream ordered by use, and reach everything through
a token-authenticated HTTP API.

The box at the top of the stream reads a paste as an import file is read: line
by line, lines starting with `#` skipped, and the first `http://` or
`https://` address of every other line added; the rest of the text is ignored.

It runs as one Cloudflare Worker (Hono) with a D1 database and a React website
built with Vite.

## Quick start

Requirements: Node.js 22 or later, npm, and `make`.

```sh
npm install
make test        # unit and integration tests
make build       # the website and the Worker bundle, in dist/
npx vite dev     # a local development server
```

For local sign-in, create `.dev.vars` with `GOOGLE_CLIENT_ID`,
`GOOGLE_CLIENT_SECRET`, `ALLOWED_EMAILS` and `PUBLIC_ORIGIN`, and, for
enrichment and Ask, `AI_API_KEY` (see [docs/configuration.md](docs/configuration.md)), and
apply the migrations with `npx wrangler d1 migrations apply alexandria --local`.

To deploy to Cloudflare, run `npm run deploy` with `CLOUDFLARE_API_TOKEN`
set (its permissions, Vectorize among them, are listed under
[Deploying](docs/configuration.md#deploying)). To set the deployment's
settings and secrets, copy `.env.example` to `.env`, fill it in and run
`npm run configure`.

## Search

The search box is in the header of every page. Type a query and press
**Enter**: it searches each link's title, summary, tags, topic, host, address,
page text and note, every word matching a whole word or another form of it
("queue" finds "queues"; "cloud" does not find "Cloudflare"), and lists the
matching workspaces above the links. On the Expired page it searches the
expired links, and on the Archive page the archived links. Nothing is searched
while you type.

The search is by meaning as well as by words: it also finds links that share
no word with the query, such as a page saved as "Durable Objects alarms" for
"scheduling work in the background on Cloudflare". The address becomes
`/search?q=…&mode=hybrid`, so a reload or a shared address repeats the search. A link
found only by meaning is marked "by meaning" beside the part of its text that
answers the query. A search waits up to three seconds for meaning; if the
index could not be used the line "Showing keyword matches only." says so, and
if the results could not be ordered by relevance, "Results are not ordered by
relevance.", each with a Try again button.

Filters narrow a search, and can be combined with words or each other:

| Filter | Keeps |
|---|---|
| `tag:cloudflare` | links with that tag |
| `topic:"web development"` | links with that topic or a topic beneath it (quote a name with spaces) |
| `host:example.com` | links on that host or its subdomains |
| `in:"Reading list"` | links in that workspace |
| `is:pinned`, `is:dead`, `is:in-workspace` | pinned links; links whose page is gone; links in any workspace |
| `state:expired`, `state:any`, `state:active`, … | expired links only; every state; one state |

Expired links are left out unless a `state:` filter asks for them. A search
with one `topic:` filter shows the topic's path above the results, as a
breadcrumb whose parent topics open their own links, and under it the topic's
sub-topics with their numbers of links. The Tags
page lists every tag with its number of links, in alphabetical order. Topics
form a tree of up to three levels, and the Topics page shows it: the top-level
topics in alphabetical order, each followed by its sub-topics, indented, with
the number of links under each topic and beneath it. Each opens its search, and
each can be renamed or merged into another, chosen from a list in alphabetical
order; a topic can also be moved, with everything beneath it, under another
topic or to the top level with **Move**, and a topic with at least 20
links of its own can be broken up with **Split**: the AI provider proposes 2 to
10 sub-topics and files each of its links under one of them, or leaves it, all
at once. Typing a path such as
`Software engineering > Testing` into a link's topic files it under a sub-topic,
creating what does not exist yet. The topic and tags on a
link's card and on its detail page open the same searches: the card shows the
topic's own name with its whole path as the tooltip, and the detail page shows
the path as a breadcrumb, each name opening its own topic's search.

Two keys, and no others: `/` (outside a text field) puts the cursor in the
search box, and `Escape` in the box clears it and goes back to the page the
search started from.

The copy icon after a card's title puts the link's address on the clipboard.

## Pinned links

**Pin** on a card takes the link out of the stream and onto the **Pinned**
page, the tab between Stream and Workspaces. It lists the pinned links (at
most 30) in your own order, as a search lists its results: drag a card onto
another to move it to that place, and **Unpin** one to send it back to the
stream. Pinned links never expire.

## A link's page

**Details** in a card's ⋯ menu opens the link's own page, laid out like an
issue: the note, title and summary, the history and the technical details
(its addresses and the fetch's answer) on the left; its tags, topic and
workspaces and the actions on the right: **Refresh**, **Check now**, **Pin** or
**Unpin**, **Add to workspace** (and × to take it out of one), and **Delete**,
which asks first and then goes back to the stream.

## GitHub, YouTube and X links

A GitHub repository, issue or pull request, a YouTube video, and a post on X
(x.com or twitter.com), is read through an API rather than from its page: the
link keeps the site's own title, description and text (a repository's README,
an issue's body, a video's description, a post's whole text or an X Article's
body, all searchable and read by Ask), and its card shows up to three of the
site's facts, such as a repository's ★ stars and language, a video's channel
and duration, or a post's likes, replies and date. The detail page lists them
all under "From GitHub", "From YouTube" or "From X". X posts are read through
FxTwitter's free API, a third party that reads X for Alexandria, since X's
own API is paid and its pages are built by script. When the API cannot
answer, the page is fetched as any other, and the link's history says why.
The deployment's `GITHUB_TOKEN` raises GitHub's limit, `YOUTUBE_API_KEY` turns
the YouTube retriever on, and an empty `X_API_URL` turns the X retriever off
(see [Retrievers](docs/configuration.md#retrievers)). Links already in the
library are read again through the API once, in the background.

## Ask

The **Ask** tab, between Tags and Expired, answers a question from your own
links. Type it (at most 500 characters, with the same filters as the search
box if you like) and press **Ask**: the answer streams in, with a spinner until it is done, written by the
deployment's AI provider (`AI_PROVIDER`, `AI_MODEL` and `AI_API_KEY`), from the passages of your links
that best answer the question. The provider first rewrites the question as
two or three search queries, so that pages worded differently from it are
found too; the queries are shown under the sources as "Also searched for".
The passages are found by their words and by meaning and ordered by relevance
to the question as you typed it. Each `[1]`, `[2]`… in the answer opens the detail
page of the link it came from, and the links are listed under the answer; a
title there opens the site in a new tab, as everywhere in Alexandria. If nothing in your
library answers, it says so without asking the provider for an answer. Once the answer has
arrived, **Tell me more** asks the same question again for a longer, detailed
answer from more passages, which streams in under the first with a spinner
until it is done, and **Copy** puts the
answers on the clipboard as plain text followed by their sources, each with its
title and URL (only the links found, when the model wrote no answer). Answers
are written as plain text with little formatting, so that they can be passed on
to another agent. Nothing is kept:
asking again, or leaving the page, loses the answer, and asking records no use
of the links it cites. Without an AI key on the deployment, the page says so.
Agents get the passages instead, with the MCP tool `search_passages`.

## Import

The **Import** section of the Settings page, above Export, takes a file of links.
Drop a text or Markdown file (`.txt`, `.md`) on it, or pick one (at most 5,000
URLs and 2 MB), and choose a workspace to add the links to, or name a new one.
Every line that holds an `http://` or `https://` address is imported (its
first address, Markdown link syntax and trailing punctuation removed); all
other lines, and lines starting with `#`, are ignored. New URLs join the stream
in file order, the first line highest; URLs already in the library are
reported as duplicates and left as they are, and addresses that cannot be
imported (such as `http://localhost/x`) are listed with their line numbers. The links are then fetched and enriched in the
background, 20 a minute, and the report can be downloaded. With a workspace,
every link of the file joins it in file order (links already in it keep their
place). Scripts can do the same with `POST /api/v1/imports` (see
[docs/api.md](docs/api.md)).

## Stats

The Stats tab shows the library as a whole, computed when the page opens:
the links in each state, the content kinds, the topics, tags, workspaces and
hosts with the most links, how many links expire today and within 7 and 30
days and how many await removal, the unreachable and dead links and the
enrichment statuses, the background work still waiting (fetches,
enrichments, imports, indexing, liveness checks), and the last 30 days of
links added, uses and fetches, in two columns (one on a phone). Each count
of links by state, and the pinned links and those in a workspace, opens the
list of those links: **Unreachable** searches `state:unreachable`,
**Expired**, **Archived** and **Pinned** open their own pages. **Refresh** loads it
again; the page never reloads by itself.

Its Trends section shows the daily record kept since the record began, over
the last 7, 30, 90 or 365 days: links added against those removed, expired or
deleted, uses, the fetch success rate, enrichments and questions asked, the
library's size in each state, and the tokens the AI calls made for you used, with
their totals by purpose and model. It counts links that have since been
removed; the days before the record began are marked "not recorded yet".

## Agents (MCP)

Alexandria serves a Model Context Protocol server at `/mcp`, so that an AI
agent can search the library, read what it holds and file new links as you.
Create a personal access token under **Settings**, then add the server to
your client, for example Claude Code:

```sh
claude mcp add --transport http alexandria https://<your-site>/mcp \
  --header "Authorization: Bearer alx_…"
```

[docs/mcp.md](docs/mcp.md) covers the other clients (Claude Desktop, Cursor,
VS Code, Codex), checking the connection, the tools, and an example prompt
that tells an agent what Alexandria is and how to use it.

## Adding from the share sheet

On an iPad, iPhone or Mac, an Apple Shortcut puts **Add to Alexandria** in the
share sheet: tap the share icon in Safari (or in any app that shares a link),
then **Add to Alexandria**, and the page is added as if it had been pasted,
with a notification saying "Added to Alexandria" or "Already in your library".
The Shortcut is built once by hand in the Shortcuts app with a personal access
token; [docs/ios-shortcut.md](docs/ios-shortcut.md) walks through it.

## Documentation

- [docs/api.md](docs/api.md): the HTTP API
- [docs/mcp.md](docs/mcp.md): connecting an AI agent through the MCP server
- [docs/ios-shortcut.md](docs/ios-shortcut.md): adding links from the share sheet with an Apple Shortcut
- [docs/configuration.md](docs/configuration.md): variables, secrets and bindings
- [docs/architecture.md](docs/architecture.md): how it is put together
- [docs/cli.md](docs/cli.md): the maintenance script that rebuilds a library (`npm run rebuild`)
- [docs/adr/](docs/adr/): architecture decisions
- [docs/generated/](docs/generated/): the generated module reference (`make doc`)
