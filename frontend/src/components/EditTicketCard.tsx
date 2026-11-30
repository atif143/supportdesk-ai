import { FormEvent, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { cardClasses, cardHeaderClasses, primaryButtonClasses, secondaryButtonClasses } from '../utils';
import { ErrorBox } from './ErrorBox';

type EditTicketCardProps = {
  ticket: { id: string; title: string; description: string };
  onClose: () => void;
};

const inputClasses =
  'w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-[13.5px] text-zinc-900 outline-none hover:border-zinc-400 focus:border-zinc-900 focus:ring-2 focus:ring-zinc-900/10';

// Edit the title and description of a ticket. Shown in place of the description.
export function EditTicketCard({ ticket, onClose }: EditTicketCardProps) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState(ticket.title);
  const [description, setDescription] = useState(ticket.description);

  const save = useMutation({
    mutationFn: () =>
      api(`/tickets/${ticket.id}/details`, {
        method: 'PATCH',
        body: JSON.stringify({ title, description }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ticket', ticket.id] });
      queryClient.invalidateQueries({ queryKey: ['tickets'] });
      onClose();
    },
  });

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    save.mutate();
  }

  return (
    <section aria-labelledby="edit-heading" className={cardClasses}>
      <div className={cardHeaderClasses}>
        <h2 id="edit-heading" className="text-[13.5px] font-semibold text-zinc-900">
          Edit ticket
        </h2>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 px-5 py-4">
        {save.error && <ErrorBox message={save.error.message} />}

        <div>
          <label htmlFor="edit-title" className="text-[12.5px] font-medium text-zinc-700">
            Title
          </label>
          <input
            id="edit-title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            className={`mt-1.5 ${inputClasses}`}
          />
        </div>

        <div>
          <label htmlFor="edit-description" className="text-[12.5px] font-medium text-zinc-700">
            Description
          </label>
          <textarea
            id="edit-description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            rows={6}
            className={`mt-1.5 resize-y leading-relaxed ${inputClasses}`}
          />
        </div>

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={secondaryButtonClasses}>
            Cancel
          </button>
          <button
            type="submit"
            disabled={!title.trim() || !description.trim() || save.isPending}
            className={`${primaryButtonClasses} h-9 disabled:opacity-40`}
          >
            {save.isPending ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      </form>
    </section>
  );
}
