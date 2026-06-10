import { useState } from 'react';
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
import { apiErrorMessage } from '../api/client';
import { Modal } from '../components/Modal';
import { formatMoney } from '../lib/format';
import type { CustomerSummary } from '../types';

export function CustomersPage() {
  const { user } = useAuth();
  const [search, setSearch] = useState('');
  const [openCreate, setOpenCreate] = useState(false);
  const [assignTarget, setAssignTarget] = useState<{
    customer: CustomerSummary;
    kind: 'supervisor' | 'collector';
  } | null>(null);

  const { data: customers, isLoading, error } = useQuery({
    queryKey: ['customers', search],
    queryFn: () => listCustomers(search || undefined),
  });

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

      <div className="mb-4 flex items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 shadow-sm">
        <Search size={16} className="text-slate-400" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by name, loan account, or mobile"
          className="w-full text-sm outline-none placeholder:text-slate-400"
        />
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
            user.role === 'SUPERVISOR'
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
    <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
      <table className="min-w-full text-sm">
        <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-4 py-2">Customer</th>
            <th className="px-4 py-2">Loan Acct</th>
            <th className="px-4 py-2 text-right">Loan Amount</th>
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
              <td className="px-4 py-2 text-slate-600">{c.loanAccountNumber}</td>
              <td className="px-4 py-2 text-right text-slate-900">{formatMoney(c.originalLoanAmount)}</td>
              <td className="px-4 py-2 text-right text-emerald-700">{formatMoney(c.totalCollected)}</td>
              <td className="px-4 py-2 text-right font-medium text-red-700">{formatMoney(c.pendingAmount)}</td>
              <td className="px-4 py-2 text-slate-600">{c.supervisor?.fullName ?? <Muted>unassigned</Muted>}</td>
              <td className="px-4 py-2 text-slate-600">{c.collector?.fullName ?? <Muted>unassigned</Muted>}</td>
              <td className="px-4 py-2 text-right">
                {onAssignSupervisor && (
                  <button onClick={() => onAssignSupervisor(c)} className={btnGhost}>
                    {c.supervisorId ? 'Reassign' : 'Assign'}
                  </button>
                )}
                {onAssignCollector && (
                  <button onClick={() => onAssignCollector(c)} className={btnGhost}>
                    {c.collectorId ? 'Reassign' : 'Assign'}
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

function Muted({ children }: { children: React.ReactNode }) {
  return <span className="text-xs italic text-slate-400">{children}</span>;
}

function CreateCustomerModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<CreateCustomerInput>({
    customerName: '',
    mobileNumber: '',
    address: '',
    loanAccountNumber: '',
    originalLoanAmount: 0,
    remarks: '',
    supervisorId: undefined,
  });
  const [error, setError] = useState<string | null>(null);

  const { data: supervisors } = useQuery({
    queryKey: ['users', 'SUPERVISOR'],
    queryFn: () => listUsers('SUPERVISOR'),
    enabled: open,
  });

  const mutation = useMutation({
    mutationFn: createCustomer,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      setForm({
        customerName: '',
        mobileNumber: '',
        address: '',
        loanAccountNumber: '',
        originalLoanAmount: 0,
        remarks: '',
        supervisorId: undefined,
      });
      onClose();
    },
    onError: (err) => setError(apiErrorMessage(err)),
  });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    mutation.mutate({
      ...form,
      supervisorId: form.supervisorId || undefined,
      remarks: form.remarks || undefined,
    });
  }

  return (
    <Modal open={open} onClose={onClose} title="Add customer" maxWidth="lg">
      <form onSubmit={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Customer name">
          <input
            required
            value={form.customerName}
            onChange={(e) => setForm({ ...form, customerName: e.target.value })}
            className={inputClass}
          />
        </Field>
        <Field label="Mobile number">
          <input
            required
            value={form.mobileNumber}
            onChange={(e) => setForm({ ...form, mobileNumber: e.target.value })}
            className={inputClass}
          />
        </Field>
        <Field label="Loan account number">
          <input
            required
            value={form.loanAccountNumber}
            onChange={(e) => setForm({ ...form, loanAccountNumber: e.target.value })}
            className={inputClass}
          />
        </Field>
        <Field label="Original loan amount">
          <input
            type="number"
            min={1}
            step="0.01"
            required
            value={form.originalLoanAmount || ''}
            onChange={(e) => setForm({ ...form, originalLoanAmount: Number(e.target.value) })}
            className={inputClass}
          />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Address">
            <textarea
              required
              rows={2}
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className={inputClass}
            />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label="Assign to Supervisor (optional)">
            <select
              value={form.supervisorId ?? ''}
              onChange={(e) => setForm({ ...form, supervisorId: e.target.value || undefined })}
              className={inputClass}
            >
              <option value="">Leave unassigned for now</option>
              {supervisors?.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.fullName} ({s.username})
                </option>
              ))}
            </select>
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label="Remarks (optional)">
            <input
              value={form.remarks ?? ''}
              onChange={(e) => setForm({ ...form, remarks: e.target.value })}
              className={inputClass}
            />
          </Field>
        </div>

        {error && (
          <div className="sm:col-span-2 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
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
              </option>
            ))}
          </select>
        </Field>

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

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-slate-700">{label}</span>
      {children}
    </label>
  );
}

const inputClass =
  'w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500';

const btnPrimary =
  'rounded-md bg-brand-600 px-3 py-2 text-sm font-medium text-white shadow-sm hover:bg-brand-700 disabled:opacity-60';

const btnSecondary =
  'rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50';

const btnGhost =
  'ml-2 rounded-md px-2 py-1 text-xs font-medium text-brand-700 hover:bg-brand-50';
