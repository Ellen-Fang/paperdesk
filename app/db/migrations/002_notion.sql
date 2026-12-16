CREATE TABLE notion_connections (
 user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 encrypted_token TEXT NOT NULL,
 encrypted_refresh TEXT,
 workspace_name TEXT NOT NULL DEFAULT '',
 parent_page_id TEXT,
 parent_page_title TEXT
);
CREATE TABLE notion_oauth_states (
 state_hash TEXT PRIMARY KEY,
 user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 browser_hash TEXT NOT NULL,
 expires BIGINT NOT NULL
);
