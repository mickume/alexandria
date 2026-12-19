# worker/retrievers/x

## Interfaces

### XClaim

A post, by its id.

#### Properties

##### id

> **id**: `string`

## Variables

### TITLE\_SNIPPET

> `const` **TITLE\_SNIPPET**: `100` = `100`

The longest snippet of a post's text that its title carries.

***

### x

> `const` **x**: [`Retriever`](retriever.md#retriever)\<[`XClaim`](#xclaim)\>

## Functions

### claimX()

> **claimX**(`url`): [`XClaim`](#xclaim) \| `null`

The post an address names: `/{handle}/status/{id}`, `/i/status/{id}` or
`/i/web/status/{id}`, with anything after the id (such as `/photo/1`);
null for any other address.

#### Parameters

##### url

`URL`

#### Returns

[`XClaim`](#xclaim) \| `null`
