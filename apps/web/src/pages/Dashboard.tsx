import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { UserSquare, IndianRupee, TrendingDown, Clock, Image as ImageIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { useAuth } from '../auth/AuthContext';
import {
  fetchAdminDashboard,
  fetchCollectorDashboard,
  fetchSupervisorDashboard,
} from '../api/dashboard';
import { formatDateTime, formatMoney } from '../lib/format';
import { apiErrorMessage } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import { ScreenshotPreview } from '../components/ScreenshotPreview';
import type { CollectionRecord } from '../types';

export function DashboardPage() {
  const { user } = useAuth();
  if (!user) return null;

  return (
    <div>
      <h1 className="mb-1 text-2xl font-semibold text-slate-900">Dashboard</h1>
      <p className="mb-6 text-sm text-slate-500">
        Welcome back, {user.fullName}. Here&apos;s a snapshot of activity.
      </p>

      {user.role === 'ADMIN' && <AdminDashboard />}
      {user.role === 'SUPERVISOR' && <SupervisorDashboard />}
      {user.role === 'COLLECTOR' && <CollectorDashboard />}
    </div>
  );
}

function AdminDashboard() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['dashboard', 'admin'],
    queryFn: fetchAdminDashboard,
  });

  if (isLoading) return <Skeleton />;
  if (error) return <ErrorBox message={apiErrorMessage(error)} />;
  if (!data) return null;

  return (
    <div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={<UserSquare size={18} />} label="Total Customers" value={data.totalCustomers.toString()} />
        <StatCard icon={<TrendingDown size={18} />} label="Total Outstanding" value={formatMoney(data.totalOutstanding)} />
        <StatCard icon={<IndianRupee size={18} />} label="Today's Collection" value={formatMoney(data.todaysCollection)} />
        <StatCard
          icon={<Clock size={18} />}
          label="Awaiting Approval"
          value={data.pendingApprovalsCount.toString()}
          tone={data.pendingApprovalsCount > 0 ? 'warning' : undefined}
        />
      </div>

      <h2 className="mt-8 mb-3 text-base font-semibold text-slate-900">Recent Collections</h2>
      <RecentCollectionsTable items={data.recentCollections} />
    </div>
  );
}

function SupervisorDashboard() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['dashboard', 'supervisor'],
    queryFn: fetchSupervisorDashboard,
  });

  if (isLoading) return <Skeleton />;
  if (error) return <ErrorBox message={apiErrorMessage(error)} />;
  if (!data) return null;

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <StatCard icon={<UserSquare size={18} />} label="Assigned Customers" value={data.assignedCustomers.toString()} />
      <StatCard icon={<IndianRupee size={18} />} label="Today's Collection" value={formatMoney(data.todaysCollection)} />
      <StatCard icon={<IndianRupee size={18} />} label="Team Collections" value={formatMoney(data.teamCollectionsTotal)} />
      <StatCard icon={<TrendingDown size={18} />} label="Pending Recovery" value={formatMoney(data.pendingRecovery)} />
    </div>
  );
}

function CollectorDashboard() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['dashboard', 'collector'],
    queryFn: fetchCollectorDashboard,
  });

  if (isLoading) return <Skeleton />;
  if (error) return <ErrorBox message={apiErrorMessage(error)} />;
  if (!data) return null;

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <StatCard icon={<UserSquare size={18} />} label="Assigned Customers" value={data.assignedCustomers.toString()} />
      <StatCard icon={<IndianRupee size={18} />} label="Today's Collection" value={formatMoney(data.todaysCollection)} />
      <StatCard icon={<IndianRupee size={18} />} label="Total Recovery" value={formatMoney(data.totalRecovery)} />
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
