# Adding links from the share sheet (iPad, iPhone, Mac)

An Apple Shortcut named **Add to Alexandria** puts Alexandria in the share
sheet: in Safari (or any app that shares a link), tap the share icon, then
**Add to Alexandria**, and the page is in your library. A notification says
"Added to Alexandria" or "Already in your library".

The Shortcut sends the address to `POST /api/v1/links` with a personal access
token, exactly as pasting it into the box on the stream would: the same
normalisation, the same boost for a link already in the library, and the same
fetch and enrichment afterwards. Nothing is installed but the Shortcut, and
the Alexandria site needs no change. `src/worker/links/shortcut.test.ts` tests
the request it sends and the answers it reads.

You build the Shortcut once, by hand, in the Shortcuts app (it takes about
five minutes). Shortcuts sync through iCloud, so it then appears on your other
Apple devices too.

## 1. Create a token

1. Open your Alexandria site and go to **Settings**.
2. Under **Personal access tokens**, name a token, such as `Shortcut on iPad`,
   and press **Create token**.
3. Copy the secret (it starts with `alx_`). It is shown only once.

## 2. Build the Shortcut

In the **Shortcuts** app, tap **+** to start a new shortcut. Tap its name at
the top, choose **Rename**, and call it `Add to Alexandria`.

Then add these actions in order (tap the search field at the bottom or side
and type the action's name):

1. **Make it a share-sheet shortcut.** Open the shortcut's details (the **ⓘ**
   button, or the menu under its name, then **Details**) and turn on **Show in
   Share Sheet**. A first action appears: *Receive **Any** input from Share
   Sheet*.
   - Tap **Any**, choose **Clear**, then select only **URLs** and **Safari
     web pages**.
   - Set *If there's no input* to **Get Clipboard**. That way, running the
     shortcut on its own adds the address you copied.
2. **Get URLs from Input**, with *Shortcut Input* as its input.
3. **Get Item from List**: *Get **First Item** from **URLs***.
4. **Get Contents of URL.**
   - **URL**: `https://<your Alexandria site>/api/v1/links`, for example
     `https://links.example.com/api/v1/links`.
   - Tap the arrow (**Show More**), then:
     - **Method**: `POST`.
     - **Headers**: add one, with key `Authorization` and value
       `Bearer alx_…` (the word `Bearer`, a space, then the whole token).
     - **Request Body**: `JSON`. Add a field of type **Text** with key `url`,
       and for its value choose the variable **Item from List**.
5. **Get Dictionary Value**: *Get **Value** for `status` in **Contents of
   URL***.
6. **If**: *If **Dictionary Value** **is** `added`*.
   - Inside it: **Show Notification** with the text `Added to Alexandria`.
   - Under **Otherwise**, add another **If**: *If **Dictionary Value** **is**
     `boosted`*.
     - Inside it: **Show Notification** with `Already in your library`.
     - Under its **Otherwise**: **Show Alert** with the text
       `Alexandria could not add it:`, followed by the variable **Contents of
       URL**. The alert then shows Alexandria's answer (see
       [When it fails](#when-it-fails)).

Tap **Done**.

## 3. Use it

1. In Safari, open a page and tap the share icon (the square with an arrow).
2. Tap **Add to Alexandria**. If it is not in the row of apps or the list of
   actions, scroll to **Edit Actions…** at the bottom of the share sheet and
   add it to your favourites, so that it stays at the top.
3. The first time, Shortcuts asks whether *Add to Alexandria* may connect to
   your site: choose **Always Allow**.

The link appears at the top of your stream, and gains its title and summary
once Alexandria has fetched and read the page.

## When it fails

Without a connection, or when the site cannot be reached, Shortcuts shows its
own error and stops; nothing is added. Otherwise the alert shows Alexandria's
answer:

| The alert shows | Meaning |
|---|---|
| `{"error":"unauthorized"}` | The token is wrong or was revoked. Create a new one and put it in the `Authorization` header. |
| `{"error":"invalid_url", …, "message": …}` | Alexandria does not add this address, such as a page on your home network or one that is not `http` or `https`. |
| `{"error":"library_full", "message":"library full (20,000 links)"}` | The library holds the most links it can; delete or archive some first. |
| `{"error":"rate_limited"}` | More than 600 requests in a minute were made with your account; try again shortly. |

## Keep the token safe

The token is stored inside the Shortcut, in plain text, and works for the
whole API. Do not share the Shortcut with others (an iCloud link to it carries
the token). If a device is lost, revoke the token under **Settings** on your
Alexandria site; the Shortcut then fails with `unauthorized` until you give it
a new one.

## Not covered

- Choosing a workspace or writing a note while adding: the Shortcut sends the
  address only. (A note could be added with a second request,
  `PATCH /api/v1/links/{id}` with `{"note": "…"}`; see [api.md](api.md).)
- A Safari toolbar button: [PRD 10](prd/10-add-the-current-page-from-safari.md)
  describes a Safari extension for that, which is not built.
