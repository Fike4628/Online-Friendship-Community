import { Link } from 'react-router-dom';
import { Check, X } from 'lucide-react';
import { Avatar } from '../../components/common/Avatar';
import { PageHeader } from '../../components/common/PageHeader';
import { FilterBar, ListBody, StatusBadge, Table, Td, shortDate, useAdminList } from '../../components/admin/AdminKit';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { admin } from '../../services/communityService';

const Verified = ({ ok, label }) => (
  <span className={ok ? 'inline-flex items-center gap-1 text-success' : 'inline-flex items-center gap-1 text-muted'}>
    {ok ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <X className="h-3.5 w-3.5" aria-hidden="true" />}{label}
  </span>
);

export default function AdminUsersPage() {
  useDocumentTitle('Members · Admin');
  const list = useAdminList(admin.users, ['status', 'role', 'verified']);
  return (
    <div className="space-y-4">
      <PageHeader className="px-0" title="Members" description="Every account, its verification and membership status." />
      <FilterBar
        list={list}
        placeholder="Name, @username, email or phone"
        selects={[
          { key: 'status', label: 'Status', options: [['active', 'Active'], ['unverified', 'Unverified'], ['awaiting_payment', 'Awaiting payment'], ['payment_pending', 'Payment pending'], ['suspended', 'Suspended']] },
          { key: 'role', label: 'Role', options: [['member', 'Member'], ['moderator', 'Moderator'], ['admin', 'Admin']] },
          { key: 'verified', label: 'Verified', options: [['email', 'Email verified'], ['phone', 'Phone verified'], ['none', 'Not verified']] },
        ]}
      />
      <ListBody list={list} empty="No members found">
        {(items) => (
          <Table head={['Member', 'Status', 'Verification', 'Payment', 'Joined']}>
            {items.map((u) => (
              <tr key={u.id} className="hover:bg-slate-50">
                <Td>
                  <Link to={`/admin/users/${u.id}`} className="flex items-center gap-3">
                    <Avatar name={u.fullName} src={u.avatarUrl} size="sm" />
                    <span className="min-w-0">
                      <span className="block font-semibold text-ink hover:underline">{u.fullName}</span>
                      <span className="block text-xs text-muted">@{u.username} · {u.email ?? u.phone}</span>
                    </span>
                  </Link>
                </Td>
                <Td><div className="flex flex-wrap gap-1"><StatusBadge value={u.status} />{u.role !== 'member' && <StatusBadge value={u.role} />}</div></Td>
                <Td className="space-y-0.5 text-xs"><Verified ok={u.emailVerified} label="Email" /><br /><Verified ok={u.phoneVerified} label="Phone" /></Td>
                <Td>{u.paymentStatus ? <StatusBadge value={u.paymentStatus} /> : <span className="text-xs text-muted">None</span>}</Td>
                <Td className="whitespace-nowrap text-xs text-muted">{shortDate(u.createdAt)}</Td>
              </tr>
            ))}
          </Table>
        )}
      </ListBody>
    </div>
  );
}
