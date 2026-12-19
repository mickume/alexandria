# worker/env

## Interfaces

### AccountMessage

A run of the deletion job of one account marked for deletion.

#### Properties

##### user\_id

> **user\_id**: `string`

***

### AppEnv

The Hono environment of the application: its bindings and per-request variables.

#### Properties

##### Bindings

> **Bindings**: [`Env`](#env)

##### Variables

> **Variables**: `object`

###### user

> **user**: [`AuthUser`](#authuser)

The authenticated user, set by the authentication middleware.

###### via

> **via**: `"session"` \| `"token"`

How the request was authenticated.

***

### AuthUser

The user a request is authenticated as.

#### Properties

##### email

> **email**: `string`

##### id

> **id**: `string`

##### name

> **name**: `string`

***

### EnrichMessage

A request to enrich one link.

#### Properties

##### attempt?

> `optional` **attempt?**: `number`

1 for the first automatic attempt, 2 for its retry.

##### link\_id

> **link\_id**: `string`

##### manual?

> `optional` **manual?**: `boolean`

Set when the owner asked for it: a failure is not retried.

##### slot?

> `optional` **slot?**: `number`

Milliseconds since the epoch before which a throttled job must not run.

##### user\_id

> **user\_id**: `string`

***

### Env

The bindings and variables of the Worker, as wrangler.jsonc declares them.

#### Properties

##### ACCOUNT\_QUEUE

> **ACCOUNT\_QUEUE**: `Queue`\<[`AccountMessage`](#accountmessage)\>

The queue of account deletion jobs, one message per run.

##### AI

> **AI**: `Ai`

Workers AI, which computes the embeddings.

##### AI\_API\_KEY?

> `optional` **AI\_API\_KEY?**: `string`

The AI provider's API key; unset, nothing is enriched and Ask is off.

##### AI\_MODEL?

> `optional` **AI\_MODEL?**: `string`

The provider's model; unset, Anthropic's default model (OpenRouter needs one).

##### AI\_PROVIDER?

> `optional` **AI\_PROVIDER?**: `string`

The AI provider enrichment, Ask and topic splits use: 'anthropic' (the default) or 'openrouter'.

##### ALLOWED\_EMAILS

> **ALLOWED\_EMAILS**: `string`

Comma-separated email addresses that may sign in, compared case-insensitively.

##### ANTHROPIC\_BASE\_URL

> **ANTHROPIC\_BASE\_URL**: `string`

The Anthropic API's base URL; configurable so tests can run a local fake.

##### ASSETS

> **ASSETS**: `object`

The website's built static files.

###### connect()

> **connect**(`address`, `options?`): `Socket`

###### Parameters

###### address

`string` \| `SocketAddress`

###### options?

`SocketOptions`

###### Returns

`Socket`

###### fetch()

> **fetch**(`input`, `init?`): `Promise`\<`Response`\>

###### Parameters

###### input

`RequestInfo` \| `URL`

###### init?

`RequestInit`\<`CfProperties`\<`unknown`\>\>

###### Returns

`Promise`\<`Response`\>

##### DB

> **DB**: `D1Database`

The D1 database holding every user's data.

##### ENRICH\_QUEUE

> **ENRICH\_QUEUE**: `Queue`\<[`EnrichMessage`](#enrichmessage)\>

The queue of enrichment messages, one per link to summarise, tag and file.

##### FETCH\_QUEUE

> **FETCH\_QUEUE**: `Queue`\<[`FetchMessage`](#fetchmessage)\>

The queue of fetch messages, one per link to fetch.

##### FIRECRAWL\_API\_KEY?

> `optional` **FIRECRAWL\_API\_KEY?**: `string`

A Firecrawl key, for pages behind a bot check; unset, such pages stay unreachable.

##### FIRECRAWL\_API\_URL

> **FIRECRAWL\_API\_URL**: `string`

Firecrawl's API base URL; configurable so tests can run a local fake.

##### GITHUB\_API\_URL

> **GITHUB\_API\_URL**: `string`

The GitHub REST API's base URL; configurable so tests can run a local fake.

##### GITHUB\_TOKEN?

> `optional` **GITHUB\_TOKEN?**: `string`

A GitHub token for the GitHub retriever; unset, GitHub's API is called without one.

##### GOOGLE\_AUTH\_URL

> **GOOGLE\_AUTH\_URL**: `string`

Google's authorization endpoint; configurable so tests can run a local fake.

##### GOOGLE\_CLIENT\_ID

> **GOOGLE\_CLIENT\_ID**: `string`

The OAuth client id of the Google project.

##### GOOGLE\_CLIENT\_SECRET

> **GOOGLE\_CLIENT\_SECRET**: `string`

The OAuth client secret of the Google project.

##### GOOGLE\_TOKEN\_URL

> **GOOGLE\_TOKEN\_URL**: `string`

Google's token endpoint; configurable so tests can run a local fake.

##### HOST\_GATE

> **HOST\_GATE**: `DurableObjectNamespace`\<[`HostGate`](fetcher/hostgate.md#hostgate)\>

The per-host rate limit: one Durable Object per host.

##### INDEX\_QUEUE

> **INDEX\_QUEUE**: `Queue`\<[`IndexMessage`](#indexmessage)\>

The queue of indexing jobs, one message per link to index by meaning.

##### LIVENESS\_QUEUE

> **LIVENESS\_QUEUE**: `Queue`\<[`LivenessMessage`](#livenessmessage)\>

The queue of weekly liveness checks, one per link due.

##### MEANING\_FAKE\_URL?

> `optional` **MEANING\_FAKE\_URL?**: `string`

End-to-end tests only: embeddings and the index are served by the fake at this URL.

##### OPENROUTER\_BASE\_URL

> **OPENROUTER\_BASE\_URL**: `string`

OpenRouter's API base URL; configurable so tests can run a local fake.

##### ORIGIN\_PROXY\_URL?

> `optional` **ORIGIN\_PROXY\_URL?**: `string`

End-to-end tests only: every fetch goes to this URL with the target in X-Alexandria-Target.

##### PUBLIC\_ORIGIN?

> `optional` **PUBLIC\_ORIGIN?**: `string`

The site's own origin, such as https://alexandria.example.com; unset, the origin requests reach.

##### SNAPSHOTS

> **SNAPSHOTS**: `R2Bucket`

Snapshots: each link's article with its images, or its PDF.

##### VECTORIZE

> **VECTORIZE**: `Vectorize`

The Vectorize index holding the embeddings of every user's passages, one namespace per user.

##### X\_API\_URL

> **X\_API\_URL**: `string`

The FxTwitter API's base URL, for X posts; empty, X's pages are fetched as pages.

##### YOUTUBE\_API\_KEY?

> `optional` **YOUTUBE\_API\_KEY?**: `string`

A YouTube Data API key; unset, YouTube's pages are fetched as pages.

##### YOUTUBE\_API\_URL

> **YOUTUBE\_API\_URL**: `string`

The YouTube Data API's base URL; configurable so tests can run a local fake.

***

### FetchMessage

A request to fetch one link's page.

#### Properties

##### backfill?

> `optional` **backfill?**: `boolean`

Set when the one-time retrieval of the links stored before a retriever existed sent it.

##### link\_id

> **link\_id**: `string`

##### refresh?

> `optional` **refresh?**: `boolean`

Set for a refresh the owner asked for; a failed refresh is not retried.

##### snapshot?

> `optional` **snapshot?**: `boolean`

Set when the fetch also takes a snapshot: the page's article with its images, or the PDF.

##### user\_id

> **user\_id**: `string`

***

### IndexMessage

A request to index one link by meaning.

#### Properties

##### link\_id

> **link\_id**: `string`

##### user\_id

> **user\_id**: `string`

***

### LivenessMessage

A request to check that one link's address still answers.

#### Properties

##### link\_id

> **link\_id**: `string`

##### user\_id

> **user\_id**: `string`
