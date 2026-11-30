import { Ticket } from '../models/ticket';

// Finds a ticket, but only if this user is allowed to see it.
// Customers can only see their own tickets, and never archived ones.
// Agents and admins can also open archived tickets (to read or restore them).
// Returns null if the ticket does not exist or the user may not see it.
export async function findTicketForUser(ticketId: string, userId: string, role: string) {
  // paranoid: false = also find archived tickets
  const ticket = await Ticket.findByPk(ticketId, { paranoid: role === 'customer' });

  if (!ticket) {
    return null;
  }
  if (role === 'customer' && ticket.get('requesterId') !== userId) {
    return null;
  }
  return ticket;
}
