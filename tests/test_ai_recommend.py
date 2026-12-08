import json
import unittest
from unittest.mock import patch

from ai_service import main as service


class FakeResponse:
    def __init__(self, payload):
        self.payload = payload

    def raise_for_status(self):
        return None

    def json(self):
        return self.payload


class FakeAsyncClient:
    def __init__(self, response_payload):
        self.response_payload = response_payload
        self.request = None

    async def __aenter__(self):
        return self

    async def __aexit__(self, exc_type, exc_value, traceback):
        return None

    async def post(self, url, **kwargs):
        self.request = {"url": url, **kwargs}
        return FakeResponse(self.response_payload)


class RecommendationProviderTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.dishes = [
            {
                "id": dish_id,
                "name": f"菜品{dish_id}",
                "category": "测试分类",
                "priceCents": 1000 * dish_id,
                "image": f"/dish-{dish_id}.jpg",
                "soldCount": 100 - dish_id,
            }
            for dish_id in range(1, 5)
        ]
        self.generated = {
            "recommendations": [
                {"dish_id": 2, "reason": "口味适合"},
                {"dish_id": 3, "reason": "本店热门"},
                {"dish_id": 4, "reason": "适合搭配"},
            ]
        }

    async def _request(self, provider, payload, exclude_dish_ids=None):
        fake_client = FakeAsyncClient(payload)
        with (
            patch.object(service, "load_user_menu", return_value=(["菜品1"], self.dishes)),
            patch.object(service, "AI_PROVIDER", provider),
            patch.object(service, "DEEPSEEK_API_KEY", "unit-test-key"),
            patch.object(service.httpx, "AsyncClient", return_value=fake_client),
        ):
            result = await service.recommend(
                service.RecommendRequest(
                    user_id=1,
                    exclude_dish_ids=exclude_dish_ids or [],
                )
            )
        return result, fake_client

    async def test_ollama_provider_uses_non_streaming_request_and_exclusions(self):
        payload = {"response": json.dumps(self.generated)}
        result, client = await self._request("ollama", payload, [1])

        self.assertEqual(len(result["recommendations"]), 3)
        self.assertEqual(client.request["url"], "http://127.0.0.1:11434/api/generate")
        self.assertFalse(client.request["json"]["stream"])
        self.assertEqual(client.request["json"]["model"], "qwen2.5:1.5b")
        candidates = client.request["json"]["prompt"].split("本次可选菜品：", 1)[1].splitlines()[0]
        self.assertNotIn('"id": 1', candidates)

    async def test_deepseek_provider_uses_server_key_and_json_mode(self):
        payload = {"choices": [{"message": {"content": json.dumps(self.generated)}}]}
        result, client = await self._request("deepseek", payload)

        self.assertEqual(len(result["recommendations"]), 3)
        self.assertEqual(client.request["url"], "https://api.deepseek.com/chat/completions")
        self.assertEqual(client.request["headers"]["Authorization"], "Bearer unit-test-key")
        self.assertEqual(client.request["json"]["model"], "deepseek-chat")
        self.assertEqual(client.request["json"]["response_format"], {"type": "json_object"})
        self.assertFalse(client.request["json"]["stream"])


if __name__ == "__main__":
    unittest.main()
