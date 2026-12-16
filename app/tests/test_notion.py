import os
import secrets
from unittest.mock import patch,AsyncMock
from fastapi.testclient import TestClient
from app.tests.support import PostgresTestCase
from app.main import app
from app.db.session import connect
from app.services.security import current_user

class NotionIsolation(PostgresTestCase):
    def test_oauth_binding_and_destination(self):
        with patch.dict(os.environ,{'NOTION_CLIENT_ID':'client','NOTION_CLIENT_SECRET':'secret','NOTION_REDIRECT_URI':'http://testserver/api/notion/callback'}),TestClient(app) as client:
            with connect() as db:
                for identifier in ('notion-owner','notion-other'):
                    db.execute('INSERT INTO users (id,email,name,password,verified) VALUES (%s,%s,%s,%s,1)',(identifier,identifier+'@example.com',identifier,'unused'))
            app.dependency_overrides[current_user]=lambda:{'id':'notion-owner'}
            try:
                from urllib.parse import urlparse,parse_qs
                start=client.post('/api/notion/authorize')
                state=parse_qs(urlparse(start.json()['url']).query)['state'][0]
                self.assertEqual(client.get('/api/notion/callback?state=wrong&code=code',follow_redirects=False).headers['location'],'/frontend/#notion=error')
                # Wrong-state callback clears the browser cookie; start a fresh flow.
                start=client.post('/api/notion/authorize')
                state=parse_qs(urlparse(start.json()['url']).query)['state'][0]
                with patch('app.routers.notion.notion.token_request',new_callable=AsyncMock,return_value={'access_token':'notion-secret','refresh_token':'refresh-secret','workspace_name':'Research'}):
                    response=client.get('/api/notion/callback?'+f'state={state}&code=code',follow_redirects=False)
                    self.assertEqual(response.headers['location'],'/frontend/#notion=connected')
                self.assertTrue(client.get('/api/notion/status').json()['connected'])
                self.assertNotIn('notion-secret',client.get('/api/notion/status').text)
                with connect() as db:
                    self.assertNotEqual(db.execute("SELECT encrypted_token FROM notion_connections WHERE user_id='notion-owner'").fetchone()['encrypted_token'],'notion-secret')
                app.dependency_overrides[current_user]=lambda:{'id':'notion-other'}
                self.assertFalse(client.get('/api/notion/status').json()['connected'])
                self.assertEqual(client.get('/api/notion/pages').status_code,400)
                client.delete('/api/notion/connection')
                app.dependency_overrides[current_user]=lambda:{'id':'notion-owner'}
                self.assertTrue(client.get('/api/notion/status').json()['connected'])
            finally:
                app.dependency_overrides.clear()
