/**
 * The X retriever: a post's page (x.com or twitter.com) is retrieved through
 * FxTwitter's API (X_API_URL), which reads X for it and needs no key. X's
 * own API is paid, and X's pages are rendered by script, so a page fetch
 * learns next to nothing. With X_API_URL empty it claims nothing.
 */
import { callApi, parseJson, type ApiRules } from './api';
import { compactCount, describe, facts } from './facts';
import type { Retriever } from './retriever';

/** A post, by its id. */
export interface XClaim {
  id: string;
}

const POST_ID = /^\d{1,25}$/;

/**
 * The post an address names: `/{handle}/status/{id}`, `/i/status/{id}` or
 * `/i/web/status/{id}`, with anything after the id (such as `/photo/1`);
 * null for any other address.
 */
export function claimX(url: URL): XClaim | null {
  const segments = url.pathname.split('/').filter(Boolean);
  const at = segments[0] === 'i' && segments[1] === 'web' ? 2 : 1;
  const [section, id] = [segments[at], segments[at + 1]];
  if ((section !== 'status' && section !== 'statuses') || !id || !POST_ID.test(id)) return null;
  return { id };
}

/** FxTwitter answers 401 for a protected post, and 404 for one deleted or suspended. */
const RULES: ApiRules = {
  notFound: (status) => status === 401,
};

/** The longest snippet of a post's text that its title carries. */
export const TITLE_SNIPPET = 100;

type Json = Record<string, unknown>;

function isObject(v: unknown): v is Json {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function str(v: unknown): string | null {
  return typeof v === 'string' && v.trim() ? v.trim() : null;
}

function count(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null;
}

/** "1 like", "12.3k likes"; null for no count. */
function counted(n: number | null, one: string, many: string): string | null {
  return n === null ? null : `${compactCount(n)} ${n === 1 ? one : many}`;
}

/** The first `TITLE_SNIPPET` characters of `text`, whitespace collapsed, cut at a word with "…". */
function snippet(text: string): string {
  const collapsed = text.replace(/\s+/g, ' ').trim();
  if (collapsed.length <= TITLE_SNIPPET) return collapsed;
  const head = collapsed.slice(0, TITLE_SNIPPET - 1);
  const space = head.lastIndexOf(' ');
  return `${(space > 0 ? head.slice(0, space) : head).trimEnd()}…`;
}

/**
 * A post's language as a language tag; null for X's codes for none or for
 * its own (`und`, `zxx`, `art`, and the `q…` codes such as `qme` for media only).
 */
function languageOf(v: unknown): string | null {
  const lang = str(v);
  if (!lang || !/^[a-z]{2,3}(-[A-Za-z0-9]+)*$/.test(lang)) return null;
  if (['und', 'zxx', 'art'].includes(lang) || lang.startsWith('q')) return null;
  return lang;
}

/** The date a post was made, `YYYY-MM-DD`, from its Unix time in seconds. */
function postedOn(status: Json): string | null {
  const seconds = count(status.created_timestamp);
  if (seconds !== null) return new Date(seconds * 1000).toISOString().slice(0, 10);
  const parsed = typeof status.created_at === 'string' ? Date.parse(status.created_at) : NaN;
  return Number.isNaN(parsed) ? null : new Date(parsed).toISOString().slice(0, 10);
}

/** What media a post carries: "2 photos, 1 video"; null for none. */
function mediaOf(media: unknown): string | null {
  if (!isObject(media)) return null;
  const items = Array.isArray(media.all)
    ? media.all
    : [
        ...(Array.isArray(media.photos) ? media.photos : []),
        ...(Array.isArray(media.videos) ? media.videos : []),
      ];
  const tally = { photo: 0, video: 0, gif: 0 };
  for (const item of items) {
    const type = isObject(item) ? item.type : null;
    if (type === 'photo' || type === 'mosaic_photo') tally.photo += 1;
    else if (type === 'video') tally.video += 1;
    else if (type === 'gif') tally.gif += 1;
  }
  const parts = [
    counted(tally.photo || null, 'photo', 'photos'),
    counted(tally.video || null, 'video', 'videos'),
    counted(tally.gif || null, 'GIF', 'GIFs'),
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : null;
}

/** `@handle` of a user object. */
function handleOf(user: unknown): string | null {
  const handle = isObject(user) ? str(user.screen_name) : null;
  return handle ? `@${handle}` : null;
}

/** "Name (@handle)", or "@handle" when the name is missing. */
function byline(author: Json, handle: string): string {
  const name = str(author.name);
  return name && name !== handle ? `${name} (@${handle})` : `@${handle}`;
}

/** An X Article's body as plain text: its blocks' text, a blank line apart. */
function articleText(article: Json): string | null {
  const content = isObject(article.content) ? article.content : null;
  const blocks = content && Array.isArray(content.blocks) ? content.blocks : [];
  const paragraphs = blocks
    .filter((b): b is Json => isObject(b) && b.type !== 'atomic')
    .map((b) => (typeof b.text === 'string' ? b.text.trim() : ''))
    .filter(Boolean);
  return paragraphs.length > 0 ? paragraphs.join('\n\n') : null;
}

/** A quoted post as the quoting post's text carries it; null for none or an unavailable one. */
function quoteText(quote: unknown): string | null {
  if (!isObject(quote) || quote.type === 'tombstone') return null;
  const text = str(quote.text);
  const author = isObject(quote.author) ? quote.author : null;
  const handle = author ? str(author.screen_name) : null;
  if (!text || !author || !handle) return null;
  return `Quoting ${byline(author, handle)}:\n${text}`;
}

/** The post's canonical address: FxTwitter's, when it is one of x.com's. */
function canonical(status: Json, handle: string, id: string): string {
  const url = str(status.url);
  if (url) {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'https:' && parsed.hostname === 'x.com') return parsed.href;
    } catch {
      // Not an address: build one.
    }
  }
  return `https://x.com/${handle}/status/${id}`;
}

