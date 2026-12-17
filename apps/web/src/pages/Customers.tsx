import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Search } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import {
  assignCollector,
  assignSupervisor,
  createCustomer,
  listCustomers,
  type CreateCustomerInput,
} from '../api/customers';
import { listUsers } from '../api/users';
import { apiErrorMessage, apiFieldErrors } from '../api/client';
import { downloadExport, type ExportFormat } from '../api/export';
import { Modal } from '../components/Modal';
import { ExportButtons } from '../components/ExportButtons';
import { formatMoney } from '../lib/format';
import { PRODUCTS, type CustomerSummary, type Product } from '../types';

export function CustomersPage() {
  const { user } = useAuth();
  const [search, setSearch] = useState('');
  const [productFilter, setProductFilter] = useState<Product | 'ALL'>('ALL');
  const [openCreate, setOpenCreate] = useState(false);
  const [assignTarget, setAssignTarget] = useState<{
    customer: CustomerSummary;
    kind: 'supervisor' | 'collector';
  } | null>(null);

  const product = productFilter === 'ALL' ? undefined : productFilter;
  const customerFilters = { search: search || undefined, product };
  const { data: customers, isLoading, error } = useQuery({
    queryKey: ['customers', search, product],
    queryFn: () => listCustomers(customerFilters),
  });

  const handleExport = async (format: ExportFormat) => {
    await downloadExport('/customers/export', customerFilters, format, 'customers');
  };

  if (!user) return null;

  return (
    <div>
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Customers</h1>
          <p className="mt-1 text-sm text-slate-500">
            {user.role === 'ADMIN' && 'All customers across the system.'}
            {user.role === 'SUPERVISOR' && 'Customers assigned to your team.'}
            {user.role === 'COLLECTOR' && 'Customers assigned to you.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ExportButtons onExport={handleExport} disabled={isLoading || !!error} />
          {user.role === 'ADMIN' && (
            <button
              type="button"
              onClick={() => setOpenCreate(true)}
              className="inline-flex items-center gap-2 rounded-md bg-brand-600 px-3 py-2 text-sm font-medium text-white shadow-sm hover:bg-brand-700"
            >
              <Plus size={16} /> Add customer
            </button>
          )}
        </div>
      </div>

      <div className="mb-3 flex items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 shadow-sm">
        <Search size={16} className="text-slate-400" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by name, loan account, or mobile"
          className="w-full text-sm outline-none placeholder:text-slate-400"
        />
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium uppercase tracking-wide text-slate-500">Product:</span>
        {(['ALL', ...PRODUCTS] as const).map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setProductFilter(p)}
            className={
              'rounded-full border px-3 py-1 text-xs font-medium transition-colors ' +
              (productFilter === p
                ? 'border-brand-600 bg-brand-50 text-brand-700'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50')
            }
          >
            {p === 'ALL' ? 'All' : p}
          </button>
        ))}
      </div>

      {isLoading && <div className="text-sm text-slate-500">Loading...</div>}
      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {apiErrorMessage(error)}
        </div>
      )}

      {customers && (
        <CustomersTable
          customers={customers}
          onAssignSupervisor={
            user.role === 'ADMIN'
              ? (c) => setAssignTarget({ customer: c, kind: 'supervisor' })
              : undefined
          }
          onAssignCollector={
            user.role === 'ADMIN' || user.role === 'SUPERVISOR'
              ? (c) => setAssignTarget({ customer: c, kind: 'collector' })
              : undefined
          }
        />
      )}

      <CreateCustomerModal open={openCreate} onClose={() => setOpenCreate(false)} />

      {assignTarget && (
        <AssignModal
          customer={assignTarget.customer}
          kind={assignTarget.kind}
          onClose={() => setAssignTarget(null)}
        />
      )}
    </div>
  );
}

