# FlowSense AR — AI Prompt Registry

This document catalogs every prompt template sent to **Gemini Cloud** (`gemini-3.5-flash-lite` via Firebase AI Logic) and **On-Device Gemini Nano** (Chrome Prompt API via Firebase AI Logic) across the **Plan → Sense → Adapt → Execute** workflow.

> **Developer note:** Keep this file synced whenever you edit prompts in [`src/lib/ai-router.ts`](../src/lib/ai-router.ts), [`src/lib/ai-local-prompts.ts`](../src/lib/ai-local-prompts.ts), or [`src/lib/vision/cloud-focus-scan.ts`](../src/lib/vision/cloud-focus-scan.ts). In `development` mode, `ai-router.ts` logs every outgoing prompt and raw response to the browser console under `[FlowSense AI · ...]`.

---

## Quick Map

| Phase | Workflow | Mode / Model | Source Location |
| --- | --- | --- | --- |
| **1. Plan** | Initial Meal Plan (Cloud) | `ONLY_IN_CLOUD` · `gemini-3.5-flash-lite` | `src/lib/ai-router.ts` → `generateInitialPlan` |
| **1. Plan (Offline)** | Basic Local Draft (Nano) | `ONLY_ON_DEVICE` · Gemini Nano | `src/lib/ai-local-prompts.ts` → `buildBasicLocalPlanPrompt` |
| **2. Sense** | AI Focus Scan (Multimodal) | `ONLY_IN_CLOUD` · `gemini-3.5-flash-lite` | `src/lib/vision/cloud-focus-scan.ts` → `runCloudFocusScan` |
| **3. Adapt** | Menu Adaptation (Local-First) | `ONLY_ON_DEVICE` / `PREFER_ON_DEVICE` / `ONLY_IN_CLOUD` | `src/lib/ai-router.ts` → `buildCompactAdaptationPrompt` |
| **4. Cook** | Final Cooking Plan (Cloud) | `ONLY_IN_CLOUD` · `gemini-3.5-flash-lite` | `src/lib/ai-router.ts` → `generateFinalCookingPlan` |
| **4. Cook (Offline)** | Basic Local Draft (Nano) | `ONLY_ON_DEVICE` · Gemini Nano | `src/lib/ai-local-prompts.ts` → `buildBasicLocalCookPrompt` |

---

## Shared Culinary Unit Standard

All planning, cooking, and manual inventory flows share these standardized household units:

```text
pcs | g | kg | ml | cup | tbsp | tsp | bunch | pack | clove | bottle
```

Why this matters: omitting `tbsp`, `tsp`, `ml`, and `clove` previously forced models to output unrealistic quantities such as `Olive Oil (2 cup)` for 2 servings.

---

## 1. PLAN — Cloud (`generateInitialPlan`)

- **File:** [`src/lib/ai-router.ts`](../src/lib/ai-router.ts) (`generateInitialPlan`)
- **Mode:** `InferenceMode.ONLY_IN_CLOUD` (`responseMimeType: "application/json"`, `thinkingLevel: LOW`)
- **Key Guardrails:**
  - Enforces realistic household quantities scaled to `servings` (e.g. `1-2 tbsp` oil, `1-2 tsp` spices — never cups of oil).
  - Keeps `requiredIngredients` and `shoppingChecklist` aligned with `menu`.

```text
You are a culinary planner. Create a practical home-cooked meal plan for the user.
Rules:
- Use realistic household quantities and culinary units scaled to the requested servings (e.g. 1-2 tbsp olive oil, 1-2 tsp dried herbs/spices; NEVER cups of oil or whole packs of spice for 2 servings).
- Keep requiredIngredients and shoppingChecklist consistent with the dishes in menu.
Return ONLY valid JSON matching this exact schema without markdown fences:
{
  "menu": [{ "name": "string", "description": "short recipe summary", "ingredients": ["string"] }],
  "requiredIngredients": [{ "canonicalName": "lowercase singular", "displayName": "string", "quantity": 1, "unit": "pcs|g|kg|ml|cup|tbsp|tsp|bunch|pack|clove" }],
  "shoppingChecklist": ["string"]
}
Requirements:
{"servings":2,"budget":"Flexible","prepTimeMinutes":30,"preferences":"Balanced everyday meal"}
```

### 1b. PLAN — Offline Basic Local Draft (`buildBasicLocalPlanPrompt`)

- **File:** [`src/lib/ai-local-prompts.ts`](../src/lib/ai-local-prompts.ts) (`buildBasicLocalPlanPrompt`)
- **Mode:** `InferenceMode.ONLY_ON_DEVICE` (Gemini Nano — compact token budget)

