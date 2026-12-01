import { Router } from 'express';
import { col, fn, Op } from 'sequelize';
import { TicketSummary } from '../models/ticketSummary';
import { requireLogin } from '../middleware/requireLogin';
import { requireRole } from '../middleware/requireRole';
import { Ticket } from '../models/ticket';
import { TicketActivity } from '../models/ticketActivity';
import { User } from '../models/user';
import { findTicketForUser } from '../utils/findTicketForUser';
import { findImageProblem, readImages, uploadImages } from '../utils/uploadImage';
import { CATEGORIES, PRIORITIES } from '../utils/ticketOptions';
import { classifyTicket } from '../ai/classifyTicket';
import { sendTicketChanged, sendTicketListChanged } from '../realtime';

export const ticketsRouter = Router();

// Which status a ticket can move to from its current status
const NEXT_STATUSES: Record<string, string[]> = {
  open: ['in_progress'],
  in_progress: ['waiting_on_customer', 'resolved'],
  waiting_on_customer: ['in_progress', 'resolved'],
  resolved: ['closed', 'in_progress'],
  closed: [],
};

const STATUSES = Object.keys(NEXT_STATUSES);
const SORT_FIELDS = ['createdAt', 'updatedAt', 'priority', 'status'];
const TICKETS_PER_PAGE = 20;

// The AI suggestion is only for agents and admins, so customers do not get these fields
const AI_FIELDS = ['aiCategory', 'aiPriority', 'aiReason', 'needsReview'];

// POST /api/tickets  -> create a new ticket (any logged-in user)
// The form is sent as "multipart/form-data" with: title, description, images (0 to 5 files).
ticketsRouter.post('/', requireLogin, readImages, async (req, res) => {
  const { title, description } = req.body;
  const images = (req.files as Express.Multer.File[]) || [];

  if (!title || !description) {
    res.status(400).json({ error: 'Title and description are required' });
    return;
  }

  // Check the pictures, then send them to Cloudinary
  const problem = findImageProblem(images);
  if (problem) {
    res.status(problem.status).json({ error: problem.error });
    return;
  }
  let imageUrls: string[] = [];
  try {
    imageUrls = await uploadImages(images);
  } catch (error) {
    console.error('Cloudinary upload failed:', error);
    res.status(502).json({ error: 'Could not upload the pictures. Please try again.' });
    return;
  }

  const ticket = await Ticket.create({
    title,
    description,
    imageUrls,
    requesterId: res.locals.user.userId, // the logged-in user created it
  });

  // Activity log: the first row
  await TicketActivity.create({
    ticketId: ticket.get('id'),
    userId: res.locals.user.userId,
    action: 'created',
  });

  res.status(201).json(ticket);

  // A new ticket: ticket lists are out of date (real-time update)
  sendTicketListChanged(res.locals.user.userId);

  // Ask the AI for a category and priority in the background.
  // No "await": the user gets the answer above right away, even if the AI is slow or down.
  classifyTicket(ticket.get('id') as string).catch((error) => {
    console.log('Could not classify ticket:', error.message);
  });
});

// Build the "where" part of the ticket list from the query. Unknown values are ignored.
function makeListFilter(query: Record<string, string>, userId: string, role: string) {
  const filter: Record<string | symbol, unknown> = {}; // symbol: for Op.or

  if (role === 'customer') {
    filter.requesterId = userId;
  }
  if (STATUSES.includes(query.status)) {
    filter.status = query.status;
  }
  if (PRIORITIES.includes(query.priority)) {
    filter.priority = query.priority;
  }
  if (CATEGORIES.includes(query.category)) {
    filter.category = query.category;
  }
  if (query.assigneeId) {
    filter.assigneeId = query.assigneeId;
  }
  if (query.search) {
    const search = query.search.trim();
    const titleMatches = { [Op.iLike]: `%${search}%` }; // title contains the text (any case)

    if (/^#\d+$/.test(search)) {
      // "#1042" -> only the ticket with number 1042
      filter.number = Number(search.slice(1));
    } else if (/^\d+$/.test(search)) {
      // "1042" -> the ticket number 1042, or a title with 1042 in it
      filter[Op.or] = [{ title: titleMatches }, { number: Number(search) }];
    } else {
      filter.title = titleMatches;
    }
  }
  return filter;
}

