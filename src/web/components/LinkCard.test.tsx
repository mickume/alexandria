import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { Link } from '../api';
import { Toaster } from '@/components/ui/sonner';
import { FakeApi, installFakeApi, makeLink, openMenu } from '../test/helpers';
import { LinkCard } from './LinkCard';

const link: Link = makeLink({
  id: 'abc',
  url: 'https://example.com/a',
  original_url: 'https://example.com/a?utm_source=x',
  host: 'example.com',
  title: 'example.com',
});

const noop = () => undefined;

/** Opens the card's More actions menu, where the less frequent actions are. */
async function moreActions() {
  openMenu(screen.getByRole('button', { name: 'More actions' }));
}

describe('a card’s links to the site', () => {
  it('open the site in a new tab from the title, the address and Open', () => {
    const l = makeLink({ id: 'abc', host: 'example.com', title: 'An Article' });
    render(<LinkCard link={l} actions={{ onPin: noop, onUnpin: noop, onDelete: noop }} />);
    for (const name of ['An Article', 'example.com', 'Open']) {
      const a = screen.getByRole('link', { name });
      expect(a.getAttribute('href'), name).toBe('/api/v1/links/abc/open');
      expect(a.getAttribute('target'), name).toBe('_blank');
      expect(a.getAttribute('rel'), name).toContain('noopener');
    }
  });
});

