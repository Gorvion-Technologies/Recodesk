import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Target, IndianRupee, TrendingDown, Users, ClipboardList, ListChecks } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { fetchBreakdown, fetchPerformance, savePlan } from '../api/targets';
import { upsertNonPayment } from '../api/nonPayments';
import { listUsers } from '../api/users';
import { downloadExport, type ExportFormat } from '../api/export';
import { apiErrorMessage } from '../api/client';
import { Modal } from '../components/Modal';
import { MonthYearPicker } from '../components/MonthYearPicker';
import { ExportButtons } from '../components/ExportButtons';
import { formatDate, formatMoney } from '../lib/format';
import { currentYearMonth, monthLabel } from '../lib/period';
import {
  NON_PAYMENT_REASONS,
  nonPaymentReasonLabel,
  type BreakdownCustomer,
  type MonthFilter,
  type NonPaymentReason,
  type PerformanceRow,
} from '../types';

export function PerformancePage() {
  const { user } = useAuth();
  const [month, setMonth] = useState<MonthFilter>(currentYearMonth());
  const [supervisorId, setSupervisorId] = useState('');
  const [planFor, setPlanFor] = useState<PerformanceRow | null>(null);
  const [breakdownFor, setBreakdownFor] = useState<PerformanceRow | null>(null);

  const canManageTargets = user?.role === 'ADMIN' || user?.role === 'SUPERVISOR';

  const params = { ...month, supervisorId: supervisorId || undefined };
  const { data, isLoading, error } = useQuery({
    queryKey: ['performance', month.year, month.month, supervisorId],
    queryFn: () => fetchPerformance(params),
  });

  const { data: supervisors } = useQuery({
    queryKey: ['users', 'SUPERVISOR'],
    queryFn: () => listUsers('SUPERVISOR'),
    enabled: user?.role === 'ADMIN',
  });

  if (!user) return null;

  const handleExport = async (format: ExportFormat) => {
    await downloadExport(
      '/targets/performance/export',
      params,
      format,
      `performance_${month.year}-${String(month.month).padStart(2, '0')}`
    );
  };

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Targets &amp; Performance</h1>
          <p className="mt-1 text-sm text-slate-500">
            Each collector’s monthly target auto-sums their customers’ installments. Track collected
            vs. shortfall and which customers paid or didn’t (with reasons).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <MonthYearPicker value={month} onChange={setMonth} />
          <ExportButtons onExport={handleExport} disabled={isLoading || !!error} />
        </div>
      </div>

      {user.role === 'ADMIN' && (
        <div className="mb-4 max-w-xs">
          <label className="block">
            <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-500">
              Filter by supervisor
            </span>
            <select
              value={supervisorId}
              onChange={(e) => setSupervisorId(e.target.value)}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
            >
              <option value="">All supervisors</option>
              {supervisors?.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.fullName}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      {isLoading && <div className="text-sm text-slate-500">Loading…</div>}
      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {apiErrorMessage(error)}
        </div>
      )}

      {data && (
        <>
          <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <SummaryCard icon={<Target size={18} />} label={`Target (${monthLabel(month)})`} value={formatMoney(data.totals.target)} />
            <SummaryCard icon={<IndianRupee size={18} />} label="Collected" value={formatMoney(data.totals.collected)} tone="positive" />
            <SummaryCard icon={<TrendingDown size={18} />} label="Shortfall" value={formatMoney(data.totals.shortfall)} tone={Number(data.totals.shortfall) > 0 ? 'negative' : undefined} />
            <SummaryCard icon={<Users size={18} />} label="Customers Paid / Unpaid" value={`${data.totals.paidCustomers} / ${data.totals.unpaidCustomers}`} />
          </div>

          <PerformanceTable
            rows={data.rows}
            canManageTargets={canManageTargets}
            onPlan={setPlanFor}
            onViewBreakdown={setBreakdownFor}
          />
        </>
      )}

      {planFor && (
        <PlanModal row={planFor} month={month} onClose={() => setPlanFor(null)} />
      )}
      {breakdownFor && (
        <BreakdownModal row={breakdownFor} month={month} onClose={() => setBreakdownFor(null)} />
      )}
    </div>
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

function AchievementBar({ pct }: { pct: number | null }) {
  if (pct === null) {
    return <span className="text-xs italic text-slate-400">no target</span>;
  }
  const width = Math.min(pct, 100);
  const color = pct >= 90 ? 'bg-emerald-500' : pct >= 50 ? 'bg-amber-500' : 'bg-red-500';
  return (
    <div className="flex items-center gap-2">
      <div className="h-2 w-20 overflow-hidden rounded-full bg-slate-100">
        <div className={`h-full ${color}`} style={{ width: `${width}%` }} />
      </div>
      <span className="text-xs font-medium text-slate-600">{pct}%</span>
    </div>
  );
}

function PerformanceTable({
  rows,
  canManageTargets,
  onPlan,
  onViewBreakdown,
}: {
  rows: PerformanceRow[];
  canManageTargets: boolean;
  onPlan: (r: PerformanceRow) => void;
  onViewBreakdown: (r: PerformanceRow) => void;
}) {
  if (rows.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
        No collectors in scope.
      </div>
    );
  }
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
      <table className="min-w-full text-sm">
        <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-4 py-2">Collector</th>
            <th className="px-4 py-2 text-right">Target</th>
            <th className="px-4 py-2 text-right">Collected</th>
            <th className="px-4 py-2 text-right">Shortfall</th>
            <th className="px-4 py-2">Achieved</th>
            <th className="px-4 py-2 text-center">Paid</th>
            <th className="px-4 py-2 text-center">Unpaid</th>
            <th className="px-4 py-2"></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.collectorId} className="border-b border-slate-100 last:border-b-0">
              <td className="px-4 py-2">
                <div className="font-medium text-slate-900">{r.collectorName}</div>
                {r.supervisorName && <div className="text-xs text-slate-400">{r.supervisorName}</div>}
              </td>
              <td className="px-4 py-2 text-right text-slate-700">
                {r.hasTarget ? formatMoney(r.target) : <span className="text-xs italic text-slate-400">no customers</span>}
              </td>
              <td className="px-4 py-2 text-right font-medium text-emerald-700">{formatMoney(r.collected)}</td>
              <td className="px-4 py-2 text-right font-medium text-red-700">
                {Number(r.shortfall) > 0 ? formatMoney(r.shortfall) : <span className="text-slate-400">—</span>}
              </td>
              <td className="px-4 py-2"><AchievementBar pct={r.achievementPct} /></td>
              <td className="px-4 py-2 text-center text-slate-700">{r.paidCustomers}</td>
              <td className="px-4 py-2 text-center">
                <span className={r.unpaidCustomers > 0 ? 'font-medium text-amber-700' : 'text-slate-400'}>
                  {r.unpaidCustomers}
                </span>
              </td>
              <td className="whitespace-nowrap px-4 py-2 text-right">
                <button
                  type="button"
                  onClick={() => onViewBreakdown(r)}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-brand-700 hover:bg-brand-50"
                >
                  <ListChecks size={13} /> Breakdown
                </button>
                {canManageTargets && (
                  <button
                    type="button"
                    onClick={() => onPlan(r)}
                    className="ml-1 inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
                  >
                    <ClipboardList size={13} /> Assign
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

interface PlanRow {
  customerId: string;
  customerName: string;
  installmentAmount: string;
  expectedAmount: number;
  note: string;
}

function PlanModal({
  row,
  month,
  onClose,
}: {
  row: PerformanceRow;
  month: MonthFilter;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [edits, setEdits] = useState<Record<string, { expectedAmount: number; note: string }>>({});

  const { data, isLoading } = useQuery({
    queryKey: ['breakdown', row.collectorId, month.year, month.month],
    queryFn: () => fetchBreakdown(row.collectorId, month),
  });

  const planRows: PlanRow[] = useMemo(
    () =>
      (data?.customers ?? []).map((c) => ({
        customerId: c.id,
        customerName: c.customerName,
        installmentAmount: c.installmentAmount,
        expectedAmount: edits[c.id]?.expectedAmount ?? Number(c.expectedAmount),
        note: edits[c.id]?.note ?? c.dueNote ?? '',
      })),
    [data, edits]
  );

  const total = planRows.reduce((s, r) => s + (Number.isFinite(r.expectedAmount) ? r.expectedAmount : 0), 0);

  const setField = (id: string, field: 'expectedAmount' | 'note', value: number | string, base: PlanRow) => {
    setEdits((prev) => ({
      ...prev,
      [id]: {
        expectedAmount: field === 'expectedAmount' ? (value as number) : prev[id]?.expectedAmount ?? base.expectedAmount,
        note: field === 'note' ? (value as string) : prev[id]?.note ?? base.note,
      },
    }));
  };

  const mutation = useMutation({
    mutationFn: () =>
      savePlan({
        collectorId: row.collectorId,
        ...month,
        dues: planRows.map((r) => ({
          customerId: r.customerId,
          expectedAmount: r.expectedAmount,
          note: r.note || undefined,
        })),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['performance'] });
      queryClient.invalidateQueries({ queryKey: ['breakdown', row.collectorId] });
      onClose();
    },
    onError: (err) => setError(apiErrorMessage(err)),
  });

  return (
    <Modal open onClose={onClose} title={`Assign collection — ${row.collectorName}`} maxWidth="2xl">
      <p className="mb-3 text-sm text-slate-500">
        {monthLabel(month)} · Amounts default to each customer’s installment. Adjust any customer
        (e.g. add arrears); the collector’s target is the total below.
      </p>

      {isLoading && <div className="text-sm text-slate-500">Loading customers…</div>}

      {data && data.customers.length === 0 && (
        <div className="rounded-lg border border-dashed border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          <span className="font-medium text-slate-700">{row.collectorName}</span> has no customers yet.
          Assign customers to this collector on the <span className="font-medium">Customers</span> page,
          then come back here to set their monthly collection.
        </div>
      )}

      {data && data.customers.length > 0 && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            mutation.mutate();
          }}
        >
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="min-w-full text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2">Customer</th>
                  <th className="px-3 py-2 text-right">Base EMI</th>
                  <th className="px-3 py-2 text-right">Expected this month</th>
                  <th className="px-3 py-2">Note</th>
                </tr>
              </thead>
              <tbody>
                {planRows.map((r) => {
                  const adjusted = Number(r.installmentAmount) !== r.expectedAmount;
                  return (
                    <tr key={r.customerId} className="border-b border-slate-100 last:border-b-0">
                      <td className="px-3 py-2 font-medium text-slate-900">{r.customerName}</td>
                      <td className="px-3 py-2 text-right text-slate-500">{formatMoney(r.installmentAmount)}</td>
                      <td className="px-3 py-2 text-right">
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={Number.isFinite(r.expectedAmount) ? r.expectedAmount : ''}
                          onChange={(e) => setField(r.customerId, 'expectedAmount', Number(e.target.value), r)}
                          className={
                            'w-28 rounded-md border bg-white px-2 py-1 text-right text-sm shadow-sm focus:outline-none focus:ring-1 ' +
                            (adjusted
                              ? 'border-amber-300 focus:border-amber-500 focus:ring-amber-500'
                              : 'border-slate-300 focus:border-brand-500 focus:ring-brand-500')
                          }
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          value={r.note}
                          onChange={(e) => setField(r.customerId, 'note', e.target.value, r)}
                          placeholder={adjusted ? 'Reason for adjustment' : 'optional'}
                          className="w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-sm shadow-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-slate-50 font-semibold text-slate-900">
                  <td className="px-3 py-2" colSpan={2}>Total target</td>
                  <td className="px-3 py-2 text-right">{formatMoney(total)}</td>
                  <td className="px-3 py-2"></td>
                </tr>
              </tfoot>
            </table>
          </div>

          {error && <div className="mt-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}

          <div className="mt-4 flex justify-end gap-2">
            <button type="button" onClick={onClose} className={btnSecondary}>Cancel</button>
            <button type="submit" disabled={mutation.isPending} className={btnPrimary}>
              {mutation.isPending ? 'Saving…' : 'Save assignment'}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}

function BreakdownModal({
  row,
  month,
  onClose,
}: {
  row: PerformanceRow;
  month: MonthFilter;
  onClose: () => void;
}) {
  const { data, isLoading, error } = useQuery({
    queryKey: ['breakdown', row.collectorId, month.year, month.month],
    queryFn: () => fetchBreakdown(row.collectorId, month),
  });

  const handleExport = async (format: ExportFormat) => {
    await downloadExport(
      '/targets/breakdown/export',
      { collectorId: row.collectorId, ...month },
      format,
      `breakdown_${row.username}_${month.year}-${String(month.month).padStart(2, '0')}`
    );
  };

  return (
    <Modal open onClose={onClose} title={`${row.collectorName} — ${monthLabel(month)}`} maxWidth="2xl">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-4 text-sm">
          <Stat label="Expected" value={data ? formatMoney(data.totalExpected) : '—'} />
          <Stat label="Collected" value={data ? formatMoney(data.collected) : '—'} tone="positive" />
          <Stat label="Paid" value={data ? String(data.paidCustomers) : '—'} />
          <Stat label="Unpaid" value={data ? String(data.unpaidCustomers) : '—'} tone="warning" />
        </div>
        <ExportButtons onExport={handleExport} disabled={isLoading || !!error} />
      </div>

      {isLoading && <div className="text-sm text-slate-500">Loading…</div>}
      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {apiErrorMessage(error)}
        </div>
      )}
      {data && <BreakdownTable customers={data.customers} month={month} />}
    </Modal>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: 'positive' | 'warning' }) {
  const color = tone === 'positive' ? 'text-emerald-700' : tone === 'warning' ? 'text-amber-700' : 'text-slate-900';
  return (
    <div>
      <div className="text-xs uppercase tracking-wide text-slate-400">{label}</div>
      <div className={`text-base font-semibold ${color}`}>{value}</div>
    </div>
  );
}

function BreakdownTable({ customers, month }: { customers: BreakdownCustomer[]; month: MonthFilter }) {
  const [editing, setEditing] = useState<string | null>(null);

  if (customers.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        No customers assigned to this collector.
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200">
      <table className="min-w-full text-sm">
        <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-3 py-2">Customer</th>
            <th className="px-3 py-2 text-right">Expected</th>
            <th className="px-3 py-2 text-center">This month</th>
            <th className="px-3 py-2">Reason (if unpaid)</th>
            <th className="px-3 py-2"></th>
          </tr>
        </thead>
        <tbody>
          {customers.map((c) => (
            <BreakdownRow
              key={c.id}
              customer={c}
              month={month}
              editing={editing === c.id}
              onEdit={() => setEditing(c.id)}
              onCloseEdit={() => setEditing(null)}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function BreakdownRow({
  customer,
  month,
  editing,
  onEdit,
  onCloseEdit,
}: {
  customer: BreakdownCustomer;
  month: MonthFilter;
  editing: boolean;
  onEdit: () => void;
  onCloseEdit: () => void;
}) {
  const adjusted = customer.installmentAmount !== customer.expectedAmount;
  return (
    <>
      <tr className="border-b border-slate-100">
        <td className="px-3 py-2">
          <div className="font-medium text-slate-900">{customer.customerName}</div>
          <div className="text-xs text-slate-400">{customer.loanAccountNumber} · {customer.product}</div>
        </td>
        <td className="px-3 py-2 text-right text-slate-700">
          {formatMoney(customer.expectedAmount)}
          {adjusted && (
            <div className="text-xs text-amber-600" title={`Base EMI ${formatMoney(customer.installmentAmount)}`}>
              adjusted
            </div>
          )}
        </td>
        <td className="px-3 py-2 text-center">
          {customer.paidThisMonth ? (
            <span className="inline-flex flex-col items-center">
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">Paid</span>
              <span className="mt-0.5 text-xs text-slate-500">{formatMoney(customer.amountPaidThisMonth)}</span>
            </span>
          ) : (
            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">Unpaid</span>
          )}
        </td>
        <td className="px-3 py-2">
          {customer.reason ? (
            <div>
              <div className="text-slate-800">{nonPaymentReasonLabel(customer.reason)}</div>
              {customer.reasonNote && <div className="text-xs text-slate-500">{customer.reasonNote}</div>}
              {customer.promisedToPayAt && (
                <div className="text-xs text-amber-700">Promised: {formatDate(customer.promisedToPayAt)}</div>
              )}
            </div>
          ) : (
            <span className="text-xs text-slate-400">{customer.paidThisMonth ? '—' : 'Not recorded'}</span>
          )}
        </td>
        <td className="px-3 py-2 text-right">
          {!customer.paidThisMonth && !editing && (
            <button
              type="button"
              onClick={onEdit}
              className="rounded-md px-2 py-1 text-xs font-medium text-brand-700 hover:bg-brand-50"
            >
              {customer.reason ? 'Edit reason' : 'Log reason'}
            </button>
          )}
        </td>
      </tr>
      {editing && (
        <tr className="bg-slate-50">
          <td colSpan={5} className="px-3 py-3">
            <LogReasonForm customer={customer} month={month} onDone={onCloseEdit} />
          </td>
        </tr>
      )}
    </>
  );
}

function LogReasonForm({
  customer,
  month,
  onDone,
}: {
  customer: BreakdownCustomer;
  month: MonthFilter;
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const [reason, setReason] = useState<NonPaymentReason>(customer.reason ?? 'NOT_AVAILABLE');
  const [note, setNote] = useState(customer.reasonNote ?? '');
  const [promise, setPromise] = useState(customer.promisedToPayAt?.slice(0, 10) ?? '');
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () =>
      upsertNonPayment({
        customerId: customer.id,
        ...month,
        reason,
        note: note || undefined,
        promisedToPayAt: promise || undefined,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['breakdown'] });
      queryClient.invalidateQueries({ queryKey: ['performance'] });
      onDone();
    },
    onError: (err) => setError(apiErrorMessage(err)),
  });

  const inputCls =
    'w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm shadow-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500';

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        mutation.mutate();
      }}
      className="grid grid-cols-1 gap-3 sm:grid-cols-3"
    >
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-slate-600">Reason</span>
        <select value={reason} onChange={(e) => setReason(e.target.value as NonPaymentReason)} className={inputCls}>
          {NON_PAYMENT_REASONS.map((r) => (
            <option key={r.value} value={r.value}>{r.label}</option>
          ))}
        </select>
      </label>
      <label className="block sm:col-span-2">
        <span className="mb-1 block text-xs font-medium text-slate-600">Note</span>
        <input value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} placeholder="What did the customer say?" />
      </label>
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-slate-600">Promised to pay by (optional)</span>
        <input type="date" value={promise} onChange={(e) => setPromise(e.target.value)} className={inputCls} />
      </label>
      <div className="flex items-end gap-2 sm:col-span-2">
        <button type="submit" disabled={mutation.isPending} className={btnPrimary}>
          {mutation.isPending ? 'Saving…' : 'Save reason'}
        </button>
        <button type="button" onClick={onDone} className={btnSecondary}>Cancel</button>
        {error && <span className="text-xs text-red-600">{error}</span>}
      </div>
    </form>
  );
}

const btnPrimary =
  'rounded-md bg-brand-600 px-3 py-2 text-sm font-medium text-white shadow-sm hover:bg-brand-700 disabled:opacity-60';
const btnSecondary =
  'rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50';
