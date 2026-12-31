# web/components/WorkspacePicker

## Functions

### WorkspaceMenu()

> **WorkspaceMenu**(`__namedParameters`): `string` \| `number` \| `bigint` \| `boolean` \| `Element` \| `Iterable`\<`ReactNode`, `any`, `any`\> \| `Promise`\<`AwaitedReactNode`\> \| `null` \| `undefined`

The items of a card's menu with 'Add to workspace' among them: `children`
places that item, and choosing it shows the workspaces in the menu's place,
once they are loaded, with Back to return. Not a submenu: a submenu opens
and closes on the pointer's hovering, which an iPad’s Pencil cannot work.

#### Parameters

##### \_\_namedParameters

`Picking` & `object`

#### Returns

`string` \| `number` \| `bigint` \| `boolean` \| `Element` \| `Iterable`\<`ReactNode`, `any`, `any`\> \| `Promise`\<`AwaitedReactNode`\> \| `null` \| `undefined`

***

### WorkspacePicker()

> **WorkspacePicker**(`__namedParameters`): `Element`

'Add to workspace' in the action list of a link's detail page: a button with the workspaces in a menu under it.

#### Parameters

##### \_\_namedParameters

`Picking` & `object`

#### Returns

`Element`
