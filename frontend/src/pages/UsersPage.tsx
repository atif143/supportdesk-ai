import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { User } from '../App';
import { AppLayout } from '../components/AppLayout';
import { ErrorBox } from '../components/ErrorBox';
import { cardClasses, cardHeaderClasses, formatDate, primaryButtonClasses, secondaryButtonClasses } from '../utils';

type UserRow = {
  id: string;
  name: string;
  email: string;
  role: string; // customer, agent or admin
  status: string; // active, pending or rejected
  createdAt: string;
};

const ROLE_LABELS: Record<string, string> = {
  customer: 'Customer',
  agent: 'Agent',
  admin: 'Admin',
};

const STATUS_LABELS: Record<string, { label: string; style: string }> = {
  active: { label: 'Active', style: 'border-emerald-200 bg-emerald-50 text-emerald-700' },
  pending: { label: 'Waiting for approval', style: 'border-amber-200 bg-amber-50 text-amber-800' },
  rejected: { label: 'Rejected', style: 'border-zinc-200 bg-zinc-100 text-zinc-600' },
  blocked: { label: 'Blocked', style: 'border-red-200 bg-red-50 text-red-700' },
};

// The small buttons in the list of all users
const smallButtonClasses =
  'h-8 rounded-md border border-zinc-300 bg-white px-2.5 text-[12px] font-medium text-zinc-700 hover:bg-stone-50 disabled:opacity-60';
const smallDangerButtonClasses =
  'h-8 rounded-md border border-red-200 bg-white px-2.5 text-[12px] font-medium text-red-700 hover:bg-red-50 disabled:opacity-60';

// One number box at the top of the page, for example "Customers 12"
function CountBox({ label, count }: { label: string; count: number }) {
  return (
    <div className={`px-4 py-3 ${cardClasses}`}>
      <p className="text-[12px] text-zinc-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-zinc-900">{count}</p>
    </div>
  );
}

