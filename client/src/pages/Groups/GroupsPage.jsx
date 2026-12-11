import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, Search, UsersRound } from 'lucide-react';
import { PageHeader } from '../../components/common/PageHeader';
import { Tabs } from '../../components/common/Tabs';
import { Button } from '../../components/common/Button';
import { Skeleton } from '../../components/common/Skeleton';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorState } from '../../components/common/LoadState';
import { GroupCard } from '../../components/groups/GroupCard';
import { GroupFormModal, GROUP_CATEGORIES } from '../../components/groups/GroupFormModal';
import { inputClasses } from '../../components/forms/TextField';
import { useAuth } from '../../context/AuthContext';
import { useResource } from '../../hooks/useResource';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { community } from '../../services/communityService';
import { cn } from '../../utils/cn';

const PAGE_SIZE = 12;

export default function GroupsPage() {
  useDocumentTitle('Groups');
  const { token } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'mine' ? 'mine' : 'discover';
  const category = params.get('category') ?? '';
  const q = params.get('q') ?? '';
  const [text, setText] = useState(q);
  const [page, setPage] = useState(1);
  const [groups, setGroups] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [creating, setCreating] = useState(false);

  useEffect(() => setPage(1), [tab, category, q]);
  const { status, error, reload } = useResource(async () => {
    const res = await community.groups(token, { mine: tab === 'mine' ? 'true' : undefined, category, q, page, pageSize: PAGE_SIZE });
    setGroups((list) => (page === 1 ? res.groups : [...list, ...res.groups]));
    setHasMore(res.hasMore);
  }, [tab, category, q, page]);

  const update = (changes) => {
    const next = new URLSearchParams(params);
    Object.entries(changes).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    setParams(next, { replace: true });
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Groups"
        description="Join groups around your interests and take part in discussions."
        actions={<Button onClick={() => setCreating(true)}><Plus className="h-4 w-4" aria-hidden="true" /> Create group</Button>}
      />
      <Tabs className="px-4 sm:px-0" label="Groups" value={tab} onChange={(t) => update({ tab: t === 'mine' ? 'mine' : '' })} tabs={[{ id: 'discover', label: 'Discover' }, { id: 'mine', label: 'My groups' }]} />
      <div className="flex flex-col gap-2 px-4 sm:flex-row sm:px-0">
        <form role="search" className="relative flex-1" onSubmit={(e) => { e.preventDefault(); update({ q: text.trim() }); }}>
          <label htmlFor="group-search" className="sr-only">Search groups</label>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input id="group-search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Search groups" className={cn(inputClasses(), 'h-11 pl-10')} />
        </form>
        <label className="sr-only" htmlFor="group-category">Category</label>
        <select id="group-category" value={category} onChange={(e) => update({ category: e.target.value })} className={cn(inputClasses(), 'h-11 sm:w-48')}>
          <option value="">All categories</option>
          {GROUP_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>

      {status === 'error' && <ErrorState message={error} onRetry={reload} />}
      {status === 'loading' && page === 1 && (
        <ul className="grid gap-3 px-4 sm:grid-cols-2 sm:px-0 xl:grid-cols-3" role="status" aria-label="Loading groups">
          {[0, 1, 2].map((i) => <li key={i}><Skeleton className="h-36 rounded-2xl" /></li>)}
        </ul>
      )}
      {status !== 'error' && !(status === 'loading' && page === 1) && groups.length === 0 && (
        <EmptyState
          icon={UsersRound}
          title={tab === 'mine' ? "You haven't joined any groups" : q || category ? 'No groups match' : 'No groups yet'}
          className="rounded-(--radius-card) border border-dashed border-border bg-white"
          action={<Button size="sm" onClick={() => setCreating(true)}><Plus className="h-4 w-4" aria-hidden="true" /> Create a group</Button>}
        >
          {tab === 'mine' ? 'Discover groups to join, or start your own.' : 'Be the first to start a group for your interests.'}
        </EmptyState>
      )}
      {groups.length > 0 && (
        <ul className="grid gap-3 px-4 sm:grid-cols-2 sm:px-0 xl:grid-cols-3">
          {groups.map((g) => <GroupCard key={g.id} group={g} />)}
        </ul>
      )}
      {hasMore && <div className="text-center"><Button variant="ghost" size="sm" loading={status === 'loading'} onClick={() => setPage((p) => p + 1)}>Show more groups</Button></div>}
      {creating && <GroupFormModal open onClose={() => setCreating(false)} onSaved={(g) => navigate(`/app/groups/${g.id}`)} />}
    </div>
  );
}
