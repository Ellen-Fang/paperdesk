import unittest
from unittest.mock import AsyncMock,patch
from fastapi import HTTPException
from app.services.ai import list_models

class ModelErrors(unittest.IsolatedAsyncioTestCase):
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
