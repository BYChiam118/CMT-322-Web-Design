-- Each class in the Part A class diagram is a table.
-- feedback_events, feedback_photos and session are additions.

CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('public','project_team','agency','admin')),
  public_type   TEXT CHECK (public_type IN ('resident','commuter','business')),
  staff_id      TEXT,
  is_active     BOOLEAN NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS areas (
  id    SERIAL PRIMARY KEY,
  name  TEXT NOT NULL UNIQUE,
  roads TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notices (
  id           SERIAL PRIMARY KEY,
  title        TEXT NOT NULL,
  type         TEXT NOT NULL CHECK (type IN ('Road closure','Pedestrian access','Construction schedule','Business access','Public transport')),
  priority     TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('normal','urgent')),
  area_id      INTEGER NOT NULL REFERENCES areas(id),
  roads        TEXT NOT NULL,
  start_date   DATE NOT NULL,
  end_date     DATE NOT NULL,
  hours        TEXT NOT NULL,
  summary      TEXT NOT NULL,
  details      TEXT NOT NULL,
  action       TEXT NOT NULL,
  published_by INTEGER NOT NULL REFERENCES users(id),
  last_updated TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (end_date >= start_date)
);

CREATE TABLE IF NOT EXISTS road_closures (
  id            SERIAL PRIMARY KEY,
  notice_id     INTEGER UNIQUE REFERENCES notices(id) ON DELETE CASCADE,
  area_id       INTEGER NOT NULL REFERENCES areas(id),
  map_no        INTEGER UNIQUE CHECK (map_no BETWEEN 1 AND 3), -- position on the drawing
  road          TEXT NOT NULL,
  start_date    DATE NOT NULL,
  end_date      DATE NOT NULL,
  detour_route  TEXT NOT NULL,
  access_info   TEXT NOT NULL DEFAULT '',
  weekends_only BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS feedback (
  id             SERIAL PRIMARY KEY,
  ticket_id      TEXT NOT NULL UNIQUE,
  submitted_by   INTEGER REFERENCES users(id),
  area_id        INTEGER REFERENCES areas(id),
  category       TEXT NOT NULL CHECK (category IN ('Road closure','Pedestrian access','Noise or dust','Business access','Safety','Something else')),
  location       TEXT NOT NULL DEFAULT '',
  occurred_at    TIMESTAMPTZ,
  description    TEXT NOT NULL,
  contact_name   TEXT NOT NULL DEFAULT '',
  contact_email  TEXT NOT NULL DEFAULT '',
  status         TEXT NOT NULL DEFAULT 'Submitted' CHECK (status IN ('Submitted','Under review','In progress','Resolved')),
  assigned_to    INTEGER REFERENCES users(id),
  date_submitted TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS responses (
  id             SERIAL PRIMARY KEY,
  feedback_id    INTEGER NOT NULL REFERENCES feedback(id) ON DELETE CASCADE,
  staff_id       INTEGER NOT NULL REFERENCES users(id),
  message        TEXT NOT NULL,
  date_responded TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS feedback_events (
  id          SERIAL PRIMARY KEY,
  feedback_id INTEGER NOT NULL REFERENCES feedback(id) ON DELETE CASCADE,
  status      TEXT NOT NULL,
  changed_by  INTEGER REFERENCES users(id),
  changed_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS feedback_photos (
  id          SERIAL PRIMARY KEY,
  feedback_id INTEGER NOT NULL UNIQUE REFERENCES feedback(id) ON DELETE CASCADE,
  mime_type   TEXT NOT NULL,
  bytes       BYTEA NOT NULL
);

-- Server-side sessions (used by connect-pg-simple)
CREATE TABLE IF NOT EXISTS session (
  sid    VARCHAR PRIMARY KEY,
  sess   JSON NOT NULL,
  expire TIMESTAMP(6) NOT NULL
);
CREATE INDEX IF NOT EXISTS session_expire_idx ON session (expire);
