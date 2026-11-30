import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { requireLogin } from '../middleware/requireLogin';
import { RefreshToken } from '../models/refreshToken';
import { User } from '../models/user';
import { hashToken, makeLoginToken, makeRefreshToken } from '../utils/tokens';

export const authRouter = Router();

// People can sign up as a customer or as an agent (never as an admin)
const SIGN_UP_ROLES = ['customer', 'agent'];

// POST /api/auth/register  -> create a new account
// A customer can log in at once. An agent must wait until an admin approves the account.
authRouter.post('/register', async (req, res) => {
  const { name, email, password } = req.body;
  const role = req.body.role || 'customer';

  if (!name || !email || !password) {
    res.status(400).json({ error: 'Name, email and password are required' });
    return;
  }
  if (!email.includes('@')) {
    res.status(400).json({ error: 'Email is not valid' });
    return;
  }
  if (password.length < 8) {
    res.status(400).json({ error: 'Password must be at least 8 characters' });
    return;
  }
  if (!SIGN_UP_ROLES.includes(role)) {
    res.status(400).json({ error: 'You can sign up as a customer or an agent' });
    return;
  }

  const existingUser = await User.findOne({ where: { email } });
  if (existingUser) {
    res.status(409).json({ error: 'Email is already registered' });
    return;
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const status = role === 'agent' ? 'pending' : 'active';
  const user = (await User.create({ name, email, passwordHash, role, status })).toJSON();

  res.status(201).json({ id: user.id, name: user.name, email: user.email, role: user.role, status: user.status });
});

// POST /api/auth/login  -> check email + password, give back tokens
authRouter.post('/login', async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required' });
    return;
  }

  const user = (await User.findOne({ where: { email } }))?.toJSON();
  if (!user) {
    res.status(401).json({ error: 'Email or password is wrong' });
    return;
  }

  const passwordIsCorrect = await bcrypt.compare(password, user.passwordHash);
  if (!passwordIsCorrect) {
    res.status(401).json({ error: 'Email or password is wrong' });
    return;
  }

  // An agent account must be approved by an admin first
  if (user.status === 'pending') {
    res.status(403).json({ error: 'Your agent account is waiting for an admin to approve it' });
    return;
  }
  if (user.status === 'rejected') {
    res.status(403).json({ error: 'Your agent account request was not approved' });
    return;
  }
  if (user.status === 'blocked') {
    res.status(403).json({ error: 'Your account is blocked. Please contact an admin.' });
    return;
  }

  await makeRefreshToken(res, user.id);

  res.json({
    token: makeLoginToken(user.id, user.role),
    user: { id: user.id, name: user.name, email: user.email, role: user.role },
  });
});

// POST /api/auth/refresh  -> use the refresh token (cookie) to get new tokens
authRouter.post('/refresh', async (req, res) => {
  const refreshToken = req.cookies.refreshToken;
  if (!refreshToken) {
    res.status(401).json({ error: 'Please log in again' });
    return;
  }

  const savedToken = await RefreshToken.findOne({ where: { tokenHash: hashToken(refreshToken) } });
  if (!savedToken) {
    res.status(401).json({ error: 'Please log in again' });
    return;
  }

  const tokenData = savedToken.toJSON();
  if (tokenData.expiresAt < new Date()) {
    res.status(401).json({ error: 'Please log in again' });
    return;
  }

  // Delete the old refresh token, so it can only be used once
  await savedToken.destroy();

  const user = (await User.findByPk(tokenData.userId))?.toJSON();
  if (!user || user.status !== 'active') {
    res.status(401).json({ error: 'Please log in again' });
    return;
  }

  await makeRefreshToken(res, user.id);

  res.json({ token: makeLoginToken(user.id, user.role) });
});

// POST /api/auth/logout  -> delete the refresh token and the cookie
authRouter.post('/logout', async (req, res) => {
  const refreshToken = req.cookies.refreshToken;

  if (refreshToken) {
    await RefreshToken.destroy({ where: { tokenHash: hashToken(refreshToken) } });
  }

  res.clearCookie('refreshToken', { path: '/api/auth' });
  res.status(204).send();
});

// GET /api/auth/me  -> who is logged in?
authRouter.get('/me', requireLogin, async (req, res) => {
  const user = await User.findByPk(res.locals.user.userId, {
    attributes: ['id', 'name', 'email', 'role'],
  });
  res.json(user);
});
