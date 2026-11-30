import { useQuery } from '@tanstack/react-query';
import { api } from '../api';
import { cardClasses, cardHeaderClasses, formatDateTime } from '../utils';
import { CATEGORY_OPTIONS, PRIORITY_OPTIONS, STATUS_OPTIONS } from './TicketBadges';
import { ErrorBox } from './ErrorBox';

type Activity = {
  id: string;
  action: string; // created, changed, assigned, commented, internal_note, archived, restored, ai_sorted, ai_unsure
  field: string | null;
  oldValue: string | null;
  newValue: string | null;
  createdAt: string;
  user: { name: string } | null; // null = the AI (or a deleted user)
};

// The words people see for each field value, for example "in_progress" -> "In progress"
const OPTIONS: Record<string, { value: string; label: string }[]> = {
  status: STATUS_OPTIONS,
  priority: PRIORITY_OPTIONS,
  category: CATEGORY_OPTIONS,
};

function label(field: string, value: string | null) {
  const option = OPTIONS[field]?.find((item) => item.value === value);
  return option ? option.label : value || 'Not set';
}

// "2 pictures" -> " with 2 pictures", "0" -> ""
function withPictures(count: string | null) {
  const number = Number(count);
  if (!number) return '';
  return number === 1 ? ' with 1 picture' : ` with ${number} pictures`;
}

// One row of the log as a sentence, for example "changed status from Open to In progress"
function describe(row: Activity) {
  if (row.action === 'created') {
    return 'created this ticket';
  }
  if (row.action === 'changed' && row.field === 'description') {
    return 'edited the description';
  }
  if (row.action === 'changed' && row.field === 'title') {
    return (
      <>
        renamed the ticket from <b>{row.oldValue}</b> to <b>{row.newValue}</b>
      </>
    );
  }
  if (row.action === 'archived') {
    return 'archived this ticket';
  }
  if (row.action === 'restored') {
    return 'restored this ticket';
  }
  if (row.action === 'changed' && row.field) {
    return (
      <>
        changed {row.field} from <b>{label(row.field, row.oldValue)}</b> to{' '}
        <b>{label(row.field, row.newValue)}</b>
      </>
    );
  }
  if (row.action === 'assigned') {
    if (!row.newValue) {
      return (
        <>
          removed <b>{row.oldValue}</b> from this ticket
        </>
      );
    }
    if (!row.oldValue) {
      return (
        <>
          assigned this ticket to <b>{row.newValue}</b>
        </>
      );
    }
    return (
      <>
        moved this ticket from <b>{row.oldValue}</b> to <b>{row.newValue}</b>
      </>
    );
  }
  if (row.action === 'commented') {
    return `added a comment${withPictures(row.newValue)}`;
  }
  if (row.action === 'internal_note') {
    return `added an internal note${withPictures(row.newValue)}`;
  }
  if (row.action === 'ai_sorted') {
    const [category, priority] = (row.newValue || '').split(',');
    return (
      <>
        suggested <b>{label('category', category)}</b> and <b>{label('priority', priority)}</b>{' '}
        priority
      </>
    );
  }
  if (row.action === 'ai_unsure') {
    return 'could not decide, so the ticket needs review';
  }
  return row.action;
}

// Who did it. The AI rows have no user.
function whoDidIt(row: Activity) {
  if (row.user) return row.user.name;
  if (row.action === 'ai_sorted' || row.action === 'ai_unsure') return 'AI';
  return 'A deleted user';
}

// The activity log of a ticket, oldest first, like in ClickUp:
// "Sara created this ticket", "Ali changed status from Open to In progress", ...
export function ActivityCard({ ticketId }: { ticketId: string }) {
  const activityQuery = useQuery({
    queryKey: ['activity', ticketId],
    queryFn: () => api(`/tickets/${ticketId}/activity`),
  });
  const rows: Activity[] = activityQuery.data || [];

  return (
    <section aria-labelledby="activity-heading" className={cardClasses}>
      <div className={cardHeaderClasses}>
        <h2 id="activity-heading" className="text-[13.5px] font-semibold text-zinc-900">
          Activity
        </h2>
      </div>

      {activityQuery.isLoading && <p className="px-5 py-4 text-[13px] text-zinc-500">Loading activity…</p>}
      {activityQuery.error && (
        <div className="px-5 py-4">
          <ErrorBox message={activityQuery.error.message} />
        </div>
      )}

      {rows.length > 0 && (
        <ol className="space-y-3 px-5 py-4">
          {rows.map((row) => (
            <li key={row.id} className="flex gap-3 text-[12.5px] leading-relaxed">
              <span aria-hidden="true" className="mt-[7px] size-1.5 shrink-0 rounded-full bg-zinc-300" />
              <p className="min-w-0 text-zinc-600">
                <span className="font-medium text-zinc-900">{whoDidIt(row)}</span> {describe(row)}
                <span className="text-zinc-400"> · </span>
                <time dateTime={row.createdAt} className="text-zinc-500">
                  {formatDateTime(row.createdAt)}
                </time>
              </p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
