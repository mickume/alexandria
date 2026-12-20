/**
 * The request the "Add to Alexandria" Shortcut sends from the iPad's share
 * sheet (docs/ios-shortcut.md), and the fields of the answers it reads: a
 * token, a JSON body with `url`, no Origin and no cookie. The Shortcut shows
 * "Added to Alexandria" for `status` "added", "Already in your library" for
 * "boosted", and otherwise the answer's `error` and `message`.
 */
import { describe, expect, it } from 'vitest';
import { api, createToken, signIn } from '../test/helpers';

/** The Shortcut's "Get Contents of URL" action, as it is set up in the guide. */
function share(token: string, url: string) {
  return api('POST', '/api/v1/links', {
    bearer: token,
    body: { url },
    headers: { 'User-Agent': 'Shortcuts/2610 CFNetwork/3826 Darwin/24.0.0' },
  });
}

describe('the share-sheet Shortcut’s request', () => {
  it('adds a shared page, and boosts it when it is shared again', async () => {
    const user = await signIn();
    const { secret } = await createToken(user, 'Shortcut on iPad');

    const first = await share(secret, 'https://news.example/article?utm_source=share');
    expect(first.status).toBe(201);
    expect(first.json.status).toBe('added');
    expect(first.json.link.url).toBe('https://news.example/article');

    const again = await share(secret, 'https://news.example/article');
    expect(again.status).toBe(200);
    expect(again.json.status).toBe('boosted');
    expect(again.json.link.id).toBe(first.json.link.id);
  });

  it('answers with an error and a message for an address it cannot add', async () => {
    const user = await signIn();
    const { secret } = await createToken(user);
    const r = await share(secret, 'http://192.168.1.10/admin');
    expect(r.status).toBe(400);
    expect(r.json.error).toBe('invalid_url');
    expect(typeof r.json.message).toBe('string');
  });

  it('answers unauthorized for a token that is unknown or revoked', async () => {
    const r = await share('alx_not-a-token', 'https://news.example/article');
    expect(r.status).toBe(401);
    expect(r.json).toEqual({ error: 'unauthorized' });
  });
});
