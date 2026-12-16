import unittest
from unittest.mock import AsyncMock, patch
from fastapi import HTTPException
from app.services.ai import answer_paper, context_chunks


class PaperAnswers(unittest.IsolatedAsyncioTestCase):
    def test_chunks_keep_all_text(self):
        original = ('[第 1 頁]\n研究內容' * 3500) + '\n最後一頁結論'
        chunks = context_chunks(original)
        self.assertEqual(''.join(chunks), original)
        self.assertTrue(all(len(chunk) <= 14000 for chunk in chunks))

    async def test_short_paper_is_sent_in_full(self):
        context = '[第 1 頁]\n研究目的\n[第 2 頁]\n研究結論'
        with patch('app.services.ai.generate', new_callable=AsyncMock, return_value='全文答案') as generate:
            answer, parts = await answer_paper('openai', 'test-model', 'test-key', '總結', context)
        self.assertEqual((answer, parts), ('全文答案', 1))
        self.assertEqual(generate.call_args.args[4], context)
        self.assertEqual(generate.call_args.kwargs['scope'], 'paper')

    async def test_long_paper_covers_start_and_end_before_synthesis(self):
        context = '[第 1 頁]\n開始證據\n' + ('研究資料\n' * 6000) + '[第 20 頁]\n最後證據'
        with patch('app.services.ai.generate', new_callable=AsyncMock, return_value='分段摘要') as generate:
            answer, parts = await answer_paper('openai', 'test-model', 'test-key', '總結', context)
        self.assertGreater(parts, 1)
        digest_calls = [call for call in generate.call_args_list if call.kwargs.get('phase') == 'digest']
        self.assertEqual(len(digest_calls), parts)
        self.assertIn('開始證據', digest_calls[0].args[4])
        self.assertIn('最後證據', digest_calls[-1].args[4])
        self.assertIn('分段摘要', generate.call_args.args[4])
        self.assertEqual(answer, '分段摘要')

    async def test_non_shrinking_provider_output_fails_without_truncation(self):
        with patch('app.services.ai.generate', new_callable=AsyncMock, return_value='過長摘要' * 8000):
            with self.assertRaises(HTTPException) as error:
                await answer_paper('openai', 'test-model', 'test-key', '總結', '原文' * 15000)
        self.assertEqual(error.exception.status_code, 502)
