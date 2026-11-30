import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config';
import { User } from '../models/user';

type LoginData = { userId: string; role: string };

// Lets the request continue only if it has a valid login token
// and the account can still be used (not blocked or deleted by an admin).
// The token is sent in a header like this:  Authorization: Bearer <token>
export async function requireLogin(req: Request, res: Response, next: NextFunction) {
  const token = req.headers.authorization?.split(' ')[1];

  if (!token) {
    res.status(401).json({ error: 'Please log in first' });
    return;
  }

  // 1. Check the token
  let loginData: LoginData;
  try {
    loginData = jwt.verify(token, env.JWT_SECRET) as LoginData;
  } catch (error) {
    res.status(401).json({ error: 'Your login is not valid or has expired' });
    return;
  }

  // 2. Check the account. A blocked or deleted account is stopped at once,
  //    even if its login token has not expired yet.
  const user = await User.findByPk(loginData.userId, { attributes: ['status'] });
  if (!user || user.get('status') !== 'active') {
    res.status(401).json({ error: 'Your account cannot be used. Please contact an admin.' });
    return;
  }

  // Save who is logged in (userId and role) for the next step
  res.locals.user = loginData;
  next();
}
