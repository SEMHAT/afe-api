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

-- ===== v2 : données réelles =====
ALTER TABLE admins ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'admin';   -- admin | agent
ALTER TABLE admins ADD COLUMN IF NOT EXISTS phone TEXT;
ALTER TABLE admins ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE properties ADD COLUMN IF NOT EXISTS availability_confirmed_at TIMESTAMPTZ;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS availability_reminded_at TIMESTAMPTZ;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS field_verified_at TIMESTAMPTZ;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS field_verified_by INTEGER REFERENCES admins(id) ON DELETE SET NULL;

ALTER TABLE media DROP CONSTRAINT IF EXISTS media_kind_check;
ALTER TABLE media ADD CONSTRAINT media_kind_check CHECK (kind IN ('image','video','proof','avatar','attachment','inspection'));
ALTER TABLE media ADD COLUMN IF NOT EXISTS inspection_id INTEGER;
ALTER TABLE media ADD COLUMN IF NOT EXISTS lat DOUBLE PRECISION;
ALTER TABLE media ADD COLUMN IF NOT EXISTS lng DOUBLE PRECISION;

ALTER TABLE reports ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'open';     -- open | handled | dismissed
ALTER TABLE reports ADD COLUMN IF NOT EXISTS handled_at TIMESTAMPTZ;

-- Visites de vérification sur le terrain par un agent Afé
CREATE TABLE IF NOT EXISTS inspections (
  id           SERIAL PRIMARY KEY,
  property_id  INTEGER NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  agent_id     INTEGER REFERENCES admins(id) ON DELETE SET NULL,
  scheduled_at TIMESTAMPTZ NOT NULL,
  status       TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','done','cancelled')),
  result       TEXT CHECK (result IN ('ok','issues')),
  notes        TEXT,
  done_at      TIMESTAMPTZ,
  created_by   INTEGER REFERENCES admins(id) ON DELETE SET NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS inspections_sched_idx ON inspections(status, scheduled_at);

-- Paiements Mobile Money (FedaPay)
CREATE TABLE IF NOT EXISTS payments (
  id              SERIAL PRIMARY KEY,
  kind            TEXT NOT NULL CHECK (kind IN ('reservation_fee','boost_7','boost_30')),
  amount          BIGINT NOT NULL,
  property_id     INTEGER REFERENCES properties(id) ON DELETE SET NULL,
  reservation_id  INTEGER REFERENCES reservations(id) ON DELETE SET NULL,
  owner_id        INTEGER REFERENCES owners(id) ON DELETE SET NULL,
  payer_name      TEXT,
  payer_phone     TEXT,
  provider        TEXT NOT NULL DEFAULT 'fedapay',
  provider_mode   TEXT,                        -- sandbox | live
  provider_tx_id  TEXT,
  payment_url     TEXT,
  status          TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','declined','canceled','refunded')),
  applied_at      TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS payments_created_idx ON payments(created_at DESC);

-- Alertes : recherches enregistrées, prévenues sur WhatsApp
CREATE TABLE IF NOT EXISTS alerts (
  id              SERIAL PRIMARY KEY,
  whatsapp        TEXT NOT NULL,
  device_id       TEXT,
  objective       TEXT CHECK (objective IN ('rent','sale')),
  types           TEXT[] NOT NULL DEFAULT '{}',
  zone_id         INTEGER REFERENCES zones(id),
  budget_min      BIGINT,
  budget_max      BIGINT,
  active          BOOLEAN NOT NULL DEFAULT true,
  last_checked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  matches         INTEGER NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- File de messages WhatsApp à envoyer par l'équipe (en un clic)
CREATE TABLE IF NOT EXISTS notifications (
  id          SERIAL PRIMARY KEY,
  kind        TEXT NOT NULL,           -- alert_match | availability | reservation | payment
  to_phone    TEXT NOT NULL,
  to_name     TEXT,
  body        TEXT NOT NULL,
  property_id INTEGER REFERENCES properties(id) ON DELETE CASCADE,
  ref_id      INTEGER,
  status      TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','dismissed')),
  sent_by     INTEGER REFERENCES admins(id) ON DELETE SET NULL,
  sent_at     TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notifications_status_idx ON notifications(status, created_at DESC);
ALTER TABLE alerts ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT false;

-- Demandes venues du site : propriétaires qui déclarent un bien, liste d'attente iPhone
CREATE TABLE IF NOT EXISTS leads (
  id          SERIAL PRIMARY KEY,
  kind        TEXT NOT NULL CHECK (kind IN ('owner','ios','contact')),
  name        TEXT,
  phone       TEXT NOT NULL,
  zone        TEXT,
  type        TEXT,
  objective   TEXT,
  price       BIGINT,
  message     TEXT,
  status      TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','contacted','converted','dismissed')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Documents de l'équipe : textes modifiables (markdown) ou fichiers, avec historique des versions
CREATE TABLE IF NOT EXISTS documents (
  id           SERIAL PRIMARY KEY,
  title        TEXT NOT NULL,
  category     TEXT NOT NULL DEFAULT 'Divers',
  description  TEXT,
  kind         TEXT NOT NULL CHECK (kind IN ('text','file')),
  content      TEXT,
  filename     TEXT,
  mime         TEXT,
  size_bytes   INTEGER NOT NULL DEFAULT 0,
  data         BYTEA,
  version      INTEGER NOT NULL DEFAULT 1,
  pinned       BOOLEAN NOT NULL DEFAULT false,
  created_by   INTEGER REFERENCES admins(id) ON DELETE SET NULL,
  updated_by   INTEGER REFERENCES admins(id) ON DELETE SET NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS document_versions (
  id           SERIAL PRIMARY KEY,
  document_id  INTEGER NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  version      INTEGER NOT NULL,
  title        TEXT NOT NULL,
  content      TEXT,
  filename     TEXT,
  mime         TEXT,
  size_bytes   INTEGER NOT NULL DEFAULT 0,
  data         BYTEA,
  note         TEXT,
  created_by   INTEGER REFERENCES admins(id) ON DELETE SET NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS document_versions_doc_idx ON document_versions(document_id, version DESC);
