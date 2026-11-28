# FlowSense AR — Improved Architecture Flow

## Product Flow (4 pha)

```mermaid
flowchart LR
    subgraph PLAN["☁️ PLAN (Cloud)"]
        P1["Nhập: số người\nngân sách, sở thích"]
        P2["Gemini Cloud\nONLY_IN_CLOUD"]
        P3["Meal plan\n+ Shopping list\n+ Quantities"]
        P1 --> P2 --> P3
    end

    subgraph MARKET["📷 MARKET (On-Device CV)"]
        direction TB
        M1["Camera stream\nEfficientDet-Lite0\nrealtime 15fps"]
        M2["AR HUD\nSCANNING / MATCHED\nEXTRA / COLLECTED"]
        M3["User tap item\n→ Focus Scan"]
        M4["Gemini Flash\nONLY_IN_CLOUD\n1 frame → tên + qty"]
        M5["Inventory\nConfirm / Bỏ / Undo\nIndexedDB persist"]
        M1 --> M2
        M2 --> M3 --> M4 --> M5
        M1 -.->|"stable detection\n750ms"| M5
    end

    subgraph ADAPT["📱 ADAPT (On-Device Nano)"]
        A1["Gemini Nano\nONLY_ON_DEVICE\nOffline OK"]
        A2["Gợi ý thay thế\nMón thiếu nguyên liệu\nSubstitutions"]
        A1 --> A2
    end

    subgraph COOK["☁️ COOK (Cloud)"]
        C1["Gemini Cloud\nONLY_IN_CLOUD"]
        C2["Final menu\nRecipe steps\nCooking timeline"]
        C1 --> C2
    end

    PLAN -->|"plan + shopping list"| MARKET
    MARKET -->|"confirmed inventory"| ADAPT
    ADAPT -->|"accepted suggestions"| COOK
```

---

## Vision Stack (2 tầng)

```mermaid
flowchart TD
    CAM["📷 Camera Stream"]
    
    CAM --> LITE0["EfficientDet-Lite0\n~10 COCO food labels\n15fps realtime\nWeb Worker"]
    CAM --> TAP["User tap\n→ crop frame"]

    LITE0 -->|"stable 750ms"| TRACK["IoU Tracker\nvisual IDs"]
    TRACK --> HUD["AR HUD Canvas\nrAF rendering"]
    TRACK -->|"auto-collect\ndetected state"| INV

    TAP --> FOCUS["Focus Scan\nGemini Flash Vision\n1 API call"]
    FOCUS -->|"name + qty\nConfirm card"| INV

    INV["Inventory Store\nIndexedDB\nconfirmed state only"]
    
    style LITE0 fill:#1e40af,color:#fff
    style FOCUS fill:#065f46,color:#fff
    style INV fill:#7c3aed,color:#fff
```

---

## Hybrid AI Router

```mermaid
flowchart LR
    subgraph ROUTER["src/lib/ai-router.ts"]
        F1["generateInitialPlan()\nONLY_IN_CLOUD"]
        F2["adaptMenuLocally()\nONLY_ON_DEVICE"]
        F3["generateFinalCookingPlan()\nONLY_IN_CLOUD"]
        F4["focusScanIngredient()\nONLY_IN_CLOUD ⬅ NEW"]
    end

    PLAN_UI["Plan screen"] --> F1
    SCAN_UI["Scanner / Focus Scan"] --> F4
    ADAPT_UI["Adapt screen"] --> F2
    COOK_UI["Cook screen"] --> F3

    F1 -->|"structured plan"| DB[("IndexedDB")]
    F4 -->|"ingredient name + qty"| DB
    F2 -->|"suggestions"| DB
    F3 -->|"cooking plan"| DB

    style F4 fill:#065f46,color:#fff
```

---

## Offline / Online State Machine

```mermaid
stateDiagram-v2
    [*] --> Online

    Online --> Offline : mất mạng
    Offline --> Online : có mạng

    state Online {
        [*] --> AllFeaturesActive
        AllFeaturesActive: Camera ✓\nFocus Scan ✓\nNano ✓\nCloud ✓
    }

    state Offline {
        [*] --> LimitedMode
        LimitedMode: Camera ✓\nFocus Scan ✗ (disabled)\nNano ✓ (nếu ready)\nCloud ✗ (queued)
        LimitedMode --> NanoUnavailable : thiết bị không hỗ trợ
        NanoUnavailable: Hiện fallback UX rõ ràng\nKhông silent fail
    }
```

---

## Context-Aware Orchestration Layer

> Đây là điểm giám khảo Google thực sự chấm: **không phải dùng Nano + Cloud, mà là biết CHỌN ĐÚNG model dựa trên hoàn cảnh thực tế.**

