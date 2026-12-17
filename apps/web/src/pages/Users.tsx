import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import {
  createUser,
  deleteUser,
  listUsers,
  reassignSupervisor,
  type CreateUserInput,
} from '../api/users';
import { apiErrorMessage, apiFieldErrors } from '../api/client';
import { Modal } from '../components/Modal';
import { formatDate } from '../lib/format';
import type { Role, User } from '../types';

export function UsersPage() {
  const { user } = useAuth();
  const [openCreate, setOpenCreate] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<User | null>(null);
  const [reassignTarget, setReassignTarget] = useState<User | null>(null);
  const [filterRole, setFilterRole] = useState<Role | 'ALL'>('ALL');

  const queryRole = filterRole === 'ALL' ? undefined : filterRole;

  const { data: users, isLoading, error } = useQuery({
    queryKey: ['users', queryRole],
    queryFn: () => listUsers(queryRole),
  });

  if (!user) return null;

  return (
    <div>
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Users</h1>
          <p className="mt-1 text-sm text-slate-500">
            {user.role === 'ADMIN'
              ? 'Manage Supervisors and Collectors.'
              : 'Collectors reporting to you.'}
          </p>
        </div>

        {user.role === 'ADMIN' && (
          <button
            type="button"
            onClick={() => setOpenCreate(true)}
            className="inline-flex items-center gap-2 rounded-md bg-brand-600 px-3 py-2 text-sm font-medium text-white shadow-sm hover:bg-brand-700"
          >
            <Plus size={16} /> Add user
          </button>
        )}
      </div>

      {user.role === 'ADMIN' && (
        <div className="mb-4 flex gap-2">
          {(['ALL', 'ADMIN', 'SUPERVISOR', 'COLLECTOR'] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setFilterRole(r)}
              className={
                'rounded-full border px-3 py-1 text-xs font-medium transition-colors ' +
                (filterRole === r
                  ? 'border-brand-600 bg-brand-50 text-brand-700'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50')
              }
            >
              {r === 'ALL' ? 'All' : r.charAt(0) + r.slice(1).toLowerCase()}
            </button>
          ))}
        </div>
      )}

      {isLoading && <div className="text-sm text-slate-500">Loading...</div>}
      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {apiErrorMessage(error)}
        </div>
      )}

      {users && (
        <UsersTable
          users={users}
          onDelete={user.role === 'ADMIN' ? (u) => setDeleteTarget(u) : undefined}
          onReassign={user.role === 'ADMIN' ? (u) => setReassignTarget(u) : undefined}
        />
      )}

      <CreateUserModal open={openCreate} onClose={() => setOpenCreate(false)} />

      {deleteTarget && (
        <DeleteUserModal user={deleteTarget} onClose={() => setDeleteTarget(null)} />
      )}

      {reassignTarget && (
        <ReassignSupervisorModal user={reassignTarget} onClose={() => setReassignTarget(null)} />
      )}
    </div>
  );
}

