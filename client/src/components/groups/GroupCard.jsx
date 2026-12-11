import { Link } from 'react-router-dom';
import { Globe2, Lock, UsersRound } from 'lucide-react';
import { Badge } from '../common/Badge';

/** A group in a grid (groups page, explore, search). */
export function GroupCard({ group }) {
  const m = group.membership;
  return (
    <li>
      <Link to={`/app/groups/${group.id}`} className="flex h-full flex-col rounded-2xl border border-border bg-white p-4 transition-colors hover:border-primary/40">
        <div className="flex items-start gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary font-display text-lg font-bold text-secondary" aria-hidden="true">
            {group.name.slice(0, 1).toUpperCase()}
          </span>
          <span className="min-w-0">
            <span className="block truncate font-semibold text-ink">{group.name}</span>
            <span className="flex items-center gap-1 text-xs text-muted">
              {group.privacy === 'private' ? <Lock className="h-3 w-3" aria-hidden="true" /> : <Globe2 className="h-3 w-3" aria-hidden="true" />}
              {group.privacy === 'private' ? 'Private' : 'Public'} · {group.category}
            </span>
          </span>
        </div>
        {group.description && <p className="mt-3 line-clamp-2 text-sm text-muted">{group.description}</p>}
        <div className="mt-auto flex items-center justify-between pt-3 text-xs text-muted">
          <span className="flex items-center gap-1"><UsersRound className="h-3.5 w-3.5" aria-hidden="true" />{group.memberCount} {group.memberCount === 1 ? 'member' : 'members'}</span>
          {m?.status === 'active' && <Badge tone="success">{m.role === 'member' ? 'Joined' : m.role === 'owner' ? 'Owner' : 'Admin'}</Badge>}
          {m?.status === 'pending' && <Badge tone="warning">Requested</Badge>}
        </div>
      </Link>
    </li>
  );
}