// Admins only: how many customers and agents there are, the agent sign-ups waiting
// for approval, and the list of everyone
export function UsersPage({ user, onLogout }: { user: User; onLogout: () => void }) {
  const queryClient = useQueryClient();
  const [roleFilter, setRoleFilter] = useState(''); // '' = everyone

  const usersQuery = useQuery({
    queryKey: ['users'],
    queryFn: () => api('/users'),
  });
  const users: UserRow[] = usersQuery.data || [];

  // Approve ("active") or reject ("rejected") one agent request, then load the list again
  const decide = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api(`/users/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['users'] }),
  });

  // Delete an account for good (the server refuses if the user has tickets or comments)
  const removeUser = useMutation({
    mutationFn: (id: string) => api(`/users/${id}`, { method: 'DELETE' }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['users'] }),
  });

  function handleBlock(person: UserRow) {
    if (window.confirm(`Block ${person.name}? They will be signed out and cannot log in until you unblock them.`)) {
      decide.mutate({ id: person.id, status: 'blocked' });
    }
  }

  function handleDelete(person: UserRow) {
    if (window.confirm(`Delete the account of ${person.name}? This cannot be undone.`)) {
      removeUser.mutate(person.id);
    }
  }

  function handleReject(request: UserRow) {
    if (window.confirm(`Reject the agent request from ${request.name}? They will not be able to sign in.`)) {
      decide.mutate({ id: request.id, status: 'rejected' });
    }
  }

  // The numbers at the top
  const customers = users.filter((person) => person.role === 'customer').length;
  const agents = users.filter((person) => person.role === 'agent' && person.status === 'active').length;
  const admins = users.filter((person) => person.role === 'admin').length;
  const requests = users.filter((person) => person.status === 'pending');
  const blocked = users.filter((person) => person.status === 'blocked').length;

  // The list at the bottom, maybe only one role
  let shownUsers = users;
  if (roleFilter) {
    shownUsers = users.filter((person) => person.role === roleFilter);
  }

  return (
    <AppLayout user={user} onLogout={onLogout}>
      <div className="mx-auto w-full max-w-5xl">
        <h1 className="text-2xl font-semibold tracking-[-0.025em] text-zinc-900">Users</h1>
        <p className="mt-1 text-sm text-zinc-600">
          Everyone who has an account, and the agent sign-ups waiting for your approval.
        </p>

        {usersQuery.isLoading && <p className="mt-6 text-sm text-zinc-500">Loading users…</p>}
        {usersQuery.error && (
          <ErrorBox title="Could not load users" message={usersQuery.error.message} className="mt-6" />
        )}
        {decide.error && <ErrorBox message={decide.error.message} className="mt-6" />}
        {removeUser.error && <ErrorBox message={removeUser.error.message} className="mt-6" />}

        {usersQuery.data && (
          <>
            {/* 1. How many of each */}
            <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-5">
              <CountBox label="Customers" count={customers} />
              <CountBox label="Agents" count={agents} />
              <CountBox label="Admins" count={admins} />
              <CountBox label="Waiting for approval" count={requests.length} />
              <CountBox label="Blocked" count={blocked} />
            </div>

            {/* 2. Agent sign-ups waiting for approval */}
            <section className={`mt-6 ${cardClasses}`}>
              <div className={cardHeaderClasses}>
                <h2 className="text-[13.5px] font-semibold text-zinc-900">Agent requests</h2>
              </div>

              {requests.length === 0 ? (
                <p className="px-5 py-6 text-sm text-zinc-500">No requests right now.</p>
              ) : (
                <ul className="divide-y divide-zinc-100">
                  {requests.map((request) => (
                    <li key={request.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-zinc-900">{request.name}</p>
                        <p className="mt-0.5 text-[12.5px] text-zinc-500">
                          {request.email} · wants to be an agent · signed up {formatDate(request.createdAt)}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleReject(request)}
                          disabled={decide.isPending}
                          className={`${secondaryButtonClasses} disabled:opacity-60`}
                        >
                          Reject
                        </button>
                        <button
                          type="button"
                          onClick={() => decide.mutate({ id: request.id, status: 'active' })}
                          disabled={decide.isPending}
                          className={`${primaryButtonClasses} h-9 disabled:opacity-60`}
                        >
                          Approve
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* 3. Everyone */}
            <section className={`mt-6 ${cardClasses}`}>
              <div className={`${cardHeaderClasses} flex flex-wrap items-center justify-between gap-3`}>
                <h2 className="text-[13.5px] font-semibold text-zinc-900">All users ({shownUsers.length})</h2>
                <select
                  aria-label="Show only one role"
                  value={roleFilter}
                  onChange={(event) => setRoleFilter(event.target.value)}
                  className="h-9 rounded-lg border border-zinc-300 bg-white px-2.5 text-[13px] text-zinc-800 outline-none hover:border-zinc-400 focus:border-zinc-900"
                >
                  <option value="">Everyone</option>
                  <option value="customer">Customers</option>
                  <option value="agent">Agents</option>
                  <option value="admin">Admins</option>
                </select>
              </div>

              <ul className="divide-y divide-zinc-100">
                {shownUsers.map((person) => (
                  <li key={person.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-zinc-900">{person.name}</p>
                      <p className="mt-0.5 text-[12.5px] text-zinc-500">
                        {person.email} · signed up {formatDate(person.createdAt)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-[12px]">
                      <span className="font-medium text-zinc-700">{ROLE_LABELS[person.role]}</span>
                      <span className={`rounded-full border px-2 py-0.5 font-medium ${STATUS_LABELS[person.status].style}`}>
                        {STATUS_LABELS[person.status].label}
                      </span>

                      {person.role !== 'admin' && person.status === 'active' && (
                        <button
                          type="button"
                          onClick={() => handleBlock(person)}
                          disabled={decide.isPending}
                          className={smallButtonClasses}
                        >
                          Block
                        </button>
                      )}
                      {person.status === 'blocked' && (
                        <button
                          type="button"
                          onClick={() => decide.mutate({ id: person.id, status: 'active' })}
                          disabled={decide.isPending}
                          className={smallButtonClasses}
                        >
                          Unblock
                        </button>
                      )}
                      {person.role !== 'admin' && (
                        <button
                          type="button"
                          onClick={() => handleDelete(person)}
                          disabled={removeUser.isPending}
                          className={smallDangerButtonClasses}
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          </>
        )}
      </div>
    </AppLayout>
  );
}
