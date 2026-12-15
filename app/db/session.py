import sqlite3
from contextlib import contextmanager
from app.config import STORAGE

@contextmanager
def connect():
    STORAGE.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(STORAGE / 'paperdesk.sqlite', timeout=15)
    db.row_factory = sqlite3.Row
    db.execute('PRAGMA foreign_keys=ON')
    try:
        yield db
        db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()

def initialize():
    from app.models.tables import DDL
    with connect() as db:
        db.executescript(DDL)
        if 'notes_html' not in {r['name'] for r in db.execute('PRAGMA table_info(papers)')}:
            db.execute("ALTER TABLE papers ADD COLUMN notes_html TEXT NOT NULL DEFAULT ''")
        db.execute('CREATE TABLE IF NOT EXISTS ai_settings (user_id TEXT PRIMARY KEY REFERENCES users(id), provider TEXT NOT NULL, model TEXT NOT NULL, encrypted_key TEXT NOT NULL)')
        db.execute('CREATE TABLE IF NOT EXISTS password_setups (token TEXT PRIMARY KEY,user_id TEXT UNIQUE NOT NULL REFERENCES users(id),expires INTEGER NOT NULL)')
        columns={r['name'] for r in db.execute('PRAGMA table_info(users)')}
        if 'verified' not in columns:
            db.execute('ALTER TABLE users ADD COLUMN verified INTEGER NOT NULL DEFAULT 0')
        db.execute('''CREATE TABLE IF NOT EXISTS email_verifications (
            token TEXT PRIMARY KEY, user_id TEXT UNIQUE NOT NULL REFERENCES users(id),
            expires INTEGER NOT NULL, sent_at INTEGER NOT NULL)''')

