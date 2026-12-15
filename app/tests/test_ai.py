import unittest
import os
import tempfile
temporary=tempfile.TemporaryDirectory()
os.environ.setdefault('PAPERDESK_STORAGE',temporary.name)
from unittest.mock import AsyncMock,patch
from fastapi.testclient import TestClient
from app.main import app
from app.services.security import current_user,hash_password
from app.db.session import connect

class AISettings(unittest.TestCase):
    def test_encrypted_settings_and_isolation(self):
        with TestClient(app) as client:
            with connect() as db:
                db.execute('INSERT OR IGNORE INTO users (id,email,name,password,verified) VALUES (?,?,?,?,1)',('ai-owner','ai@example.com','AI',hash_password('password123')))
                db.execute('INSERT OR IGNORE INTO users (id,email,name,password,verified) VALUES (?,?,?,?,1)',('ai-other','other@example.com','Other',hash_password('password123')))
                db.execute("INSERT OR IGNORE INTO papers (id,user_id,title,date) VALUES ('ai-paper','ai-owner','test','2026-12-15')")
            app.dependency_overrides[current_user]=lambda:{'id':'ai-owner'}
            try:
                with patch('app.routers.ai.generate',new_callable=AsyncMock,return_value='測試回答') as generate:
                    body={'provider':'openai','model':'test-model','api_key':'secret-test-key'}
                    result=client.put('/api/ai/settings',json=body)
                    self.assertEqual(result.status_code,200)
                    self.assertNotIn('secret-test-key',result.text)
                    with connect() as db:
                        row=db.execute("SELECT encrypted_key FROM ai_settings WHERE user_id='ai-owner'").fetchone()
                        self.assertNotIn('secret-test-key',row['encrypted_key'])
                    self.assertNotIn('encrypted_key',client.get('/api/ai/settings').text)
                    with patch('app.routers.ai.list_models',new_callable=AsyncMock,return_value=[{'id':'test-model','name':'Test model'}]) as listing:
                        self.assertEqual(client.post('/api/ai/models',json={'provider':'openai'}).json()['models'][0]['id'],'test-model')
                        self.assertEqual(listing.call_args.args[1],'secret-test-key')
                        self.assertEqual(client.post('/api/ai/models',json={'provider':'gemini'}).status_code,400)
                    self.assertEqual(client.put('/api/ai/settings',json={'provider':'openai','model':'test-model'}).status_code,200)
                    self.assertEqual(client.post('/api/ai/ask',json={'paper_id':'ai-paper','question':'解釋','context':'原文'}).json()['answer'],'測試回答')
                    app.dependency_overrides[current_user]=lambda:{'id':'ai-other'}
                    self.assertFalse(client.get('/api/ai/settings').json()['connected'])
                    self.assertEqual(client.post('/api/ai/ask',json={'paper_id':'ai-paper','question':'解釋'}).status_code,404)
                    client.delete('/api/ai/settings')
                    app.dependency_overrides[current_user]=lambda:{'id':'ai-owner'}
                    self.assertTrue(client.get('/api/ai/settings').json()['connected'])
                    from fastapi import HTTPException
                    generate.side_effect=HTTPException(502,'API 金鑰無效')
                    self.assertEqual(client.put('/api/ai/settings',json={**body,'api_key':'bad-key'}).status_code,502)
                    self.assertEqual(client.get('/api/ai/settings').json()['model'],'test-model')
                    client.delete('/api/ai/settings')
                    self.assertFalse(client.get('/api/ai/settings').json()['connected'])
            finally:
                app.dependency_overrides.clear()
