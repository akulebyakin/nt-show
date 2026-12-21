-- Inbox: files that only NT Show on a computer can import (.pro, .proPlaylist, PowerPoint, PDF).
-- The Telegram bot puts the file into R2 (by SHA-256, like media) and adds a row here; a computer of
-- the church takes the row (claim), imports the file with its own converters and reports the result,
-- which the bot writes into the Telegram message it left.
CREATE TABLE IF NOT EXISTS inbox (
    id TEXT PRIMARY KEY,
    church_id TEXT NOT NULL,
    sha TEXT NOT NULL,
    name TEXT NOT NULL,
    format TEXT NOT NULL,
    size INTEGER NOT NULL DEFAULT 0,
    playlist_id TEXT,
    playlist_name TEXT,
    by_name TEXT,
    chat_id TEXT,
    message_id INTEGER,
    status TEXT NOT NULL DEFAULT 'waiting',
    claimed_by TEXT,
    claimed_name TEXT,
    claimed_at INTEGER,
    result TEXT,
    created_at INTEGER NOT NULL,
    finished_at INTEGER
);
CREATE INDEX IF NOT EXISTS inbox_church ON inbox(church_id, status);
