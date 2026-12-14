[VitaGuard Health](../README.md) / System design

# How a reading becomes a review

## Executable path

[HTML and inline JavaScript](../index.html) load [engine.js](../engine.js) as a local script. Selecting a scenario computes the entire array. Moving the slider selects a frame and draws the visible prefix in SVG. No streaming, patient identifiers, persistence or network service is involved.

| Component | Technology in use | Responsibility |
| --- | --- | --- |
| Browser | HTML, CSS, JavaScript, SVG | Scenario controls, chart and explanation |
| Replay | JavaScript with optional CommonJS export | Pure array transformation with local state |
| Figure | Node.js and [chart.js](../chart.js) | Generate the standalone reference plot from the drift fixture |
| Checks | Node test runner, strict assertions, GitHub Actions | Run [tests](../replay.test.js) on pushes and pull requests |

## Target architecture

The diagram defines responsibility boundaries for a future build. The patient record must distinguish observation, algorithm decision, delivery and human response.

```mermaid
flowchart TD
    A[Simulator or permitted gateway] --> B[Validate identity and event time]
    B --> C[Persist observation and quality]
    C --> D{Eligible rest window?}
    D -->|Yes| E[Compare both references]
    D -->|No| F[Hold learning and explain gap]
    C --> G[Independent safety assessment]
    H[SOS or urgent symptom report] --> G
    E --> I[Review evidence]
    F --> I
    G --> I
    I --> J[Assigned clinician queue]
    J --> K[Request repeat or document outcome]
    K --> L[New patient observation]
    L --> B
```

**Example.** An optical reading arrives during motion. Preserve it with a quality flag, hold rest learning, and request a repeat when appropriate. Keep any urgent symptom report visible to the independent review path. Link a repeat to the original event so the clinician can see what changed.

## Proposed implementation choices

| Layer | Candidate | Integration test |
| --- | --- | --- |
| Web application | React, TypeScript, Vite, accessible chart library | Reproduce a decision from stored observations after refresh |
| Service | FastAPI and Pydantic | Reject inconsistent units, missing provenance and unauthorized scope |
| Analysis | Pure Python and NumPy | Feed simulator and gateway fixtures through the same versioned function |
| Persistence | SQLite with WAL for a local demo, PostgreSQL for a multi-user service | Interrupt a transaction and replay without duplicating an event |
| Transport | REST or MQTT gateway, WebSocket updates | Reconnect and recover from the last committed sequence |
| Device | ESP32, local queue, optional LoRa gateway | Demonstrate local operation and separately confirm remote receipt |

These are design choices. Installing this stack is unnecessary for the current project.

## Parallel workflows

- **Care schedule.** A clinician saves a schedule version. A device acknowledges the version, triggers a local reminder and buffers the response. The engine never edits medication instructions.
- **Environment.** Keep exposure source, duration and units separate from physiological observations. Compare exposure-only, physiological-only and combined windows with activity as a possible confounder.
- **Recovery.** Join observations with symptom reports, rechecks, device gaps, reminders and follow-up events. Display coverage and baseline version beside changes.
- **Demo isolation.** Keep synthetic users and scenario controls separate from future care accounts. Authorization belongs on the service for every read and write.

[Event contract](api.md) · [Care workflows](portals.md) · [Limits](limitations.md)
