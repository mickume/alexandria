import { describe, expect, it } from 'vitest';
import { api, deliverIndexing, signIn, type TestUser } from '../test/helpers';
import { ARTICLES, meaning, seedArticle, type Article } from '../test/meaning';

/** Seeds and indexes the articles; the links' ids, in order. */
async function indexed(user: TestUser, articles: Article[]): Promise<string[]> {
  const ids: string[] = [];
  for (const article of articles) ids.push(await seedArticle(user, article));
  const r = await deliverIndexing(ids.map((link_id) => ({ user_id: user.id, link_id })));
  expect(r.retried).toEqual([]);
  return ids;
}

const related = (user: TestUser, id: string) =>
  api('GET', `/api/v1/links/${id}/related`, { as: user.session });

describe('GET /api/v1/links/{id}/related', () => {
  it('returns the other links near in meaning, best first, without the link itself', async () => {
    const user = await signIn();
    const [alarms, queues] = await indexed(user, [
      ARTICLES.alarms,
      ARTICLES.queues,
      ARTICLES.tomatoes,
    ]);

    const r = await related(user, alarms!);

    expect(r.status).toBe(200);
    expect(r.json.items.map((i: { id: string }) => i.id)).toEqual([queues]);
    expect(r.json.items[0]).toMatchObject({ title: ARTICLES.queues.title, state: 'active' });
    expect(r.json.items[0].score).toBeGreaterThanOrEqual(0.7);
    expect(r.json.loose).toBe(false);
  });

  // The fake embedder scores two titles sharing two of the three word groups each mentions at 2/3.
  const garden = {
    url: 'https://example.com/garden-alarms',
    title: 'Durable Object alarms in the garden',
  };
  const bread = {
    url: 'https://example.com/scheduled-bread',
    title: 'Cloudflare Workers schedule bread',
  };

  it('falls back to loosely related links, marked loose, when none reaches the threshold', async () => {
    const user = await signIn();
    const [link, near] = await indexed(user, [garden, bread, ARTICLES.tomatoes]);

    const r = await related(user, link!);

    expect(r.status).toBe(200);
    expect(r.json.items.map((i: { id: string }) => i.id)).toEqual([near]);
    expect(r.json.items[0].score).toBeGreaterThanOrEqual(0.6);
    expect(r.json.items[0].score).toBeLessThan(0.7);
    expect(r.json.loose).toBe(true);
  });

  it('leaves the loosely related links out when one reaches the threshold', async () => {
    const user = await signIn();
    // Against the garden link, the alarms article scores 2/√6 (about 0.82) and bread 2/3.
    const [link, alarms] = await indexed(user, [garden, ARTICLES.alarms, bread]);

    const r = await related(user, link!);

    expect(r.json.items.map((i: { id: string }) => i.id)).toEqual([alarms]);
    expect(r.json.loose).toBe(false);
  });

  it.each([
    {
      label: 'an expired link',
      seed: async (user: TestUser) => {
        const [alarms] = await indexed(user, [
          ARTICLES.alarms,
          { ...ARTICLES.queues, state: 'expired' },
        ]);
        return alarms!;
      },
    },
    {
      label: 'a link whose reader text alone is near in meaning',
      seed: async (user: TestUser) => {
        const [alarms] = await indexed(user, [
          ARTICLES.alarms,
          { ...ARTICLES.tomatoes, text: ARTICLES.alarms.text },
        ]);
        return alarms!;
      },
    },
    {
      label: 'any link when the link is not indexed yet',
      seed: async (user: TestUser) => {
        await indexed(user, [ARTICLES.queues]);
        return seedArticle(user, ARTICLES.alarms);
      },
    },
    {
      label: 'another user’s link',
      seed: async (user: TestUser) => {
        const other = await signIn('other@example.test');
        await indexed(other, [ARTICLES.queues]);
        meaning.ignoreNamespaces = true;
        const [alarms] = await indexed(user, [ARTICLES.alarms]);
        return alarms!;
      },
    },
  ])('leaves out $label', async ({ seed }) => {
    const user = await signIn();
    const id = await seed(user);
    const r = await related(user, id);
    expect(r.status).toBe(200);
    expect(r.json.items).toEqual([]);
    expect(r.json.loose).toBe(false);
  });

  it('answers 404 for a link that is not the user’s, and 503 when the index fails', async () => {
    const user = await signIn();
    const [alarms] = await indexed(user, [ARTICLES.alarms, ARTICLES.queues]);
    expect((await related(user, 'missing')).status).toBe(404);

    meaning.fail('query');
    const r = await related(user, alarms!);
    expect(r.status).toBe(503);
    expect(r.json.error).toBe('search_unavailable');
  });
});
