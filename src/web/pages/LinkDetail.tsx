import { useEffect, useState } from 'react';
import { Link as PageLink, navigate } from '../App';
import { ApiError, links, workspaces, type Link, type LinkEvent } from '../api';
import { CheckButton } from '../components/CheckButton';
import { EditableField } from '../components/EditableField';
import { Icon } from '../components/Icon';
import { NoteEditor } from '../components/NoteEditor';
import { SiteSection } from '../components/SiteFacts';
import {
  RefreshButton,
  SiteLink,
  SnapshotButton,
  SnapshotStatus,
  TagChips,
  TopicPath,
  useSnapshotWatch,
  workspaceChipClass,
} from '../components/LinkCard';
import { WorkspacePicker } from '../components/WorkspacePicker';
import { byName, formatDate } from '../format';
import { Button } from '@/components/ui/button';
import { useConfirm } from '../confirm';

/** What the owner confirms before a link is deleted from its detail page. */
const CONFIRM_DELETE = {
  title: 'Delete this link for good?',
  description: 'Its note and its saved copy go with it.',
  action: 'Delete link',
};

/**
 * How one history event reads: "Opened", "Fetched", "Fetch failed: HTTP 503",
 * "Snapshot taken" or "Snapshot failed: no readable content".
 */
function eventLabel(event: LinkEvent): string {
  if (event.kind === 'use') return 'Opened';
  const what = event.kind === 'snapshot' ? 'Snapshot' : 'Fetch';
  if (event.outcome === 'ok') {
    if (event.kind === 'snapshot') return 'Snapshot taken';
    // A fetch that succeeded can still say why: its site's API could not answer, say.
    return event.reason ? `Fetched (${event.reason})` : 'Fetched';
  }
  return `${what} failed: ${event.reason ?? 'unknown error'}`;
}

const DAY_MS = 86_400_000;

/** Stands in for the link while it loads, so that hooks run in the same order. */
const PLACEHOLDER = { id: '', snapshot_requested_at: null } as unknown as Link;

/**
 * How long the link has left, as the API's decay note reckons it: a pinned
 * link, an archived one or one in a workspace never expires, an expired one is removed on its
 * removal date, and any other expires once its points, a day each, run out.
 */
function daysLeft(link: Link, now: number = Date.now()): string {
  const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;
  if (link.state === 'expired' && link.removal_at) {
    const left = Math.max(0, Math.ceil((Date.parse(link.removal_at) - now) / DAY_MS));
    return `expired: removed in ${days(left)}`;
  }
  if (link.points === null) return 'never expires: archived';
  if (link.pinned) return 'never expires: pinned';
  if (link.workspaces.length > 0) return 'never expires: in a workspace';
  if (link.points <= 0) return 'expires today';
  return `${days(link.points)} left`;
}

/** What is known about the link: its addresses, the fetch's answer, its state and notes. */
function Facts({ link }: { link: Link }) {
  return (
    <dl className="facts">
      <dt>Original URL</dt>
      <dd>{link.original_url}</dd>
      <dt>URL</dt>
      <dd>{link.url}</dd>
      {link.final_url && (
        <>
          <dt>Final URL</dt>
          <dd>{link.final_url}</dd>
        </>
      )}
      {link.http_status !== null && (
        <>
          <dt>Response</dt>
          <dd>HTTP {link.http_status}</dd>
        </>
      )}
      <dt>State</dt>
      <dd>
        {link.state}
        {link.state_reason && `: ${link.state_reason}`}
      </dd>
      {link.notes.length > 0 && (
        <>
          <dt>Notes</dt>
          <dd>
            {link.notes.map((note) => (
              <span key={note} className="note">
                {note}
              </span>
            ))}
          </dd>
        </>
      )}
    </dl>
  );
}

/**
 * The links nearest in meaning to this one ("similar links"), each with its
 * likeness and opening its own detail page, under a notice when none is close
 * and they are only loosely similar. The section is always there: it says so
 * while they load, when there are none, and when they cannot be worked out.
 */