function UsersTable({
  users,
  onDelete,
  onReassign,
}: {
  users: User[];
  onDelete?: (user: User) => void;
  onReassign?: (user: User) => void;
}) {
  if (users.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
        No users found.
      </div>
    );
  }
  return (
    <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
      <table className="min-w-full text-sm">
        <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-4 py-2">Name</th>
            <th className="px-4 py-2">Username</th>
            <th className="px-4 py-2">Role</th>
            <th className="px-4 py-2">Reports to</th>
            <th className="px-4 py-2">Created</th>
            {(onDelete || onReassign) && <th className="px-4 py-2"></th>}
          </tr>
        </thead>
        <tbody>
          {users.map((u) => (
            <tr key={u.id} className="border-b border-slate-100 last:border-b-0">
              <td className="px-4 py-2 font-medium text-slate-900">{u.fullName}</td>
              <td className="px-4 py-2 text-slate-600">{u.username}</td>
              <td className="px-4 py-2">
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700">
                  {u.role}
                </span>
              </td>
              <td className="px-4 py-2">
                <ReportsToCell user={u} />
              </td>
              <td className="px-4 py-2 text-slate-600">{formatDate(u.createdAt)}</td>
              {(onDelete || onReassign) && (
                <td className="px-4 py-2 text-right whitespace-nowrap">
                  {onReassign && u.role === 'COLLECTOR' && (
                    <button
                      type="button"
                      onClick={() => onReassign(u)}
                      className="mr-1 inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-brand-700 hover:bg-brand-50"
                    >
                      <Pencil size={14} /> Supervisor
                    </button>
                  )}
                  {onDelete && u.role !== 'ADMIN' && (
                    <button
                      type="button"
                      onClick={() => onDelete(u)}
                      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                    >
                      <Trash2 size={14} /> Delete
                    </button>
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

function roleLabel(role: Role): string {
  return role.charAt(0) + role.slice(1).toLowerCase();
}

// Shows who a user reports to: Collector -> Supervisor, Supervisor -> Admin,
// Admin -> top of the chain.
function ReportsToCell({ user }: { user: User }) {
  if (user.role === 'ADMIN') {
    return <span className="text-slate-400">— (top level)</span>;
  }

  const rt = user.reportsTo;
  if (rt) {
    return (
      <div>
        <div className="font-medium text-slate-800">{rt.fullName}</div>
        <div className="text-xs text-slate-400">{roleLabel(rt.role)}</div>
      </div>
    );
  }

  // Supervisors report to the Admin by default, even if none is resolved yet.
  if (user.role === 'SUPERVISOR') {
    return <span className="text-slate-500">Admin</span>;
  }
  return <span className="text-amber-600">Unassigned</span>;
}

function DeleteUserModal({ user, onClose }: { user: User; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () => deleteUser(user.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      onClose();
    },
    onError: (err) => setError(apiErrorMessage(err)),
  });

  return (
    <Modal open onClose={onClose} title={`Delete ${user.fullName}?`}>
      <div className="space-y-4">
        <p className="text-sm text-slate-600">
          This permanently removes <span className="font-medium text-slate-900">{user.fullName}</span>{' '}
          ({user.role.toLowerCase()}). Deletion is blocked if they have any team members,
          assigned customers, or recorded collections.
        </p>

        {error && (
          <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
        )}

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={btnSecondary}>
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              setError(null);
              mutation.mutate();
            }}
            disabled={mutation.isPending}
            className="rounded-md bg-red-600 px-3 py-2 text-sm font-medium text-white shadow-sm hover:bg-red-700 disabled:opacity-60"
          >
            {mutation.isPending ? 'Deleting...' : 'Delete user'}
          </button>
        </div>
      </div>
    </Modal>
  );
}

function ReassignSupervisorModal({ user, onClose }: { user: User; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [supervisorId, setSupervisorId] = useState(user.reportsTo?.id ?? '');
  const [error, setError] = useState<string | null>(null);

  const { data: supervisors } = useQuery({
    queryKey: ['users', 'SUPERVISOR'],
    queryFn: () => listUsers('SUPERVISOR'),
  });

  const mutation = useMutation({
    mutationFn: () => reassignSupervisor(user.id, supervisorId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      queryClient.invalidateQueries({ queryKey: ['performance'] });
      onClose();
    },
    onError: (err) => setError(apiErrorMessage(err)),
  });

  return (
    <Modal open onClose={onClose} title={`Reassign supervisor — ${user.fullName}`}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setError(null);
          if (!supervisorId) {
            setError('Please choose a supervisor');
            return;
          }
          mutation.mutate();
        }}
        className="space-y-4"
      >
        <div className="rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-600">
          Currently reports to{' '}
          <span className="font-medium text-slate-800">{user.reportsTo?.fullName ?? '—'}</span>.
          This collector’s customers move to the new supervisor too.
        </div>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-slate-700">New supervisor</span>
          <select
            value={supervisorId}
            onChange={(e) => setSupervisorId(e.target.value)}
            className={inputClass}
          >
            <option value="">Select a supervisor</option>
            {supervisors?.map((s) => (
              <option key={s.id} value={s.id}>
                {s.fullName} ({s.username})
              </option>
            ))}
          </select>
        </label>
        {error && <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className={btnSecondary}>
            Cancel
          </button>
          <button type="submit" disabled={mutation.isPending} className={btnPrimary}>
            {mutation.isPending ? 'Saving…' : 'Reassign'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

const EMPTY_USER: CreateUserInput = {
  username: '',
  password: '',
  fullName: '',
  role: 'SUPERVISOR',
  supervisorId: undefined,
};

function CreateUserModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<CreateUserInput>(EMPTY_USER);
  const [topError, setTopError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Reset state every time the modal opens
  useEffect(() => {
    if (open) {
      setForm(EMPTY_USER);
      setTopError(null);
      setFieldErrors({});
    }
  }, [open]);

  // Fetch supervisors when creating a Collector
  const { data: supervisors } = useQuery({
    queryKey: ['users', 'SUPERVISOR'],
    queryFn: () => listUsers('SUPERVISOR'),
    enabled: open && form.role === 'COLLECTOR',
  });

  const mutation = useMutation({
    mutationFn: createUser,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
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
    const payload: CreateUserInput = {
      username: form.username,
      password: form.password,
      fullName: form.fullName,
      role: form.role,
    };
    if (form.role === 'COLLECTOR') payload.supervisorId = form.supervisorId;
    mutation.mutate(payload);
  }

  return (
    <Modal open={open} onClose={onClose} title="Add user">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Full name" error={fieldErrors.fullName}>
          <input
            value={form.fullName}
            onChange={(e) => setForm({ ...form, fullName: e.target.value })}
            className={inputCls(!!fieldErrors.fullName)}
          />
        </Field>

        <Field label="Username" error={fieldErrors.username}>
          <input
            value={form.username}
            onChange={(e) => setForm({ ...form, username: e.target.value })}
            className={inputCls(!!fieldErrors.username)}
            placeholder="e.g. supervisor2"
          />
        </Field>

        <Field label="Password" error={fieldErrors.password}>
          <input
            type="password"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            className={inputCls(!!fieldErrors.password)}
            placeholder="At least 6 characters"
          />
        </Field>

        <Field label="Role" error={fieldErrors.role}>
          <select
            value={form.role}
            onChange={(e) =>
              setForm({
                ...form,
                role: e.target.value as 'SUPERVISOR' | 'COLLECTOR',
                supervisorId: undefined,
              })
            }
            className={inputCls(!!fieldErrors.role)}
          >
            <option value="SUPERVISOR">Supervisor</option>
            <option value="COLLECTOR">Collector</option>
          </select>
        </Field>

        {form.role === 'COLLECTOR' && (
          <Field label="Reports to (Supervisor)" error={fieldErrors.supervisorId}>
            <select
              value={form.supervisorId ?? ''}
              onChange={(e) => setForm({ ...form, supervisorId: e.target.value })}
              className={inputCls(!!fieldErrors.supervisorId)}
            >
              <option value="" disabled>
                Select a supervisor
              </option>
              {supervisors?.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.fullName} ({s.username})
                </option>
              ))}
            </select>
          </Field>
        )}

        {topError && (
          <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{topError}</div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className={btnSecondary}>
            Cancel
          </button>
          <button type="submit" disabled={mutation.isPending} className={btnPrimary}>
            {mutation.isPending ? 'Creating...' : 'Create user'}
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
