import asyncio
import json
import logging
import os
import random
import sqlite3
from pathlib import Path
from typing import Any

import httpx
from fastapi import FastAPI
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = Path(os.environ.get("DATA_DIR", ROOT / "data"))
DB_FILE = Path(os.environ.get("DB_FILE", DATA_DIR / "app.db"))
OLLAMA_URL = os.environ.get("OLLAMA_URL", "http://127.0.0.1:11434")
OLLAMA_MODEL = os.environ.get("OLLAMA_MODEL", "qwen2.5:1.5b")
AI_PROVIDER = os.environ.get("AI_PROVIDER", "ollama").strip().lower()
DEEPSEEK_API_KEY = os.environ.get("DEEPSEEK_API_KEY", "")
DEEPSEEK_MODEL = os.environ.get("DEEPSEEK_MODEL", "deepseek-chat")
DEEPSEEK_API_URL = os.environ.get(
    "DEEPSEEK_API_URL", "https://api.deepseek.com/chat/completions"
)
OLLAMA_TIMEOUT_SECONDS = float(os.environ.get("OLLAMA_TIMEOUT_SECONDS", "25"))
UNAVAILABLE_MESSAGE = "AI推荐暂时不可用"

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("ai-recommend")
app = FastAPI(title="食光里 AI 推荐服务")


class RecommendRequest(BaseModel):
    user_id: int = Field(gt=0)
    exclude_dish_ids: list[int] = Field(default_factory=list, max_length=50)


def load_user_menu(user_id: int) -> tuple[list[str], list[dict[str, Any]]]:
    database_uri = f"{DB_FILE.resolve().as_uri()}?mode=ro"
    with sqlite3.connect(database_uri, uri=True, timeout=5) as connection:
        connection.row_factory = sqlite3.Row
        account = connection.execute(
            "SELECT id FROM accounts WHERE id = ? AND role = 'user'",
            (user_id,),
        ).fetchone()
        if account is None:
            raise ValueError("用户不存在")

        history_rows = connection.execute(
            """
            SELECT oi.dish_name, SUM(oi.quantity) AS quantity,
                   MAX(o.created_at) AS last_ordered_at
            FROM orders AS o
            JOIN order_items AS oi ON oi.order_id = o.id
            WHERE o.user_id = ?
            GROUP BY oi.dish_id, oi.dish_name
            ORDER BY last_ordered_at DESC, quantity DESC
            """,
            (user_id,),
        ).fetchall()
        dish_rows = connection.execute(
            """
            SELECT id, name, category, price_cents, image_url, sold_count
            FROM dishes
            WHERE available = 1
            ORDER BY sold_count DESC, sort_order ASC, id ASC
            """
        ).fetchall()

    history = [row["dish_name"] for row in history_rows]
    dishes = [
        {
            "id": int(row["id"]),
            "name": row["name"],
            "category": row["category"],
            "priceCents": int(row["price_cents"]),
            "image": row["image_url"],
            "soldCount": int(row["sold_count"]),
        }
        for row in dish_rows
    ]
    return history, dishes


def build_prompt(
    history: list[str], dishes: list[dict[str, Any]], candidates: list[dict[str, Any]]
) -> str:
    if history:
        instruction = (
            "你是订餐推荐助手，根据用户历史下单口味，从本店菜品里推荐3个菜品，"
            "每个附带20字以内简短理由，只输出结果，不要多余话术。"
        )
    else:
        instruction = (
            "你是订餐推荐助手。用户没有历史订单，请从本店热门菜品中随机推荐3个不同菜品，"
            "每个附带20字以内简短理由，只输出结果，不要多余话术。"
        )

    return "\n".join(
        [
            instruction,
            "用户历史下单菜品：" + json.dumps(history, ensure_ascii=False),
            "本店全部上架菜品：" + json.dumps(dishes, ensure_ascii=False),
            "本次可选菜品：" + json.dumps(candidates, ensure_ascii=False),
            (
                '只输出JSON对象，格式为{"recommendations":'
                '[{"dish_id":菜品ID,"reason":"20字以内理由"}]}；'
                "dish_id必须来自本次可选菜品，推荐3个不同菜品。"
            ),
        ]
    )


