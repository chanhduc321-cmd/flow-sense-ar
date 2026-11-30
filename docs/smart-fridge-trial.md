# Smart Fridge realtime trial

Run `npm ci`, `npm run setup:vision`, `npm run build`, then `npm start -- -p 3005`. Open `/scan` for Smart Fridge or `/scan?detector=lite0` for the baseline. Camera access from a phone requires HTTPS.

The worker previews candidates from 0.45 confidence with per-class NMS at IoU 0.45 and a maximum of eight boxes. Smart Fridge uses the author's 0.65 threshold for inventory collection, requiring at least three qualifying observations over a 750 ms lock window. Both scanners feed the same tracker. The latency readout excludes the first completed inference and covers the latest 300 samples at most.

Weights and labels are pinned to revision efd07f21962e1a1d9d21b102ab870e1fa2f88980. The author lists the model under AGPL-3.0 and attributes the training data to the fridge food images v14 dataset under CC BY 4.0. [Model card and license](https://huggingface.co/BeimingJingli/smart-fridge-yolo11n)

## Desktop Chrome smoke test

Production server, headless Chrome, built-in synthetic camera pattern, ten seconds per route. FPS ranges cover the final four measurement windows. The offline run reopened the scanner with network access disabled in the same prepared browser profile.

| Detector | Latency p50 / p95 | Detection FPS | Canvas FPS |
| --- | --- | --- | --- |
| Smart Fridge | 50 / 74 ms | 9–11 | 60 |
| Lite0 | 79 / 92 ms | 9.5–9.8 | 26.6–30.5 |
| Smart Fridge offline | 42 / 64 ms | 9–10 | 60 |

## Camera comparison

Use the same grocery sweep for both models and a fresh scanner inventory for each run. Include a carrot or apple, eggs, tomato, cucumber, and negative examples such as hands, bowls and bags. Include occlusion, re-entry and resize. Record correct locks, wrong locks and misses by ingredient. Check that re-entry preserves confirmed quantities and that boxes follow the ingredients on resize.

The target is fewer wrong locks, correct locks on three additional ingredient types, at least 8 detection FPS and 30 canvas FPS. Real-food accuracy, box alignment on moving ingredients and phone performance are pending the demo-device trial.
