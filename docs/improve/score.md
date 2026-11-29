# FlowSense AR — Hackathon Score Assessment

> Hackathon: **#BuildHybridAI 2026 — Google Firebase**  
> Deadline: **01/12/2026 05:00 SA**  
> Đánh giá cập nhật chiều **29/11/2026** (sau khi hoàn tất `T1`, `T2`, `T6`, `T7`, `T8`, `T9`, `T10`)

---

## Trạng thái tiến độ

| Hạng mục | Trạng thái | Ghi chú |
|---|---|---|
| **M1 → M5** | ✅ Done | Toàn bộ 5 milestone cốt lõi hoàn thành |
| **T1 · Nano offline thật** | ✅ Done | Đã verify tắt WiFi → Nano suy luận thành công |
| **T2 · End-to-end dry run** | ✅ Done | Đã manual test trọn luồng `Plan → Scan → Adapt → Cook` |
| **T6 · `PREFER_ON_DEVICE`** | ✅ Done | Chuẩn hóa SDK dynamic fallback thật (gỡ `forceCloud`) |
| **T7 · Context Evaluator** | ✅ Done | 3 tầng + Score `0–100` + Cloud Consent 1 lần + Nano Basic Draft |
| **T8 · Routing Badge** | ✅ Done | `RoutingStatusBar` trên Plan/Adapt/Cook + đồng bộ `InferenceMonitor` |
| **T9 · Verify Cloud model** | ✅ Done | `gemini-3.5-flash-lite` phản hồi ~2s ổn định |
| **T10 · Backbone concept** | ✅ Done | Đã surface 5 pha `Plan → Sense → Adapt → Execute → QC` lên Landing & README |
| **T3 · Deploy HTTPS** | ⏳ Còn lại | Deploy Vercel / Firebase Hosting + verify App Check prod |
| **T4 · Video demo ≤3 phút** | ⏳ Còn lại | Quay online + tắt WiFi chạy Nano + `InferenceMonitor` |
| **T5 / T15 · Devpost** | ⏳ Còn lại | Viết mô tả + nộp trước `01/12 05:00 SA` |

**Nhận xét nhanh về code quality:**
- `ai-router.ts` (~841 lines): có cache, debounce, abort signal, timeout, structured JSON validation — solid
- `firebase.ts`: App Check, `getAI` + `GoogleAIBackend`, `checkNanoAvailability` via Chrome API — đúng spec
- `InferenceMonitor.tsx`: real metrics, online/offline badge, FPS, latency, cache hits — không hardcode
- `InferenceMode.ONLY_ON_DEVICE` / `ONLY_IN_CLOUD` được dùng đúng context

---

## Score hiện tại (before improve)

### 1. Technological Implementation — 35/50

> *Dùng Firebase AI Logic hybrid inference đúng ngữ cảnh, App Check, offline/online handling*

**Làm được:**
- ✅ `ONLY_ON_DEVICE` cho adaptMenuLocally, `ONLY_IN_CLOUD` cho Plan + Cook
- ✅ App Check với ReCaptchaEnterpriseProvider, debug token chỉ dev
- ✅ Nano availability check qua Chrome API thật (`LanguageModel.availability`)
- ✅ Abort signal, timeout, cache, in-flight deduplication trong router
- ✅ InferenceSource từ SDK response, không fake badge
- ✅ SIMULATED badge cho mockNano, không tính vào telemetry

**Còn thiếu:**
- ⚠️ Chưa có `PREFER_ON_DEVICE` với dynamic fallback — routing hiện tại vẫn static
- ⚠️ Context Evaluator chưa được implement — không có logic quyết định động theo network/device state
- ⚠️ Firebase Cloud model `gemini-3.5-flash-lite` — chưa verify đây có phải model được approved cho hackathon không

**Điểm: 35/50**

---

### 2. Design — 28/40

> *Trải nghiệm hoàn chỉnh, liền mạch qua 4 pha, hiển thị rõ nguồn inference*

**Làm được:**
- ✅ Full flow Plan → Sense → Adapt (rebrand từ 4-phase → 3-phase clean)
- ✅ InferenceMonitor cố định góc màn hình, real-time, expandable
- ✅ AR HUD với 4 visual state (SCANNING, MATCHED, EXTRA, COLLECTED)
- ✅ InventoryTray: confirm, remove, undo, quantity edit
- ✅ Offline state rõ — cloud actions disabled, Nano vẫn chạy

