import { Router } from 'express';
import { requireLogin } from '../middleware/requireLogin';
import { requireRole } from '../middleware/requireRole';
import { Model } from 'sequelize';
import { sequelize } from '../db';
import { Comment } from '../models/comment';
import { RefreshToken } from '../models/refreshToken';
import { Ticket } from '../models/ticket';
import { User } from '../models/user';

export const usersRouter = Router();

// GET /api/users  -> list all users, newest first (admins only)
usersRouter.get('/', requireLogin, requireRole(['admin']), async (req, res) => {
  const users = await User.findAll({
    attributes: ['id', 'name', 'email', 'role', 'status', 'createdAt'],
    order: [['createdAt', 'DESC']],
  });
  res.json(users);
});

// GET /api/users/staff  -> list agents and admins, to choose who a ticket is assigned to
// Agents still waiting for approval are not in the list.
usersRouter.get('/staff', requireLogin, requireRole(['agent', 'admin']), async (req, res) => {
  const staff = await User.findAll({
    where: { role: ['agent', 'admin'], status: 'active' },
    attributes: ['id', 'name', 'role'],
    order: [['name', 'ASC']],
  });
  res.json(staff);
});

// GET /api/users/requests  -> agent accounts waiting for approval, oldest first (admins only)
usersRouter.get('/requests', requireLogin, requireRole(['admin']), async (req, res) => {
  const requests = await User.findAll({
    where: { status: 'pending' },
    attributes: ['id', 'name', 'email', 'role', 'createdAt'],
    order: [['createdAt', 'ASC']],
  });
  res.json(requests);
});

// Which status an admin may give an account, from the status it has now
const ALLOWED_CHANGES: Record<string, string[]> = {
  pending: ['active', 'rejected'], // approve or reject a new agent
  active: ['blocked'], // block for a while
  blocked: ['active'], // unblock
  rejected: [],
};

// Admins cannot change their own account or another admin's account here.
// Returns the reason, or '' if the change is allowed.
function checkCanChange(user: Model, adminId: string) {
  if (user.get('id') === adminId) {
    return 'You cannot change your own account';
  }
  if (user.get('role') === 'admin') {
    return 'Admin accounts cannot be changed here';
  }
  return '';
}

// PATCH /api/users/:id/status  -> approve, reject, block or unblock an account (admins only)
// Body: { status: "active" | "rejected" | "blocked" }
usersRouter.patch('/:id/status', requireLogin, requireRole(['admin']), async (req, res) => {
  const { status } = req.body;
  const user = await User.findByPk(req.params.id as string);

  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  const problem = checkCanChange(user, res.locals.user.userId);
  if (problem) {
    res.status(403).json({ error: problem });
    return;
  }

  const currentStatus = user.get('status') as string;
  if (!ALLOWED_CHANGES[currentStatus].includes(status)) {
    res.status(400).json({ error: `Cannot change an account from ${currentStatus} to ${status}` });
    return;
  }

  await user.update({ status });

  // A blocked user is signed out everywhere: their saved logins are deleted
  if (status === 'blocked') {
    await RefreshToken.destroy({ where: { userId: user.get('id') } });
  }

  res.json({ id: user.get('id'), name: user.get('name'), status: user.get('status') });
});

// DELETE /api/users/:id  -> delete an account for good (admins only)
// Only if the user has no tickets and no comments, so no history is lost.
// Tickets assigned to them go back to "Nobody".
usersRouter.delete('/:id', requireLogin, requireRole(['admin']), async (req, res) => {
  const user = await User.findByPk(req.params.id as string);

  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  const problem = checkCanChange(user, res.locals.user.userId);
  if (problem) {
    res.status(403).json({ error: problem });
    return;
  }

  const userId = user.get('id') as string;
  // paranoid: false = count archived tickets too
  const tickets = await Ticket.count({ where: { requesterId: userId }, paranoid: false });
  const comments = await Comment.count({ where: { authorId: userId } });
  if (tickets > 0 || comments > 0) {
    res.status(409).json({
      error: `This user has ${tickets} ticket(s) and ${comments} comment(s), so the account cannot be deleted. Block the account instead.`,
    });
    return;
  }

  await sequelize.transaction(async (transaction) => {
    await Ticket.update(
      { assigneeId: null },
      { where: { assigneeId: userId }, paranoid: false, transaction }, // archived tickets too
    );
    await user.destroy({ transaction });
  });

  res.status(204).end();
});
