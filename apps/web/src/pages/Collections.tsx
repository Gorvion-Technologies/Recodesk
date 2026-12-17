import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Image as ImageIcon, X } from 'lucide-react';
import {
  approveCollection,
  listCollections,
  rejectCollection,
} from '../api/collections';
import { listUsers } from '../api/users';
import { apiErrorMessage } from '../api/client';
import { downloadExport, type ExportFormat } from '../api/export';
import { formatDateTime, formatMoney } from '../lib/format';
import { StatusBadge } from '../components/StatusBadge';
import { ScreenshotPreview } from '../components/ScreenshotPreview';
import { ExportButtons } from '../components/ExportButtons';
import { useAuth } from '../auth/AuthContext';
import type { CollectionRecord, CollectionStatus } from '../types';

const STATUS_FILTERS: ('ALL' | CollectionStatus)[] = ['ALL', 'PENDING', 'APPROVED', 'REJECTED'];

export function CollectionsPage() {
  const { user } = useAuth();
  const [statusFilter, setStatusFilter] = useState<'ALL' | CollectionStatus>('ALL');
  const [supervisorId, setSupervisorId] = useState<string>('');
  const [collectorId, setCollectorId] = useState<string>('');
  const [from, setFrom] = useState<string>('');
  const [to, setTo] = useState<string>('');
  const [preview, setPreview] = useState<string | null>(null);

  const status = statusFilter === 'ALL' ? undefined : statusFilter;
  const filters = {
    status,
    supervisorId: supervisorId || undefined,
    collectorId: collectorId || undefined,
    from: from || undefined,
    to: to || undefined,
  };
  const { data, isLoading, error } = useQuery({
    queryKey: ['collections', status, supervisorId, collectorId, from, to],
    queryFn: () => listCollections(filters),
  });

  const handleExport = async (format: ExportFormat) => {
    await downloadExport('/collections/export', filters, format, 'collections');
  };

  // Filter dropdowns (only show to Admin/Supervisor for relevance)
  const { data: supervisors } = useQuery({
    queryKey: ['users', 'SUPERVISOR'],
    queryFn: () => listUsers('SUPERVISOR'),
    enabled: user?.role === 'ADMIN',
  });
  const { data: collectors } = useQuery({
    queryKey: ['users', 'COLLECTOR'],
    queryFn: () => listUsers('COLLECTOR'),
    enabled: user?.role === 'ADMIN' || user?.role === 'SUPERVISOR',
  });

  if (!user) return null;

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Collections</h1>
          <p className="mt-1 text-sm text-slate-500">
            {user.role === 'ADMIN' && 'All collections across the system. Approve UPI submissions to apply them to the customer balance.'}
            {user.role === 'SUPERVISOR' && 'Collections from customers assigned to your team.'}
            {user.role === 'COLLECTOR' && 'Collections you have recorded.'}
          </p>
        </div>
        <ExportButtons onExport={handleExport} disabled={isLoading || !!error} />
      </div>

      {/* Date range filter */}
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <label className="block">
          <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-500">From</span>
          <input
            type="date"
            value={from}
            max={to || undefined}
            onChange={(e) => setFrom(e.target.value)}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-500">To</span>
          <input
            type="date"
            value={to}
            min={from || undefined}
            onChange={(e) => setTo(e.target.value)}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
          />
        </label>
        {(from || to) && (
          <button
            type="button"
            onClick={() => {
              setFrom('');
              setTo('');
            }}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
          >
            Clear dates
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium uppercase tracking-wide text-slate-500">Status:</span>
        {STATUS_FILTERS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setStatusFilter(s)}
            className={
              'rounded-full border px-3 py-1 text-xs font-medium transition-colors ' +
              (statusFilter === s
                ? 'border-brand-600 bg-brand-50 text-brand-700'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50')
            }
          >
            {s === 'ALL' ? 'All' : s.charAt(0) + s.slice(1).toLowerCase()}
          </button>
        ))}
      </div>

      {(user.role === 'ADMIN' || user.role === 'SUPERVISOR') && (
        <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {user.role === 'ADMIN' && (
            <Selector
              label="Supervisor"
              value={supervisorId}
              onChange={setSupervisorId}
              options={supervisors?.map((s) => ({ id: s.id, label: s.fullName })) ?? []}
            />
          )}
          <Selector
            label="Collector"
            value={collectorId}
            onChange={setCollectorId}
            options={collectors?.map((c) => ({ id: c.id, label: c.fullName })) ?? []}
          />
        </div>
      )}

      {isLoading && <div className="text-sm text-slate-500">Loading...</div>}
      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {apiErrorMessage(error)}
        </div>
      )}

      {data && (
        <CollectionsTable
          items={data}
          showActions={user.role === 'ADMIN'}
          onPreview={setPreview}
        />
      )}

      {preview && <ScreenshotPreview url={preview} onClose={() => setPreview(null)} />}
    </div>
  );
}

