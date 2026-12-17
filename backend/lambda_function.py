import json
import os
import urllib.request
import urllib.error
from datetime import datetime, timezone
from decimal import Decimal

import boto3

RAILWAY_BASE = "https://railway-engine.apkscope.workers.dev"
table = boto3.resource("dynamodb").Table("fogmode-snapshots")


def http_get_json(url, headers=None):
    req = urllib.request.Request(url, headers=headers or {})
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            return resp.status, json.loads(resp.read().decode())
    except urllib.error.HTTPError as e:
        body = e.read().decode()
        try:
            return e.code, json.loads(body or "{}")
        except json.JSONDecodeError:
            return e.code, {"raw": body[:500]}


def clean(value):
    """DynamoDB rejects floats; store them as Decimal."""
    if isinstance(value, float):
        return Decimal(str(value))
    return value


def lambda_handler(event, context):
    params = event.get("queryStringParameters") or {}
    train = str(event.get("train") or params.get("train", "12393"))
    date = event.get("date") or params.get("date")
    now = datetime.now(timezone.utc)

    # 1) Railway Engine live status
    url = f"{RAILWAY_BASE}/v1/train/{train}/status"
    if date:
        url += f"?date={date}"
    code, payload = http_get_json(
        url,
        {
            "x-api-key": os.environ["RAILWAY_API_KEY"],
            "accept": "application/json",
            "User-Agent": "FogMode/1.0 (Winter Hacks 2026)",
        },
    )
    data = payload.get("data") or {}

    # 2) OpenWeather visibility for Delhi
    ow_code, ow = http_get_json(
        "https://api.openweathermap.org/data/2.5/weather"
        f"?q=Delhi,IN&appid={os.environ['OPENWEATHER_API_KEY']}&units=metric"
    )
    visibility = ow.get("visibility") if ow_code == 200 else None
    weather_desc = (
        ow.get("weather", [{}])[0].get("description")
        if ow_code == 200
        else f"HTTP {ow_code}"
    )

    extracted = {
        "train_status": data.get("status"),
        "delay_minutes": data.get("delayMinutes"),
        "current_station": (data.get("currentStation") or {}).get("code"),
        "next_station": (data.get("nextStation") or {}).get("code"),
        "eta": (data.get("eta") or {}).get("value"),
        "route_percent": data.get("routeProgress", {}).get("percent")
        if isinstance(data.get("routeProgress"), dict)
        else None,
        "freshness": (data.get("freshness") or {}).get("state"),
        "confidence": data.get("confidence"),
    }

    snapshot = {
        "train_no": train,
        "ts": now.isoformat(),
        "journey_date": data.get("journeyDate") or date or "today",
        "railway_http": code,
        "delhi_visibility_m": visibility,
        "delhi_weather": weather_desc,
        "expires_at": int(now.timestamp()) + 48 * 3600,
        **{k: clean(v) for k, v in extracted.items() if v is not None},
    }

    saved = True
    save_error = None
    try:
        table.put_item(Item=snapshot)
    except Exception as e:
        saved = False
        save_error = str(e)[:300]

    return {
        "train": train,
        "railway_http": code,
        **extracted,
        "delhi_visibility_m": visibility,
        "delhi_weather": weather_desc,
        "saved_to_dynamodb": saved,
        "save_error": save_error,
    }
