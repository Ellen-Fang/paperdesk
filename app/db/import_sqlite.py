"""One-time, non-destructive import into an empty PostgreSQL database."""
import argparse
import os
import re
import shutil
import sqlite3
from hashlib import sha256
from pathlib import Path

from cryptography.fernet import Fernet
from psycopg import sql
from app.config import STORAGE
from app.db.session import connect, initialize, close_pool

TABLES = {
    'users': ('id', 'email', 'name', 'password', 'verified'),
    'papers': ('id', 'user_id', 'title', 'date', 'notes', 'notes_html',
               'annotations', 'star', 'progress', 'last_opened'),
    'sessions': ('token', 'user_id', 'expires'),
    'ai_settings': ('user_id', 'provider', 'model', 'encrypted_key'),
    'email_verifications': ('token', 'user_id', 'expires', 'sent_at'),
    'password_setups': ('token', 'user_id', 'expires'),
}
DEFAULTS = {'verified': 0, 'notes_html': ''}


def file_hash(path):
    digest = sha256()
    with path.open('rb') as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b''):
            digest.update(block)
    return digest.digest()


def import_storage(source_storage, target_storage=STORAGE):
    source_storage = Path(source_storage).resolve()
    target_storage = Path(target_storage).resolve()
    source = source_storage / 'paperdesk.sqlite'
    if not source.is_file():
        raise ValueError('來源目錄內找不到 paperdesk.sqlite。')
    created = []
    counts = {}
    # mode=ro plus a read transaction leaves the original SQLite untouched.
    legacy = sqlite3.connect(source.as_uri() + '?mode=ro', uri=True)
    legacy.row_factory = sqlite3.Row
    try:
        legacy.execute('BEGIN')
        available = {r[0] for r in legacy.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        if not {'users', 'papers'} <= available:
            raise ValueError('來源不是可辨識的 Paperdesk 資料庫。')
        initialize()
        with connect() as db:
            # Also excludes live app writes while checking and importing.
            db.execute(sql.SQL('LOCK TABLE {} IN ACCESS EXCLUSIVE MODE').format(
                sql.SQL(', ').join(sql.Identifier(t) for t in TABLES)))
            for table in TABLES:
                if db.execute(sql.SQL('SELECT 1 FROM {} LIMIT 1').format(sql.Identifier(table))).fetchone():
                    raise ValueError('目標資料庫必須為空；不會覆蓋或合併既有資料。')

            def copy_file(source_path, target_path):
                if target_path.exists():
                    if file_hash(source_path) != file_hash(target_path):
                        raise ValueError('目標檔案內容不同，已停止匯入，未覆蓋檔案。')
                    return
                target_path.parent.mkdir(parents=True, exist_ok=True)
                # Exclusive creation, so an existing file can never be overwritten.
                with target_path.open('xb') as output:
                    created.append(target_path)
                    with source_path.open('rb') as input_file:
                        shutil.copyfileobj(input_file, output)
                target_path.chmod(0o600)

            ai_rows = legacy.execute('SELECT encrypted_key FROM ai_settings') if 'ai_settings' in available else []
            encrypted_keys = [r['encrypted_key'] for r in ai_rows]
            key_file = source_storage / '.ai-encryption-key'
            configured_key = os.getenv('AI_ENCRYPTION_KEY')
            if encrypted_keys:
                if configured_key:
                    key = configured_key.encode()
                elif key_file.is_file():
                    key = key_file.read_bytes().strip()
                else:
                    raise ValueError('來源 AI 設定需要原本的加密金鑰。')
                try:
                    cipher = Fernet(key)
                    for encrypted_key in encrypted_keys:
                        cipher.decrypt(encrypted_key.encode())
                except Exception as error:
                    raise ValueError('AI 加密金鑰無法解密來源設定，已停止匯入。') from error
            if key_file.is_file() and not configured_key:
                copy_file(key_file, target_storage / '.ai-encryption-key')

            for table, columns in TABLES.items():
                counts[table] = 0
                if table not in available:
                    continue
                # Preserve legacy insertion order for the new identity-based library ordering.
                rows = legacy.execute(f'SELECT * FROM {table} ORDER BY rowid')
                statement = sql.SQL('INSERT INTO {} ({}) VALUES ({})').format(
                    sql.Identifier(table),
                    sql.SQL(', ').join(map(sql.Identifier, columns)),
                    sql.SQL(', ').join(sql.Placeholder() for _ in columns))
                for row in rows:
                    if table == 'papers':
                        if not re.fullmatch(r'[a-f0-9]{32}', row['id']):
                            raise ValueError('來源論文 ID 格式不符。')
                        pdf = source_storage / 'papers' / (row['id'] + '.pdf')
                        if not pdf.is_file():
                            raise ValueError('來源缺少論文 PDF，已停止匯入。')
                        copy_file(pdf, target_storage / 'papers' / pdf.name)
                    values = [row[c] if c in row.keys() else DEFAULTS[c] for c in columns]
                    db.execute(statement, values)
                    counts[table] += 1
    except BaseException:
        # Database transaction rolls back; remove only files created by this attempt.
        for path in reversed(created):
            path.unlink(missing_ok=True)
        raise
    finally:
        legacy.close()
    return counts


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source-storage', type=Path, required=True)
    parser.add_argument('--target-storage', type=Path, default=STORAGE)
    args = parser.parse_args()
    try:
        counts = import_storage(args.source_storage, args.target_storage)
        print('Imported: ' + ', '.join(f'{table}={count}' for table, count in counts.items()))
    finally:
        close_pool()


if __name__ == '__main__':
    main()