function Selector({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { id: string; label: string }[];
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-500">
        Filter by {label}
      </span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
      >
        <option value="">All {label.toLowerCase()}s</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function CollectionsTable({
  items,
  showActions,
  onPreview,
}: {
  items: CollectionRecord[];
  showActions: boolean;
  onPreview: (url: string) => void;
}) {
  const queryClient = useQueryClient();

  const approveMutation = useMutation({
    mutationFn: (id: string) => approveCollection(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['collections'] });
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      queryClient.invalidateQueries({ queryKey: ['customer'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  const rejectMutation = useMutation({
    mutationFn: (id: string) => rejectCollection(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['collections'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  if (items.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
        No collections match these filters.
      </div>
    );
  }
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
      <table className="min-w-full text-sm">
        <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-4 py-2">Date</th>
            <th className="px-4 py-2">Customer</th>
            <th className="px-4 py-2">Product</th>
            <th className="px-4 py-2">Location</th>
            <th className="px-4 py-2">Collected By</th>
            <th className="px-4 py-2">Mode</th>
            <th className="px-4 py-2 text-right">Amount</th>
            <th className="px-4 py-2">Status</th>
            <th className="px-4 py-2">Proof</th>
            {showActions && <th className="px-4 py-2">Actions</th>}
          </tr>
        </thead>
        <tbody>
          {items.map((c) => (
            <tr key={c.id} className="border-b border-slate-100 last:border-b-0">
              <td className="whitespace-nowrap px-4 py-2 text-slate-600">{formatDateTime(c.collectedAt)}</td>
              <td className="px-4 py-2">
                <Link to={`/customers/${c.customer.id}`} className="font-medium text-brand-700 hover:underline">
                  {c.customer.customerName}
                </Link>
                <div className="text-xs text-slate-500">{c.customer.loanAccountNumber}</div>
              </td>
              <td className="px-4 py-2 text-slate-600">{c.customer.product ?? '—'}</td>
              <td className="px-4 py-2 text-slate-600">{c.customer.location ?? '—'}</td>
              <td className="px-4 py-2 text-slate-700">
                {c.collectedBy.fullName} <span className="text-xs text-slate-400">({c.collectedBy.role})</span>
              </td>
              <td className="px-4 py-2">
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700">{c.paymentMode}</span>
              </td>
              <td className="px-4 py-2 text-right font-medium text-slate-900">{formatMoney(c.amount)}</td>
              <td className="px-4 py-2"><StatusBadge status={c.status} /></td>
              <td className="px-4 py-2">
                {c.screenshotUrl ? (
                  <button
                    type="button"
                    onClick={() => onPreview(c.screenshotUrl!)}
                    className="inline-flex items-center gap-1 text-xs text-brand-700 hover:underline"
                  >
                    <ImageIcon size={14} /> View
                  </button>
                ) : (
                  <span className="text-xs text-slate-400">—</span>
                )}
              </td>
              {showActions && (
                <td className="whitespace-nowrap px-4 py-2">
                  {c.status === 'PENDING' ? (
                    <div className="flex gap-1">
                      <button
                        type="button"
                        disabled={approveMutation.isPending}
                        onClick={() => approveMutation.mutate(c.id)}
                        className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2 py-1 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
                      >
                        <Check size={12} /> Approve
                      </button>
                      <button
                        type="button"
                        disabled={rejectMutation.isPending}
                        onClick={() => rejectMutation.mutate(c.id)}
                        className="inline-flex items-center gap-1 rounded-md bg-red-600 px-2 py-1 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-60"
                      >
                        <X size={12} /> Reject
                      </button>
                    </div>
                  ) : (
                    <span className="text-xs text-slate-400">—</span>
                  )}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
