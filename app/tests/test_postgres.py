from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import sqlite3
import tempfile
import time
from unittest.mock import patch

from app.tests.support import PostgresTestCase
from cryptography.fernet import Fernet
from fastapi import HTTPException
from fastapi.testclient import TestClient
from app.db.import_sqlite import import_storage, file_hash
from app.db.session import connect, initialize
from app.main import app
from app.routers.auth import Verification, verify_email


class PostgresBehavior(PostgresTestCase):
    def test_transaction_rollback_and_migrations_are_repeatable(self):
        with self.assertRaises(RuntimeError):
            with connect() as db:
                db.execute("INSERT INTO users (id,email,name,password) VALUES ('rollback','rollback@example.com','Test','hash')")
                raise RuntimeError('rollback')
        with ThreadPoolExecutor(max_workers=4) as executor:
            list(executor.map(lambda _: initialize(), range(4)))
        with connect() as db:
            self.assertIsNone(db.execute("SELECT id FROM users WHERE id='rollback'").fetchone())
            expected = sorted(path.name for path in (Path(__file__).resolve().parents[1] / 'db' / 'migrations').glob('*.sql'))
            applied = [row['version'] for row in db.execute('SELECT version FROM schema_migrations ORDER BY version')]
            self.assertEqual(applied, expected)

    def test_verification_token_can_only_be_consumed_once_concurrently(self):
        from app.services.security import digest
        token = 'concurrent-verification-token'
        with connect() as db:
            db.execute("INSERT INTO users (id,email,name,password) VALUES ('concurrent','c@example.com','Test','hash')")
            db.execute('INSERT INTO email_verifications VALUES (%s,%s,%s,%s)',
                       (digest(token), 'concurrent', int(time.time()) + 1800, int(time.time())))

        def consume(_):
            try:
                verify_email(Verification(token=token))
                return 200
            except HTTPException as error:
                return error.status_code

        with ThreadPoolExecutor(max_workers=2) as executor:
            self.assertEqual(sorted(executor.map(consume, range(2))), [200, 400])


