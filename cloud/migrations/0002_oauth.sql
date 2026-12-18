-- OAuth for AI agents (MCP connectors): registered clients and short-lived authorization codes.
-- An agent that signs in with an invite code becomes a normal member of the church (with its own token),
-- so it shows up in the list of devices and can be disconnected there.
CREATE TABLE IF NOT EXISTS oauth_clients (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    redirect_uris TEXT NOT NULL,
    created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS oauth_codes (
    code_hash TEXT PRIMARY KEY,
    client_id TEXT NOT NULL,
    redirect_uri TEXT NOT NULL,
    code_challenge TEXT NOT NULL,
    church_id TEXT NOT NULL REFERENCES churches(id),
    role TEXT NOT NULL CHECK (role IN ('owner', 'editor', 'viewer')),
    name TEXT NOT NULL,
    expires_at INTEGER NOT NULL
);