// GET /api/tickets  -> list tickets, 20 per page
// Customers see only their own tickets. Agents and admins see all tickets.
// Example: /api/tickets?page=2&status=open&search=refund&sortBy=priority&sortOrder=asc
ticketsRouter.get('/', requireLogin, async (req, res) => {
  const { userId, role } = res.locals.user;
  const query = req.query as Record<string, string>;

  // 1. Filters
  const filter = makeListFilter(query, userId, role);

  // 2. Sorting (newest first if nothing is chosen)
  let sortField = 'createdAt';
  if (SORT_FIELDS.includes(query.sortBy)) {
    sortField = query.sortBy;
  }
  let sortDirection = 'DESC';
  if (query.sortOrder === 'asc') {
    sortDirection = 'ASC';
  }

  // 3. Which page
  const page = Number(query.page) || 1;

  // Customers do not get the AI fields
  let hiddenFields: string[] = [];
  if (role === 'customer') {
    hiddenFields = AI_FIELDS;
  }

  // Agents and admins can ask for the archived tickets: /api/tickets?archived=true
  const showArchived = role !== 'customer' && query.archived === 'true';
  if (showArchived) {
    filter.archivedAt = { [Op.ne]: null };
  }

  const { rows, count } = await Ticket.findAndCountAll({
    where: filter,
    paranoid: !showArchived, // paranoid: false = archived tickets are not skipped
    attributes: { exclude: hiddenFields },
    order: [[sortField, sortDirection]],
    limit: TICKETS_PER_PAGE,
    offset: (page - 1) * TICKETS_PER_PAGE,
  });

  res.json({ tickets: rows, total: count, page, limit: TICKETS_PER_PAGE });
});

// Counts tickets per value of one field, for example per status:
// { open: 12, in_progress: 5, ... }. An empty value (no priority yet) is counted as "none".
async function countBy(field: string, where: Record<string, unknown>) {
  const rows = (await Ticket.findAll({
    where,
    attributes: [field, [fn('COUNT', col('id')), 'count']],
    group: [field],
    raw: true,
  })) as unknown as Record<string, string | null>[];

  const counts: Record<string, number> = {};
  for (const row of rows) {
    counts[row[field] || 'none'] = Number(row.count);
  }
  return counts;
}

// GET /api/tickets/stats  -> the numbers for the home page
// Customers get the numbers of their own tickets. Archived tickets are not counted.
// (This route must come before "/:id", or Express would read "stats" as a ticket id.)
ticketsRouter.get('/stats', requireLogin, async (req, res) => {
  const { userId, role } = res.locals.user;
  const isStaff = role !== 'customer';

  const where: Record<string, unknown> = {};
  if (!isStaff) {
    where.requesterId = userId;
  }

  const stats: Record<string, unknown> = {
    total: await Ticket.count({ where }),
    byStatus: await countBy('status', where),
    byPriority: await countBy('priority', where),
    byCategory: await countBy('category', where),
  };

  // Only for agents and admins
  if (isStaff) {
    stats.unassigned = await Ticket.count({ where: { assigneeId: null } });
    stats.needsReview = await Ticket.count({ where: { needsReview: true } });
    stats.assignedToMe = await Ticket.count({ where: { assigneeId: userId } });
    stats.archived = await Ticket.count({ where: { archivedAt: { [Op.ne]: null } }, paranoid: false });
  }

  res.json(stats);
});

// GET /api/tickets/:id  -> one ticket
ticketsRouter.get('/:id', requireLogin, async (req, res) => {
  const { userId, role } = res.locals.user;
  const ticket = await findTicketForUser(req.params.id as string, userId, role);

  if (!ticket) {
    res.status(404).json({ error: 'Ticket not found' });
    return;
  }

  const data = ticket.toJSON();

  // Customers do not get the AI fields
  if (role === 'customer') {
    for (const field of AI_FIELDS) {
      delete data[field];
    }
  }

  res.json(data);
});

// PATCH /api/tickets/:id/details  -> edit the title and description
// The customer who made the ticket can edit it, and so can agents and admins.
ticketsRouter.patch('/:id/details', requireLogin, async (req, res) => {
  const { userId, role } = res.locals.user;
  const ticket = await findTicketForUser(req.params.id as string, userId, role);

  if (!ticket) {
    res.status(404).json({ error: 'Ticket not found' });
    return;
  }
  if (ticket.get('archivedAt')) {
    res.status(400).json({ error: 'This ticket is archived. Restore it first.' });
    return;
  }

  const title = (req.body.title || '').trim();
  const description = (req.body.description || '').trim();
  if (!title || !description) {
    res.status(400).json({ error: 'Title and description are required' });
    return;
  }

  const oldTitle = ticket.get('title') as string;
  const oldDescription = ticket.get('description') as string;
  ticket.set({ title, description });
  await ticket.save();

  // Activity log. The description can be long, so we only say that it changed.
  const ticketId = ticket.get('id');
  if (title !== oldTitle) {
    await TicketActivity.create({
      ticketId,
      userId,
      action: 'changed',
      field: 'title',
      oldValue: oldTitle,
      newValue: title,
    });
  }
  if (description !== oldDescription) {
    await TicketActivity.create({ ticketId, userId, action: 'changed', field: 'description' });
    // The saved AI summary was made from the old description
    await TicketSummary.destroy({ where: { ticketId } });
  }

  res.json(ticket);

  sendTicketChanged(ticketId as string);
  sendTicketListChanged(ticket.get('requesterId') as string);
});

