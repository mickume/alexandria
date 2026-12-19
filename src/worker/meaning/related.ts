/**
 * Related links: the owner's other links nearest in meaning to one link,
 * worked out when they are asked for. GET /api/v1/links/{id}/related returns them.
 */
import { Hono } from 'hono';
import { notFound, refusal } from '../api/errors';
import type { AppEnv, Env } from '../env';
import { getLink, toView, type LinkRow } from '../links/store';
import { MeaningUnavailable, nearestPassages } from './passages';

/** The most related links returned. */
export const RELATED_LINKS = 5;

/**
 * The similarity (cosine) a link's metadata must reach against the link's own
 * metadata for the link to count as related: stricter than the threshold of
 * search, because bge-m3 scores two unrelated texts of one language at up to
 * about 0.6. Provisional (ADR 06).
 */
export const RELATED_SIMILARITY_THRESHOLD = 0.7;

/**
 * The similarity a link's metadata must reach to be shown as loosely related
 * when no link reaches RELATED_SIMILARITY_THRESHOLD: the top of the band in
 * which bge-m3 scores unrelated texts, so the links it lets through are
 * worth a look but marked as loose (ADR 06). Provisional.
 */
export const LOOSE_SIMILARITY_THRESHOLD = 0.6;

/** A link near in meaning to another, with the similarity of its best passage. */
export interface RelatedLink {
  id: string;
  score: number;
}

/** The related links of a link, and whether they are only loosely related. */
export interface Related {
  links: RelatedLink[];
  /** True when no link reached RELATED_SIMILARITY_THRESHOLD and `links` reach only the loose one. */
  loose: boolean;
}

/**
 * The user's links nearest in meaning to the link, best first: at most
 * RELATED_LINKS, expired links left out, each scoring at least
 * RELATED_SIMILARITY_THRESHOLD; or, when none does, those scoring at least
 * LOOSE_SIMILARITY_THRESHOLD, marked loose. The link's first passage, which
 * holds its title, summary, topic, tags and note, is matched against the
 * passages cut from the other links' metadata only, never their reader text
 * (ADR 06); a link not yet indexed has no first passage, and no related
 * links. One query serves both thresholds. Throws MeaningUnavailable.
 */
export async function findRelated(env: Env, userId: string, linkId: string): Promise<Related> {
  const first = await env.DB.prepare(
    `SELECT text FROM link_passages WHERE link_id = ? AND user_id = ? AND position = 0
     ORDER BY version DESC LIMIT 1`,
  )
    .bind(linkId, userId)
    .first<{ text: string }>();
  if (!first) return { links: [], loose: false };
  // One passage per link; the link itself is among them, so ask for one more.
  const passages = await nearestPassages(env, userId, first.text, {}, RELATED_LINKS + 1, {
    perLink: 1,
    threshold: LOOSE_SIMILARITY_THRESHOLD,
    kind: 'metadata',
  });
  const found = passages
    .filter((p) => p.link_id !== linkId)
    .slice(0, RELATED_LINKS)
    .map((p) => ({ id: p.link_id, score: p.score }));
  // Best first: the close links, when there are any, come before every loose one.
  const close = found.filter((l) => l.score >= RELATED_SIMILARITY_THRESHOLD);
  return close.length > 0 || found.length === 0
    ? { links: close, loose: false }
    : { links: found, loose: true };
}

/** GET /api/v1/links/{id}/related. */
export const relatedRoutes = new Hono<AppEnv>();

relatedRoutes.get('/:id/related', async (c) => {
  const userId = c.get('user').id;
  const id = c.req.param('id');
  if (!(await getLink(c.env.DB, userId, id))) return notFound(c);
  let related: Related;
  try {
    related = await findRelated(c.env, userId, id);
  } catch (err) {
    if (!(err instanceof MeaningUnavailable)) throw err;
    console.error('search by meaning is unavailable', err);
    return refusal(c, 503, 'search_unavailable', 'search by meaning is unavailable, try again');
  }
  const rows = related.links.length
    ? (
        await c.env.DB.prepare(
          'SELECT * FROM link_views WHERE user_id = ? AND id IN (SELECT value FROM json_each(?))',
        )
          .bind(userId, JSON.stringify(related.links.map((r) => r.id)))
          .all<LinkRow>()
      ).results
    : [];
  const byId = new Map(rows.map((row) => [row.id, row]));
  return c.json({
    items: related.links.flatMap((r) => {
      const row = byId.get(r.id);
      return row ? [{ ...toView(row), score: r.score }] : [];
    }),
    loose: related.loose,
  });
});
