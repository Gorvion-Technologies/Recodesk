import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Image as ImageIcon, Plus } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { getCustomer } from '../api/customers';
import { createCollection, type CreateCollectionInput } from '../api/collections';
import { apiErrorMessage, apiFieldErrors } from '../api/client';
import { Modal } from '../components/Modal';
import { ScreenshotPreview } from '../components/ScreenshotPreview';
import { StatusBadge } from '../components/StatusBadge';
import { formatDateTime, formatMoney } from '../lib/format';
import type { CollectionStatus, PaymentMode } from '../types';

export function CustomerDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const [openCollect, setOpenCollect] = useState(false);

  const { data: customer, isLoading, error } = useQuery({
    queryKey: ['customer', id],
    queryFn: () => getCustomer(id!),
    enabled: !!id,
  });

  if (!user) return null;
  if (isLoading) return <div className="text-sm text-slate-500">Loading...</div>;
  if (error)
    return (
      <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
        {apiErrorMessage(error)}
      </div>
    );
  if (!customer) return null;

  const canCollect =
    (user.role === 'COLLECTOR' && customer.collectorId === user.id) ||
    (user.role === 'SUPERVISOR' && customer.supervisorId === user.id);

  return (
    <div>
      <Link
        to="/customers"
        className="mb-4 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-900"
      >
        <ArrowLeft size={14} /> Back to customers
      </Link>

      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">{customer.customerName}</h1>
          <p className="mt-1 text-sm text-slate-500">
            Loan account: <span className="font-mono">{customer.loanAccountNumber}</span>
          </p>
        </div>
        {canCollect && (
          <button
            type="button"
            onClick={() => setOpenCollect(true)}
            className="inline-flex items-center gap-2 rounded-md bg-brand-600 px-3 py-2 text-sm font-medium text-white shadow-sm hover:bg-brand-700"
          >
            <Plus size={16} /> Record collection
          </button>
        )}
      </div>

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Original Loan" value={formatMoney(customer.originalLoanAmount)} />
        <Stat label="Total Collected" value={formatMoney(customer.totalCollected)} tone="positive" />
        <Stat label="Pending" value={formatMoney(customer.pendingAmount)} tone="negative" />
        <Stat
          label="Awaiting Approval"
          value={formatMoney(customer.pendingApproval ?? '0')}
          tone={Number(customer.pendingApproval ?? 0) > 0 ? 'warning' : undefined}
        />
      </div>

      <div className="mb-6 rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-3 text-sm font-semibold text-slate-900">Details</h2>
        <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
          <Row label="Mobile" value={customer.mobileNumber} />
          <Row label="Product" value={customer.product} />
          <Row label="Monthly EMI" value={formatMoney(customer.installmentAmount)} />
          <Row
            label="Tenure"
            value={customer.tenureMonths ? `${customer.tenureMonths} months` : '—'}
          />
          <Row label="Location" value={customer.location ?? '—'} />
          <Row label="Address" value={customer.address} />
          <Row label="Supervisor" value={customer.supervisor?.fullName ?? '—'} />
          <Row label="Collector" value={customer.collector?.fullName ?? '—'} />
          <Row label="Remarks" value={customer.remarks ?? '—'} />
        </dl>
      </div>

      <h2 className="mb-3 text-base font-semibold text-slate-900">Collection History</h2>
      <CollectionsList collections={customer.collections} />

      {openCollect && (
        <RecordCollectionModal
          customerId={customer.id}
          customerName={customer.customerName}
          pendingAmount={customer.pendingAmount}
          onClose={() => setOpenCollect(false)}
        />
      )}
    </div>
  );
}

function Stat({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: 'positive' | 'negative' | 'warning';
}) {
  const color =
    tone === 'positive'
      ? 'text-emerald-700'
      : tone === 'negative'
        ? 'text-red-700'
        : tone === 'warning'
          ? 'text-amber-700'
          : 'text-slate-900';
  const border = tone === 'warning' ? 'border-amber-200 bg-amber-50/40' : 'border-slate-200 bg-white';
  return (
    <div className={`rounded-lg border p-4 shadow-sm ${border}`}>
      <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</div>
      <div className={`mt-1 text-xl font-semibold ${color}`}>{value}</div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-slate-400">{label}</dt>
      <dd className="mt-0.5 text-slate-900">{value}</dd>
    </div>
  );
}

interface HistoryCollection {
  id: string;
  amount: string;
  paymentMode: PaymentMode;
  screenshotUrl: string | null;
  remarks: string | null;
  status: CollectionStatus;
  collectedAt: string;
  collectedBy: { fullName: string; role: string };
}

