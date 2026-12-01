import { useQuery } from '@tanstack/react-query';
import { api } from '../api';
import { cardClasses, cardHeaderClasses } from '../utils';
import { CATEGORY_OPTIONS, PRIORITY_OPTIONS, STATUS_OPTIONS } from './TicketBadges';

type Stats = {
  total: number;
  byStatus: Record<string, number>;
  byPriority: Record<string, number>;
  byCategory: Record<string, number>;
  // Only for agents and admins
  unassigned?: number;
  needsReview?: number;
  assignedToMe?: number;
  archived?: number;
};

type Option = { value: string; label: string };

// One number box, for example "Open tickets 1,988"
function NumberBox({ label, value }: { label: string; value: number }) {
  return (
    <div className={`px-4 py-3 ${cardClasses}`}>
      <p className="text-[12px] text-zinc-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-zinc-900">{value.toLocaleString()}</p>
    </div>
  );
}

// A small card with one line per value: the name, the count and a bar.
// The bar shows the share of all tickets, so the biggest group is easy to spot.
function BreakdownCard({
  title,
  options,
  counts,
  total,
}: {
  title: string;
  options: Option[];
  counts: Record<string, number>;
  total: number;
}) {
  // Tickets with no value yet (no priority or no category) get their own line
  const lines = [...options];
  if (counts.none) {
    lines.push({ value: 'none', label: 'Not set' });
  }

  return (
    <section className={cardClasses}>
      <div className={cardHeaderClasses}>
        <h2 className="text-[13.5px] font-semibold text-zinc-900">{title}</h2>
      </div>
      <ul className="space-y-2.5 px-5 py-4">
        {lines.map((line) => {
          const count = counts[line.value] || 0;
          const percent = total > 0 ? Math.round((count / total) * 100) : 0;

          return (
            <li key={line.value}>
              <div className="flex items-baseline justify-between gap-3 text-[12.5px]">
                <span className="text-zinc-700">{line.label}</span>
                <span className="tabular-nums text-zinc-500">
                  <span className="font-medium text-zinc-900">{count.toLocaleString()}</span> · {percent}%
                </span>
              </div>
              <div className="mt-1 h-1.5 rounded-full bg-stone-100">
                <div className="h-1.5 rounded-full bg-zinc-800" style={{ width: `${percent}%` }} />
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// The numbers at the top of the home page.
// Customers see the numbers of their own tickets. Staff see all tickets, plus a few more numbers.
export function StatsPanel({ isStaff }: { isStaff: boolean }) {
  // The key starts with "tickets", so it loads again whenever the ticket list does (real-time too)
  const statsQuery = useQuery({
    queryKey: ['tickets', 'stats'],
    queryFn: () => api('/tickets/stats'),
  });
  const stats: Stats | undefined = statsQuery.data;

  if (!stats) {
    return null; // still loading, or it failed: the ticket list below still works
  }

  return (
    <div className="mt-6 space-y-3">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <NumberBox label="All tickets" value={stats.total} />
        <NumberBox label="Open" value={stats.byStatus.open || 0} />
        <NumberBox label="In progress" value={stats.byStatus.in_progress || 0} />
        <NumberBox label="Waiting on customer" value={stats.byStatus.waiting_on_customer || 0} />
        {isStaff ? (
          <>
            <NumberBox label="Unassigned" value={stats.unassigned || 0} />
            <NumberBox label="Assigned to me" value={stats.assignedToMe || 0} />
          </>
        ) : (
          <>
            <NumberBox label="Resolved" value={stats.byStatus.resolved || 0} />
            <NumberBox label="Closed" value={stats.byStatus.closed || 0} />
          </>
        )}
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <BreakdownCard title="By status" options={STATUS_OPTIONS} counts={stats.byStatus} total={stats.total} />
        <BreakdownCard title="By priority" options={PRIORITY_OPTIONS} counts={stats.byPriority} total={stats.total} />
        <BreakdownCard title="By category" options={CATEGORY_OPTIONS} counts={stats.byCategory} total={stats.total} />
      </div>

      {isStaff && (stats.needsReview || stats.archived) ? (
        <p className="text-[12px] text-zinc-500">
          {stats.needsReview || 0} need review by a person · {stats.archived || 0} archived (not counted above)
        </p>
      ) : null}
    </div>
  );
}
