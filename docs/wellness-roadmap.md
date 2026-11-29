# Pepper Jay roadmap — preview scope
Production main remains unchanged. Preview uses fictional data only.
## Design tokens
Carbon #151618, Cloud #F6F7F9, White #FFFFFF, Sapphire #285CAA (progress), Teal #087B73 (wellness), Amethyst #7951AA (medication history), Amber #9B610D (inventory), Emerald #067647 (success), Crimson #B42318 (errors). Use text labels alongside colors, keyboard focus, responsive layouts.
## Implementation backlog
1. Dashboard, quick log, calendar, rolling averages, goal progress, body measurements/composition, BMI, maintenance, non-scale victories, clothing size, site history.
2. Historical medication profiles, calendar schedules, in-app reminders, dose changes, oral records, symptom overlay, treatment duration; nutrition, hydration, protein, fiber, meals, macros, food photos, barcode lookup, appetite, food noise, electrolytes; blood pressure, pulse, glucose, HbA1c, sleep, energy, mood, digestion, activity, cycle, labs, progress photos.
3. Vial lifecycle, batch traceability, manual stock reconciliation, expiration and threshold alerts, storage observations, purchase costs, COA documents and comparisons, QR navigation, activity history.
4. Weekly/monthly reports, print PDF, date filters, symptom charts, historical comparisons without causal inference, timeline, CSV import/export, dashboard preferences, online-only home screen install, mobile nav, quick add, dark mode, account deletion.
## Exclusions
Apple Health, MFA, passkeys, push notifications, smart scales, offline support, pharmacokinetic estimates.
## Release gates
Owner-only RLS and private file storage, auth checks, date validation, schema validation, account deletion server function, data export, no third-party health telemetry, mobile and desktop tests, regression tests, user approval. No production migrations before approval. In-app reminders are user-entered schedules, not dose recommendations.
