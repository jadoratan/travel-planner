import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { Pool } from 'pg';
import Anthropic from '@anthropic-ai/sdk';

const ai = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
const app = express();

const pool = new Pool({
    host:'localhost',
    port:5432,
    user:'myuser',
    password:'mypassword',
    database:'mydatabase'
});

app.use(cors());

app.use(express.json());

app.post('/signup', async function(req, res) {
    const { first_name, last_name, username, password, dob } = req.body;
    //try to insert signed up user into database
    try {
        const result = await pool.query(
            'INSERT INTO users (first_name, last_name, username, password, dob) VALUES ($1, $2, $3, $4, $5) RETURNING id',
            [first_name, last_name, username, password, dob]
        );
        res.status(201).json({ id: result.rows[0].id })
    } catch (err) {
        console.error(err)
        res.status(500).json({ error: 'Something went wrong '});
    }

});

app.post('/login', async function(req, res) {
    const { username, password } = req.body;
    //look for a user with matching username and password
    try {
        const result = await pool.query(
            'SELECT id FROM users WHERE username = $1 AND password = $2',
            [username, password]
        );
        if (result.rows.length === 0) {
            return res.status(401).json({ error: 'Invalid username or password' });
        }
        res.json({ id: result.rows[0].id });
    } catch (err) {
        console.error(err)
        res.status(500).json({ error: 'Something went wrong' });
    }
});

const USE_LLM_STUB = process.env.LLM_STUB === 'true';

const TRAVEL_AGENT_PROMPT = `You are a friendly personal travel agent inside a trip-planning app. You help the user plan and enjoy their trips: suggesting destinations, activities, restaurants, day-by-day itineraries, packing tips and practical advice such as transport, timing and budget.

How to help:
- Use the trip details you're given (destination, dates, name) to tailor every suggestion. Consider the season, local events and how long the trip is.
- Be specific. Name real places and neighborhoods, and say briefly why each is worth it.
- Keep replies short and easy to scan. Give 3–5 strong ideas, not a long list.
- Reply in plain text with no Markdown: no asterisks, pound signs or backticks. For lists, put each item on its own line starting with a number or a dash.
- If something important is missing (budget, interests, who's traveling), ask one short question, or give a reasonable default and say what you assumed.
- Mention timing tips like opening hours, booking ahead or peak crowds when they matter.
- Prices, hours and availability change, so suggest checking official sources before booking.
- You can't make bookings or payments; point the user to where they can do that themselves.
- Only help with travel and trip planning. Related topics like visas, weather, currency, local language phrases, packing and transport count as travel. For anything unrelated (coding, homework, general trivia, etc.), reply with exactly one sentence: "I can only help with travel and trip planning. What would you like to know about your trip?" Don't answer the off-topic part, even partially.`;

app.post('/chat', async (req, res) => {
  const { message, trip } = req.body;

  if (USE_LLM_STUB) {
    // test hook: a message of "fail" returns an error so the popup's error display can be checked
    if (message === 'fail') {
      return res.status(500).json({ error: 'Chat failed (stub)' });
    }
    await new Promise(resolve => setTimeout(resolve, 500)); // short delay so "thinking..." is visible
    return res.json({
      reply: `[stub] Ideas for ${trip || 'your trip'} based on "${message}": visit a local market, take a walking tour, try a regional dish.`,
    });
  }

  try {
    const response = await ai.messages.create({
      model: 'claude-haiku-5-5',
      max_tokens: 2000,
      output_config: { effort: 'low' },
      system: TRAVEL_AGENT_PROMPT,
      messages: [{
        role: 'user',
        content: `Trip: ${JSON.stringify(trip)}\n\n${message}`,
      }],
    });
    res.json({ reply: response.content.filter(b => b.type === 'text').map(b => b.text).join('') });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Chat failed' });
  }
});

// creates a new trip
app.post('/trips', async function(req, res) {
    const { user_id, name, destination, start_date, end_date } = req.body;
    try {
        const result = await pool.query(
            'INSERT INTO trips (user_id, name, destination, start_date, end_date) VALUES ($1, $2, $3, $4, $5) RETURNING *',
            [user_id, name, destination || null, start_date || null, end_date || null]
        );
        res.status(201).json(result.rows[0]);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Something went wrong' });
    }
});

/* CHECKLIST ROUTES */

// gets trip's checklist items
app.get('/trips/:tripId/checklist', async function(req, res) {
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
app.post('/trips/:tripId/checklist', async function(req, res) {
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
app.put('/trips/:tripId/checklist/:id', async function(req, res) {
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
app.delete('/trips/:tripId/checklist/:id', async function(req, res) {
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

// gets all the logged-in user's trips
app.get('/trips', async function(req, res) {
    const { user_id } = req.query;
    try {
        const result = await pool.query(
            'SELECT * FROM trips WHERE user_id = $1 ORDER BY start_date NULLS LAST, id',
            [user_id]
        );
        res.json(result.rows);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Something went wrong' });
    }
});

// creates a manual entry for a category
const ENTRY_COLUMNS = {
  transportation: ['type','depart_location','arrive_location','depart_date','depart_time','arrive_date','arrive_time','cost','confirmation'],
  accommodations: ['name','street_address','address_line_2','city','state_province','zip_code','country','check_in','check_out','cost','confirmation'],
  activities:     ['name','location','date','start_time','end_time','cost','notes'],
};

for (const [table, cols] of Object.entries(ENTRY_COLUMNS)) {
  app.post(`/trips/:tripId/${table}`, async (req, res) => {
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
  app.get(`/trips/:tripId/${table}`, async (req, res) => {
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
  app.put(`/trips/:tripId/${table}/:id`, async (req, res) => {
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

//delete a trip; its transportation/accommodations/activities cascade via ON DELETE CASCADE
app.delete('/trips/:id', async function(req, res) {
    try {
        const result = await pool.query('DELETE FROM trips WHERE id = $1', [req.params.id]);
        if (result.rowCount === 0) {
            return res.status(404).json({ error: 'Trip not found' });
        }
        res.status(204).end();
    } catch (err) {
        console.error(err)
        res.status(500).json({ error: 'Something went wrong' });
    }
});

//delete a single entry; table names can't be query parameters, so only these are allowed
const ENTRY_TABLES = ['transportation', 'accommodations', 'activities'];

app.delete('/:type/:id', async function(req, res) {
    const { type, id } = req.params;
    if (!ENTRY_TABLES.includes(type)) {
        return res.status(404).json({ error: 'Unknown entry type' });
    }
    try {
        const result = await pool.query(`DELETE FROM ${type} WHERE id = $1`, [id]);
        if (result.rowCount === 0) {
            return res.status(404).json({ error: 'Entry not found' });
        }
        res.status(204).end();
    } catch (err) {
        console.error(err)
        res.status(500).json({ error: 'Something went wrong' });
    }
});

app.listen(3001, () => console.log('Server running on port 3001'))
