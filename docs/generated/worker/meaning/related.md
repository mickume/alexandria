# worker/meaning/related

## Interfaces

### Related

The related links of a link, and whether they are only loosely related.

#### Properties

##### links

> **links**: [`RelatedLink`](#relatedlink)[]

##### loose

> **loose**: `boolean`

True when no link reached RELATED_SIMILARITY_THRESHOLD and `links` reach only the loose one.

***

### RelatedLink

A link near in meaning to another, with the similarity of its best passage.

#### Properties

##### id

> **id**: `string`

##### score

> **score**: `number`

## Variables

### LOOSE\_SIMILARITY\_THRESHOLD

> `const` **LOOSE\_SIMILARITY\_THRESHOLD**: `0.6` = `0.6`

The similarity a link's metadata must reach to be shown as loosely related
when no link reaches RELATED_SIMILARITY_THRESHOLD: the top of the band in
which bge-m3 scores unrelated texts, so the links it lets through are
worth a look but marked as loose (ADR 06). Provisional.

***

### RELATED\_LINKS

> `const` **RELATED\_LINKS**: `5` = `5`

The most related links returned.

***

### RELATED\_SIMILARITY\_THRESHOLD

> `const` **RELATED\_SIMILARITY\_THRESHOLD**: `0.7` = `0.7`

The similarity (cosine) a link's metadata must reach against the link's own
metadata for the link to count as related: stricter than the threshold of
search, because bge-m3 scores two unrelated texts of one language at up to
about 0.6. Provisional (ADR 06).

***

### relatedRoutes

> `const` **relatedRoutes**: `Hono`\<[`AppEnv`](../env.md#appenv), `BlankSchema`, `"/"`\>

GET /api/v1/links/{id}/related.

## Functions

### findRelated()

> **findRelated**(`env`, `userId`, `linkId`): `Promise`\<[`Related`](#related)\>

The user's links nearest in meaning to the link, best first: at most
RELATED_LINKS, expired links left out, each scoring at least
RELATED_SIMILARITY_THRESHOLD; or, when none does, those scoring at least
LOOSE_SIMILARITY_THRESHOLD, marked loose. The link's first passage, which
holds its title, summary, topic, tags and note, is matched against the
passages cut from the other links' metadata only, never their reader text
(ADR 06); a link not yet indexed has no first passage, and no related
links. One query serves both thresholds. Throws MeaningUnavailable.

#### Parameters

##### env

[`Env`](../env.md#env)

##### userId

`string`

##### linkId

`string`

#### Returns

`Promise`\<[`Related`](#related)\>