function CollectionsList({ collections }: { collections: HistoryCollection[] }) {
  const [preview, setPreview] = useState<string | null>(null);

  if (collections.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        No collections recorded yet.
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
              <th className="px-4 py-2">By</th>
              <th className="px-4 py-2">Mode</th>
              <th className="px-4 py-2 text-right">Amount</th>
              <th className="px-4 py-2">Status</th>
              <th className="px-4 py-2">Proof</th>
              <th className="px-4 py-2">Remarks</th>
            </tr>
          </thead>
          <tbody>
            {collections.map((c) => (
              <tr key={c.id} className="border-b border-slate-100 last:border-b-0">
                <td className="whitespace-nowrap px-4 py-2 text-slate-600">{formatDateTime(c.collectedAt)}</td>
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
                      onClick={() => setPreview(c.screenshotUrl!)}
                      className="inline-flex items-center gap-1 text-xs text-brand-700 hover:underline"
                    >
                      <ImageIcon size={14} /> View
                    </button>
                  ) : (
                    <span className="text-xs text-slate-400">—</span>
                  )}
                </td>
                <td className="px-4 py-2 text-slate-600">{c.remarks ?? <span className="text-slate-400">—</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {preview && <ScreenshotPreview url={preview} onClose={() => setPreview(null)} />}
    </>
  );
}

function RecordCollectionModal({
  customerId,
  customerName,
  pendingAmount,
  onClose,
}: {
  customerId: string;
  customerName: string;
  pendingAmount: string;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const initial: CreateCollectionInput = {
    customerId,
    amount: 0,
    paymentMode: 'CASH',
    remarks: '',
  };
  const [form, setForm] = useState<CreateCollectionInput>(initial);
  const [file, setFile] = useState<File | null>(null);
  const [topError, setTopError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Reset every time it opens for a different customer
  useEffect(() => {
    setForm({ customerId, amount: 0, paymentMode: 'CASH', remarks: '' });
    setFile(null);
    setTopError(null);
    setFieldErrors({});
  }, [customerId]);

  const mutation = useMutation({
    mutationFn: () => createCollection({ ...form, screenshot: file ?? undefined }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['customer', customerId] });
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      queryClient.invalidateQueries({ queryKey: ['collections'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      onClose();
    },
    onError: (err) => {
      const fields = apiFieldErrors(err);
      setFieldErrors(fields);
      setTopError(Object.keys(fields).length === 0 ? apiErrorMessage(err) : null);
    },
  });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setTopError(null);
    setFieldErrors({});
    if (form.paymentMode === 'UPI' && !file) {
      setFieldErrors({ screenshot: 'UPI collections require a screenshot.' });
      return;
    }
    mutation.mutate();
  }

  return (
    <Modal open onClose={onClose} title={`Record collection - ${customerName}`}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div className="rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-600">
          Pending balance: <span className="font-medium text-red-700">{formatMoney(pendingAmount)}</span>
        </div>

        <Field label="Amount" error={fieldErrors.amount}>
          <input
            type="number"
            min={0.01}
            max={Number(pendingAmount)}
            step="0.01"
            value={form.amount || ''}
            onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })}
            className={inputCls(!!fieldErrors.amount)}
          />
        </Field>

        <Field label="Payment mode" error={fieldErrors.paymentMode}>
          <select
            value={form.paymentMode}
            onChange={(e) => setForm({ ...form, paymentMode: e.target.value as PaymentMode })}
            className={inputCls(!!fieldErrors.paymentMode)}
          >
            <option value="CASH">Cash</option>
            <option value="UPI">UPI (screenshot required)</option>
          </select>
        </Field>

        <Field
          label={
            form.paymentMode === 'UPI'
              ? 'Payment screenshot (required)'
              : 'Payment proof (optional)'
          }
          error={fieldErrors.screenshot}
        >
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-brand-50 file:px-3 file:py-2 file:text-sm file:font-medium file:text-brand-700 hover:file:bg-brand-100"
          />
          <p className="mt-1 text-xs text-slate-500">
            {form.paymentMode === 'UPI'
              ? 'Attach the UPI transaction screenshot. PNG, JPEG, or WebP, up to 5 MB.'
              : 'Optionally attach proof (e.g. a cash-receipt photo). PNG, JPEG, or WebP, up to 5 MB.'}
          </p>
        </Field>

        {form.paymentMode === 'UPI' && (
          <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            UPI collections need Admin approval before they reduce the pending balance.
          </div>
        )}

        <Field label="Remarks (optional)" error={fieldErrors.remarks}>
          <input
            value={form.remarks ?? ''}
            onChange={(e) => setForm({ ...form, remarks: e.target.value })}
            className={inputCls(!!fieldErrors.remarks)}
          />
        </Field>

        {topError && (
          <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{topError}</div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className={btnSecondary}>
            Cancel
          </button>
          <button type="submit" disabled={mutation.isPending} className={btnPrimary}>
            {mutation.isPending ? 'Saving...' : 'Record collection'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-slate-700">{label}</span>
      {children}
      {error && <span className="mt-1 block text-xs font-medium text-red-600">{error}</span>}
    </label>
  );
}

const inputClass =
  'w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500';

function inputCls(hasError: boolean): string {
  if (hasError) {
    return 'w-full rounded-md border border-red-400 bg-red-50/40 px-3 py-2 text-sm shadow-sm focus:border-red-500 focus:outline-none focus:ring-1 focus:ring-red-500';
  }
  return inputClass;
}

const btnPrimary =
  'rounded-md bg-brand-600 px-3 py-2 text-sm font-medium text-white shadow-sm hover:bg-brand-700 disabled:opacity-60';

const btnSecondary =
  'rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50';
