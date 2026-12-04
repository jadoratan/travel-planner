CREATE TABLE IF NOT EXISTS users (
    id              SERIAL PRIMARY KEY,
    first_name      TEXT NOT NULL,
    last_name       TEXT NOT NULL,
    username        TEXT NOT NULL UNIQUE,
    password_hash   TEXT NOT NULL,
    dob             DATE NOT NULL
);

CREATE TABLE IF NOT EXISTS trips (
    id          SERIAL PRIMARY KEY,
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name        TEXT NOT NULL,
    destination TEXT,
    start_date  DATE,
    end_date    DATE
);

/* [GenAI Use]:
Prompt: I used AI to clarify whether or not we could structure the database so that trips are related to the users
who created them, and manual entries (transportation, accommodations, and activities) are related to the trips
that they were created for.

// [GenAI Use] LLM Response Start
-- Entry tables: each row belongs to one trip (trip_id), and each trip belongs
-- to one user (trips.user_id). Columns mirror the manual entry forms in
-- src/pages/Dashboard.jsx. Dates and times are stored separately as the local
-- time at that place, which is how travelers read itineraries.
// [GenAI Use] LLM Response End

// [GenAI Use] Reflection: This matches what I had initially thought, that our relational database would be able to store
the relations between the different tables. I didn't know that this was done by assigning users and trips unique IDs (keys) that
also became columns in foreign tables, but this makes logical sense for how queries would work.
*/

CREATE TABLE IF NOT EXISTS transportation (
    id              SERIAL PRIMARY KEY,
    trip_id         INTEGER NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
    type            TEXT,
    depart_location TEXT,
    arrive_location TEXT,
    depart_date     DATE,
    depart_time     TIME,
    arrive_date     DATE,
    arrive_time     TIME,
    cost            NUMERIC(10, 2),
    confirmation    TEXT
);

CREATE TABLE IF NOT EXISTS accommodations (
    id             SERIAL PRIMARY KEY,
    trip_id        INTEGER NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
    name           TEXT,
    street_address TEXT,
    address_line_2 TEXT,
    city           TEXT,
    state_province TEXT,
    zip_code       TEXT,
    country        TEXT,
    check_in       DATE,
    check_out      DATE,
    cost           NUMERIC(10, 2),
    confirmation   TEXT
);

CREATE TABLE IF NOT EXISTS activities (
    id         SERIAL PRIMARY KEY,
    trip_id    INTEGER NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
    name       TEXT,
    location   TEXT,
    date       DATE,
    start_time TIME,
    end_time   TIME,
    cost       NUMERIC(10, 2),
    notes      TEXT
);

/* [GENAI USE]
[prompt]: I used the activities table as a reference to make the checklist_items table,
but I didn't know how to keep track of whether an item was checked off or not. We only
went over basic SQL in the lecture 8 slides, so I asked Claude how I could do this.

[response]: Claude suggested making a done column with the type BOOLEAN, setting it to
NOT NULL DEFAULT false so that every new item starts off unchecked without having to send
it from the frontend.

[reflection]: I didn't know about BOOLEAN in SQL before, but it made sense to use it since
I just needed to keep track of whether an item was checked off or not. By setting the
default value to false in the database, I also only had to send the item's text in the
POST request.
*/

-- checklist items for a trip (like "renew passport", "book flight tickets", etc.)
CREATE TABLE IF NOT EXISTS checklist_items (
    id      SERIAL PRIMARY KEY,
    trip_id INTEGER NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
    text    TEXT NOT NULL,
    done    BOOLEAN NOT NULL DEFAULT false
);

/* [GENAI USE]: when I was creating GET requests, AI created the following indices for me.
I didn't know that Postgres doesn't index foreign keys automatically, so I think it's useful
to have these for the different datatables because we use GET requests lookup all entries in a table
quite often in our code
*/

-- Postgres doesn't index foreign keys automatically; these make
-- "all trips for a user" and "all entries for a trip" lookups fast.
CREATE INDEX IF NOT EXISTS trips_user_id_idx          ON trips (user_id);
CREATE INDEX IF NOT EXISTS transportation_trip_id_idx ON transportation (trip_id);
CREATE INDEX IF NOT EXISTS accommodations_trip_id_idx ON accommodations (trip_id);
CREATE INDEX IF NOT EXISTS activities_trip_id_idx     ON activities (trip_id);
CREATE INDEX IF NOT EXISTS checklist_items_trip_id_idx ON checklist_items (trip_id);
