# Fog Mode — Will I Miss My Train?

Winter Hacks (WeMakeDevs × AWS Builder Center), Dec 17–20, 2026.

North India fog delays December trains by hours. Live status tells
you a train is late; Fog Mode predicts *how late it will arrive* —
as an honest range with confidence — and answers the real question:
**will I miss my connection, and what should I take instead?**

**Live demo:** https://fog-mode-e6bfri.amplify.app/ (auto-deploys from this repo via AWS Amplify on every push)

Scope: Delhi · UP · Bihar · Punjab fog corridor. Demo trains:
12393 Sampoorna Kranti and 12303 Poorva, tracked every morning
Dec 10–17 (real delay log in `data/`).

## How it works
- Train status + delay history (Railway Engine)
- Fog / visibility along the route (OpenWeather + IMD warnings)
- Prediction: delay range + confidence + connection buffer
- Evening-before alert by email (SNS) + in-app verdict

## AWS architecture
Amplify hosting with GitHub CI/CD auto-deploy, API Gateway → Lambda (fetch + predict) → DynamoDB snapshots, EventBridge Scheduler every 30 minutes, and SNS email alerts. Region: Asia Pacific (Sydney), AWS Free Plan.

## Status
Day 1-2 complete: live data pipeline collecting snapshots every 30 minutes, prediction API live, frontend hosted on Amplify with auto-deploy, email alert tested end to end. Demo video and final submission in progress for Dec 20.

## Notes / honest limitations
- SMS alerts are not active: SNS text messaging is not supported in this AWS Free Plan project, and Indian SMS with a sender ID needs TRAI DLT business registration, which cannot be completed inside a hackathon. Fog Mode therefore alerts by SNS email + in-app, with the alert interface kept ready for SMS.
- Prediction is an honest range with confidence, never a single exact number. In dense fog confidence drops to Low — on Dec 17 the worst recorded morning (~148 min late) would have fallen outside the predicted range, and we state that openly.
- A clearly labelled replay of a recorded fog day is included so the demo works even when live trains run on time.
- Scope is deliberately narrow: Delhi / UP / Bihar / Punjab fog corridor, two demo trains (12393 Sampoorna Kranti, 12303 Poorva).
