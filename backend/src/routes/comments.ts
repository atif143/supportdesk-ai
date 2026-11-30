import { NextFunction, Request, Response, Router } from 'express';
import multer from 'multer';
import { requireLogin } from '../middleware/requireLogin';
import { Comment } from '../models/comment';
import { TicketActivity } from '../models/ticketActivity';
import { TicketSummary } from '../models/ticketSummary';
import { User } from '../models/user';
import { findTicketForUser } from '../utils/findTicketForUser';
import { sendCommentAdded } from '../realtime';
import { canUploadImages, uploadImage } from '../utils/uploadImage';

export const commentsRouter = Router();

// A comment can have up to 5 pictures. multer reads them from the form and keeps them in memory.
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
const MAX_IMAGES = 5;
const MAX_IMAGE_SIZE = 5 * 1024 * 1024; // 5 MB for each picture
const imageReader = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_IMAGE_SIZE } });

// Reads the pictures. If one is too big, or there are too many, answer with a clear message.
function readImages(req: Request, res: Response, next: NextFunction) {
  imageReader.array('images', MAX_IMAGES)(req, res, (error) => {
    if (error) {
      let message = 'Could not read the pictures';
      if (error.code === 'LIMIT_FILE_SIZE') message = 'Each picture must be 5 MB or smaller';
      if (error.code === 'LIMIT_UNEXPECTED_FILE') message = 'You can add up to 5 pictures';
      res.status(400).json({ error: message });
      return;
    }
    next();
  });
}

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
  for (const image of images) {
    if (!IMAGE_TYPES.includes(image.mimetype)) {
      res.status(400).json({ error: `${image.originalname} is not a JPG, PNG, GIF or WEBP picture` });
      return;
    }
  }
  if (images.length > 0 && !canUploadImages()) {
    res.status(503).json({ error: 'Picture upload is not set up on the server' });
    return;
  }

  // Send all the pictures to Cloudinary at the same time and keep their web addresses
  let imageUrls: string[] = [];
  try {
    imageUrls = await Promise.all(images.map((image) => uploadImage(image.buffer)));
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
