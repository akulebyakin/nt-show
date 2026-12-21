-- Wrong invite codes per address (or Telegram user): after too many in a row the code can't be tried for a while,
-- so nobody can guess a code by trying them one after another.
CREATE TABLE IF NOT EXISTS code_fails (
    key TEXT PRIMARY KEY,
    count INTEGER NOT NULL,
    window_start INTEGER NOT NULL
);
