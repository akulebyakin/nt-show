-- Telegram bot: a Telegram user linked to a church (as its own member, so it shows up in the list of devices
-- and can be disconnected there), and files waiting for the user to choose where they go.
CREATE TABLE IF NOT EXISTS telegram_users (
    user_id TEXT PRIMARY KEY,
    member_id TEXT NOT NULL REFERENCES members(id),
    created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS telegram_pending (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    data TEXT NOT NULL,
    created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS telegram_pending_user ON telegram_pending(user_id);
