import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { UserSquare, IndianRupee, TrendingDown, Clock, Image as ImageIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../auth/AuthContext';
import {
  fetchAdminDashboard,
  fetchAdminMonthly,
  fetchCollectorDashboard,
  fetchSupervisorDashboard,
} from '../api/dashboard';
import { formatDate, formatDateTime, formatMoney } from '../lib/format';
import { apiErrorMessage } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import { ScreenshotPreview } from '../components/ScreenshotPreview';
import type { CollectionRecord, DashboardParams, DashboardRange } from '../types';

const RANGE_OPTIONS: { value: DashboardRange; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'Last 7 days' },
  { value: 'month', label: 'This month' },
  { value: 'all', label: 'All time' },
  { value: 'custom', label: 'Custom' },
];

function ymd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function DashboardPage() {
  const { user } = useAuth();
  const [range, setRange] = useState<DashboardRange>('today');
  const [from, setFrom] = useState(() => ymd(new Date(new Date().getFullYear(), new Date().getMonth(), 1)));
  const [to, setTo] = useState(() => ymd(new Date()));

  if (!user) return null;

  const params: DashboardParams = range === 'custom' ? { range, from, to } : { range };

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Dashboard</h1>
          <p className="mt-1 text-sm text-slate-500">
            Welcome back, {user.fullName}. Here&apos;s a snapshot of activity.
          </p>
        </div>
        <RangeChips value={range} onChange={setRange} />
      </div>

      {range === 'custom' && (
        <CustomRangeBar from={from} to={to} onFrom={setFrom} onTo={setTo} />
      )}

      {user.role === 'ADMIN' && <AdminDashboard params={params} />}
      {user.role === 'SUPERVISOR' && <SupervisorDashboard params={params} />}
      {user.role === 'COLLECTOR' && <CollectorDashboard params={params} />}
    </div>
  );
}

function CustomRangeBar({
  from,
  to,
  onFrom,
  onTo,
}: {
  from: string;
  to: string;
  onFrom: (v: string) => void;
  onTo: (v: string) => void;
}) {
  const inputCls =
    'rounded-md border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500';
  return (
    <div className="mb-6 flex flex-wrap items-end gap-3 rounded-lg border border-slate-200 bg-white p-3 shadow-sm">
      <label className="block">
        <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-500">From</span>
        <input type="date" value={from} max={to || undefined} onChange={(e) => onFrom(e.target.value)} className={inputCls} />
      </label>
      <label className="block">
        <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-500">To</span>
        <input type="date" value={to} min={from || undefined} onChange={(e) => onTo(e.target.value)} className={inputCls} />
      </label>
      <p className="pb-2 text-xs text-slate-400">Collection total reflects this date range.</p>
    </div>
  );
}

