-- Telegram bot: the suggestion box, access requests and the playlists a person may add files to.
-- Who is an administrator of the bot is the member's role: editor (or owner) = administrator,
-- viewer = only the suggestion box and the playlists in telegram_grants.

-- files and lyrics that wait until an administrator chooses where they go
CREATE TABLE IF NOT EXISTS telegram_box (
    id TEXT PRIMARY KEY,
    church_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    by_name TEXT NOT NULL,
    chat_id TEXT NOT NULL,
    data TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'waiting',
    handled_by TEXT,
    handled_at INTEGER,
    created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS telegram_box_church ON telegram_box(church_id, status);

-- people without a code who ask to be let in
CREATE TABLE IF NOT EXISTS telegram_requests (
    id TEXT PRIMARY KEY,
    church_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    first_name TEXT NOT NULL,
    label TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'waiting',
    created_at INTEGER NOT NULL,
    UNIQUE (church_id, user_id)
);

-- the church's link for asking for access
CREATE TABLE IF NOT EXISTS telegram_links (
    church_id TEXT PRIMARY KEY,
    token TEXT NOT NULL UNIQUE
);

-- kind: playlist (target = its id) or folder (target = its path, also for playlists added to it later)
CREATE TABLE IF NOT EXISTS telegram_grants (
    member_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    target TEXT NOT NULL,
    PRIMARY KEY (member_id, kind, target)
);

-- messages with buttons the bot left with administrators: what each is about (ref) and the list its buttons
-- point into. When one administrator decides, the others' messages are updated.
CREATE TABLE IF NOT EXISTS telegram_cards (
    chat_id TEXT NOT NULL,
    message_id INTEGER NOT NULL,
    ref TEXT NOT NULL,
    list TEXT NOT NULL DEFAULT '[]',
    created_at INTEGER NOT NULL,
    PRIMARY KEY (chat_id, message_id)
);
CREATE INDEX IF NOT EXISTS telegram_cards_ref ON telegram_cards(ref);
