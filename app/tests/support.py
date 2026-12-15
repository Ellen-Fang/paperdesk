"""Real PostgreSQL tests, isolated from application data in a disposable schema."""
import atexit
import os
import tempfile
import unittest
import uuid

import psycopg
from psycopg import sql
from psycopg.conninfo import make_conninfo

test_url = os.environ.get('TEST_DATABASE_URL')
if not test_url:
    raise RuntimeError('請設定 TEST_DATABASE_URL，測試需要真正的 PostgreSQL；不可使用正式資料庫。')

schema = 'paperdesk_test_' + uuid.uuid4().hex
temporary = tempfile.TemporaryDirectory()
os.environ['PAPERDESK_STORAGE'] = temporary.name
os.environ['DATABASE_URL'] = make_conninfo(test_url, options=f'-csearch_path={schema}')
os.environ['COOKIE_SECURE'] = 'false'
with psycopg.connect(test_url) as db:
    db.execute(sql.SQL('CREATE SCHEMA {}').format(sql.Identifier(schema)))


def cleanup():
    from app.db.session import close_pool
    close_pool()
    try:
        with psycopg.connect(test_url) as db:
            db.execute(sql.SQL('DROP SCHEMA {} CASCADE').format(sql.Identifier(schema)))
    finally:
        temporary.cleanup()


atexit.register(cleanup)


class PostgresTestCase(unittest.TestCase):
    def setUp(self):
        from app.db.session import connect, initialize
        initialize()
        with connect() as db:
            db.execute('TRUNCATE users, papers, sessions, ai_settings, email_verifications, password_setups RESTART IDENTITY CASCADE')