```mermaid
flowchart TD
    REQ["Incoming AI Request\n(task + payload)"]

    subgraph CTX["Context Evaluator"]
        C1["networkStatus\nonline / offline / slow"]
        C2["nanoStatus\nunavailable / downloading / ready"]
        C3["taskType\nplan · scan · adapt · cook"]
        C4["taskComplexity\nrealtime · deliberate · structured"]
    end

    REQ --> CTX

    CTX --> DEC{"Routing\nDecision"}

    DEC -->|"Cloud available\n+ complex task"| R1["ONLY_IN_CLOUD\n☁️ Gemini Flash/Pro"]
    DEC -->|"Offline\n+ Nano ready"| R2["ONLY_ON_DEVICE\n📱 Gemini Nano"]
    DEC -->|"Online\n+ Nano ready\n+ prefer speed"| R3["PREFER_ON_DEVICE\n📱→☁️ fallback"]
    DEC -->|"Cloud required\nbut offline"| R4["QUEUE_UNTIL_ONLINE\n⏳ Deferred"]

    R1 & R2 & R3 --> BADGE["UI Badge\n🟢 On-device · Offline mode\n☁️ Cloud · High complexity\n⏳ Queued · Waiting connection"]
    R4 --> BADGE

    style DEC fill:#7c3aed,color:#fff
    style BADGE fill:#1e3a5f,color:#fff
```

---

## Điểm khác biệt so với spec gốc

| | Spec gốc | Improved |
|---|---|---|
| **Nhận diện** | EfficientDet-Lite0 duy nhất | **Lite0 (realtime) + Gemini Flash (Focus Scan)** |
| **Đồ ăn Việt** | Hạn chế ~10 label COCO | Flash Vision nhận bất kỳ nguyên liệu nào |
| **AR HUD** | Box + label | **Box + label + checklist "Còn thiếu" realtime** |
| **Demo proof** | Mô tả offline | **Video tắt WiFi → Nano vẫn chạy** |
| **Telemetry** | Expandable monitor | Monitor + badge ON-DEVICE/CLOUD trên mỗi response |

---

## 📌 Ghi chú kiến trúc: Đây là một Backbone, không phải một app food

> **Insight quan trọng:** Cách xử lý và lifecycle của PantryLens không gói gọn ở chủ đề ẩm thực.  
> Flow `Plan → Preparing → Processing → Routing → End` là một **skeleton tái sử dụng được** cho bất kỳ bài toán nào cần điều phối multi-model AI theo ngữ cảnh.

```mermaid
flowchart LR
    subgraph BACKBONE["Generic Hybrid AI Workflow Backbone"]
        direction LR
        S1["PLAN\nDefine intent\n+ context input"]
        S2["PREPARING\nCollect & validate\nraw data/signals"]
        S3["PROCESSING\nOn-device inference\n(fast, offline)"]
        S4["ROUTING\nContext Evaluator\nchọn model phù hợp"]
        S5["END\nStructured output\n+ audit trail"]
        S1 --> S2 --> S3 --> S4 --> S5
    end
```

### Áp dụng vào các domain khác

| Domain | PLAN | PREPARING | PROCESSING | ROUTING | END |
|---|---|---|---|---|---|
| **🍳 Food (PantryLens)** | Nhập khẩu vị, ngân sách | Quét nguyên liệu qua camera | Nano gợi ý thay thế offline | Cloud nếu online, Nano nếu offline | Cooking plan |
| **🧪 QA / Kiểm thử** | Nhập test spec, môi trường | Thu thập logs, screenshots, diffs | On-device model phân loại lỗi nhẹ | Cloud model phân tích regression phức tạp | Bug report + severity |
| **🏥 Y tế sơ bộ** | Nhập triệu chứng, lịch sử | Đo sinh hiệu (camera, sensor) | Nano phân loại offline (không cần mạng) | Cloud nếu cần chẩn đoán sâu hơn | Khuyến nghị + escalate |
| **🏭 Kiểm tra chất lượng** | Nhập tiêu chuẩn sản phẩm | Camera line quét defect realtime | On-device CV phát hiện lỗi phổ biến | Cloud model xử lý lỗi mới/phức tạp | Pass/Fail + trace |
| **📚 Học tập cá nhân** | Nhập mục tiêu, trình độ | Thu thập câu trả lời, thời gian | Nano đánh giá nhanh on-device | Cloud sinh bài tập nâng cao | Learning path |

### Tại sao đây là điểm mạnh khi pitch với giám khảo

- **Scalability of idea:** Chứng minh rằng bài toán không phải "làm app nấu ăn" mà là "xây hybrid AI orchestration framework"
- **Reusability:** Cùng một `Context Evaluator` + `Router` logic có thể thay domain khác mà không đổi kiến trúc
- **Real engineering thinking:** Giám khảo kỹ thuật của Google tìm kiếm pattern, không phải feature list
- **Backbone = moat:** App food chỉ là demo surface — phần giá trị thật nằm ở cách điều phối model theo context

> **Tóm lại:** FlowSense AR là *proof-of-concept* của một Hybrid AI Orchestration Backbone.  
> Food chỉ là domain được chọn để demo vì nó trực quan, realtime và dễ verify trực tiếp trên sân khấu.

