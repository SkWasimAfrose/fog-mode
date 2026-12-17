# Fog Mode — Will I Miss My Train?

Winter Hacks (WeMakeDevs × AWS Builder Center), Dec 17–20, 2026.

North India fog delays December trains by hours. Live status tells
you a train is late; Fog Mode predicts *how late it will arrive* —
as an honest range with confidence — and answers the real question:
**will I miss my connection, and what should I take instead?**

Scope: Delhi · UP · Bihar · Punjab fog corridor. Demo trains:
12393 Sampoorna Kranti and 12303 Poorva, tracked every morning
Dec 10–17 (real delay log in `data/`).

## How it works
- Train status + delay history (Railway Engine)
- Fog / visibility along the route (OpenWeather + IMD warnings)
- Prediction: delay range + confidence + connection buffer
- Evening-before alert (SMS; email + in-app fallback — see notes)

## AWS architecture
API Gateway → Lambda → DynamoDB, EventBridge for scheduled checks,
SNS for alerts. Region: Asia Pacific (Sydney), AWS Free Plan.

## Status
Built during Winter Hacks, Dec 17–20, 2026. Work in progress —
this README is updated as each part actually works.

## Notes / honest limitations
- SMS to Indian numbers with a sender ID needs TRAI DLT business
  registration, which cannot be completed inside a hackathon.
  Fog Mode sends without a sender ID (international route); if
  delivery fails, alerts fall back to email + in-app, with the SMS
  code kept in this repo.
