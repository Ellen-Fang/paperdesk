CREATE TABLE users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    password TEXT NOT NULL,
    verified INTEGER NOT NULL DEFAULT 0 CHECK (verified IN (0, 1))
);

CREATE TABLE sessions (
    token TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id),
    expires BIGINT NOT NULL
);
CREATE INDEX sessions_expiry ON sessions(expires);
CREATE INDEX sessions_owner ON sessions(user_id);

CREATE TABLE papers (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id),
    title TEXT NOT NULL,
    date TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    notes_html TEXT NOT NULL DEFAULT '',
    annotations TEXT NOT NULL DEFAULT '[]',
    star INTEGER NOT NULL DEFAULT 0 CHECK (star IN (0, 1)),
    progress INTEGER NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
    last_opened BIGINT NOT NULL DEFAULT 0,
    created_order BIGINT GENERATED ALWAYS AS IDENTITY UNIQUE
);
CREATE INDEX papers_owner_order ON papers(user_id, created_order DESC);

CREATE TABLE ai_settings (
    user_id TEXT PRIMARY KEY REFERENCES users(id),
    provider TEXT NOT NULL,
    model TEXT NOT NULL,
    encrypted_key TEXT NOT NULL
);

CREATE TABLE email_verifications (
    token TEXT PRIMARY KEY,
    user_id TEXT UNIQUE NOT NULL REFERENCES users(id),
    expires BIGINT NOT NULL,
    sent_at BIGINT NOT NULL
);

CREATE TABLE password_setups (
    token TEXT PRIMARY KEY,
    user_id TEXT UNIQUE NOT NULL REFERENCES users(id),
    expires BIGINT NOT NULL
);
