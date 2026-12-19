"""Fog Mode prediction Lambda (Winter Hacks).

Deploy as a NEW Lambda named `fogmode-predict` (Python 3.13), then add
route GET /predict to the existing `fogmode-live` HTTP API pointing at it.
Environment variables needed (copy the values yourself in the console,
never paste them in chat or code):
    RAILWAY_API_KEY, OPENWEATHER_API_KEY, SNS_TOPIC_ARN (optional, alerts)

Frontend contract:
    GET /predict?train=12393&date=2026-12-18&buffer=45
    GET /predict?train=12393&buffer=45&replay=1   (labelled recorded replay)
    GET /predict?train=12393&buffer=45&alert=1    (also email via SNS)
"""

import json
import os
import urllib.error
import urllib.request

RAILWAY_BASE = "https://railway-engine.apkscope.workers.dev"
TRAIN_NAMES = {
    "12393": "Sampoorna Kranti Express",
    "12303": "Poorva Express",
}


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


def fog_tier(visibility_m):
    """Return (label, worst-case extra delay minutes for a full fog leg)."""
    if visibility_m is None:
        return "Visibility unknown", 30
    if visibility_m < 500:
        return "Very dense fog", 120
    if visibility_m < 1000:
        return "Dense fog", 90
    if visibility_m < 2000:
        return "Moderate fog / haze", 45
    if visibility_m < 4000:
        return "Light fog / mist", 20
    return "Clear", 8


def round5(value):
    return int(round(value / 5.0) * 5)


def predict(train, current_delay, route_percent, visibility_m, freshness, buffer_minutes):
    """Honest range model, grounded in the Dec 10-17 recorded log.

    Low end: trains in the log recovered up to ~19 min en route
    (12393 on Dec 11 and Dec 15), so recovery slack is subtracted.
    High end: fog can still add delay over the remaining route;
    Dec 17 lost ~115 min between Kanpur and Delhi at 600 m visibility,
    so the dense-fog worst case is deliberately wide and the verdict
    is judged against the high end (safe side for a connection).
    """
    label, fog_worst = fog_tier(visibility_m)
    delay = max(0, int(current_delay or 0))
    route = route_percent if isinstance(route_percent, (int, float)) else None

    if route is None:
        remaining_share = 0.7
        recovery = 15
    else:
        remaining_share = min(1.0, max(0.15, (100 - route) / 40.0))
        recovery = 20 if route < 85 else 8

    low = max(0, delay - recovery + (5 if (visibility_m or 9999) < 1000 else 0))
    high = delay + fog_worst * remaining_share
    low, high = round5(low), max(round5(high), round5(low) + 10)

    if route is not None and route >= 85 and freshness == "LIVE" and (visibility_m or 0) >= 500:
        confidence = "High"
    elif route is not None and route >= 60 and (visibility_m or 0) >= 1000:
        confidence = "Medium"
    else:
        confidence = "Low"

    buffer = max(0, min(600, int(buffer_minutes or 45)))
    remaining_min = buffer - high   # worst case
    remaining_max = buffer - low    # best case
    if remaining_min >= 10:
        verdict = "safe"
        alternate = "Your connection looks comfortable even in the worst case."
    elif remaining_max < 0:
        verdict = "likely_miss"
        alternate = "Book a later onward train or keep a refundable backup - even the best case misses this buffer."
    else:
        verdict = "tight"
        alternate = "Keep a later onward option in mind; this connection depends on how much delay the train recovers."

    return {
        "train": train,
        "train_name": TRAIN_NAMES.get(train, f"Train {train}"),
        "verdict": verdict,
        "delay_range_min": low,
        "delay_range_max": high,
        "confidence": confidence,
        "buffer_minutes": buffer,
        "buffer_remaining_min": remaining_min,
        "buffer_remaining_max": remaining_max,
        "delhi_visibility_m": visibility_m,
        "fog_label": label,
        "alternate": alternate,
        "seeded_replay": False,
        "current_delay_minutes": delay,
        "route_percent": route,
    }


def replay_result(train, buffer_minutes):
    """Clearly-labelled replay of the recorded Dec 10 morning (12393,
    ~26 min late into New Delhi) for demoing when live trains run on time."""
    result = predict(train, 28, 70, 6200, "REPLAY", buffer_minutes)
    result.update({
        "seeded_replay": True,
        "confidence": "Replay",
        "fog_label": "Recorded replay - 10 Dec morning",
        "alternate": "Replay of a recorded fog-season morning; live mode uses today's train and visibility.",
    })
    return result


def maybe_send_alert(result):
    topic = os.environ.get("SNS_TOPIC_ARN")
    if not topic or result["verdict"] == "safe":
        return False
    try:
        import boto3
        boto3.client("sns").publish(
            TopicArn=topic,
            Subject=f"Fog Mode: connection risk for train {result['train']}",
            Message=(
                ("[Recorded replay demo] " if result.get("seeded_replay") else "")
                + f"{result['train_name']} ({result['train']}) predicted "
                f"{result['delay_range_min']}-{result['delay_range_max']} min late "
                f"({result['fog_label']}, confidence {result['confidence']}). "
                f"Your {result['buffer_minutes']} min buffer becomes "
                f"{result['buffer_remaining_min']} to {result['buffer_remaining_max']} min. "
                f"Verdict: {result['verdict']}."
            ),
        )
        return True
    except Exception:
        return False


def response(status, payload):
    return {
        "statusCode": status,
        "headers": {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": "*",
        },
        "body": json.dumps(payload),
    }


def lambda_handler(event, context):
    params = event.get("queryStringParameters") or {}
    train = str(params.get("train", "12393"))
    date = params.get("date")
    try:
        buffer_minutes = int(params.get("buffer", 45))
    except ValueError:
        buffer_minutes = 45

    if params.get("replay") == "1":
        result = replay_result(train, buffer_minutes)
        if params.get("alert") == "1":
            result["alert_sent"] = maybe_send_alert(result)
        return response(200, result)

    url = f"{RAILWAY_BASE}/v1/train/{train}/status"
    if date:
        url += f"?date={date}"
    code, payload = http_get_json(url, {
        "x-api-key": os.environ["RAILWAY_API_KEY"],
        "accept": "application/json",
        "User-Agent": "FogMode/1.0 (Winter Hacks 2026)",
    })
    if code != 200:
        return response(502, {"error": "live train status unavailable", "railway_http": code})
    data = payload.get("data") or {}

    ow_code, ow = http_get_json(
        "https://api.openweathermap.org/data/2.5/weather"
        f"?q=Delhi,IN&appid={os.environ['OPENWEATHER_API_KEY']}&units=metric"
    )
    visibility = ow.get("visibility") if ow_code == 200 else None

    result = predict(
        train=train,
        current_delay=data.get("delayMinutes"),
        route_percent=(data.get("routeProgress") or {}).get("percent")
        if isinstance(data.get("routeProgress"), dict) else None,
        visibility_m=visibility,
        freshness=(data.get("freshness") or {}).get("state"),
        buffer_minutes=buffer_minutes,
    )
    result["eta"] = (data.get("eta") or {}).get("value")
    result["current_station"] = (data.get("currentStation") or {}).get("code")
    if params.get("alert") == "1":
        result["alert_sent"] = maybe_send_alert(result)
    return response(200, result)
