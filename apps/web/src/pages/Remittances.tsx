import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { IndianRupee, Wallet, HandCoins, Plus, Check } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import {
  createRemittance,
  fetchRemittanceSummary,
  listRemittances,
  recoverRemittance,
  type RemittanceFilters,
} from '../api/remittances';
import { listUsers } from '../api/users';
import { downloadExport, type ExportFormat } from '../api/export';
import { apiErrorMessage } from '../api/client';
import { Modal } from '../components/Modal';
import { MonthYearPicker } from '../components/MonthYearPicker';
import { ExportButtons } from '../components/ExportButtons';
import { formatDate, formatMoney } from '../lib/format';
import { currentYearMonth } from '../lib/period';
import type { MonthFilter, Remittance, RemittanceStatus, RemittanceSummaryRow } from '../types';

const STATUS_FILTERS: ('ALL' | RemittanceStatus)[] = ['ALL', 'PENDING', 'RECOVERED'];

export function RemittancesPage() {
  const { user } = useAuth();
  const [useMonth, setUseMonth] = useState(false);
  const [month, setMonth] = useState<MonthFilter>(currentYearMonth());
  const [status, setStatus] = useState<'ALL' | RemittanceStatus>('ALL');
  const [openCreate, setOpenCreate] = useState(false);
  const [recoverTarget, setRecoverTarget] = useState<Remittance | null>(null);

  const canManage = user?.role === 'ADMIN' || user?.role === 'SUPERVISOR';

  const filters: RemittanceFilters = {
    status: status === 'ALL' ? undefined : status,
    ...(useMonth ? month : {}),
  };

  const list = useQuery({
    queryKey: ['remittances', filters],
    queryFn: () => listRemittances(filters),
  });
  const summary = useQuery({
    queryKey: ['remittances', 'summary', filters],
    queryFn: () => fetchRemittanceSummary(filters),
  });

  if (!user) return null;

  const handleExport = async (format: ExportFormat) => {
    await downloadExport('/remittances/export', filters, format, 'remittances');
  };

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Cash Handovers &amp; Advances</h1>
          <p className="mt-1 text-sm text-slate-500">
            Track what each collector collected, handed over, and kept as an advance to be deducted from salary.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ExportButtons onExport={handleExport} disabled={list.isLoading} />
          {canManage && (
            <button
              type="button"
              onClick={() => setOpenCreate(true)}
              className="inline-flex items-center gap-2 rounded-md bg-brand-600 px-3 py-2 text-sm font-medium text-white shadow-sm hover:bg-brand-700"
            >
              <Plus size={16} /> Record handover
            </button>
          )}
        </div>
      </div>

      {/* Period + status filters */}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="flex gap-1 rounded-lg border border-slate-200 bg-white p-1 shadow-sm">
          <PeriodToggle active={!useMonth} onClick={() => setUseMonth(false)} label="All time" />
          <PeriodToggle active={useMonth} onClick={() => setUseMonth(true)} label="By month" />
        </div>
        {useMonth && <MonthYearPicker value={month} onChange={setMonth} />}

        <div className="ml-auto flex items-center gap-2">
          <span className="text-xs font-medium uppercase tracking-wide text-slate-500">Status:</span>
          {STATUS_FILTERS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatus(s)}
              className={
                'rounded-full border px-3 py-1 text-xs font-medium transition-colors ' +
                (status === s
                  ? 'border-brand-600 bg-brand-50 text-brand-700'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50')
              }
            >
              {s === 'ALL' ? 'All' : s.charAt(0) + s.slice(1).toLowerCase()}
            </button>
          ))}
        </div>
      </div>

      {summary.data && (
        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <SummaryCard icon={<IndianRupee size={18} />} label="Collected" value={formatMoney(summary.data.totals.collected)} />
          <SummaryCard icon={<HandCoins size={18} />} label="Handed Over" value={formatMoney(summary.data.totals.handedOver)} tone="positive" />
          <SummaryCard icon={<Wallet size={18} />} label="Retained (advance)" value={formatMoney(summary.data.totals.retained)} />
          <SummaryCard
            icon={<Wallet size={18} />}
            label="Outstanding (to deduct)"
            value={formatMoney(summary.data.totals.outstanding)}
            tone={Number(summary.data.totals.outstanding) > 0 ? 'negative' : undefined}
          />
        </div>
      )}

      {summary.data && summary.data.rows.length > 0 && (
        <div className="mb-8">
          <h2 className="mb-2 text-base font-semibold text-slate-900">Per-collector ledger</h2>
          <LedgerTable rows={summary.data.rows} />
        </div>
      )}

      <h2 className="mb-2 text-base font-semibold text-slate-900">Handover records</h2>
      {list.isLoading && <div className="text-sm text-slate-500">Loading…</div>}
      {list.error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {apiErrorMessage(list.error)}
        </div>
      )}
      {list.data && (
        <RemittanceTable
          items={list.data}
          canManage={canManage}
          onRecover={setRecoverTarget}
        />
      )}

      {openCreate && <CreateRemittanceModal onClose={() => setOpenCreate(false)} />}
      {recoverTarget && (
        <RecoverModal remittance={recoverTarget} onClose={() => setRecoverTarget(null)} />
      )}
    </div>
  );
}