describe('a card’s Copy link', () => {
  it.each([
    { clipboard: 'takes', write: () => Promise.resolve(), said: 'link copied' },
    {
      clipboard: 'refuses',
      write: () => Promise.reject(new Error('denied')),
      said: 'could not copy the link',
    },
  ])('says “$said” when the clipboard $clipboard the address', async ({ write, said }) => {
    const writeText = vi.fn(write);
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    try {
      render(
        <>
          <LinkCard link={link} actions={{ onPin: noop, onUnpin: noop, onDelete: noop }} />
          <Toaster />
        </>,
      );
      fireEvent.click(screen.getByRole('button', { name: 'Copy link' }));
      expect(await screen.findByText(said)).toBeTruthy();
      expect(writeText).toHaveBeenCalledExactlyOnceWith('https://example.com/a');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('a card’s More actions menu', () => {
  const stored = makeLink({ id: 'abc', state: 'active', has_snapshot: true, title: 'Stored' });
  const actions = {
    onPin: noop,
    onUnpin: noop,
    onDelete: noop,
    onArchive: noop,
    onUnarchive: noop,
  };

  it('keeps Open, Read and Pin on the card and the rest behind it', async () => {
    render(<LinkCard link={stored} actions={actions} />);
    expect(screen.getByRole('link', { name: 'Open' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Read' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Pin' })).toBeTruthy();
    const trigger = screen.getByRole('button', { name: 'More actions' });
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('menuitem')).toBeNull();

    await moreActions();
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    for (const name of ['Refresh', 'Add to workspace', 'Delete']) {
      expect(screen.getByRole('menuitem', { name }), name).toBeTruthy();
    }
    expect(screen.getByRole('menuitem', { name: 'Archive' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Details' }).getAttribute('href')).toBe(
      '/links/abc',
    );
    expect(screen.getByRole('menuitem', { name: 'Retake snapshot' })).toBeTruthy();
  });

  it.each([
    { state: 'active', archived: false },
    { state: 'archived', archived: true },
  ])(
    'shows an $state card dimmed: $archived, with Unarchive in place of Pin when archived',
    async ({ state, archived }) => {
      const archive = vi.fn();
      const unarchive = vi.fn();
      const link = makeLink({ id: 'k', title: 'Kept', state, points: archived ? null : 60 });
      const { container } = render(
        <LinkCard
          link={link}
          actions={{ ...actions, onArchive: archive, onUnarchive: unarchive }}
        />,
      );
      expect(container.querySelector('article')!.classList.contains('archived')).toBe(archived);
      expect(screen.queryByRole('button', { name: 'Pin' }) !== null).toBe(!archived);
      expect(screen.queryByRole('button', { name: 'Unarchive' }) !== null).toBe(archived);
      await moreActions();
      expect(screen.queryByRole('menuitem', { name: 'Archive' }) !== null).toBe(!archived);
      if (archived) {
        // The card is out of reach while its menu is open: close it first.
        fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
        await act(async () => (await screen.findByRole('button', { name: 'Unarchive' })).click());
        expect(unarchive).toHaveBeenCalledWith(link);
      } else {
        await act(async () => screen.getByRole('menuitem', { name: 'Archive' }).click());
        expect(archive).toHaveBeenCalledWith(link);
      }
    },
  );

  it('closes on Escape, giving the focus back to its button', async () => {
    render(<LinkCard link={stored} actions={actions} />);
    await moreActions();
    fireEvent.keyDown(screen.getByRole('menuitem', { name: 'Delete' }), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'More actions' }));
  });

  it('closes once an action is chosen', async () => {
    let deleted = 0;
    render(<LinkCard link={stored} actions={{ ...actions, onDelete: () => (deleted += 1) }} />);
    await moreActions();
    await act(async () => screen.getByRole('menuitem', { name: 'Delete' }).click());
    expect(deleted).toBe(1);
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
  });
});

describe('refreshing from a card', () => {
  it('sends one refresh, shows the card as refreshing, and says when it was refreshed recently', async () => {
    const api = installFakeApi(
      new FakeApi().on('POST', '/api/v1/links/abc/refresh', {
        status: 202,
        body: { status: 'queued' },
      }),
    );
    const card = (
      <>
        <LinkCard link={link} actions={{ onPin: noop, onUnpin: noop, onDelete: noop }} />
        <Toaster />
      </>
    );
    const { unmount } = render(card);
    await moreActions();
    await act(async () => screen.getByRole('menuitem', { name: 'Refresh' }).click());
    expect(api.sent('POST', '/api/v1/links/abc/refresh')).toHaveLength(1);
    expect(await screen.findByText('refreshing…')).toBeTruthy();
    unmount();

    installFakeApi(
      new FakeApi().on('POST', '/api/v1/links/abc/refresh', {
        status: 429,
        headers: { 'Retry-After': '360' },
        body: { error: 'refreshed_recently', message: 'already refreshed recently' },
      }),
    );
    render(card);
    await moreActions();
    await act(async () => screen.getByRole('menuitem', { name: 'Refresh' }).click());
    expect(await screen.findByText('already refreshed recently')).toBeTruthy();
  });
});

describe('taking a snapshot from a card', () => {
  function cardOf(l: Link, onChanged: (l: Link) => void = noop) {
    return (
      <>
        <LinkCard link={l} actions={{ onPin: noop, onUnpin: noop, onDelete: noop, onChanged }} />
        <Toaster />
      </>
    );
  }

  it('asks for one and shows the card as taking it', async () => {
    const api = installFakeApi(
      new FakeApi().on('POST', '/api/v1/links/abc/snapshot', {
        status: 202,
        body: { status: 'queued' },
      }),
    );
    const changed = vi.fn();
    render(cardOf(link, changed));
    await moreActions();
    await act(async () => screen.getByRole('menuitem', { name: 'Take snapshot' }).click());
    expect(api.sent('POST', '/api/v1/links/abc/snapshot')).toHaveLength(1);
    expect(await screen.findByText('Taking a snapshot…')).toBeTruthy();
    expect(changed).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'abc', snapshot_requested_at: expect.any(String) }),
    );
  });

  it.each([
    {
      status: 429,
      headers: { 'Retry-After': '360' } as Record<string, string>,
      body: { error: 'snapshot_recent', message: 'a snapshot was taken recently' },
      said: 'A snapshot was taken recently; try again in 6 minutes.',
    },
    {
      status: 503,
      headers: {} as Record<string, string>,
      body: { error: 'unavailable', message: 'the snapshot could not be queued' },
      said: 'The snapshot could not be queued.',
    },
  ])('says why it was refused with $status', async ({ status, headers, body, said }) => {
    installFakeApi(
      new FakeApi().on('POST', '/api/v1/links/abc/snapshot', { status, headers, body }),
    );
    render(cardOf(link));
    await moreActions();
    await act(async () => screen.getByRole('menuitem', { name: 'Take snapshot' }).click());
    expect(await screen.findByText(said)).toBeTruthy();
  });

  it('asks every 5 seconds until the snapshot is taken, then shows Read', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const taking = makeLink({
        id: 'abc',
        state: 'active',
        snapshot_requested_at: '2026-01-01T00:00:00.000Z',
      });
      const done = { ...taking, snapshot_requested_at: null, has_snapshot: true };
      const api = installFakeApi(
        new FakeApi().on('GET', '/api/v1/links/abc', { status: 200, body: done }),
      );
      function Holder() {
        const [l, setL] = useState<Link>(taking);
        return cardOf(l, setL);
      }
      render(<Holder />);
      expect(screen.getByText('Taking a snapshot…')).toBeTruthy();
      expect(screen.queryByRole('link', { name: 'Read' })).toBeNull();
      await act(async () => vi.advanceTimersByTime(5_000));
      expect(api.sent('GET', '/api/v1/links/abc')).toHaveLength(1);
      expect(await screen.findByRole('link', { name: 'Read' })).toBeTruthy();
      expect(screen.queryByText('Taking a snapshot…')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows why the last snapshot failed', () => {
    render(cardOf(makeLink({ id: 'abc', snapshot_error: 'no readable content' })));
    expect(screen.getByText('Snapshot failed: no readable content')).toBeTruthy();
  });
});

describe('a card’s fetch results', () => {
  it.each([
    {
      label: 'a fetched article',
      link: makeLink({
        id: 'art',
        state: 'active',
        title: 'An Article',
        favicon_url: 'https://art.example/i.png',
        has_snapshot: true,
        content_kind: 'html',
      }),
      texts: ['An Article'],
      read: true,
      favicon: true,
    },
    {
      label: 'a pinned link, with a pin for its icon',
      link: makeLink({
        id: 'pin',
        state: 'active',
        pinned: true,
        pin_position: 1,
        favicon_url: 'https://art.example/i.png',
      }),
      texts: [],
      roles: ['Pinned'],
      read: false,
    },
    {
      label: 'an unreachable link',
      link: makeLink({ id: 'un', state: 'unreachable', state_reason: 'timed out' }),
      texts: ['unreachable: timed out'],
      read: false,
    },
    {
      label: 'something that is not a web page',
      link: makeLink({
        id: 'img',
        state: 'active',
        content_kind: 'other',
        notes: ['not a web page (image/png)'],
      }),
      texts: ['not a web page (image/png)'],
      read: false,
    },
    {
      label: 'a PDF without text',
      link: makeLink({
        id: 'pdf',
        state: 'active',
        content_kind: 'pdf',
        has_snapshot: true,
        notes: ['no text in this PDF'],
      }),
      texts: ['no text in this PDF'],
      read: true,
    },
    {
      label: 'a repository retrieved through GitHub’s API, with its card facts only',
      link: makeLink({
        id: 'repo',
        state: 'active',
        host: 'github.com',
        title: 'widget: Widgets for everyone',
        site: {
          retriever: 'github',
          kind: 'repository',
          retrieved_at: '2026-09-01T10:00:00.000Z',
          facts: [
            { key: 'stars', label: 'Stars', value: '12.3k', card: true },
            { key: 'language', label: 'Language', value: 'TypeScript', card: true },
            { key: 'owner', label: 'Owner', value: 'acme-owner', card: false },
          ],
        },
      }),
      texts: ['★ 12.3k', 'TypeScript'],
      absent: ['acme-owner'],
      read: false,
    },
  ])('shows $label as it is', async ({ link: l, texts, absent, roles, read, favicon }) => {
    const { container } = render(
      <LinkCard link={l} actions={{ onPin: noop, onUnpin: noop, onDelete: noop }} />,
    );
    for (const text of texts) expect(screen.getByText(text)).toBeTruthy();
    for (const text of absent ?? []) expect(screen.queryByText(text)).toBe(null);
    for (const name of roles ?? []) expect(screen.getByRole('img', { name })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Read' }) !== null).toBe(read);
    if (read) {
      expect(screen.getByRole('link', { name: 'Read' }).getAttribute('href')).toBe(
        `/links/${l.id}/read`,
      );
    }
    await moreActions();
    const take = read ? 'Retake snapshot' : 'Take snapshot';
    expect(screen.getByRole('menuitem', { name: take })).toBeTruthy();
    expect(container.querySelector('img.favicon') !== null).toBe(favicon === true);
  });
});

describe('an enriched card', () => {
  it('shows the summary in one line that expands, a chip per tag, and the topic', () => {
    const summary = Array.from({ length: 60 }, (_, i) => `word${i}`).join(' ');
    const l = makeLink({
      id: 'rich',
      state: 'active',
      summary,
      tags: ['rust', 'wasm', 'performance'],
      topic: 'Testing',
      topic_path: ['Software engineering', 'Testing'],
      enrichment_status: 'enriched',
    });
    render(<LinkCard link={l} actions={{ onPin: noop, onUnpin: noop, onDelete: noop }} />);
    const text = screen.getByText(summary);
    expect(text.classList.contains('clamped')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'more' }));
    expect(screen.getByText(summary).classList.contains('clamped')).toBe(false);
    const chips = screen.getAllByRole('listitem').map((li) => li.textContent);
    expect(chips).toEqual(['rust', 'wasm', 'performance']);
    const topic = screen.getByRole('link', { name: 'Testing' });
    expect(topic.getAttribute('title')).toBe('Software engineering › Testing');
    expect(topic.getAttribute('href')).toBe(`/search?q=${encodeURIComponent('topic:Testing')}`);
  });

  it.each([
    { label: 'topic', name: 'Machine learning', search: 'topic:"Machine learning"' },
    { label: 'tag', name: 'wasm', search: 'tag:wasm' },
  ])(
    'opens the search for the links of its $label when the chip is clicked',
    ({ name, search }) => {
      const l = makeLink({
        id: 'rich',
        tags: ['rust', 'wasm'],
        topic: 'Machine learning',
        topic_path: ['Machine learning'],
      });
      render(<LinkCard link={l} actions={{ onPin: noop, onUnpin: noop, onDelete: noop }} />);

      const chip = screen.getByRole('link', { name });
      expect(chip.getAttribute('href')).toBe(`/search?q=${encodeURIComponent(search)}`);
      fireEvent.click(chip);

      expect(window.location.pathname + window.location.search).toBe(
        `/search?q=${encodeURIComponent(search)}`,
      );
    },
  );
});

