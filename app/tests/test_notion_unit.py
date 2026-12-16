import json
import os
import unittest
from unittest.mock import patch,AsyncMock
from fastapi import HTTPException
from app.services import notion

class NotionContent(unittest.IsolatedAsyncioTestCase):
    def test_blocks_keep_long_text_without_ink(self):
        paper={'title':'論文','notes':'甲'*4500,'annotations':json.dumps([{'type':'comment','page':3,'text':'引用','comment':'註解'},{'type':'ink','points':[]}])}
        blocks=notion.export_blocks(paper)
        texts=[t['text']['content'] for b in blocks for t in b[b['type']]['rich_text']]
        self.assertIn('第 3 頁',texts)
        self.assertIn('引用',texts)
        self.assertEqual(sum(t.count('甲') for t in texts),4500)
        self.assertTrue(all(len(t)<=1800 for t in texts))

    def test_configuration_missing(self):
        with patch.dict(os.environ,{'NOTION_CLIENT_ID':'','NOTION_CLIENT_SECRET':'','NOTION_REDIRECT_URI':''}):
            with self.assertRaises(HTTPException) as error:
                notion.configuration()
            self.assertEqual(error.exception.status_code,503)

    async def test_provider_errors_hide_response(self):
        response=AsyncMock()
        response.status_code=401
        client=AsyncMock()
        client.request.return_value=response
        with patch('app.services.notion.httpx.AsyncClient') as factory:
            factory.return_value.__aenter__.return_value=client
            with self.assertRaises(HTTPException) as error:
                await notion.request('GET','pages/id','secret-token')
            self.assertNotIn('secret-token',error.exception.detail)