function PeriodToggle({ active, onClick, label }: { active: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        'rounded-md px-3 py-1.5 text-xs font-medium transition-colors ' +
        (active ? 'bg-brand-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100')
      }
    >
      {label}
    </button>
  );
}

function SummaryCard({
  icon,
  label,
  value,
  tone,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  tone?: 'positive' | 'negative';
}) {
  const color =
    tone === 'positive' ? 'text-emerald-700' : tone === 'negative' ? 'text-red-700' : 'text-slate-900';
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center gap-2 text-slate-500">
        {icon}
        <span className="text-xs font-medium uppercase tracking-wide">{label}</span>
      </div>
      <div className={`mt-2 text-xl font-semibold ${color}`}>{value}</div>
    </div>
  );
}

function LedgerTable({ rows }: { rows: RemittanceSummaryRow[] }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
      <table className="min-w-full text-sm">
        <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-4 py-2">Collector</th>
            <th className="px-4 py-2 text-right">Collected</th>
            <th className="px-4 py-2 text-right">Handed Over</th>
            <th className="px-4 py-2 text-right">Retained</th>
            <th className="px-4 py-2 text-right">Outstanding</th>
            <th className="px-4 py-2 text-right">Recovered</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.collectorId} className="border-b border-slate-100 last:border-b-0">
              <td className="px-4 py-2">
                <div className="font-medium text-slate-900">{r.collectorName}</div>
                {r.supervisorName && <div className="text-xs text-slate-400">{r.supervisorName}</div>}
              </td>
              <td className="px-4 py-2 text-right text-slate-700">{formatMoney(r.collected)}</td>
              <td className="px-4 py-2 text-right text-emerald-700">{formatMoney(r.handedOver)}</td>
              <td className="px-4 py-2 text-right text-slate-700">{formatMoney(r.retained)}</td>
              <td className="px-4 py-2 text-right font-medium text-red-700">
                {Number(r.outstanding) > 0 ? formatMoney(r.outstanding) : <span className="text-slate-400">—</span>}
              </td>
              <td className="px-4 py-2 text-right text-slate-500">{formatMoney(r.recovered)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function StatusBadge({ status }: { status: RemittanceStatus }) {
  const cls =
    status === 'RECOVERED'
      ? 'bg-slate-100 text-slate-600'
      : 'bg-amber-50 text-amber-700 border border-amber-200';
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${cls}`}>{status === 'RECOVERED' ? 'Recovered' : 'Pending'}</span>;
}

function RemittanceTable({
  items,
  canManage,
  onRecover,
}: {
  items: Remittance[];
  canManage: boolean;
  onRecover: (r: Remittance) => void;
}) {
  if (items.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
        No handover records for this filter.
      </div>
    );
  }
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
      <table className="min-w-full text-sm">
        <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-4 py-2">Date</th>
            <th className="px-4 py-2">Collector</th>
            <th className="px-4 py-2 text-right">Collected</th>
            <th className="px-4 py-2 text-right">Handed Over</th>
            <th className="px-4 py-2 text-right">Retained</th>
            <th className="px-4 py-2">Status</th>
            <th className="px-4 py-2">Note</th>
            {canManage && <th className="px-4 py-2"></th>}
          </tr>
        </thead>
        <tbody>
          {items.map((r) => (
            <tr key={r.id} className="border-b border-slate-100 last:border-b-0">
              <td className="whitespace-nowrap px-4 py-2 text-slate-600">{formatDate(r.remittedAt)}</td>
              <td className="px-4 py-2">
                <div className="font-medium text-slate-900">{r.collector.fullName}</div>
                {r.collector.supervisor?.fullName && (
                  <div className="text-xs text-slate-400">{r.collector.supervisor.fullName}</div>
                )}
              </td>
              <td className="px-4 py-2 text-right text-slate-700">{formatMoney(r.collectedAmount)}</td>
              <td className="px-4 py-2 text-right text-emerald-700">{formatMoney(r.handedOverAmount)}</td>
              <td className="px-4 py-2 text-right font-medium text-slate-900">{formatMoney(r.retainedAmount)}</td>
              <td className="px-4 py-2">
                <StatusBadge status={r.status} />
                {r.status === 'RECOVERED' && r.recoveredAt && (
                  <div className="mt-0.5 text-xs text-slate-400">{formatDate(r.recoveredAt)}</div>
                )}
              </td>
              <td className="px-4 py-2 text-slate-600">{r.note ?? <span className="text-slate-400">—</span>}</td>
              {canManage && (
                <td className="whitespace-nowrap px-4 py-2 text-right">
                  {r.status === 'PENDING' && Number(r.retainedAmount) > 0 ? (
                    <button
                      type="button"
                      onClick={() => onRecover(r)}
                      className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2 py-1 text-xs font-medium text-white hover:bg-emerald-700"
                    >
                      <Check size={12} /> Mark recovered
                    </button>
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

function CreateRemittanceModal({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient();
  const [collectorId, setCollectorId] = useState('');
  const [collected, setCollected] = useState<number>(0);
  const [handedOver, setHandedOver] = useState<number>(0);
  const [remittedAt, setRemittedAt] = useState(new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const { data: collectors } = useQuery({
    queryKey: ['users', 'COLLECTOR'],
    queryFn: () => listUsers('COLLECTOR'),
  });

  const retained = Math.max(collected - handedOver, 0);

  const mutation = useMutation({
    mutationFn: () =>
      createRemittance({
        collectorId,
        collectedAmount: collected,
        handedOverAmount: handedOver,
        remittedAt,
        note: note || undefined,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['remittances'] });
      onClose();
    },
    onError: (err) => setError(apiErrorMessage(err)),
  });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!collectorId) return setError('Please select a collector');
    if (collected <= 0) return setError('Collected amount must be greater than 0');
    if (handedOver > collected) return setError('Handed-over amount cannot exceed collected amount');
    mutation.mutate();
  }

  const inputCls =
    'w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500';

  return (
    <Modal open onClose={onClose} title="Record cash handover" maxWidth="lg">
      <form onSubmit={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-2" noValidate>
        <label className="block sm:col-span-2">
          <span className="mb-1 block text-sm font-medium text-slate-700">Collector</span>
          <select value={collectorId} onChange={(e) => setCollectorId(e.target.value)} className={inputCls}>
            <option value="">Select collector…</option>
            {collectors?.map((c) => (
              <option key={c.id} value={c.id}>{c.fullName} ({c.username})</option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="mb-1 block text-sm font-medium text-slate-700">Collected amount (₹)</span>
          <input type="number" min={0} step="100" value={collected || ''} onChange={(e) => setCollected(Number(e.target.value))} className={inputCls} />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-slate-700">Handed over to org (₹)</span>
          <input type="number" min={0} step="100" value={handedOver || ''} onChange={(e) => setHandedOver(Number(e.target.value))} className={inputCls} />
        </label>

        <div className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800 sm:col-span-2">
          Retained as advance (to deduct from salary):{' '}
          <span className="font-semibold">{formatMoney(retained)}</span>
        </div>

        <label className="block">
          <span className="mb-1 block text-sm font-medium text-slate-700">Date</span>
          <input type="date" value={remittedAt} onChange={(e) => setRemittedAt(e.target.value)} className={inputCls} />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-slate-700">Note (optional)</span>
          <input value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} placeholder="e.g. needed for emergency" />
        </label>

        {error && <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 sm:col-span-2">{error}</div>}

        <div className="flex justify-end gap-2 pt-1 sm:col-span-2">
          <button type="button" onClick={onClose} className={btnSecondary}>Cancel</button>
          <button type="submit" disabled={mutation.isPending} className={btnPrimary}>
            {mutation.isPending ? 'Saving…' : 'Record handover'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function RecoverModal({ remittance, onClose }: { remittance: Remittance; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () => recoverRemittance(remittance.id, note || undefined),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['remittances'] });
      onClose();
    },
    onError: (err) => setError(apiErrorMessage(err)),
  });

  return (
    <Modal open onClose={onClose} title="Mark advance as recovered">
      <div className="space-y-4">
        <p className="text-sm text-slate-600">
          Confirm that <span className="font-medium text-slate-900">{formatMoney(remittance.retainedAmount)}</span>{' '}
          retained by <span className="font-medium text-slate-900">{remittance.collector.fullName}</span> has been
          deducted from salary / settled.
        </p>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-slate-700">Note (optional)</span>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g. deducted from June salary"
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
          />
        </label>
        {error && <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={btnSecondary}>Cancel</button>
          <button
            type="button"
            onClick={() => {
              setError(null);
              mutation.mutate();
            }}
            disabled={mutation.isPending}
            className="rounded-md bg-emerald-600 px-3 py-2 text-sm font-medium text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
          >
            {mutation.isPending ? 'Saving…' : 'Confirm recovered'}
          </button>
        </div>
      </div>
    </Modal>
  );
}

const btnPrimary =
  'rounded-md bg-brand-600 px-3 py-2 text-sm font-medium text-white shadow-sm hover:bg-brand-700 disabled:opacity-60';
const btnSecondary =
  'rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50';