**Còn thiếu:**
- ⚠️ Chưa verify UI responsive thực tế trên mobile (chỉ desktop)
- ⚠️ Navigation giữa Plan → Scan → Adapt → Cook chưa được test end-to-end
- ⚠️ Focus Scan (Gemini Flash cho món không detect được) — chưa implement, chỉ có nhập tay

**Điểm: 28/40**

---

### 3. Potential Impact — 16/25

> *Giải quyết bài toán thực tế, không làm giả số liệu/calo*

**Làm được:**
- ✅ Bài toán thực tế: đi chợ → inventory → nấu ăn
- ✅ Calorie labelled as estimate, không fake nutritional value
- ✅ Manual entry cho nguyên liệu model không nhận ra
- ✅ Backbone concept (Plan→Sense→Adapt) reusable cho domain khác — pitch được

**Còn thiếu:**
- ⚠️ EfficientDet-Lite0 với ~10 COCO labels — impact thực tế với đồ ăn Việt Nam rất hạn chế
- ⚠️ Không có Focus Scan — món không detect được chỉ nhập tay, trải nghiệm friction cao
- ⚠️ Chưa có video demo thực tế chứng minh impact

**Điểm: 16/25**

---

### 4. Quality of the Idea — 15/25

> *Kết hợp hợp lý CV + Nano offline + Cloud*

**Làm được:**
- ✅ Phân vai rõ: CV for sensing, Nano for offline adaptation, Cloud for planning/cooking
- ✅ Concept "Hybrid AI Orchestration Backbone" — reusable, non-trivial
- ✅ Transparency: nguồn inference thật luôn hiển thị

**Còn thiếu:**
- ⚠️ Context-aware routing chưa được implement — ý tưởng hay nhưng code chưa thể hiện
- ⚠️ Vision 2 tầng (Lite0 + Flash) chưa implement — idea trong doc, chưa ra code
- ⚠️ Backbone concept nằm trong docs/improve, chưa được articulate trong UI hoặc README chính

**Điểm: 15/25**

---

## 🏆 Tổng điểm hiện tại

| Tiêu chí | Max | Hiện tại | Sau improve |
|---|---|---|---|
| Technological Implementation | 50 | **35** | **44** |
| Design | 40 | **28** | **35** |
| Potential Impact | 25 | **16** | **21** |
| Quality of Idea | 25 | **15** | **21** |
| **TỔNG** | **140** | **94 (67%)** | **121 (86%)** |

---

## Việc cần làm để lên từ 94 → 121

### +9 điểm Technical Implementation

| Việc | Điểm thêm | Effort |
|---|---|---|
| Implement `PREFER_ON_DEVICE` với dynamic fallback + Context Evaluator hiển thị lý do routing | +5 | 4–6h |
| Verify Firebase model name được approve cho hackathon, đổi nếu cần | +2 | 30ph |
| Test offline thật: tắt WiFi → Nano vẫn chạy → badge đúng | +2 | 1h |

### +7 điểm Design

| Việc | Điểm thêm | Effort |
|---|---|---|
| Test end-to-end flow Plan→Scan→Adapt→Cook, fix navigation bugs | +3 | 2–3h |
| Test responsive mobile trên điện thoại thật | +2 | 1h |
| Focus Scan (Gemini Flash 1-frame) cho món không detect được | +2 | 4–6h |

### +5 điểm Potential Impact

| Việc | Điểm thêm | Effort |
|---|---|---|
| Record video demo thực tế (online + offline) | +3 | 2h |
| Focus Scan giải quyết vấn đề đồ ăn Việt Nam | +2 | (tính chung với Design) |

### +6 điểm Quality of Idea

| Việc | Điểm thêm | Effort |
|---|---|---|
| Context Evaluator visible trong UI (badge lý do chọn model) | +3 | (tính chung với Technical) |
| Backbone concept vào README chính + Devpost description | +3 | 1h |

---

## Kết luận thực tế

> Code đã **solid hơn hầu hết các hackathon project** ở mức 67% — M1→M5 đều checked.  
> Gap lớn nhất không phải code thiếu mà là **3 thứ chưa được verify và demo thật:**
>
> 1. **Nano offline thực sự chạy** trên máy demo → test ngay khi mượn được M4
> 2. **End-to-end flow không bị bug** khi demo live → dry run ít nhất 2 lần
> 3. **Video demo** chứng minh cả online lẫn offline scenario

> Focus Scan là **effort cao nhất nhưng impact thấp nhất** trong deadline 4 ngày — làm sau cùng nếu còn thời gian.
