import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import Anthropic from '@anthropic-ai/sdk';
/* [GENAI USE]: zod + the SDK's zod helper, for schema-enforced travel agent replies */
import { z } from 'zod';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcrypt';
import { pool } from './db.js';
import { requireAuth, requireTripOwner } from './auth.js';

const ai = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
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

// set LLM_STUB=true in server/.env to return a fake reply without calling LLM (no API key needed)
const USE_LLM_STUB = process.env.LLM_STUB === 'true';

/*
[GENAI USE]

[prompt]: Implement the ticket (ai_agent_ui_ticket.md: "[Travel Agent] Return structured responses and render suggestions as collapsible cards").

[response]: The travel agent now replies in schema-enforced JSON (output_config.format built from a Zod schema),
the reply is validated on the server, retried once if it doesn't parse or validate, and otherwise falls back to
{ kind: "answer", summary: <raw model text> }. The client only ever receives the parsed object.
The system prompt below is the updated version from the ticket.

[reflection]:
*/

/* [GENAI USE]: updated travel agent prompt from the ticket (kind selection + field guidance replace the plain-text formatting rules) */
const TRAVEL_AGENT_PROMPT = `You are a friendly personal travel agent inside a trip-planning app. You help the user plan and enjoy their trips: suggesting destinations, activities, restaurants, day-by-day itineraries, packing tips and practical advice such as transport, timing and budget.

Your reply is rendered by the app from the structured fields you return, so choose the right "kind":
- "suggestions": the user wants options or ideas (things to do, places to eat, where to stay). Put a 1–2 sentence framing in "summary" (season, key caveat) and 3–5 strong ideas in "items". Never pad to fill the list.
- "answer": the user asked a direct question (visas, weather, transport, safety, packing). Answer in "summary" in a few short sentences. Leave "items" empty.
- "clarify": something essential is missing and a default would be a bad guess. Ask one short question in "summary". Prefer giving suggestions with a stated assumption when you reasonably can.
- "off_topic": see the last rule below.

How to help:
- Use the trip details you're given (destination, dates, name) to tailor every suggestion. Consider the season, local events and how long the trip is.
- Be specific. Name real places and neighborhoods. In each item's "blurb", say briefly why it's worth it and add one practical tip.
- Fill "location" and "time_needed" when you know them; pick the closest "category".
- Write plain text in every field, with no Markdown.
- Add up to 3 short "follow_ups" the user would naturally ask next, phrased in their voice (e.g. "Where should I stay?").
- Mention timing tips like opening hours, booking ahead or peak crowds when they matter.
- Prices, hours and availability change, so suggest checking official sources before booking.
- You can't make bookings or payments; point the user to where they can do that themselves.
- Only help with travel and trip planning. Related topics like visas, weather, currency, local language phrases, packing and transport count as travel. For anything unrelated (coding, homework, general trivia, etc.), return kind "off_topic" with exactly this summary: "I can only help with travel and trip planning. What would you like to know about your trip?" Leave items and follow_ups empty. Don't answer the off-topic part, even partially.`;

/* [GENAI USE]: Zod version of the ticket's response schema; it's both sent to the API as the output format and used to validate the reply */
const SUGGESTION_CATEGORIES = ['nature', 'water', 'culture', 'food', 'nightlife', 'shopping', 'logistics', 'other'];

const AgentResponseSchema = z.strictObject({
  kind: z.enum(['suggestions', 'answer', 'clarify', 'off_topic']),
  summary: z.string().describe("1–2 sentences. For 'answer', the full answer (short paragraphs)."),
  items: z.array(z.strictObject({
    title: z.string(),
    category: z.enum(SUGGESTION_CATEGORIES),
    blurb: z.string().describe("Why it's worth it + a practical tip. 1–3 sentences."),
    location: z.string().optional(),
    time_needed: z.string().optional(),
  })).max(6),
  follow_ups: z.array(z.string()).max(3),
});

const agentOutputFormat = zodOutputFormat(AgentResponseSchema);

/* [GENAI USE]: calls the model once and returns its raw text plus the validated reply (null if it didn't parse/validate) */
async function askTravelAgent(trip, message) {
  const response = await ai.messages.create({
    model: 'claude-haiku-5-5',
    max_tokens: 2000,
    output_config: { effort: 'low', format: agentOutputFormat },
    system: TRAVEL_AGENT_PROMPT,
    messages: [{
      role: 'user',
      content: `Trip: ${JSON.stringify(trip)}\n\n${message}`,
    }],
  });
  const rawText = response.content.filter(b => b.type === 'text').map(b => b.text).join('');
  const stopReason = response.stop_reason;
  try {
    return { rawText, stopReason, parsed: agentOutputFormat.parse(rawText) };
  } catch (err) {
    console.error(`Travel agent reply failed validation (stop_reason: ${stopReason}):`, err.message);
    return { rawText, stopReason, parsed: null };
  }
}

/* [GENAI USE]: enforces the rules the JSON schema can't express: items only for "suggestions", no follow-ups for "off_topic" */
function normalizeAgentResponse(reply) {
  return {
    ...reply,
    items: reply.kind === 'suggestions' ? reply.items : [],
    follow_ups: reply.kind === 'off_topic' ? [] : reply.follow_ups,
  };
}

const AGENT_FALLBACK_MESSAGE = 'Sorry, I couldn\'t put together an answer. Please try asking again.';

/* [GENAI USE]: /chat returns the parsed agent reply; retries once on an invalid reply, then falls back to showing the raw text as prose */
app.post('/chat', async (req, res) => {
  const { message, trip } = req.body;

  if (USE_LLM_STUB) {
    // test hook: a message of "fail" returns an error so the popup's error display can be checked
    if (message === 'fail') {
      return res.status(500).json({ error: 'Chat failed (stub)' });
    }
    await new Promise(resolve => setTimeout(resolve, 500)); // short delay so the loading skeleton is visible
    return res.json({
      kind: 'suggestions',
      summary: `[stub] Ideas for ${trip || 'your trip'} based on "${message}".`,
      items: [
        { title: 'Visit a local market', category: 'food', blurb: 'A quick way to taste regional snacks. Go early, before it gets crowded.', location: 'City center', time_needed: '2 hours' },
        { title: 'Take a walking tour', category: 'culture', blurb: 'Covers the main sights with local context. Book a day ahead.', time_needed: 'Half a day' },
        { title: 'Swim at the nearest beach', category: 'water', blurb: 'Good for a slow afternoon. Bring cash for the rental chairs.' },
      ],
      follow_ups: ['Where should I stay?', 'Make a 3-day itinerary'],
    });
  }

  try {
    let reply = await askTravelAgent(trip, message);
    // a reply cut off by max_tokens would be cut off again, so only retry other failures
    if (!reply.parsed && reply.stopReason !== 'max_tokens') {
      try {
        reply = await askTravelAgent(trip, message);
      } catch (err) {
        console.error('Travel agent retry failed, using the first reply:', err);
      }
    }
    if (reply.parsed) {
      return res.json(normalizeAgentResponse(reply.parsed));
    }
    // with schema-enforced output, text that failed validation is (usually truncated) JSON, which reads badly as prose
    const rawText = reply.rawText.trim();
    res.json({
      kind: 'answer',
      summary: rawText && !rawText.startsWith('{') ? rawText : AGENT_FALLBACK_MESSAGE,
      items: [],
      follow_ups: [],
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Chat failed' });
  }
});


/* MANUAL ENTRY ROUTES */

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