```text
Create a simple home meal plan with 2 dishes using realistic household quantities (e.g. 1-2 tbsp oil, not cups).
If preferences are unclear or empty, ignore them and create a balanced everyday meal.
Return ONLY raw JSON (no prose, no markdown fences):
{"menu":[{"name":"string","description":"short summary","ingredients":["string"]}],"requiredIngredients":[{"canonicalName":"lowercase","displayName":"string","quantity":1,"unit":"pcs|g|kg|ml|cup|tbsp|tsp|bunch|pack|clove"}]}
Servings: <servings>
PrepTime: <prepTimeMinutes> min
Preferences: <preferences>
```

---

## 2. SENSE — Cloud Focus Scan Vision (`runCloudFocusScan`)

- **File:** [`src/lib/vision/cloud-focus-scan.ts`](../src/lib/vision/cloud-focus-scan.ts) (`runCloudFocusScan`)
- **Mode:** `InferenceMode.ONLY_IN_CLOUD` (multimodal text + JPEG inline data, max width `960px`)
- **Key Guardrails:**
  - Normalized `box2d` integers in `[ymin, xmin, ymax, xmax]` (`0..1000`).
  - Conservative quantity estimation; ignores hands, tables, bags, and non-food objects.

```text
Identify all distinct food ingredients or grocery items visible in this image.
Return ONLY valid JSON without markdown fences:
{"items":[{"displayName":"string","canonicalName":"lowercase singular","quantity":1,"unit":"pcs|g|kg|cup|bunch|pack|bottle","box2d":[ymin,xmin,ymax,xmax]}]}
Rules:
- box2d coordinates must be integers from 0 to 1000 in [ymin, xmin, ymax, xmax] order.
- Estimate visible quantity conservatively (default 1).
- Ignore hands, tables, bags, and non-food objects. Return {"items":[]} if no food is visible.
```

---

## 3. ADAPT — Menu Adaptation (`buildCompactAdaptationPrompt`)

- **File:** [`src/lib/ai-router.ts`](../src/lib/ai-router.ts) (`buildCompactAdaptationPrompt`)
- **Mode:** `ONLY_ON_DEVICE` (offline / Strict Local), `PREFER_ON_DEVICE` (low complexity), or `ONLY_IN_CLOUD` (high complexity / Cloud-only device)
- **Key Guardrails:**
  - **STRICT grounding rule:** `suggestedDishes` and `substitutions.replacement` may ONLY use ingredients from `confirmedInventory` (plus basic water, salt, black pepper, cooking oil). Items from `missingIngredients` are explicitly forbidden from appearing in `suggestedDishes` or replacements (prevents small on-device models like Nano from remixing missing items like Lemon or Quinoa when the basket only has Broccoli).
  - **Sparse pantry fallback:** When core ingredients are missing, propose only a simple realistic dish using `confirmedInventory` and advise buying missing essentials in `explanation`.

```text
You are a practical culinary assistant adapting a meal plan strictly to the user's confirmed ingredients.
Rules:
- STRICT: suggestedDishes and substitutions.replacement may ONLY use ingredients listed in confirmedInventory (plus basic water, salt, black pepper, and cooking oil). NEVER include any item from missingIngredients in suggestedDishes or as a replacement.
- If core/primary ingredients are missing and confirmedInventory cannot make a full meal, suggest only a simple realistic dish made strictly from confirmedInventory (e.g. 'Sauteed Broccoli' if only Broccoli is confirmed) and explicitly advise buying the missing essentials in explanation.
- If only secondary/supporting ingredients are missing, suggest practical substitutions strictly from confirmedInventory.
Return ONLY valid JSON matching this exact schema without markdown fences:
{
  "suggestedDishes": ["string"],
  "alternativeMenus": ["string"],
  "substitutions": [{ "missingIngredient": "string", "replacement": "string", "reason": "string" }],
  "missingIngredients": ["string"],
  "explanation": "short 1-2 sentence explanation"
}
Context:
{"originalMenu":[...],"requiredIngredients":[...],"confirmedInventory":[...],"missingIngredients":[...],"preferences":"..."}
```

---

## 4. COOK — Final Cooking Plan (`generateFinalCookingPlan`)

