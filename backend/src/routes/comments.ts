import { Router } from 'express';
import { requireLogin } from '../middleware/requireLogin';
import { Comment } from '../models/comment';
import { TicketActivity } from '../models/ticketActivity';
import { TicketSummary } from '../models/ticketSummary';
import { User } from '../models/user';
import { findTicketForUser } from '../utils/findTicketForUser';
import { sendCommentAdded } from '../realtime';
import { findImageProblem, readImages, uploadImages } from '../utils/uploadImage';

export const commentsRouter = Router();

// GET /api/tickets/:id/comments  -> comments of a ticket, oldest first
// Customers never see internal comments.
commentsRouter.get('/:id/comments', requireLogin, async (req, res) => {
  const { userId, role } = res.locals.user;
  const ticket = await findTicketForUser(req.params.id as string, userId, role);

  if (!ticket) {
    res.status(404).json({ error: 'Ticket not found' });
    return;
  }

  const filter: Record<string, unknown> = { ticketId: ticket.get('id') };
  if (role === 'customer') {
    filter.visibility = 'public';
  }

  const comments = await Comment.findAll({
    where: filter,
    order: [['createdAt', 'ASC']],
    include: [{ model: User, as: 'author', attributes: ['name', 'role'] }], // add the author's name
  });

  res.json(comments);
});

// POST /api/tickets/:id/comments  -> add a comment, maybe with pictures
// The form is sent as "multipart/form-data" with: body, visibility, images (0 to 5 files).
// Customers can only write public comments. Agents and admins can choose "internal".
commentsRouter.post('/:id/comments', requireLogin, readImages, async (req, res) => {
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

  const { visibility } = req.body;
  const body = req.body.body || '';
  const images = (req.files as Express.Multer.File[]) || [];

  if (!body && images.length === 0) {
    res.status(400).json({ error: 'Write a comment or add a picture' });
    return;
  }

  // Check all the pictures before we upload any of them
  const problem = findImageProblem(images);
  if (problem) {
    res.status(problem.status).json({ error: problem.error });
    return;
  }

  // Send the pictures to Cloudinary and keep their web addresses
  let imageUrls: string[] = [];
  try {
    imageUrls = await uploadImages(images);
  } catch (error) {
    console.error('Cloudinary upload failed:', error);
    res.status(502).json({ error: 'Could not upload the pictures. Please try again.' });
    return;
  }

  let finalVisibility = 'public';
  if (role !== 'customer' && visibility === 'internal') {
    finalVisibility = 'internal';
  }

  const comment = await Comment.create({
    ticketId: ticket.get('id'),
    authorId: userId,
    body,
    visibility: finalVisibility,
    imageUrls,
  });

  // Activity log. Internal notes are only shown to staff.
  await TicketActivity.create({
    ticketId: ticket.get('id'),
    userId,
    action: finalVisibility === 'internal' ? 'internal_note' : 'commented',
    newValue: String(imageUrls.length), // how many pictures
    staffOnly: finalVisibility === 'internal',
  });

  // A new public comment makes the saved AI summary old, so delete it.
  // (Internal notes are not sent to the AI, so they do not change the summary.)
  if (finalVisibility === 'public') {
    await TicketSummary.destroy({ where: { ticketId: ticket.get('id') } });
  }

  res.status(201).json(comment);

  // Tell everyone who has this ticket open. Internal notes only go to staff.
  sendCommentAdded(ticket.get('id') as string, finalVisibility);
});