function RangeChips({
  value,
  onChange,
}: {
  value: DashboardRange;
  onChange: (r: DashboardRange) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1 rounded-lg border border-slate-200 bg-white p-1 shadow-sm">
      {RANGE_OPTIONS.map((opt) => (
        <button
          key={opt.value}
          type="button"
          onClick={() => onChange(opt.value)}
          className={
            'rounded-md px-3 py-1.5 text-xs font-medium transition-colors ' +
            (value === opt.value
              ? 'bg-brand-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900')
          }
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

function rangeLabel(params: DashboardParams): string {
  if (params.range === 'custom') {
    const { from, to } = params;
    if (from && to) return `${formatDate(from)} – ${formatDate(to)}`;
    if (from) return `From ${formatDate(from)}`;
    if (to) return `Until ${formatDate(to)}`;
    return 'Custom';
  }
  return RANGE_OPTIONS.find((o) => o.value === params.range)?.label ?? params.range;
}

function AdminDashboard({ params }: { params: DashboardParams }) {
  const dashboard = useQuery({
    queryKey: ['dashboard', 'admin', params.range, params.from, params.to],
    queryFn: () => fetchAdminDashboard(params),
  });
  const monthly = useQuery({
    queryKey: ['dashboard', 'admin', 'monthly', 12],
    queryFn: () => fetchAdminMonthly(12),
  });

  if (dashboard.isLoading) return <Skeleton />;
  if (dashboard.error) return <ErrorBox message={apiErrorMessage(dashboard.error)} />;
  if (!dashboard.data) return null;

  const data = dashboard.data;

  return (
    <div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={<UserSquare size={18} />} label="Total Customers" value={data.totalCustomers.toString()} />
        <StatCard icon={<TrendingDown size={18} />} label="Total Outstanding" value={formatMoney(data.totalOutstanding)} />
        <StatCard
          icon={<IndianRupee size={18} />}
          label={`Collection (${rangeLabel(params)})`}
          value={formatMoney(data.rangeCollection)}
        />
        <StatCard
          icon={<Clock size={18} />}
          label="Awaiting Approval"
          value={data.pendingApprovalsCount.toString()}
          tone={data.pendingApprovalsCount > 0 ? 'warning' : undefined}
        />
      </div>

      <div className="mt-8 rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-3 text-base font-semibold text-slate-900">Monthly Collections (last 12 months)</h2>
        {monthly.isLoading ? (
          <div className="h-64 animate-pulse rounded-md bg-slate-100" />
        ) : monthly.error ? (
          <ErrorBox message={apiErrorMessage(monthly.error)} />
        ) : monthly.data ? (
          <MonthlyChart series={monthly.data.series} />
        ) : null}
      </div>

      <h2 className="mt-8 mb-3 text-base font-semibold text-slate-900">Recent Collections</h2>
      <RecentCollectionsTable items={data.recentCollections} />
    </div>
  );
}

function MonthlyChart({ series }: { series: { month: string; amount: string }[] }) {
  const data = series.map((s) => ({
    month: s.month.slice(5) + '/' + s.month.slice(2, 4), // 'MM/YY'
    amount: Number(s.amount),
  }));
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 16, left: 0, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
          <XAxis dataKey="month" stroke="#64748b" fontSize={12} />
          <YAxis
            stroke="#64748b"
            fontSize={12}
            tickFormatter={(v) => {
              if (v >= 100000) return `${(v / 100000).toFixed(1)}L`;
              if (v >= 1000) return `${(v / 1000).toFixed(0)}k`;
              return String(v);
            }}
          />
          <Tooltip
            formatter={(value: number) => formatMoney(value)}
            labelFormatter={(label) => `Month: ${label}`}
            cursor={{ fill: '#f1f5f9' }}
            contentStyle={{ borderRadius: 6, fontSize: 12 }}
          />
          <Bar dataKey="amount" fill="#0073c5" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function SupervisorDashboard({ params }: { params: DashboardParams }) {
  const { data, isLoading, error } = useQuery({
    queryKey: ['dashboard', 'supervisor', params.range, params.from, params.to],
    queryFn: () => fetchSupervisorDashboard(params),
  });

  if (isLoading) return <Skeleton />;
  if (error) return <ErrorBox message={apiErrorMessage(error)} />;
  if (!data) return null;

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <StatCard icon={<UserSquare size={18} />} label="Assigned Customers" value={data.assignedCustomers.toString()} />
      <StatCard
        icon={<IndianRupee size={18} />}
        label={`Collection (${rangeLabel(params)})`}
        value={formatMoney(data.rangeCollection)}
      />
      <StatCard icon={<IndianRupee size={18} />} label="Team Collections (all time)" value={formatMoney(data.teamCollectionsTotal)} />
      <StatCard icon={<TrendingDown size={18} />} label="Pending Recovery" value={formatMoney(data.pendingRecovery)} />
    </div>
  );
}

function CollectorDashboard({ params }: { params: DashboardParams }) {
  const { data, isLoading, error } = useQuery({
    queryKey: ['dashboard', 'collector', params.range, params.from, params.to],
    queryFn: () => fetchCollectorDashboard(params),
  });

  if (isLoading) return <Skeleton />;
  if (error) return <ErrorBox message={apiErrorMessage(error)} />;
  if (!data) return null;

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <StatCard icon={<UserSquare size={18} />} label="Assigned Customers" value={data.assignedCustomers.toString()} />
      <StatCard
        icon={<IndianRupee size={18} />}
        label={`Collection (${rangeLabel(params)})`}
        value={formatMoney(data.rangeCollection)}
      />
      <StatCard icon={<IndianRupee size={18} />} label="Total Recovery (all time)" value={formatMoney(data.totalRecovery)} />
      <StatCard icon={<TrendingDown size={18} />} label="Pending Recovery" value={formatMoney(data.pendingRecovery)} />
    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
  tone,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  tone?: 'warning';
}) {
  const valueColor = tone === 'warning' ? 'text-amber-700' : 'text-slate-900';
  const border = tone === 'warning' ? 'border-amber-200 bg-amber-50/40' : 'border-slate-200 bg-white';
  return (
    <div className={`rounded-lg border p-4 shadow-sm ${border}`}>
      <div className="flex items-center gap-2 text-slate-500">
        {icon}
        <span className="text-xs font-medium uppercase tracking-wide">{label}</span>
      </div>
      <div className={`mt-2 text-xl font-semibold ${valueColor}`}>{value}</div>
    </div>
  );
}

function Skeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="h-24 animate-pulse rounded-lg border border-slate-200 bg-slate-100" />
      ))}
    </div>
  );
}

function ErrorBox({ message }: { message: string }) {
  return (
    <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
      {message}
    </div>
  );
}

function RecentCollectionsTable({ items }: { items: CollectionRecord[] }) {
  const [preview, setPreview] = useState<string | null>(null);

  if (items.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        No collections yet.
      </div>
    );
  }

  return (
    <>
      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
        <table className="min-w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-2">Date</th>
              <th className="px-4 py-2">Customer</th>
              <th className="px-4 py-2">Collected By</th>
              <th className="px-4 py-2">Mode</th>
              <th className="px-4 py-2 text-right">Amount</th>
              <th className="px-4 py-2">Status</th>
              <th className="px-4 py-2">Proof</th>
            </tr>
          </thead>
          <tbody>
            {items.map((c) => (
              <tr key={c.id} className="border-b border-slate-100 last:border-b-0">
                <td className="whitespace-nowrap px-4 py-2 text-slate-600">{formatDateTime(c.collectedAt)}</td>
                <td className="px-4 py-2 text-slate-900">
                  {c.customer.customerName}
                  <span className="ml-2 text-xs text-slate-400">{c.customer.loanAccountNumber}</span>
                </td>
                <td className="px-4 py-2 text-slate-600">{c.collectedBy.fullName}</td>
                <td className="px-4 py-2">
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700">
                    {c.paymentMode}
                  </span>
                </td>
                <td className="px-4 py-2 text-right font-medium text-slate-900">
                  {formatMoney(c.amount)}
                </td>
                <td className="px-4 py-2"><StatusBadge status={c.status} /></td>
                <td className="px-4 py-2">
                  {c.screenshotUrl ? (
                    <button
                      type="button"
                      onClick={() => setPreview(c.screenshotUrl!)}
                      className="inline-flex items-center gap-1 text-xs text-brand-700 hover:underline"
                    >
                      <ImageIcon size={14} /> View
                    </button>
                  ) : (
                    <span className="text-xs text-slate-400">—</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {preview && <ScreenshotPreview url={preview} onClose={() => setPreview(null)} />}
    </>
  );
}