// POST /api/tickets/:id/archive  -> soft delete: hide the ticket, keep all its data (agents and admins)
ticketsRouter.post('/:id/archive', requireLogin, requireRole(['agent', 'admin']), async (req, res) => {
  const ticket = await Ticket.findByPk(req.params.id as string); // archived ones are not found

  if (!ticket) {
    res.status(404).json({ error: 'Ticket not found or already archived' });
    return;
  }

  await ticket.destroy(); // paranoid model: this only fills archived_at
  await TicketActivity.create({
    ticketId: ticket.get('id'),
    userId: res.locals.user.userId,
    action: 'archived',
  });

  res.json(ticket);

  sendTicketChanged(ticket.get('id') as string);
  sendTicketListChanged(ticket.get('requesterId') as string);
});

// POST /api/tickets/:id/restore  -> bring an archived ticket back (agents and admins)
ticketsRouter.post('/:id/restore', requireLogin, requireRole(['agent', 'admin']), async (req, res) => {
  const ticket = await Ticket.findByPk(req.params.id as string, { paranoid: false });

  if (!ticket || !ticket.get('archivedAt')) {
    res.status(404).json({ error: 'Archived ticket not found' });
    return;
  }

  await ticket.restore(); // empties archived_at
  await TicketActivity.create({
    ticketId: ticket.get('id'),
    userId: res.locals.user.userId,
    action: 'restored',
  });

  res.json(ticket);

  sendTicketChanged(ticket.get('id') as string);
  sendTicketListChanged(ticket.get('requesterId') as string);
});

// The name of a user for the activity log (empty = nobody)
async function userName(id: string | null) {
  if (!id) {
    return '';
  }
  const user = await User.findByPk(id, { attributes: ['name'] });
  return (user?.get('name') as string) || '';
}

// PATCH /api/tickets/:id  -> change status, priority, category or assignee (agents and admins)
ticketsRouter.patch('/:id', requireLogin, requireRole(['agent', 'admin']), async (req, res) => {
  const ticket = await Ticket.findByPk(req.params.id as string);

  if (!ticket) {
    res.status(404).json({ error: 'Ticket not found' });
    return;
  }

  const { status, priority, category, assigneeId } = req.body;

  // Remember the old values, so the activity log can say "from ... to ..."
  const before = ticket.toJSON();

  if (status) {
    const currentStatus = ticket.get('status') as string;
    if (!NEXT_STATUSES[currentStatus].includes(status)) {
      res.status(400).json({ error: `Cannot move a ticket from ${currentStatus} to ${status}` });
      return;
    }
    ticket.set('status', status);
  }

  if (priority) {
    if (!PRIORITIES.includes(priority)) {
      res.status(400).json({ error: 'Priority is not valid' });
      return;
    }
    ticket.set('priority', priority);
  }

  if (category) {
    if (!CATEGORIES.includes(category)) {
      res.status(400).json({ error: 'Category is not valid' });
      return;
    }
    ticket.set('category', category);
  }

  // A person chose the priority or category, so the ticket no longer needs review
  if (priority || category) {
    ticket.set('needsReview', false);
  }

  // null means "nobody": remove the assignee
  if (assigneeId === null) {
    ticket.set('assigneeId', null);
  }

  if (assigneeId) {
    const assignee = await User.findByPk(assigneeId);
    if (!assignee || assignee.get('role') === 'customer' || assignee.get('status') !== 'active') {
      res.status(400).json({ error: 'A ticket can only be assigned to an agent or admin' });
      return;
    }
    ticket.set('assigneeId', assigneeId);
  }

  await ticket.save();

  // Activity log: one row for every field that really changed
  const ticketId = ticket.get('id');
  const userId = res.locals.user.userId;
  const rows: Record<string, unknown>[] = [];

  for (const field of ['status', 'priority', 'category']) {
    if (ticket.get(field) !== before[field]) {
      rows.push({
        ticketId,
        userId,
        action: 'changed',
        field,
        oldValue: before[field],
        newValue: ticket.get(field),
      });
    }
  }

  if (ticket.get('assigneeId') !== before.assigneeId) {
    rows.push({
      ticketId,
      userId,
      action: 'assigned',
      oldValue: await userName(before.assigneeId),
      newValue: await userName(ticket.get('assigneeId') as string | null),
    });
  }

  await TicketActivity.bulkCreate(rows);

  res.json(ticket);

  // Tell everyone who has this ticket open, and everyone who shows it in a list (real-time update)
  sendTicketChanged(ticket.get('id') as string);
  sendTicketListChanged(ticket.get('requesterId') as string);
});