async def generate_recommendations(prompt: str) -> dict[str, Any]:
    async with httpx.AsyncClient(timeout=OLLAMA_TIMEOUT_SECONDS) as client:
        if AI_PROVIDER == "ollama":
            response = await client.post(
                f"{OLLAMA_URL.rstrip('/')}/api/generate",
                json={
                    "model": OLLAMA_MODEL,
                    "prompt": prompt,
                    "stream": False,
                    "format": "json",
                    "options": {"temperature": 0.8},
                },
            )
            response.raise_for_status()
            generated = response.json()["response"]
        elif AI_PROVIDER == "deepseek":
            if not DEEPSEEK_API_KEY:
                raise ValueError("DEEPSEEK_API_KEY is not configured")
            response = await client.post(
                DEEPSEEK_API_URL,
                headers={"Authorization": f"Bearer {DEEPSEEK_API_KEY}"},
                json={
                    "model": DEEPSEEK_MODEL,
                    "messages": [
                        {
                            "role": "system",
                            "content": "你是订餐推荐助手。严格按照用户要求的JSON格式回答。",
                        },
                        {"role": "user", "content": prompt},
                    ],
                    "response_format": {"type": "json_object"},
                    "temperature": 1.0,
                    "stream": False,
                },
            )
            response.raise_for_status()
            generated = response.json()["choices"][0]["message"]["content"]
        else:
            raise ValueError(f"Unsupported AI_PROVIDER: {AI_PROVIDER}")

    result = json.loads(generated)
    if not isinstance(result, dict):
        raise ValueError("Model returned a non-object recommendation payload")
    return result


def make_response(recommendations: list[dict[str, Any]], history_empty: bool) -> dict[str, Any]:
    return {
        "recommendations": recommendations,
        "historyEmpty": history_empty,
        "message": "",
    }


def unavailable_response() -> JSONResponse:
    return JSONResponse(
        status_code=503,
        content={
            "detail": UNAVAILABLE_MESSAGE,
            "recommendations": [],
            "historyEmpty": False,
            "message": UNAVAILABLE_MESSAGE,
        },
    )


@app.post("/api/ai/recommend")
async def recommend(request: RecommendRequest) -> Any:
    try:
        history, dishes = await asyncio.to_thread(load_user_menu, request.user_id)
    except (sqlite3.Error, ValueError) as error:
        logger.warning("Cannot load recommendation data: %s", error)
        return unavailable_response()

    if len(dishes) < 3:
        return unavailable_response()

    excluded_ids = set(request.exclude_dish_ids)
    available_candidates = [
        dish for dish in dishes if dish["id"] not in excluded_ids
    ]

    if history:
        candidates = available_candidates if len(available_candidates) >= 3 else dishes
    else:
        popular_dishes = available_candidates[:10]
        if len(popular_dishes) < 3:
            popular_dishes = dishes[: min(10, len(dishes))]
        candidates = random.sample(popular_dishes, min(6, len(popular_dishes)))
    allowed_ids = {dish["id"] for dish in candidates}
    dishes_by_id = {dish["id"]: dish for dish in dishes}
    prompt = build_prompt(history, dishes, candidates)

    try:
        result = await generate_recommendations(prompt)
    except (httpx.HTTPError, json.JSONDecodeError, KeyError, TypeError, ValueError) as error:
        logger.warning(
            "%s recommendation failed: %s: %r",
            AI_PROVIDER,
            type(error).__name__,
            error,
        )
        return unavailable_response()

    if not isinstance(result, dict) or not isinstance(result.get("recommendations"), list):
        logger.warning("Ollama returned an invalid recommendation payload: %r", result)
        return unavailable_response()

    recommendations: list[dict[str, Any]] = []
    seen_ids: set[int] = set()
    for item in result.get("recommendations", []):
        if not isinstance(item, dict):
            continue
        dish_id = item.get("dish_id")
        if (
            not isinstance(dish_id, int)
            or isinstance(dish_id, bool)
            or dish_id not in allowed_ids
            or dish_id in seen_ids
        ):
            continue
        dish = dishes_by_id[dish_id]
        reason = str(item.get("reason", "")).strip()[:20] or "结合你的口味推荐"
        recommendations.append({**dish, "reason": reason})
        seen_ids.add(dish_id)

    if len(recommendations) != 3:
        logger.warning("Ollama returned fewer than three valid dish recommendations")
        return unavailable_response()

    return make_response(recommendations, history_empty=not history)
