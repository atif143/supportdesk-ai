import { Router } from 'express';
import { requireLogin } from '../middleware/requireLogin';
import { requireRole } from '../middleware/requireRole';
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

// PATCH /api/users/:id/status  -> approve or reject an agent request (admins only)
// Body: { status: "active" } to approve, or { status: "rejected" } to reject
usersRouter.patch('/:id/status', requireLogin, requireRole(['admin']), async (req, res) => {
  const { status } = req.body;

  if (status !== 'active' && status !== 'rejected') {
    res.status(400).json({ error: 'Status must be active or rejected' });
    return;
  }

  const user = await User.findByPk(req.params.id as string);
  if (!user || user.get('status') !== 'pending') {
    res.status(404).json({ error: 'Request not found' });
    return;
  }

  await user.update({ status });
  res.json({ id: user.get('id'), name: user.get('name'), status: user.get('status') });
});
