-- Schéma de la base Afé (PostgreSQL 14+). Idempotent : peut être rejoué à chaque démarrage.

CREATE TABLE IF NOT EXISTS admins (
  id            SERIAL PRIMARY KEY,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS owners (
  id              SERIAL PRIMARY KEY,
  code            TEXT UNIQUE,                     -- AF-000123
  last_name       TEXT NOT NULL,
  first_names     TEXT NOT NULL,
  id_type         TEXT NOT NULL DEFAULT 'CNI',
  id_number       TEXT NOT NULL,
  phone           TEXT NOT NULL UNIQUE,
  whatsapp        TEXT NOT NULL,
  email           TEXT,
  residence       TEXT NOT NULL,
  password_hash   TEXT NOT NULL,
  avatar_media_id INTEGER,
  consent_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  is_demo         BOOLEAN NOT NULL DEFAULT false,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Zones : région > ville/commune > quartier, classées du Sud au Nord (sort_order croissant)
CREATE TABLE IF NOT EXISTS zones (
  id          SERIAL PRIMARY KEY,
  region      TEXT NOT NULL,
  city        TEXT NOT NULL,            -- ex. "Grand Lomé · Golfe 1" ou "Kpalimé"
  name        TEXT NOT NULL,            -- quartier
  sort_order  INTEGER NOT NULL,
  active      BOOLEAN NOT NULL DEFAULT true,
  UNIQUE (city, name)
);

CREATE TABLE IF NOT EXISTS properties (
  id              SERIAL PRIMARY KEY,
  ref             TEXT UNIQUE,                       -- AF-B-0001
  owner_id        INTEGER NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  objective       TEXT NOT NULL CHECK (objective IN ('rent','sale')),
  type            TEXT NOT NULL CHECK (type IN ('chambre','chambre_salon','appartement','maison','boutique','bureau','entrepot','terrain')),
  zone_id         INTEGER REFERENCES zones(id),
  title           TEXT NOT NULL DEFAULT '',
  price           BIGINT NOT NULL DEFAULT 0 CHECK (price >= 0),
  deposit_months  NUMERIC(4,1),                      -- caution (location)
  advance_months  NUMERIC(4,1),                      -- avance (location)
  bedrooms        INTEGER NOT NULL DEFAULT 0,
  bathrooms       INTEGER NOT NULL DEFAULT 0,
  garages         INTEGER NOT NULL DEFAULT 0,
  living_rooms    INTEGER NOT NULL DEFAULT 0,
  has_yard        BOOLEAN NOT NULL DEFAULT false,
  surface_m2      INTEGER,
  description     TEXT NOT NULL DEFAULT '',
  status          TEXT NOT NULL DEFAULT 'draft'
                  CHECK (status IN ('draft','pending','to_fix','published','reserved','occupied','sold','archived')),
  review_note     TEXT,
  featured_until  TIMESTAMPTZ,
  is_demo         BOOLEAN NOT NULL DEFAULT false,
  verified_at     TIMESTAMPTZ,
  published_at    TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS properties_status_idx ON properties(status);
CREATE INDEX IF NOT EXISTS properties_owner_idx ON properties(owner_id);

-- Médias : photos, vidéos, preuves (privées), avatars. Stockés en base (data) ou en lien externe (url).
CREATE TABLE IF NOT EXISTS media (
  id           SERIAL PRIMARY KEY,
  property_id  INTEGER REFERENCES properties(id) ON DELETE CASCADE,
  owner_id     INTEGER REFERENCES owners(id) ON DELETE CASCADE,
  kind         TEXT NOT NULL CHECK (kind IN ('image','video','proof','avatar','attachment')),
  label        TEXT,
  mime         TEXT NOT NULL,
  size_bytes   INTEGER NOT NULL DEFAULT 0,
  data         BYTEA,
  url          TEXT,
  credit       TEXT,
  is_private   BOOLEAN NOT NULL DEFAULT false,
  position     INTEGER NOT NULL DEFAULT 0,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS media_property_idx ON media(property_id);

CREATE TABLE IF NOT EXISTS reservations (
  id           SERIAL PRIMARY KEY,
  property_id  INTEGER NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  last_name    TEXT NOT NULL,
  first_names  TEXT NOT NULL,
  phone        TEXT NOT NULL,
  whatsapp     TEXT NOT NULL,
  email        TEXT,
  residence    TEXT NOT NULL,
  message      TEXT,
  device_id    TEXT,
  status       TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','in_progress','done','cancelled')),
  admin_note   TEXT,
  is_demo      BOOLEAN NOT NULL DEFAULT false,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS reservations_status_idx ON reservations(status, created_at DESC);

CREATE TABLE IF NOT EXISTS messages (
  id             SERIAL PRIMARY KEY,
  owner_id       INTEGER NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  sender         TEXT NOT NULL CHECK (sender IN ('owner','admin')),
  admin_id       INTEGER REFERENCES admins(id),
  property_id    INTEGER REFERENCES properties(id) ON DELETE SET NULL,
  body           TEXT NOT NULL DEFAULT '',
  attachment_id  INTEGER REFERENCES media(id) ON DELETE SET NULL,
  read_at        TIMESTAMPTZ,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS messages_owner_idx ON messages(owner_id, created_at);

-- Choix de profil sur l'écran d'accueil
CREATE TABLE IF NOT EXISTS visits (
  id          SERIAL PRIMARY KEY,
  device_id   TEXT NOT NULL,
  profile     TEXT NOT NULL CHECK (profile IN ('owner','seeker')),
  is_demo     BOOLEAN NOT NULL DEFAULT false,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Chaque filtre lancé par un visiteur, avec son numéro WhatsApp
CREATE TABLE IF NOT EXISTS searches (
  id          SERIAL PRIMARY KEY,
  whatsapp    TEXT NOT NULL,
  device_id   TEXT,
  objective   TEXT CHECK (objective IN ('rent','sale')),
  types       TEXT[] NOT NULL DEFAULT '{}',
  zone_id     INTEGER REFERENCES zones(id),
  budget_min  BIGINT,
  budget_max  BIGINT,
  results     INTEGER,
  is_demo     BOOLEAN NOT NULL DEFAULT false,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS searches_created_idx ON searches(created_at DESC);

CREATE TABLE IF NOT EXISTS reports (
  id          SERIAL PRIMARY KEY,
  property_id INTEGER NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  reason      TEXT NOT NULL,
  device_id   TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS settings (
  key    TEXT PRIMARY KEY,
  value  JSONB NOT NULL
);
