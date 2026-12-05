import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcrypt';
import { pool } from './db.js';
import { requireAuth, requireTripOwner } from './auth.js';
/* [GENAI USE]: the travel agent (model, prompt, schema, retry/fallback) is hidden behind this one function */
import { getAgentReply } from './agent.js';

const app = express();

app.use(cors());

app.use(express.json());

app.post('/signup', async function(req, res) {
    const { first_name, last_name, username, password, dob } = req.body;
    //try to insert signed up user into database
    try {
        // hash password before inserting user into database
        const password_hash = await bcrypt.hash(password, 10); // cost factor of 10
        const result = await pool.query(
            'INSERT INTO users (first_name, last_name, username, password_hash, dob) VALUES ($1, $2, $3, $4, $5) RETURNING id',
            [first_name, last_name, username, password_hash, dob]
        );
        res.status(201).json({ id: result.rows[0].id })
    } catch (err) {
        /* [GENAI USE]
        [prompt]: The signup code was working, but when testing and someone tried signing up
        with a username that was already taken, it returned a generic 500 error so the user
        doesn't know what happened. I asked Claude to teach me how to implement it so it
        sends back a clear "username already exists" message instead

        [response]: Claude explained that Postgres errors come with a code that servers can
        read through err.code. It helped explain that duplicate signups makes the insert
        fail with code 23505, the code for breaking a unique rule. And it explained that I
        should check for code in the catch block and return 409 with the message "An account
        with that username already exists"

        [reflection]: Before this, I didn't know that Postgres attached a specific code to
        every error. I thought I would have to run a separate query to check if the username
        existed already. But Claude's approach makes it simpler because the unique rule
        already does the check so the server's job is to just react when the insert fails.
        */
        // Postgres error 23505 = unique violation, i.e. the username is already taken
        if (err.code === '23505') {
            return res.status(409).json({ error: 'An account with that username already exists.' });
        }
        console.error(err)
        res.status(500).json({ error: 'Something went wrong '});
    }

});

app.post('/login', async function(req, res) {
    const { username, password } = req.body;
    //look for a user with matching username and password
    try {
        const result = await pool.query(
            'SELECT id, password_hash FROM users WHERE username = $1',
            [username]
        );
        const user = result.rows[0];

        // if no such user exists or password is incorrect
        if (!user || !(await bcrypt.compare(password, user.password_hash))) {
          return res.status(401).json({ error: 'Invalid username or password' });
        }

        // otherwise, give user a token that expires in an hour
        const token = jwt.sign(
          { userId: user.id },
          process.env.JWT_SECRET,
          { expiresIn: '1h' }
        );
        res.json({ token });
    } catch (err) {
        console.error(err)
        res.status(500).json({ error: 'Something went wrong' });
    }
});


app.use(requireAuth); // every route after this point (after /login and /signup) requires a token

/* AI SUGGESTIONS CODE */

/* [GENAI USE]: /chat only passes the question to the travel agent module (agent.js) and sends back its reply */
app.post('/chat', async (req, res) => {
  const { message, trip } = req.body;
  try {
    res.json(await getAgentReply(trip, message));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Chat failed' });
  }
});


/* MANUAL ENTRY ROUTES */

/* [GENAI USE]:
Prompt: I had initially created distinct POST request routes for the three manual entry categories, but I noticed there was a lot
of code duplication, so I asked AI to help me refactor it into the version shown below. This helped with GET and PUT requests later
on, as the logic itself for those requests is the same across all three categories.
Reflection: I was unaware that one could use a for loop to condense similar requests into fewer lines of code. I like that
this reduces code duplication and makes it easier to modify code for a type of request because only one route needs to be modified.
I used a similar concept later on for deleting entries, although it had to be in a separate loop from the POST, GET, and PUT
requests because it deletes entire entries rather than writing to them (the latter requires knowledge of the column names).
*/

// creates a manual entry for a category
const ENTRY_COLUMNS = {
  transportation: ['type','depart_location','arrive_location','depart_date','depart_time','arrive_date','arrive_time','cost','confirmation'],
  accommodations: ['name','street_address','address_line_2','city','state_province','zip_code','country','check_in','check_out','cost','confirmation'],
  activities:     ['name','location','date','start_time','end_time','cost','notes'],
};