export const x: Retriever<XClaim> = {
  name: 'x',
  site: 'FxTwitter',
  hosts: [
    'x.com',
    'www.x.com',
    'mobile.x.com',
    'twitter.com',
    'www.twitter.com',
    'mobile.twitter.com',
  ],
  enabled: (env) => Boolean(env.X_API_URL),
  claim: claimX,
  async retrieve(env, claim) {
    const url = `${env.X_API_URL.replace(/\/$/, '')}/2/status/${claim.id}`;
    const answer = await callApi(env, url, { Accept: 'application/json' }, RULES);
    if (!answer.ok) return answer;
    const parsed = parseJson(answer.answer.body);
    if (!isObject(parsed)) return { ok: false, failure: 'unusable answer' };
    const status = parsed.status;
    if (status === null || (isObject(status) && status.type === 'tombstone')) {
      return { ok: false, failure: 'not found' };
    }
    if (!isObject(status) || typeof status.text !== 'string') {
      return { ok: false, failure: 'unusable answer' };
    }
    const author = isObject(status.author) ? status.author : null;
    const handle = author ? str(author.screen_name) : null;
    if (!author || !handle) return { ok: false, failure: 'unusable answer' };

    const who = byline(author, handle);
    const article = isObject(status.article) ? status.article : null;
    const articleTitle = article ? str(article.title) : null;
    const postText = status.text.trim() ? status.text : null;
    const quoted = quoteText(status.quote);

    let title: string;
    let description: string | null;
    let text: string | null;
    if (article && articleTitle) {
      const body = articleText(article);
      title = articleTitle;
      description = describe(str(article.preview_text) ?? body);
      text = body ? `${articleTitle}\n\n${body}` : articleTitle;
    } else {
      title = postText ? `${who}: ${snippet(postText)}` : `${who} on X`;
      description = describe(postText);
      text = [postText, quoted].filter(Boolean).join('\n\n') || null;
    }

    const replyingTo = isObject(status.replying_to) ? str(status.replying_to.screen_name) : null;
    return {
      ok: true,
      value: {
        title,
        description,
        finalUrl: canonical(status, handle, claim.id),
        faviconUrl: 'https://x.com/favicon.ico',
        language: languageOf(status.lang),
        text,
        kind: article && articleTitle ? 'article' : 'post',
        facts: facts([
          ['likes', 'Likes', counted(count(status.likes), 'like', 'likes'), true],
          ['replies', 'Replies', counted(count(status.replies), 'reply', 'replies'), true],
          ['posted', 'Posted', postedOn(status), true],
          ['author', 'Author', who],
          ['reposts', 'Reposts', counted(count(status.reposts), 'repost', 'reposts')],
          ['views', 'Views', counted(count(status.views), 'view', 'views')],
          ['reply_to', 'Reply to', replyingTo ? `@${replyingTo}` : null],
          ['quoting', 'Quoting', handleOf(isObject(status.quote) ? status.quote.author : null)],
          ['media', 'Media', mediaOf(status.media)],
        ]),
      },
    };
  },
};