describe('a card whose enrichment failed', () => {
  it('says so and re-runs the enrichment on request', async () => {
    const api = installFakeApi(
      new FakeApi().on('POST', '/api/v1/links/bad/enrich', {
        status: 202,
        body: { status: 'queued' },
      }),
    );
    const l = makeLink({
      id: 'bad',
      state: 'active',
      enrichment_status: 'failed',
      enrichment_reason: 'internal error',
    });
    render(<LinkCard link={l} actions={{ onPin: noop, onUnpin: noop, onDelete: noop }} />);
    expect(screen.getByText('enrichment failed')).toBeTruthy();
    await act(async () => screen.getByRole('button', { name: 're-run enrichment' }).click());
    expect(api.sent('POST', '/api/v1/links/bad/enrich')).toHaveLength(1);
    expect(screen.getByText('queued for enrichment')).toBeTruthy();
  });
});

describe('adding a link to a workspace from its card', () => {
  /** A card whose page keeps the link as the card reports it changed. */
  function Holder({ link: initial }: { link: Link }) {
    const [shown, setShown] = useState(initial);
    return (
      <LinkCard
        link={shown}
        actions={{ onPin: noop, onUnpin: noop, onDelete: noop, onChanged: setShown }}
      />
    );
  }

  it('offers the workspaces, marks those holding the link, and adds it to another', async () => {
    const api = installFakeApi(
      new FakeApi()
        .on('GET', '/api/v1/workspaces', {
          status: 200,
          body: {
            items: [
              {
                id: 'A',
                name: 'A',
                description: '',
                link_count: 1,
                created_at: '2026-01-01T00:00:00.000Z',
              },
              {
                id: 'b',
                name: 'b',
                description: '',
                link_count: 0,
                created_at: '2026-01-01T00:00:00.000Z',
              },
            ],
            next_cursor: null,
          },
        })
        .on('POST', '/api/v1/workspaces/b/links', {
          status: 201,
          body: { workspace_id: 'b', link_id: 'in-a', position: 1 },
        })
        .on('GET', '/api/v1/links/in-a', {
          status: 200,
          body: makeLink({
            id: 'in-a',
            state: 'active',
            workspaces: [
              { id: 'A', name: 'A' },
              { id: 'b', name: 'b' },
            ],
          }),
        }),
    );
    const l = makeLink({ id: 'in-a', state: 'active', workspaces: [{ id: 'A', name: 'A' }] });
    render(<Holder link={l} />);
    await moreActions();
    await act(async () => screen.getByRole('menuitem', { name: 'Add to workspace' }).click());
    const a = await screen.findByRole('menuitemcheckbox', { name: 'A' });
    expect(a.getAttribute('aria-checked')).toBe('true');
    expect(screen.getByRole('menuitemcheckbox', { name: 'b' }).getAttribute('aria-checked')).toBe(
      'false',
    );
    await act(async () => screen.getByRole('menuitemcheckbox', { name: 'b' }).click());
    expect(api.sent('POST', '/api/v1/workspaces/b/links')).toHaveLength(1);
    expect(api.sent('POST', '/api/v1/workspaces/b/links')[0]?.body).toEqual({ link_id: 'in-a' });
    const chips = screen
      .getAllByRole('link')
      .filter((x) => x.getAttribute('href')?.startsWith('/workspaces/'));
    expect(chips.map((c) => c.textContent)).toEqual(['A', 'b']);
    await moreActions();
    await act(async () => screen.getByRole('menuitem', { name: 'Add to workspace' }).click());
    await act(async () => (await screen.findByRole('menuitemcheckbox', { name: 'A' })).click());
    expect(api.sent('POST')).toHaveLength(1);
  });

  it('keeps the menu as it is until the workspaces are loaded, and Back returns to it', async () => {
    let answer = () => {};
    const loaded = new Promise<void>((resolve) => (answer = resolve));
    installFakeApi(
      new FakeApi().on('GET', '/api/v1/workspaces', async () => {
        await loaded;
        return { status: 200, body: { items: [], next_cursor: null } };
      }),
    );
    render(<Holder link={makeLink({ id: 'k' })} />);
    await moreActions();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Add to workspace' }));
    expect(
      screen.getByRole('menuitem', { name: 'Add to workspace' }).getAttribute('aria-busy'),
    ).toBe('true');
    expect(screen.getByRole('menuitem', { name: 'Delete' })).toBeTruthy();

    await act(async () => answer());
    expect(await screen.findByRole('menuitem', { name: 'No workspaces yet.' })).toBeTruthy();
    expect(screen.queryByRole('menuitem', { name: 'Delete' })).toBeNull();

    fireEvent.click(screen.getByRole('menuitem', { name: 'Back' }));
    expect(screen.getByRole('menuitem', { name: 'Delete' })).toBeTruthy();
  });

  it('says so and keeps the menu when the workspaces cannot be loaded', async () => {
    installFakeApi(new FakeApi().on('GET', '/api/v1/workspaces', 'network-error'));
    render(
      <>
        <Holder link={makeLink({ id: 'k' })} />
        <Toaster />
      </>,
    );
    await moreActions();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Add to workspace' }));
    expect(await screen.findByText('could not load the workspaces')).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Delete' })).toBeTruthy();
  });
});

