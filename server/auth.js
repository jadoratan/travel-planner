// [GenAI Use] Prompt: "I want to implement authentication via a JSON web token to improve security.
// Can you give me a brief overview of how this would work? And then give me steps on how to implement this"
// [GenAI Use] LLM Response Start:
// ## How JWT auth works

// At the moment your server trusts whatever the client sends. `GET /trips?user_id=5` returns user 5's trips to anyone who asks, and the `/trips/:tripId/...` routes don't check who owns the trip at all. A JWT fixes this by giving the client proof of who it is, and the client can't fake that proof.

// 1. **Login:** The user sends their username and password to `/login`. The server checks them, then creates a token like `{ userId: 5, exp: <1 hour from now> }` and signs it with a secret key that only the server knows.
// 2. **Client stores it:** The browser keeps the token, in memory or in `localStorage`.
// 3. **Each request:** The client sends the header `Authorization: Bearer <token>`.
// 4. **Server verifies it:** Middleware checks the signature with the secret. If the token is valid and not expired, the server gets `userId` from the token itself. It no longer reads it from `req.query` or `req.body`. Without a valid token, the request gets a `401`.

// Anyone can decode a JWT, but nobody can change one without making the signature invalid. So a user can't edit `userId: 5` to `userId: 6`. One consequence: never put secrets like the password inside the token.

// ## Steps for your codebase

// **1. Install packages (in `server/`)**
// ```bash
// npm install jsonwebtoken bcrypt
// ```
// I'm including `bcrypt` because [server/index.js:28](server/index.js#L28) currently stores passwords in plaintext. A JWT doesn't help much if the database itself gives away every password, so fix both together.

// **2. Add a secret to `server/.env`**
// ```
// JWT_SECRET=<long random string, e.g. from `openssl rand -hex 32`>
// ```

// **3. Hash passwords in `/signup`**
// ```js
// const hash = await bcrypt.hash(password, 10);
// // insert `hash` instead of `password`
// ```
// Existing users with plaintext passwords will need to sign up again, or you can reset the dev database.

// **4. Issue a token in `/login`**
// ```js
// const result = await pool.query('SELECT id, password FROM users WHERE username = $1', [username]);
// const user = result.rows[0];
// if (!user || !(await bcrypt.compare(password, user.password))) {
//   return res.status(401).json({ error: 'Invalid username or password' });
// }
// const token = jwt.sign({ userId: user.id }, process.env.JWT_SECRET, { expiresIn: '1h' });
// res.json({ token });
// ```

// **5. Write the auth middleware**
// ```js
// function requireAuth(req, res, next) {
//   const header = req.headers.authorization || '';
//   const token = header.startsWith('Bearer ') ? header.slice(7) : null;
//   if (!token) return res.status(401).json({ error: 'Not logged in' });
//   try {
//     req.userId = jwt.verify(token, process.env.JWT_SECRET).userId;
//     next();
//   } catch {
//     res.status(401).json({ error: 'Invalid or expired token' });
//   }
// }
// ```

// **6. Protect the routes and use `req.userId`**
// - Add `requireAuth` to `/chat`, `/trips`, and the generated `/trips/:tripId/...` routes, e.g. `app.get('/trips', requireAuth, ...)`.
// - In `POST /trips` and `GET /trips`, use `req.userId` and stop reading `user_id` from the body or query.
// - **Important:** In the `/trips/:tripId/${table}` routes, check that the trip belongs to the user before doing anything. For example, run `SELECT 1 FROM trips WHERE id = $1 AND user_id = $2` and return `404` if no row comes back. Without this check, a logged-in user could still read or edit someone else's trip.

// **7. Update the frontend**
// - In [App.jsx](src/App.jsx), store a `token` instead of `userId`. Save it in `localStorage` too if you want login to survive a page refresh.
// - In [Login.jsx:53](src/pages/Login.jsx#L53), call `onLogin(data.token)`.
// - Add `Authorization: Bearer ${token}` to every `fetch`: the ones in [Dashboard.jsx](src/pages/Dashboard.jsx), [ManualEntryPopup.jsx](src/components/ManualEntryPopup.jsx) and [AIPopup.jsx](src/components/AIPopup.jsx). A small `apiFetch(url, options)` helper that adds the header will keep this tidy.
// - Remove `user_id=${userId}` and `extraData={{ user_id: userId }}`, since the server now gets the user from the token.
// - If any response comes back `401`, clear the token and go back to the login page. Add a logout button that does the same.

// **8. Test it**
// - Log in and confirm that trips load.
// - Call `curl localhost:3001/trips` with no token and confirm it returns `401`.
// - Log in as user A and request one of user B's trip IDs; it should fail.

// **Trade-off to know about:** `localStorage` is simple, but any injected script (XSS) can read it. The more secure option is an `httpOnly` cookie, which JavaScript can't read, but it needs CORS credentials and some CSRF thought. For a class or portfolio project, `localStorage` plus short expiry is reasonable.

// You're already on the `jwt-authentication` branch, so I can implement this whenever you want.


// curl -X POST localhost:3001/login \
//   -H "Content-Type: application/json" \
//   -d '{"username":"janna","password":"testpass"}'


// [GenAI Use] LLM Response End
// [GenAI Use] Reflection: 
// This was extremely helpful for reviewing how JWT works, and I feel like I gained a good understanding of how to
// apply what we learned in lecture to this project. I asked the LLM to walk me through how to implement it so I
// could learn the steps on my own. The provided starter code is also helpful for unfamiliar methods like bcrypt.



import jwt from 'jsonwebtoken';
import { pool } from './db.js';

export function requireAuth(req, res, next) {
  const headerBeginner = 'Bearer ';
  const header = req.headers.authorization || '';
  const token = header.startsWith(headerBeginner) ? header.slice(headerBeginner.length) : null;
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