import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { User } from '../App';
import { AppLayout } from '../components/AppLayout';
import { ErrorBox } from '../components/ErrorBox';
import { cardClasses, formatDateTime, primaryButtonClasses, secondaryButtonClasses } from '../utils';

type AccountRequest = {
  id: string;
  name: string;
  email: string;
  createdAt: string;
};

// Admins only: people who signed up as an agent and are waiting for approval
export function AccountRequestsPage({ user, onLogout }: { user: User; onLogout: () => void }) {
  const queryClient = useQueryClient();

  const requestsQuery = useQuery({
    queryKey: ['account-requests'],
    queryFn: () => api('/users/requests'),
  });
  const requests: AccountRequest[] = requestsQuery.data || [];

  // Approve ("active") or reject ("rejected") one request, then load the list again
  const decide = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api(`/users/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['account-requests'] }),
  });

  function handleReject(request: AccountRequest) {
    if (window.confirm(`Reject the agent request from ${request.name}? They will not be able to sign in.`)) {
      decide.mutate({ id: request.id, status: 'rejected' });
    }
  }

  return (
    <AppLayout user={user} onLogout={onLogout}>
      <div className="mx-auto w-full max-w-4xl">
        <h1 className="text-2xl font-semibold tracking-[-0.025em] text-zinc-900">Account requests</h1>
        <p className="mt-1 text-sm text-zinc-600">
          People who signed up as a support agent. They can sign in after you approve them.
        </p>

        {decide.error && <ErrorBox message={decide.error.message} className="mt-6" />}

        <section className={`mt-6 ${cardClasses}`}>
          {requestsQuery.isLoading ? (
            <p className="px-5 py-6 text-sm text-zinc-500">Loading requests…</p>
          ) : requestsQuery.error ? (
            <ErrorBox title="Could not load requests" message={requestsQuery.error.message} className="m-4" />
          ) : requests.length === 0 ? (
            <div className="px-6 py-14 text-center">
              <p className="text-sm font-semibold text-zinc-900">No requests right now</p>
              <p className="mt-1 text-sm text-zinc-500">New agent sign-ups will appear here.</p>
            </div>
          ) : (
            <ul className="divide-y divide-zinc-100">
              {requests.map((request) => (
                <li key={request.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-zinc-900">{request.name}</p>
                    <p className="mt-0.5 text-[12.5px] text-zinc-500">
                      {request.email} · wants to be an agent · signed up {formatDateTime(request.createdAt)}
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
      </div>
    </AppLayout>
  );
}