describe('a card’s note and workspaces', () => {
  it.each([
    {
      label: 'a note and two workspaces',
      note_preview: 'Hotels',
      workspaces: [
        { id: 'wa', name: 'A' },
        { id: 'wb', name: 'b' },
      ],
    },
    { label: 'neither', note_preview: null, workspaces: [] },
  ])('shows $label', ({ note_preview, workspaces }) => {
    const l = makeLink({ id: 'n', title: 'Noted', note_preview, workspaces });
    const { container } = render(
      <LinkCard link={l} actions={{ onPin: noop, onUnpin: noop, onDelete: noop }} />,
    );
    const card = container.querySelector('article')!;
    const preview = card.querySelector('.note-preview');
    if (note_preview) {
      expect(preview?.textContent).toBe(note_preview);
      expect(card.firstElementChild).toBe(preview);
    } else {
      expect(preview).toBeNull();
    }
    const chips = [...card.querySelectorAll('a')].filter((a) =>
      a.getAttribute('href')?.startsWith('/workspaces/'),
    );
    expect(chips.map((c) => [c.textContent, c.getAttribute('href')])).toEqual(
      workspaces.map((w) => [w.name, `/workspaces/${w.id}`]),
    );
  });
});

describe('a card’s decay', () => {
  it.each([
    { state: 'active', decay_note: 'expires in 42 days' },
    { state: 'pending', decay_note: 'expires today' },
    { state: 'active', decay_note: 'pinned: never expires', pinned: true },
    {
      state: 'active',
      decay_note: 'in a workspace: never expires',
      dead_since: '2027-03-01T10:00:00.000Z',
    },
  ])('shows the note "$decay_note", undimmed and without a sticky label', (overrides) => {
    const l = makeLink({ id: 'd', title: 'Decaying', ...overrides });
    const { container } = render(
      <LinkCard link={l} actions={{ onPin: noop, onUnpin: noop, onDelete: noop }} />,
    );
    const card = container.querySelector('article')!;
    expect(screen.getByText(overrides.decay_note)).toBeTruthy();
    expect(card.classList.contains('dormant')).toBe(false);
    expect(card.textContent).not.toContain('sticky');
  });
});

describe('a dead link’s card', () => {
  it.each([
    {
      label: 'a dead link',
      overrides: {
        dead_since: '2027-03-01T10:00:00.000Z',
        last_check_result: 'could not connect',
        has_snapshot: true,
      },
      dead: true,
    },
    { label: 'a live link', overrides: { has_snapshot: true }, dead: false },
  ])('shows $label as it is', ({ overrides, dead }) => {
    const l = makeLink({ id: 'gone', title: 'Gone Site', state: 'active', ...overrides });
    render(<LinkCard link={l} actions={{ onPin: noop, onUnpin: noop, onDelete: noop }} />);
    const title = screen.getByRole('link', { name: 'Gone Site' });
    expect(getComputedStyle(title).textDecoration.includes('line-through')).toBe(dead);
    expect(screen.queryByText('dead since 2027-03-01 (could not connect)') !== null).toBe(dead);
    expect(screen.getByRole('link', { name: 'Read' })).toBeTruthy();
  });
});
