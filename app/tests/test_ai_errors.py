import unittest
from unittest.mock import AsyncMock,patch
from fastapi import HTTPException
from app.services.ai import list_models,generate

class ModelErrors(unittest.IsolatedAsyncioTestCase):
    async def test_generation_errors_show_status_without_provider_secrets(self):
        from httpx import Response
        for status in (400,401,403,413,429,500,503,529):
            with self.subTest(status=status),patch('app.services.ai.httpx.AsyncClient') as factory:
                client=AsyncMock()
                client.post.return_value=Response(status,json={'error':{'message':'secret-key-should-not-leak'}})
                factory.return_value.__aenter__.return_value=client
                with self.assertRaises(HTTPException) as result:
                    await generate('openai','test-model','secret-key-should-not-leak','問題','原文')
                self.assertIn(str(status),result.exception.detail)
                self.assertIn('OpenAI',result.exception.detail)
                self.assertNotIn('secret-key-should-not-leak',result.exception.detail)

    async def test_status_specific_errors_do_not_expose_keys(self):
        for status in (401,403,429,500):
            with self.subTest(status=status),patch('app.services.ai.httpx.AsyncClient') as factory:
                from httpx import Response
                client=AsyncMock()
                client.get.return_value=Response(status,json={'error':{'message':'secret-key-should-not-leak'}})
                factory.return_value.__aenter__.return_value=client
                with self.assertRaises(HTTPException) as result:
                    await list_models('openai','secret-key-should-not-leak')
                self.assertIn(str(status),result.exception.detail)
                self.assertNotIn('secret-key-should-not-leak',result.exception.detail)