class SQLiteImport(PostgresTestCase):
    def fixture(self, root, *, missing_pdf=False, legacy=False):
        source = root / 'source'
        source.mkdir()
        key = Fernet.generate_key()
        (source / '.ai-encryption-key').write_bytes(key)
        with sqlite3.connect(source / 'paperdesk.sqlite') as db:
            db.executescript('''
                CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT, name TEXT, password TEXT);
                CREATE TABLE papers (id TEXT PRIMARY KEY,user_id TEXT,title TEXT,date TEXT,
                    notes TEXT,annotations TEXT,star INTEGER,progress INTEGER,last_opened INTEGER);
                CREATE TABLE ai_settings (user_id TEXT PRIMARY KEY,provider TEXT,model TEXT,encrypted_key TEXT);
            ''')
            if not legacy:
                db.execute('ALTER TABLE users ADD COLUMN verified INTEGER NOT NULL DEFAULT 1')
                db.execute("ALTER TABLE papers ADD COLUMN notes_html TEXT NOT NULL DEFAULT '<p>格式筆記</p>'")
            from app.services.security import hash_password
            db.execute('INSERT INTO users (id,email,name,password) VALUES (?,?,?,?)',
                       ('owner', 'owner@example.com', '研究者', hash_password('test-password-123')))
            db.execute('INSERT INTO ai_settings VALUES (?,?,?,?)',
                       ('owner', 'openai', 'test-model', Fernet(key).encrypt(b'original-api-key').decode()))
            for index in range(2):
                paper_id = f'{index + 1:032x}'
                db.execute('INSERT INTO papers (id,user_id,title,date,notes,annotations,star,progress,last_opened) VALUES (?,?,?,?,?,?,?,?,?)',
                           (paper_id, 'owner', f'論文 {index}', '2026-12-15', '研究筆記',
                            '[{"id":"a1","type":"highlight","text":"引用文字"}]', 1, 50, 1797300000123))
                if not (missing_pdf and index == 1):
                    (source / 'papers').mkdir(exist_ok=True)
                    (source / 'papers' / (paper_id + '.pdf')).write_bytes(b'%PDF-1.4\n%%EOF')
        return source

    @patch.dict('os.environ', {'AI_ENCRYPTION_KEY': ''})
    def test_import_preserves_data_files_order_and_encryption(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            source = self.fixture(root)
            target = root / 'target'
            before = file_hash(source / 'paperdesk.sqlite')
            counts = import_storage(source, target)
            self.assertEqual(counts['papers'], 2)
            self.assertEqual(file_hash(source / 'paperdesk.sqlite'), before)
            self.assertEqual((target / '.ai-encryption-key').read_bytes(), (source / '.ai-encryption-key').read_bytes())
            with connect() as db:
                papers = db.execute('SELECT * FROM papers ORDER BY created_order DESC').fetchall()
                self.assertEqual([r['title'] for r in papers], ['論文 1', '論文 0'])
                self.assertEqual(papers[0]['last_opened'], 1797300000123)
                self.assertEqual(papers[0]['notes'], '研究筆記')
                self.assertEqual(papers[0]['notes_html'], '<p>格式筆記</p>')
                self.assertIn('引用文字', papers[0]['annotations'])
                encrypted = db.execute('SELECT encrypted_key FROM ai_settings').fetchone()['encrypted_key']
                self.assertEqual(Fernet((target / '.ai-encryption-key').read_bytes()).decrypt(encrypted.encode()), b'original-api-key')
            self.assertEqual(len(list((target / 'papers').glob('*.pdf'))), 2)
            with TestClient(app) as client:
                self.assertEqual(client.post('/api/auth/login', json={'email': 'owner@example.com', 'password': 'test-password-123'}).status_code, 200)
                self.assertEqual(len(client.get('/api/papers').json()), 2)
            with self.assertRaisesRegex(ValueError, '必須為空'):
                import_storage(source, target)

    @patch.dict('os.environ', {'AI_ENCRYPTION_KEY': ''})
    def test_missing_pdf_rolls_back_rows_and_new_files(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            source = self.fixture(root, missing_pdf=True)
            target = root / 'target'
            with self.assertRaisesRegex(ValueError, '缺少論文 PDF'):
                import_storage(source, target)
            with connect() as db:
                self.assertIsNone(db.execute('SELECT id FROM users').fetchone())
                self.assertIsNone(db.execute('SELECT id FROM papers').fetchone())
            self.assertFalse((target / '.ai-encryption-key').exists())
            self.assertEqual(list(target.rglob('*.pdf')), [])

    @patch.dict('os.environ', {'AI_ENCRYPTION_KEY': ''})
    def test_legacy_columns_have_safe_defaults_and_same_storage_works(self):
        with tempfile.TemporaryDirectory() as temp:
            source = self.fixture(Path(temp), legacy=True)
            import_storage(source, source)
            with connect() as db:
                self.assertEqual(db.execute('SELECT verified FROM users').fetchone()['verified'], 0)
                self.assertEqual(db.execute('SELECT notes_html FROM papers LIMIT 1').fetchone()['notes_html'], '')

    @patch.dict('os.environ', {'AI_ENCRYPTION_KEY': ''})
    def test_conflicting_key_file_is_never_overwritten(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            source = self.fixture(root)
            target = root / 'target'
            target.mkdir()
            existing_key = Fernet.generate_key()
            (target / '.ai-encryption-key').write_bytes(existing_key)
            with self.assertRaisesRegex(ValueError, '內容不同'):
                import_storage(source, target)
            self.assertEqual((target / '.ai-encryption-key').read_bytes(), existing_key)

    def test_wrong_environment_key_prevents_import(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            source = self.fixture(root)
            with patch.dict('os.environ', {'AI_ENCRYPTION_KEY': Fernet.generate_key().decode()}):
                with self.assertRaisesRegex(ValueError, '無法解密'):
                    import_storage(source, root / 'target')