for (const [table, cols] of Object.entries(ENTRY_COLUMNS)) {
// creates a new manual entry of any category for a trip
  app.post(`/trips/:tripId/${table}`, requireTripOwner, async (req, res) => {
    // empty form fields arrive as "", which DATE/TIME/NUMERIC columns reject
    const values = cols.map(c => (req.body[c] === '' || req.body[c] === undefined) ? null : req.body[c]);
    const placeholders = cols.map((_, i) => `$${i + 2}`).join(', ');
    try {
      const result = await pool.query(
        `INSERT INTO ${table} (trip_id, ${cols.join(', ')}) VALUES ($1, ${placeholders}) RETURNING *`,
        [req.params.tripId, ...values]
      );
      res.status(201).json(result.rows[0]);
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Something went wrong' });
    }
  });

// gets all entries in a category for a trip
  app.get(`/trips/:tripId/${table}`, requireTripOwner, async (req, res) => {
    try {
      const result = await pool.query(
        `SELECT * FROM ${table} WHERE trip_id = $1 ORDER BY id`,
        [req.params.tripId]
      );
      res.json(result.rows);
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Something went wrong' });
    }
  });

// updates an entry in a category
  app.put(`/trips/:tripId/${table}/:id`, requireTripOwner, async (req, res) => {
    const values = cols.map(c => (req.body[c] === '' || req.body[c] === undefined) ? null : req.body[c]);
    const setColumns = cols.map((c, i) => `${c} = $${i + 3}`).join(', ');
    try {
      const result = await pool.query(
        `UPDATE ${table} SET ${setColumns} WHERE id = $1 AND trip_id = $2 RETURNING *`,
        [req.params.id, req.params.tripId, ...values]
      );
      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'Entry not found' });
      }
      res.json(result.rows[0]);
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Something went wrong' });
    }
  });
}

//delete a single entry; one route per table (like the edit routes above) so these paths
//only match entry tables and can't swallow other DELETE routes such as /trips/:id
const ENTRY_TABLES = ['transportation', 'accommodations', 'activities'];

for (const table of ENTRY_TABLES) {
  app.delete(`/${table}/:id`, async function(req, res) {
    try {
        // only delete the entry if its trip belongs to the logged-in user
        const result = await pool.query(
            `DELETE FROM ${table} AS e
            USING trips AS t
            WHERE e.id = $1 AND e.trip_id = t.id AND t.user_id = $2`,
            [req.params.id, req.userId]
        );
        if (result.rowCount === 0) {
            return res.status(404).json({ error: 'Entry not found' });
        }
        res.status(204).end();
    } catch (err) {
        console.error(err)
        res.status(500).json({ error: 'Something went wrong' });
    }
  });
}

/* CHECKLIST ROUTES */

// gets trip's checklist items
app.get('/trips/:tripId/checklist', requireTripOwner, async function(req, res) {
    try {
        const result = await pool.query(
            'SELECT * FROM checklist_items WHERE trip_id = $1 ORDER BY id',
            [req.params.tripId]
        );
        res.json(result.rows);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Something went wrong' });
    }
});

// adds an item to trip's checklist
app.post('/trips/:tripId/checklist', requireTripOwner, async function(req, res) {
    const { text } = req.body;

    // sends back a 400 error so that empty items can't be added to the checklist
    if (!text || text.trim() === '') {
        return res.status(400).json({ error: 'Checklist item cannot be empty' });
    }

    try {
        const result = await pool.query(
            'INSERT INTO checklist_items (trip_id, text) VALUES ($1, $2) RETURNING *',
            [req.params.tripId, text.trim()]
        );
        res.status(201).json(result.rows[0]);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Something went wrong' });
    }
});

// checks or unchecks item
app.put('/trips/:tripId/checklist/:id', requireTripOwner, async function(req, res) {
    const { done } = req.body;
    try {
        const result = await pool.query(
            'UPDATE checklist_items SET done = $1 WHERE id = $2 AND trip_id = $3 RETURNING *',
            [done, req.params.id, req.params.tripId]
        );
        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Checklist item not found' });
        }
        res.json(result.rows[0]);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Something went wrong' });
    }
});

// removes item from checklist
app.delete('/trips/:tripId/checklist/:id', requireTripOwner, async function(req, res) {
    try {
        const result = await pool.query(
            'DELETE FROM checklist_items WHERE id = $1 AND trip_id = $2',
            [req.params.id, req.params.tripId]
        );
        if (result.rowCount === 0) {
            return res.status(404).json({ error: 'Checklist item not found' });
        }
        res.status(204).end();
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Something went wrong' });
    }
});


