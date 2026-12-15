from contextlib import contextmanager
from hashlib import sha256
from pathlib import Path
from threading import RLock

from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool
from app.config import DATABASE_URL, DB_POOL_MAX_SIZE

_pool = None
_pool_lock = RLock()


def pool():
    global _pool
    with _pool_lock:
        if _pool is None:
            if not DATABASE_URL:
                raise RuntimeError('請設定 DATABASE_URL，Paperdesk 現在需要 PostgreSQL。')
            candidate = ConnectionPool(
                DATABASE_URL, min_size=1, max_size=DB_POOL_MAX_SIZE,
                kwargs={'row_factory': dict_row, 'connect_timeout': 5},
                check=ConnectionPool.check_connection, open=False, timeout=10,
            )
            try:
                candidate.open(wait=True, timeout=10)
            except Exception:
                candidate.close()
                raise
            _pool = candidate
        return _pool


@contextmanager
def connect():
    # A successful block commits; exceptions roll back before returning to the pool.
    with pool().connection() as db:
        yield db


def close_pool():
    global _pool
    with _pool_lock:
        if _pool is not None:
            _pool.close()
            _pool = None


def initialize():
    migrations = sorted((Path(__file__).parent / 'migrations').glob('*.sql'))
    with connect() as db:
        # Serialize schema upgrades across processes. The lock ends with the transaction.
        db.execute('SELECT pg_advisory_xact_lock(704273910142)')
        db.execute('''CREATE TABLE IF NOT EXISTS schema_migrations (
            version TEXT PRIMARY KEY, checksum TEXT NOT NULL,
            applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP)''')
        applied = {r['version']: r['checksum'] for r in db.execute('SELECT * FROM schema_migrations')}
        if set(applied) - {p.name for p in migrations}:
            raise RuntimeError('資料庫版本比此程式新，請使用相容的程式版本。')
        for path in migrations:
            source = path.read_text(encoding='utf-8-sig').replace('\r\n', '\n')
            checksum = sha256(source.encode()).hexdigest()
            if path.name in applied:
                if applied[path.name] != checksum:
                    raise RuntimeError(f'已套用的 migration 不可修改：{path.name}')
                continue
            db.execute(source)
            db.execute('INSERT INTO schema_migrations (version, checksum) VALUES (%s, %s)',
                       (path.name, checksum))


if __name__ == '__main__':
    try:
        initialize()
        print('PostgreSQL schema migrations applied.')
    finally:
        close_pool()
