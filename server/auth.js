import jwt from 'jsonwebtoken';
import { pool } from './db.js';

export function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) {
    return res.status(401).json({ error: 'Not logged in' });
  }
  try {
    req.userId = jwt.verify(token, process.env.JWT_SECRET).userId;
    next();
  }
  catch {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}

export async function requireTripOwner(req, res, next) {
    try {
        // check if trip belongs to user
        const owns = await pool.query(
            `SELECT 1 FROM trips WHERE id = $1 AND user_id = $2`,
            [req.params.tripId, req.userId]
        );

        if (owns.rows.length === 0) {
            return res.status(404).json({ error: 'Trip not found' });
        }
        next();
    }
    catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Something went wrong' });
    }
}