function RelatedLinks({ id }: { id: string }) {
  const [related, setRelated] = useState<
    { items: (Link & { score: number })[]; loose: boolean } | 'loading' | 'failed'
  >('loading');

  useEffect(() => {
    let live = true;
    links
      .related(id)
      .then((r) => live && setRelated({ items: r.items, loose: r.loose === true }))
      .catch(() => live && setRelated('failed'));
    return () => {
      live = false;
    };
  }, [id]);

  return (
    <>
      <hr />
      <section aria-labelledby="related-heading">
        <h2 id="related-heading">Similar links</h2>
        {related === 'loading' ? (
          <p className="muted">Looking for similar links…</p>
        ) : related === 'failed' ? (
          <p className="muted">Similar links can’t be worked out right now.</p>
        ) : related.items.length === 0 ? (
          <p className="muted">Nothing in your library is near this link yet.</p>
        ) : (
          <>
            {related.loose && (
              <p className="notice" role="status">
                Nothing in your library is closely similar to this link; these links are only
                loosely similar.
              </p>
            )}
            <ul className="related-links" aria-label="Similar links">
              {related.items.map((r) => (
                <li key={r.id}>
                  <PageLink to={`/links/${r.id}`}>{r.title}</PageLink>
                  <span className="muted">{r.host}</span>
                  <span className="muted">{Math.round(r.score * 100)}% similar</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </>
  );
}

/**
 * The side column of a link's detail page: its tags, topic and workspaces
 * (each workspace can be left), then the actions: refresh, check, pin or
 * unpin (unarchive, for an archived link), add to a workspace, archive, and
 * delete after a confirmation, which leaves for the stream.
 */
function Sidebar({ link, onChange }: { link: Link; onChange: (link: Link) => void }) {
  const [failure, setFailure] = useState<string | null>(null);

  async function act(what: string, run: () => Promise<void>) {
    setFailure(null);
    try {
      await run();
    } catch (err) {
      setFailure(err instanceof ApiError ? err.message : `could not ${what}, try again`);
    }
  }

  const archived = link.state === 'archived';
  const toggleArchive = () =>
    act(archived ? 'unarchive' : 'archive', async () =>
      onChange(await (archived ? links.unarchive(link.id) : links.archive(link.id))),
    );

  const togglePin = () =>
    act(link.pinned ? 'unpin' : 'pin', async () => {
      // The pin routes answer as a list does, without the note: keep the one shown.
      const pinned = await (link.pinned ? links.unpin(link.id) : links.pin(link.id));
      onChange({ ...pinned, note: link.note });
    });

  const leave = (workspace: { id: string; name: string }) =>
    act('remove the link from the workspace', async () => {
      await workspaces.removeLink(workspace.id, link.id);
      onChange({ ...link, workspaces: link.workspaces.filter((w) => w.id !== workspace.id) });
    });

  const confirm = useConfirm();
  const remove = async () => {
    if (!(await confirm(CONFIRM_DELETE))) return;
    await act('delete', async () => {
      await links.remove(link.id);
      navigate('/');
    });
  };

  return (
    <aside className="detail-side" aria-label="About this link">
      <EditableField link={link} field="tags" onSaved={onChange}>
        {link.tags.length > 0 && <TagChips tags={link.tags} />}
      </EditableField>
      <EditableField link={link} field="topic" onSaved={onChange}>
        {link.topic_path.length > 0 && <TopicPath path={link.topic_path} />}
      </EditableField>
      <section className="field" aria-labelledby="workspaces-heading">
        <h2 id="workspaces-heading" className="field-head">
          Workspaces
        </h2>
        {link.workspaces.length === 0 ? (
          <span className="muted">none</span>
        ) : (
          <ul className="detail-workspaces" aria-label="Workspaces">
            {link.workspaces.map((w) => (
              <li key={w.id}>
                <PageLink to={`/workspaces/${w.id}`} className={workspaceChipClass}>
                  {w.name}
                </PageLink>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove from ${w.name}`}
                  onClick={() => void leave(w)}
                >
                  <Icon name="close" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <div className="detail-actions" role="group" aria-label="Actions">
        {link.has_snapshot && (
          <PageLink to={`/links/${link.id}/read`} className="action-item">
            <Icon name="read" />
            Read
          </PageLink>
        )}
        <SnapshotButton
          link={link}
          look="action"
          icon={<Icon name="snapshot" />}
          onRequested={onChange}
        />
        <RefreshButton link={link} look="action" icon={<Icon name="refresh" />} />
        <CheckButton link={link} onChecked={onChange} look="action" icon={<Icon name="pulse" />} />
        {archived ? (
          <button type="button" className="action-item" onClick={() => void toggleArchive()}>
            <Icon name="archive" />
            Unarchive
          </button>
        ) : (
          <button type="button" className="action-item" onClick={() => void togglePin()}>
            <Icon name="pin" />
            {link.pinned ? 'Unpin' : 'Pin'}
          </button>
        )}
        <WorkspacePicker
          linkId={link.id}
          memberOf={link.workspaces.map((w) => w.id)}
          icon={<Icon name="workspaces" />}
          onAdded={(w) =>
            onChange({
              ...link,
              workspaces: [...link.workspaces, { id: w.id, name: w.name }].sort(byName),
            })
          }
        />
        {!archived && (
          <button type="button" className="action-item" onClick={() => void toggleArchive()}>
            <Icon name="archive" />
            Archive
          </button>
        )}
        <button
          type="button"
          className="action-item action-item-danger"
          onClick={() => void remove()}
        >
          <Icon name="trash" />
          Delete
        </button>
      </div>
      <SnapshotStatus link={link} />
      {failure && (
        <p className="notice" role="alert">
          {failure}
        </p>
      )}
    </aside>
  );
}

/**
 * The detail page of one link, laid out as an issue is: the title across the
 * top; then its note, editable title and summary, when it was added and used,
 * the links related to it, its history, what its site's API said of it and last its technical
 * details on the left; and its tags,
 * topic, workspaces and actions in a narrower column on the right.
 */
export function LinkDetail({ id }: { id: string }) {
  const [link, setLink] = useState<Link | null>(null);
  const [history, setHistory] = useState<LinkEvent[]>([]);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let live = true;
    links
      .get(id)
      .then((l) => live && setLink(l))
      .catch(() => live && setMissing(true));
    links
      .history(id)
      .then((page) => live && setHistory(page.items))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [id]);

  // Once a snapshot asked for ends, the page shows the link and its history as they now are.
  const snapshotEnded = (fresh: Link) => {
    setLink(fresh);
    links
      .history(id)
      .then((page) => setHistory(page.items))
      .catch(() => undefined);
  };
  useSnapshotWatch(link ?? PLACEHOLDER, link ? snapshotEnded : undefined);

  if (missing) return <p className="muted">This link is not in your library.</p>;
  if (!link) return null;
  return (
    <article className="detail">
      <h1>
        <SiteLink link={link}>{link.title}</SiteLink>
      </h1>
      <div className="detail-layout">
        <div className="detail-main">
          <NoteEditor
            note={link.note ?? ''}
            onSave={async (note) => setLink(await links.edit(link.id, { note }))}
          />
          <section className="editable">
            <EditableField link={link} field="title" onSaved={setLink} />
            <EditableField link={link} field="summary" onSaved={setLink} />
          </section>
          <p className="muted">
            <span>Added {formatDate(link.added_at)}</span> ·{' '}
            {link.fetched_at && <span>fetched {formatDate(link.fetched_at)} · </span>}
            <span>
              {link.use_count === 1 ? 'used once' : `used ${link.use_count} times`}
            </span> · <span>{daysLeft(link)}</span>
          </p>
          <RelatedLinks key={link.id} id={link.id} />
          <hr />
          <h2 id="history-heading">History</h2>
          <ul className="history" aria-label="History">
            {history.map((event, i) => (
              <li key={`${event.at}-${i}`}>
                {eventLabel(event)} · {formatDate(event.at)}
              </li>
            ))}
          </ul>
          <hr />
          {link.site && (
            <>
              <SiteSection site={link.site} description={link.description} />
              <hr />
            </>
          )}
          <section aria-labelledby="facts-heading">
            <h2 id="facts-heading">Technical details</h2>
            <Facts link={link} />
          </section>
        </div>
        <Sidebar link={link} onChange={setLink} />
      </div>
    </article>
  );
}
