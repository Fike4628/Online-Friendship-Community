import { Link } from 'react-router-dom';
import { Avatar } from '../common/Avatar';
import { FriendButton } from './FriendButton';
import { cn } from '../../utils/cn';

/** A member in a list (friends, search, suggestions) with the friendship action. */
export function MemberCard({ member, onChange, extra, className, compact }) {
  return (
    <li className={cn('flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-white p-4', className)}>
      <Link to={`/app/members/${member.username}`} className="flex min-w-0 flex-1 items-center gap-3 rounded-xl">
        <Avatar name={member.fullName} src={member.avatarUrl} />
        <span className="min-w-0">
          <span className="block truncate font-semibold text-ink hover:underline">{member.fullName}</span>
          <span className="block truncate text-sm text-muted">
            @{member.username}
            {!compact && member.interests?.length > 0 && ` · ${member.interests.slice(0, 3).join(', ')}`}
          </span>
          {extra}
        </span>
      </Link>
      <FriendButton member={member} onChange={(friendship) => onChange?.({ ...member, friendship })} />
    </li>
  );
}