/* MANAGING TRIP ROUTES */

/* [GENAI USE]
[prompt]: I got a basic search working for the trip name and destination using what we
learned in the L8 slides (SELECT, WHERE, AS) and kept the $1 $2 placeholders that we learned about. But I needed to ask Claude how to search through each trip's
activities, accommodations, and transportation in the same query, and how to
still show all trips when the search bar is empty.

[response]: It suggested LEFT JOINs on the 3 entry tables, DISTINCT so the same
trip doesn't show up more than once, and checking if $2 is null to skip the search.

[reflection]: The first SQL query Claude gave me used EXISTS subqueries which we never learned, so i changed it to joins since that's what was in the slides and it made
more sense to me. I had to look up why it needed to be a LEFT JOIN, and it's because
a normal join would hide trips that don't have any activities or hotels yet.
*/


// creates a new trip
// every new trip's checklist starts with these items, so the user can check off their bookings
const DEFAULT_CHECKLIST_ITEMS = ['Book flight', 'Book hotel'];

app.post('/trips', async function(req, res) {
    const user_id = req.userId;
    const { name, destination, start_date, end_date } = req.body;
    // the trip and its default checklist items are saved in one transaction,
    // so a trip is never created without them
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const result = await client.query(
            'INSERT INTO trips (user_id, name, destination, start_date, end_date) VALUES ($1, $2, $3, $4, $5) RETURNING *',
            [user_id, name, destination || null, start_date || null, end_date || null]
        );
        const trip = result.rows[0];
        for (const text of DEFAULT_CHECKLIST_ITEMS) {
            await client.query('INSERT INTO checklist_items (trip_id, text) VALUES ($1, $2)', [trip.id, text]);
        }
        await client.query('COMMIT');
        res.status(201).json(trip);
    } catch (err) {
        await client.query('ROLLBACK');
        console.error(err);
        res.status(500).json({ error: 'Something went wrong' });
    } finally {
        client.release();
    }
});

// gets all the logged-in user's trips, can also filter with ?search=
app.get('/trips', async function(req, res) {
    const user_id = req.userId;
    const { search } = req.query;

    // empty search = show every trip
    const searchTerm = search && search.trim() !== '' ? `%${search.trim()}%` : null;

    try {
        const result = await pool.query(
            `SELECT DISTINCT t.*
             FROM trips AS t
             LEFT JOIN activities AS a ON a.trip_id = t.id
             LEFT JOIN accommodations AS h ON h.trip_id = t.id
             LEFT JOIN transportation AS tr ON tr.trip_id = t.id
             WHERE t.user_id = $1
               AND ($2::text IS NULL
                 OR t.name ILIKE $2 OR t.destination ILIKE $2
                 OR a.name ILIKE $2 OR a.location ILIKE $2
                 OR h.name ILIKE $2 OR h.city ILIKE $2 OR h.country ILIKE $2
                 OR tr.depart_location ILIKE $2 OR tr.arrive_location ILIKE $2)
             ORDER BY t.start_date NULLS LAST, t.id`,
            [user_id, searchTerm]
        );
        res.json(result.rows);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Something went wrong' });
    }
});

// edits a trip's details (only if it belongs to the logged-in user)
app.put('/trips/:id', async function(req, res) {
    const { name, destination, start_date, end_date } = req.body;
    try {
        const result = await pool.query(
            'UPDATE trips SET name = $1, destination = $2, start_date = $3, end_date = $4 WHERE id = $5 AND user_id = $6 RETURNING *',
            [name, destination || null, start_date || null, end_date || null, req.params.id, req.userId]
        );
        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Trip not found' });
        }
        res.json(result.rows[0]);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Something went wrong' });
    }
});

//delete a trip; its transportation/accommodations/activities cascade via ON DELETE CASCADE
app.delete('/trips/:id', async function(req, res) {
    try {
        // only delete the trip if it belongs to the logged-in user
        const result = await pool.query(
            'DELETE FROM trips WHERE id = $1 AND user_id = $2',
            [req.params.id, req.userId]
        );
        if (result.rowCount === 0) {
            return res.status(404).json({ error: 'Trip not found' });
        }
        res.status(204).end();
    } catch (err) {
        console.error(err)
        res.status(500).json({ error: 'Something went wrong' });
    }
});

app.listen(3001, () => console.log('Server running on port 3001'))