function CustomersTable({
  customers,
  onAssignSupervisor,
  onAssignCollector,
}: {
  customers: CustomerSummary[];
  onAssignSupervisor?: (c: CustomerSummary) => void;
  onAssignCollector?: (c: CustomerSummary) => void;
}) {
  if (customers.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
        No customers yet.
      </div>
    );
  }
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
      <table className="min-w-full text-sm">
        <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-4 py-2">Customer</th>
            <th className="px-4 py-2">Product</th>
            <th className="px-4 py-2">Location</th>
            <th className="px-4 py-2">Loan Acct</th>
            <th className="px-4 py-2 text-right">Loan Amount</th>
            <th className="px-4 py-2 text-right">EMI</th>
            <th className="px-4 py-2 text-right">Collected</th>
            <th className="px-4 py-2 text-right">Pending</th>
            <th className="px-4 py-2">Supervisor</th>
            <th className="px-4 py-2">Collector</th>
            <th className="px-4 py-2"></th>
          </tr>
        </thead>
        <tbody>
          {customers.map((c) => (
            <tr key={c.id} className="border-b border-slate-100 last:border-b-0">
              <td className="px-4 py-2">
                <Link to={`/customers/${c.id}`} className="font-medium text-brand-700 hover:underline">
                  {c.customerName}
                </Link>
                <div className="text-xs text-slate-500">{c.mobileNumber}</div>
              </td>
              <td className="px-4 py-2"><ProductBadge product={c.product} /></td>
              <td className="px-4 py-2 text-slate-600">{c.location ?? <Muted>—</Muted>}</td>
              <td className="px-4 py-2 text-slate-600">{c.loanAccountNumber}</td>
              <td className="px-4 py-2 text-right text-slate-900">{formatMoney(c.originalLoanAmount)}</td>
              <td className="px-4 py-2 text-right text-slate-700">{formatMoney(c.installmentAmount)}</td>
              <td className="px-4 py-2 text-right text-emerald-700">{formatMoney(c.totalCollected)}</td>
              <td className="px-4 py-2 text-right font-medium text-red-700">{formatMoney(c.pendingAmount)}</td>
              <td className="px-4 py-2 text-slate-600">{c.supervisor?.fullName ?? <Muted>unassigned</Muted>}</td>
              <td className="px-4 py-2 text-slate-600">{c.collector?.fullName ?? <Muted>unassigned</Muted>}</td>
              <td className="px-4 py-2 text-right whitespace-nowrap">
                {onAssignCollector && (
                  <button onClick={() => onAssignCollector(c)} className={btnGhost}>
                    {c.collectorId ? 'Collector' : '+ Collector'}
                  </button>
                )}
                {onAssignSupervisor && (
                  <button onClick={() => onAssignSupervisor(c)} className={btnGhost}>
                    {c.supervisorId ? 'Supervisor' : '+ Supervisor'}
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

function ProductBadge({ product }: { product: Product }) {
  const color =
    product === 'HDFC'
      ? 'bg-blue-50 text-blue-700 border border-blue-200'
      : product === 'HERO'
        ? 'bg-amber-50 text-amber-700 border border-amber-200'
        : product === 'CWC'
          ? 'bg-purple-50 text-purple-700 border border-purple-200'
          : 'bg-slate-50 text-slate-700 border border-slate-200';
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${color}`}>{product}</span>;
}

function Muted({ children }: { children: React.ReactNode }) {
  return <span className="text-xs italic text-slate-400">{children}</span>;
}

const EMPTY_CUSTOMER: CreateCustomerInput = {
  customerName: '',
  mobileNumber: '',
  address: '',
  loanAccountNumber: '',
  originalLoanAmount: 0,
  installmentAmount: 0,
  tenureMonths: undefined,
  product: 'OTHERS',
  location: '',
  remarks: '',
  collectorId: undefined,
};

function CreateCustomerModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<CreateCustomerInput>(EMPTY_CUSTOMER);
  const [topError, setTopError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Reset form whenever the modal opens — fixes "previous values leak across sessions".
  useEffect(() => {
    if (open) {
      setForm(EMPTY_CUSTOMER);
      setTopError(null);
      setFieldErrors({});
    }
  }, [open]);

  const { data: collectors } = useQuery({
    queryKey: ['users', 'COLLECTOR'],
    queryFn: () => listUsers('COLLECTOR'),
    enabled: open,
  });

  const mutation = useMutation({
    mutationFn: createCustomer,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      onClose();
    },
    onError: (err) => {
      const fields = apiFieldErrors(err);
      setFieldErrors(fields);
      // Only show top-level error if there are no field-specific errors
      setTopError(Object.keys(fields).length === 0 ? apiErrorMessage(err) : null);
    },
  });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setTopError(null);
    setFieldErrors({});
    mutation.mutate({
      ...form,
      location: form.location?.trim() || undefined,
      collectorId: form.collectorId || undefined,
      remarks: form.remarks?.trim() || undefined,
    });
  }

  return (
    <Modal open={open} onClose={onClose} title="Add customer" maxWidth="lg">
      <form onSubmit={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-2" noValidate>
        <Field label="Customer name" error={fieldErrors.customerName}>
          <input
            value={form.customerName}
            onChange={(e) => setForm({ ...form, customerName: e.target.value })}
            className={inputCls(!!fieldErrors.customerName)}
          />
        </Field>
        <Field label="Mobile number" error={fieldErrors.mobileNumber}>
          <input
            value={form.mobileNumber}
            onChange={(e) => setForm({ ...form, mobileNumber: e.target.value })}
            className={inputCls(!!fieldErrors.mobileNumber)}
          />
        </Field>
        <Field label="Loan account number" error={fieldErrors.loanAccountNumber}>
          <input
            value={form.loanAccountNumber}
            onChange={(e) => setForm({ ...form, loanAccountNumber: e.target.value })}
            className={inputCls(!!fieldErrors.loanAccountNumber)}
          />
        </Field>
        <Field label="Original loan amount" error={fieldErrors.originalLoanAmount}>
          <input
            type="number"
            min={1}
            step="0.01"
            value={form.originalLoanAmount || ''}
            onChange={(e) => setForm({ ...form, originalLoanAmount: Number(e.target.value) })}
            className={inputCls(!!fieldErrors.originalLoanAmount)}
          />
        </Field>
        <Field label="Monthly installment (EMI)" error={fieldErrors.installmentAmount}>
          <input
            type="number"
            min={0}
            step="0.01"
            value={form.installmentAmount || ''}
            onChange={(e) => setForm({ ...form, installmentAmount: Number(e.target.value) })}
            className={inputCls(!!fieldErrors.installmentAmount)}
            placeholder="e.g. 5000"
          />
        </Field>
        <Field label="Tenure (months, optional)" error={fieldErrors.tenureMonths}>
          <input
            type="number"
            min={1}
            step="1"
            value={form.tenureMonths ?? ''}
            onChange={(e) =>
              setForm({ ...form, tenureMonths: e.target.value ? Number(e.target.value) : undefined })
            }
            className={inputCls(!!fieldErrors.tenureMonths)}
            placeholder="e.g. 24"
          />
        </Field>
        <Field label="Product" error={fieldErrors.product}>
          <select
            value={form.product}
            onChange={(e) => setForm({ ...form, product: e.target.value as Product })}
            className={inputCls(!!fieldErrors.product)}
          >
            {PRODUCTS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Location (optional)" error={fieldErrors.location}>
          <input
            value={form.location ?? ''}
            placeholder="e.g. Chandikhol, Keonjhar..."
            onChange={(e) => setForm({ ...form, location: e.target.value })}
            className={inputCls(!!fieldErrors.location)}
          />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Address" error={fieldErrors.address}>
            <textarea
              rows={2}
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className={inputCls(!!fieldErrors.address)}
            />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label="Assign to Collector (optional)" error={fieldErrors.collectorId}>
            <select
              value={form.collectorId ?? ''}
              onChange={(e) => setForm({ ...form, collectorId: e.target.value || undefined })}
              className={inputCls(!!fieldErrors.collectorId)}
            >
              <option value="">Leave unassigned for now</option>
              {collectors?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.fullName} ({c.username})
                  {c.reportsTo ? ` — ${c.reportsTo.fullName}` : ''}
                </option>
              ))}
            </select>
            <span className="mt-1 block text-xs text-slate-400">
              The collector’s supervisor is assigned automatically.
            </span>
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label="Remarks (optional)" error={fieldErrors.remarks}>
            <input
              value={form.remarks ?? ''}
              onChange={(e) => setForm({ ...form, remarks: e.target.value })}
              className={inputCls(!!fieldErrors.remarks)}
            />
          </Field>
        </div>

        {topError && (
          <div className="sm:col-span-2 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
            {topError}
          </div>
        )}

        <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className={btnSecondary}>
            Cancel
          </button>
          <button type="submit" disabled={mutation.isPending} className={btnPrimary}>
            {mutation.isPending ? 'Creating...' : 'Create customer'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function AssignModal({
  customer,
  kind,
  onClose,
}: {
  customer: CustomerSummary;
  kind: 'supervisor' | 'collector';
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  // Reset state when the dialog opens for a new target
  useEffect(() => {
    setSelected('');
    setError(null);
  }, [customer.id]);

  const { data: candidates, isLoading } = useQuery({
    queryKey: ['users', kind === 'supervisor' ? 'SUPERVISOR' : 'COLLECTOR'],
    queryFn: () => listUsers(kind === 'supervisor' ? 'SUPERVISOR' : 'COLLECTOR'),
  });

  const mutation = useMutation({
    mutationFn: () =>
      kind === 'supervisor'
        ? assignSupervisor(customer.id, selected)
        : assignCollector(customer.id, selected),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      onClose();
    },
    onError: (err) => setError(apiErrorMessage(err)),
  });

  return (
    <Modal
      open
      onClose={onClose}
      title={`Assign ${kind === 'supervisor' ? 'Supervisor' : 'Collector'} - ${customer.customerName}`}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setError(null);
          if (!selected) {
            setError('Please choose a user');
            return;
          }
          mutation.mutate();
        }}
        className="space-y-4"
      >
        <Field label={kind === 'supervisor' ? 'Supervisor' : 'Collector under your team'}>
          <select
            value={selected}
            onChange={(e) => setSelected(e.target.value)}
            disabled={isLoading}
            className={inputClass}
          >
            <option value="">Select...</option>
            {candidates?.map((u) => (
              <option key={u.id} value={u.id}>
                {u.fullName} ({u.username})
                {kind === 'collector' && u.reportsTo ? ` — ${u.reportsTo.fullName}` : ''}
              </option>
            ))}
          </select>
        </Field>

        {kind === 'collector' && (
          <div className="rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-600">
            The customer’s supervisor is set automatically from the chosen collector.
          </div>
        )}
        {kind === 'supervisor' && customer.collectorId && (
          <div className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">
            Reassigning the supervisor will unset the current collector to keep the chain consistent.
          </div>
        )}

        {error && <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className={btnSecondary}>
            Cancel
          </button>
          <button type="submit" disabled={mutation.isPending} className={btnPrimary}>
            {mutation.isPending ? 'Saving...' : 'Assign'}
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

const btnGhost =
  'ml-2 rounded-md px-2 py-1 text-xs font-medium text-brand-700 hover:bg-brand-50';
