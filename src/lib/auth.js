import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { HttpError } from './http.js';

export const signToken = (payload) => jwt.sign(payload, config.jwtSecret, { expiresIn: '60d' });

export function readToken(req) {
  const h = req.headers.authorization || '';
  const t = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!t) return null;
  try {
    return jwt.verify(t, config.jwtSecret);
  } catch {
    return null;
  }
}

// Ajoute req.auth s'il y a un jeton valide, sans rien exiger
export function optionalAuth(req, _res, next) {
  req.auth = readToken(req);
  next();
}

export const requireRole = (role) => (req, _res, next) => {
  const a = readToken(req);
  if (!a) return next(new HttpError(401, 'Connexion requise'));
  if (a.role !== role) return next(new HttpError(403, 'Accès refusé'));
  req.auth = a;
  next();
};
export const requireOwner = requireRole('owner');
export const requireAdmin = requireRole('admin');
