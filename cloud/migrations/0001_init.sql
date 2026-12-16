-- NT Cloud: churches, members (device tokens) and invite codes.
CREATE TABLE IF NOT EXISTS churches (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS members (
    id TEXT PRIMARY KEY,
    church_id TEXT NOT NULL REFERENCES churches(id),
    token_hash TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('owner', 'editor', 'viewer')),
    created_at INTEGER NOT NULL,
    last_seen INTEGER,
    revoked INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS members_church ON members(church_id);

CREATE TABLE IF NOT EXISTS invites (
    code TEXT PRIMARY KEY,
    church_id TEXT NOT NULL REFERENCES churches(id),
    role TEXT NOT NULL CHECK (role IN ('owner', 'editor', 'viewer')),
    created_by TEXT,
    created_at INTEGER NOT NULL,
    expires_at INTEGER,
    uses_left INTEGER
);
CREATE INDEX IF NOT EXISTS invites_church ON invites(church_id);
