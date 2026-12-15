import os
from pathlib import Path
from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / '.env', override=False)
STORAGE = Path(os.getenv('PAPERDESK_STORAGE', str(ROOT / 'storage')))
SECURE_COOKIE = os.getenv('COOKIE_SECURE', 'false').lower() == 'true'
MAX_PDF = 30 * 1024 * 1024
DATABASE_URL = os.getenv('DATABASE_URL', '')
DB_POOL_MAX_SIZE = int(os.getenv('DB_POOL_MAX_SIZE', '10'))
