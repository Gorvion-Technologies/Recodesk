import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { listCollections } from '../api/collections';
import { apiErrorMessage } from '../api/client';
import { formatDateTime, formatMoney } from '../lib/format';
import type { CollectionRecord } from '../types';
import { useAuth } from '../auth/AuthContext';

export function CollectionsPage() {
  const { user } = useAuth();
  const { data, isLoading, error } = useQuery({
    queryKey: ['collections'],
    queryFn: () => listCollections(),
  });

  if (!user) return null;

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-semibold text-slate-900">Collections</h1>
        <p className="mt-1 text-sm text-slate-500">
          {user.role === 'ADMIN' && 'All collections across the system.'}
          {user.role === 'SUPERVISOR' && 'Collections from customers assigned to your team.'}
          {user.role === 'COLLECTOR' && 'Collections you have recorded.'}
        </p>
      </div>

      {isLoading && <div className="text-sm text-slate-500">Loading...</div>}
      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {apiErrorMessage(error)}
        </div>
      )}

      {data && <CollectionsTable items={data} />}
    </div>
  );
}

function CollectionsTable({ items }: { items: CollectionRecord[] }) {
  if (items.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
        No collections recorded yet. Open a customer detail page to record one.
      </div>
    );
  }
  return (
    <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
      <table className="min-w-full text-sm">
        <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-4 py-2">Date</th>
            <th className="px-4 py-2">Customer</th>
            <th className="px-4 py-2">Collected By</th>
            <th className="px-4 py-2">Mode</th>
            <th className="px-4 py-2 text-right">Amount</th>
            <th className="px-4 py-2">Proof</th>
            <th className="px-4 py-2">Remarks</th>
          </tr>
        </thead>
        <tbody>
          {items.map((c) => (
            <tr key={c.id} className="border-b border-slate-100 last:border-b-0">
              <td className="px-4 py-2 text-slate-600">{formatDateTime(c.collectedAt)}</td>
              <td className="px-4 py-2">
                <Link to={`/customers/${c.customer.id}`} className="font-medium text-brand-700 hover:underline">
                  {c.customer.customerName}
                </Link>
                <div className="text-xs text-slate-500">{c.customer.loanAccountNumber}</div>
              </td>
              <td className="px-4 py-2 text-slate-700">
                {c.collectedBy.fullName} <span className="text-xs text-slate-400">({c.collectedBy.role})</span>
              </td>
              <td className="px-4 py-2">
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700">{c.paymentMode}</span>
              </td>
              <td className="px-4 py-2 text-right font-medium text-slate-900">{formatMoney(c.amount)}</td>
              <td className="px-4 py-2">
                {c.screenshotUrl ? (
                  <a href={c.screenshotUrl} target="_blank" rel="noreferrer" className="text-xs text-brand-700 hover:underline">
                    View
                  </a>
                ) : (
                  <span className="text-xs text-slate-400">—</span>
                )}
              </td>
              <td className="px-4 py-2 text-slate-600">
                {c.remarks ?? <span className="text-slate-400">—</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
