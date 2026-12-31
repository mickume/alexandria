import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Spinner } from '@/components/ui/spinner';
import { workspaces, type WorkspaceSummary } from '../api';

/** The link a workspace is picked for, and who hears of the workspace it joined. */
interface Picking {
  linkId: string;
  /** The ids of the workspaces already holding the link. */
  memberOf: string[];
  onAdded: (workspace: WorkspaceSummary) => void;
}

/**
 * The owner's workspaces, asked for as soon as the picker is there, so that
 * they are at hand when its list opens. `load` asks again, keeping the ones
 * known meanwhile, and says whether they came.
 */
function useWorkspaces() {
  const [list, setList] = useState<WorkspaceSummary[] | null>(null);
  const load = useCallback(
    () =>
      workspaces.list().then(
        (loaded) => {
          setList(loaded);
          return true;
        },
        () => false,
      ),
    [],
  );
  useEffect(() => void load(), [load]);
  return { list, load };
}

const sayNotLoaded = () => toast.error('could not load the workspaces');

/** The workspaces by name, those already holding the link checked; choosing another adds the link at its bottom. */
function WorkspaceItems({
  list,
  linkId,
  memberOf,
  onAdded,
}: Picking & { list: WorkspaceSummary[] }) {
  async function choose(w: WorkspaceSummary) {
    if (memberOf.includes(w.id)) return;
    try {
      await workspaces.addLink(w.id, linkId);
      onAdded(w);
    } catch {
      toast.error('could not add the link, try again');
    }
  }
  if (list.length === 0) return <DropdownMenuItem disabled>No workspaces yet.</DropdownMenuItem>;
  return list.map((w) => (
    <DropdownMenuCheckboxItem
      key={w.id}
      checked={memberOf.includes(w.id)}
      onSelect={() => void choose(w)}
    >
      {w.name}
    </DropdownMenuCheckboxItem>
  ));
}

/**
 * The items of a card's menu with 'Add to workspace' among them: `children`
 * places that item, and choosing it shows the workspaces in the menu's place,
 * once they are loaded, with Back to return. Not a submenu: a submenu opens
 * and closes on the pointer's hovering, which an iPad’s Pencil cannot work.
 */
export function WorkspaceMenu({
  children,
  ...picking
}: Picking & { children: (addToWorkspace: ReactNode) => ReactNode }) {
  const { list, load } = useWorkspaces();
  const [picked, setPicked] = useState(false);

  function pick() {
    setPicked(true);
    if (list) return;
    void load().then((loaded) => {
      if (loaded) return;
      setPicked(false);
      sayNotLoaded();
    });
  }

  if (picked && list) {
    return (
      <>
        <DropdownMenuItem
          onSelect={(e) => {
            e.preventDefault();
            setPicked(false);
          }}
        >
          <ChevronLeftIcon />
          Back
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <WorkspaceItems list={list} {...picking} />
      </>
    );
  }
  return children(
    <DropdownMenuItem
      aria-busy={picked}
      onSelect={(e) => {
        e.preventDefault();
        if (!picked) pick();
      }}
    >
      Add to workspace
      {picked ? (
        <Spinner className="ml-auto" aria-hidden="true" />
      ) : (
        <ChevronRightIcon className="ml-auto" />
      )}
    </DropdownMenuItem>,
  );
}

/** 'Add to workspace' in the action list of a link's detail page: a button with the workspaces in a menu under it. */
export function WorkspacePicker({
  icon,
  ...picking
}: Picking & {
  /** An icon before the label. */
  icon?: ReactNode;
}) {
  const { list, load } = useWorkspaces();

  /** Asks again each time the list opens, so it also shows the workspaces made meanwhile. */
  function onOpenChange(open: boolean) {
    if (open) void load().then((loaded) => loaded || sayNotLoaded());
  }

  return (
    <DropdownMenu onOpenChange={onOpenChange}>
      <DropdownMenuTrigger asChild>
        <button type="button" className="action-item">
          {icon}
          Add to workspace
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        collisionPadding={8}
        className="max-w-(--radix-dropdown-menu-content-available-width)"
      >
        {list ? (
          <WorkspaceItems list={list} {...picking} />
        ) : (
          <DropdownMenuItem disabled>Loading…</DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
