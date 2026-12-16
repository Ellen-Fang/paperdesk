CREATE TABLE project_folders (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id),
    name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 80),
    UNIQUE (user_id, name),
    UNIQUE (id, user_id)
);
ALTER TABLE papers ADD COLUMN folder_id TEXT;
ALTER TABLE papers ADD CONSTRAINT papers_folder_owner FOREIGN KEY (folder_id, user_id)
    REFERENCES project_folders(id, user_id);
CREATE INDEX papers_folder ON papers(user_id, folder_id);