- **File:** [`src/lib/ai-router.ts`](../src/lib/ai-router.ts) (`generateFinalCookingPlan`)
- **Mode:** `InferenceMode.ONLY_IN_CLOUD` (`responseMimeType: "application/json"`, `thinkingLevel: LOW`)
- **Key Guardrails:**
  - Treats `confirmedInventory` as the ONLY ingredients currently on hand (besides basic water, salt, and black pepper).
  - Requires EVERY ingredient used in `finalMenu` instructions or `timeline` that is absent from `confirmedInventory` to appear in `additionalIngredients` with realistic quantity, unit, and reason — never returning `additionalIngredients: []` while instructing the user to cook unconfirmed items.
  - Handles handoff from `acceptedAdaptation`: if the accepted adaptation references missing items, either list them in `additionalIngredients` (as items to buy) or adjust the recipe strictly to `confirmedInventory` and note the change in `notes`.

```text
You are a culinary coordinator creating a final cooking execution plan using the user's confirmed ingredients and accepted menu adaptation.
Rules:
- Treat confirmedInventory as the ONLY ingredients currently on hand (besides basic water, salt, and black pepper).
- Every ingredient referenced in finalMenu instructions or timeline that is NOT in confirmedInventory MUST be listed in additionalIngredients with realistic quantity, unit (pcs|g|kg|ml|cup|tbsp|tsp|bunch|pack|clove), and reason (e.g. 'Missing from basket — buy before cooking' or 'Pantry staple'). Never return additionalIngredients: [] if instructions use unconfirmed ingredients.
- Scale all quantities realistically to servings (e.g. 1-2 tbsp oil, not cups).
- If acceptedAdaptation mentions ingredients missing from confirmedInventory, either list them clearly in additionalIngredients as items to buy or adjust the recipe strictly to confirmedInventory and explain briefly in notes.
Return ONLY valid JSON matching this exact schema without markdown fences:
{
  "servings": 2,
  "finalMenu": [{ "name": "string", "description": "string", "servings": 2, "instructions": ["step 1", "step 2"] }],
  "additionalIngredients": [{ "name": "string", "quantity": 1, "unit": "pcs|g|kg|ml|cup|tbsp|tsp|bunch|pack|clove", "reason": "string" }],
  "taskDependencies": [{ "task": "string", "dependsOn": ["prior task"], "durationMinutes": 5 }],
  "timeline": [{ "step": 1, "timeRange": "00:00 - 05:00", "action": "string", "dish": "string" }],
  "totalEstimatedMinutes": 30,
  "notes": "short practical tip"
}
Context:
{"originalPlan":{...},"confirmedInventory":[...],"acceptedAdaptation":{...}}
```

### 4b. COOK — Offline Basic Local Draft (`buildBasicLocalCookPrompt`)

- **File:** [`src/lib/ai-local-prompts.ts`](../src/lib/ai-local-prompts.ts) (`buildBasicLocalCookPrompt`)
- **Mode:** `InferenceMode.ONLY_ON_DEVICE` (Gemini Nano — compact token budget)

```text
Create a concise step-by-step cooking draft using ONLY the confirmed Inventory (plus basic water, salt, pepper, oil). If any ingredient for the dish is not in Inventory, mention it clearly in notes.
Return ONLY raw JSON (no prose, no markdown fences):
{"finalMenu":[{"name":"string","description":"short","servings":2,"instructions":["step 1","step 2"]}],"timeline":[{"step":1,"timeRange":"0-10m","action":"string","dish":"string"}],"totalEstimatedMinutes":25,"notes":"short tip"}
Dishes: <dishes>
Inventory: <confirmedInventory>
Servings: <servings>
```

---

## Tuning & Verification Tips

1. **Keep Nano prompts short:** Gemini Nano has a smaller context window and slower decoding (~15–25s on desktop). Keep rules crisp and single-sentence so latency stays low and JSON validity stays high.
2. **Test the sparse-basket edge case:** Confirm only `Broccoli (1 pcs)` on `/scan`, run `/adapt` offline (Nano), then run `/cook` online (Cloud). Verify:
   - PLAN never outputs `cup` for oil or `pack` for 1–2 tsp dried herbs.
   - ADAPT never suggests missing ingredients (like Quinoa or Lemon) as if they were on hand.
   - COOK either cooks strictly with Broccoli + basic seasoning OR explicitly lists every extra item in `additionalIngredients`.
3. **Parser validation:** All outputs are validated defensively in `parseInitialPlanJson`, `parseAdaptationJson`, `parseCookingPlanJson`, `parseBasicLocalPlanFallback`, `parseBasicLocalCookFallback`, and `parseFocusScanResponse` before entering UI state or IndexedDB.
