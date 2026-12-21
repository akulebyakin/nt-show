-- Telegram bot: pictures, videos and audio sent together (an album, or several albums in a row) are
-- collected here for a moment, so the bot asks one question for all of them instead of one per file.
CREATE TABLE IF NOT EXISTS telegram_album (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,
    message_id INTEGER NOT NULL,
    data TEXT NOT NULL,
    created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS telegram_album_user ON telegram_album(user_id);
