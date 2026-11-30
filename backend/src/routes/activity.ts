import { Router } from 'express';
import { requireLogin } from '../middleware/requireLogin';
import { TicketActivity } from '../models/ticketActivity';
import { User } from '../models/user';
import { findTicketForUser } from '../utils/findTicketForUser';

export const activityRouter = Router();

// GET /api/tickets/:id/activity  -> the activity log of a ticket, oldest first
// Customers do not see staff-only rows (internal notes and the AI).
activityRouter.get('/:id/activity', requireLogin, async (req, res) => {
  const { userId, role } = res.locals.user;
  const ticket = await findTicketForUser(req.params.id as string, userId, role);

  if (!ticket) {
    res.status(404).json({ error: 'Ticket not found' });
    return;
  }

  const filter: Record<string, unknown> = { ticketId: ticket.get('id') };
  if (role === 'customer') {
    filter.staffOnly = false;
  }

  const activity = await TicketActivity.findAll({
    where: filter,
    order: [['createdAt', 'ASC']],
    include: [{ model: User, as: 'user', attributes: ['name'] }], // who did it
  });

  res.json(activity);
});
