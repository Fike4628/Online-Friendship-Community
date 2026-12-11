import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search } from 'lucide-react';
import { Modal } from '../common/Modal';
import { Button } from '../common/Button';
import { Alert } from '../common/Alert';
import { Badge } from '../common/Badge';
import { Pagination } from '../common/Pagination';
import { ErrorState, ListSkeleton } from '../common/LoadState';
import { EmptyState } from '../common/EmptyState';
import { TextArea, inputClasses } from '../forms/TextField';
import { useAuth } from '../../context/AuthContext';
import { useResource } from '../../hooks/useResource';
import { cn } from '../../utils/cn';

/**
 * A paged admin list whose filters live in the URL (?q=&status=&page=), so views can be shared and survive reloads.
 * `load(token, params)` returns { items, page, totalPages, total }.
 */
export function useAdminList(load, keys = []) {
  const { token } = useAuth();
  const [params, setParams] = useSearchParams();
  const filters = Object.fromEntries(['q', ...keys].map((k) => [k, params.get(k) ?? '']));
  const page = Math.max(1, Number(params.get('page')) || 1);
  const resource = useResource(() => load(token, { ...filters, page, pageSize: 20 }), [params.toString()]);
  const set = (changes) => {
    const next = new URLSearchParams(params);
    Object.entries(changes).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    if (!('page' in changes)) next.delete('page');
    setParams(next, { replace: true });
  };
  return { ...resource, filters, page, set };
}

/** Search box plus <select> filters. `selects`: [{ key, label, options: [[value, label]] }]. */
export function FilterBar({ list, placeholder = 'Search', selects = [], search = true }) {
  const [text, setText] = useState(list.filters.q);
  useEffect(() => setText(list.filters.q), [list.filters.q]);
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
      {search && <form role="search" className="relative min-w-0 flex-1 sm:min-w-64" onSubmit={(e) => { e.preventDefault(); list.set({ q: text.trim() }); }}>
        <label className="sr-only" htmlFor="admin-search">{placeholder}</label>
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
        <input id="admin-search" type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} className={cn(inputClasses(), 'h-11 pl-10')} />
      </form>}
      {selects.map((s) => (
        <label key={s.key} className="sm:w-44">
          <span className="sr-only">{s.label}</span>
          <select value={list.filters[s.key]} onChange={(e) => list.set({ [s.key]: e.target.value })} className={cn(inputClasses(), 'h-11')}>
            <option value="">{s.label}: all</option>
            {s.options.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
      ))}
    </div>
  );
}

/** Loading / error / empty handling plus pagination around a list's rows. */
export function ListBody({ list, empty = 'Nothing found.', children }) {
  if (list.status === 'loading' && !list.data) return <ListSkeleton rows={4} />;
  if (list.status === 'error') return <ErrorState message={list.error} onRetry={list.reload} />;
  const d = list.data;
  if (!d.items.length) return <EmptyState title={empty} className="rounded-(--radius-card) border border-dashed border-border bg-white">{list.filters.q ? 'Try a different search or filter.' : null}</EmptyState>;
  return (
    <div className={cn('space-y-4', list.status === 'loading' && 'opacity-60')}>
      {children(d.items)}
      <Pagination page={d.page} totalPages={d.totalPages} total={d.total} onChange={(p) => list.set({ page: String(p) })} />
    </div>
  );
}

/** Responsive table: scrolls sideways on small screens. */
export function Table({ head, children }) {
  return (
    <div className="overflow-x-auto rounded-(--radius-card) border border-border bg-white">
      <table className="w-full min-w-[40rem] text-left text-sm">
        <thead className="border-b border-border bg-slate-50 text-xs uppercase tracking-wider text-muted">
          <tr>{head.map((h) => <th key={h} scope="col" className="px-4 py-3 font-semibold">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-border">{children}</tbody>
      </table>
    </div>
  );
}

export const Td = ({ className, children }) => <td className={cn('px-4 py-3 align-top', className)}>{children}</td>;

const STATUS_TONES = {
  active: 'success', suspended: 'danger', unverified: 'neutral', awaiting_payment: 'warning', payment_pending: 'warning',
  confirmed: 'success', pending: 'warning', failed: 'danger', refunded: 'neutral',
  open: 'warning', resolved: 'success', dismissed: 'neutral', answered: 'success', closed: 'neutral',
  upcoming: 'primary', ended: 'neutral', cancelled: 'danger', removed: 'danger',
  admin: 'accent', moderator: 'secondary', member: 'neutral',
};
export const StatusBadge = ({ value }) => <Badge tone={STATUS_TONES[value] ?? 'neutral'}>{String(value).replace(/_/g, ' ')}</Badge>;

/** Asks for a reason (or message) before an action. `onSubmit(text)` returns a promise. */
export function ReasonDialog({ open, title, label = 'Reason', hint, confirmLabel = 'Confirm', danger = true, onClose, onSubmit, minLength = 3 }) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) {
      setText('');
      setError('');
    }
  }, [open]);

  async function submit(e) {
    e.preventDefault();
    if (text.trim().length < minLength) return setError(`Write at least ${minLength} characters.`);
    setBusy(true);
    setError('');
    try {
      await onSubmit(text.trim());
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={busy ? () => {} : onClose}
      title={title}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" form="reason-form" variant={danger ? 'danger' : 'primary'} loading={busy}>{confirmLabel}</Button>
        </div>
      }
    >
      <form id="reason-form" onSubmit={submit} className="space-y-3">
        <TextArea label={label} hint={hint} value={text} onChange={(e) => setText(e.target.value)} maxLength={500} required />
        {error && <Alert tone="danger">{error}</Alert>}
      </form>
    </Modal>
  );
}

export const shortDate = (v) => (v ? new Date(v).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }) : '—');
