![VitaGuard Health • Remote Patient Monitoring and Early Warning • Upper-arm wearable concept render](docs/assets/vitaguard-health.png)

# VitaGuard Health · Multisensor Wearable for Remote Patient Monitoring, Personalized Early Warning & Clinician Review

**Team VitaGuard　/　PICT Pune　/　TechFiesta ’27　/　HC-03**

[Run the demo](#run-the-demo) · [Architecture](#system-architecture) · [Pipeline](#end-to-end-pipeline) · [Hardware](docs/hardware.md) · [Algorithm](docs/algorithm.md) · [Validation](docs/validation.md)

**How can a home monitor learn a patient’s usual range without learning a slow decline as normal?** After discharge, a person’s resting pulse might rise a little each day. A moving average can follow that rise. VitaGuard Health compares a new reading against both a fixed reference and a moving one before deciding whether to learn from it.

The HC-03 design pairs a custom upper-arm wearable with a patient recheck workflow and a clinician review queue. The working browser demo isolates one decision in that system — **when to stop updating the baseline**.

> **Demo scope** · The replay runs on synthetic, unitless readings. The banner is a concept render. The photographs below show physical hardware. Device integration and clinical dashboards are proposed, and no live care or emergency service is connected.

## Why design a custom wearable?

For HC-03 we wanted to control the entire path from sensing to feedback. Our team could not identify an off-the-shelf device that met all of our integration needs together — access to sample quality and motion, programmable haptic prompts, a dedicated SOS control and a local queue we could test during outages. Designing around our own electronics lets us test each boundary separately.

| Upper-arm enclosure · physical prototype | Internal assembly · physical prototype |
| --- | --- |
| ![Straps, indicator and red pushbutton on the upper-arm housing](docs/assets/prototype-exterior.jpg) | ![Removable back plate and internal sensor wiring](docs/assets/prototype-internals.jpg) |

The proposed device uses an ESP32 for acquisition, a MAX30102 optical channel and an ADXL345 for motion context. Temperature sensing, placement, thermal behavior and radio delivery need bench verification. Blood pressure and respiratory rate require separately sourced data.

[Explore the component inventory and bench checks](docs/hardware.md)

## Comparison with existing products

| System | Sensing approach | Monitoring workflow | Design lesson for HC-03 |
| --- | --- | --- | --- |
| [Dozee · published ward study](https://www.frontiersin.org/journals/medical-technology/articles/10.3389/fmedt.2024.1436034/full) | An under-mattress sheet captures mechanical signals without a body-worn sensor. | A bedside pod relays observations for cloud processing and ward monitoring. | Bed-based capture avoids wearing a sensor. Our design targets feedback while the person moves around the home. |
| [VitalConnect VitalPatch](https://vitalconnect.com/remote-patient-monitoring/) | An [adhesive wireless patch](https://vitalconnect.com/patients/faqs/) captures physiological and activity data. | Remote monitoring includes heart rate, respiration and configurable notifications. | A wearable can support monitoring away from a bed. We also want to test patient input and local prompts on the same unit. |
| **VitaGuard Health · HC-03 prototype** | A strapped enclosure with physical controls. The demo currently reads simulated samples. | The replay explains when learning pauses. Haptic rechecks, offline acknowledgment and assigned review remain design targets. | A custom build gives us control over event timing and feedback, with extra work to validate comfort, accuracy and battery life. |

This comparison describes design choices. It does not establish feature exclusivity, relative accuracy or clinical superiority.

## Hardware + Software Synergy · Why integrate both?

Consider a pulse reading that jumps as someone climbs stairs. The sensor value alone cannot explain whether the change happened at rest, during motion or after poor contact. The proposed integration keeps that context with the reading.

| Situation | Wearable responsibility | Software responsibility | What to verify |
| --- | --- | --- | --- |
| Motion during measurement | Attach motion and contact flags to the optical sample. | Hold resting updates and explain why the reading needs a repeat. | A motion artifact cannot silently change the resting reference. |
| A persistent change at rest | Capture a repeat after a distinct vibration prompt. | Show the first reading, repeat and reference history together. | Both observations remain available to the reviewer. |
| A reminder during an outage | Run a locally confirmed schedule and queue the button response. | Reconcile the event once after reconnect. | Acknowledgment is recorded once, without assuming ingestion. |
| SOS during a data gap | Provide local feedback and prioritize the event. | Track gateway receipt, service receipt and human acknowledgment separately. | Local activation is never displayed as confirmed delivery. |

## System architecture

**Proposed integration** · The independent SOS path bypasses baseline learning. The reminder path continues locally when a confirmed schedule and a reliable clock are available.

```mermaid
flowchart TD
    W[Upper-arm wearable] --> Q[Timestamped local queue]
    Q --> G[Gateway and event store]
    S[Synthetic stream] --> G
    G --> V{Quality and context eligible?}
    V -->|Yes| B[Compare fixed and adaptive references]
    V -->|No| H[Hold learning and flag uncertainty]
    B --> R[Review evidence]
    H --> R
    W -->|SOS| U[Priority delivery and receipt tracking]
    U --> C[Clinician queue]
    R --> C
    C -->|Request repeat| P[Patient portal]
    P -->|Symptoms or repeat reading| G
    C -->|Confirmed schedule| L[Local reminder and haptics]
    L -->|Acknowledgment| Q
```

[Detailed system diagram](docs/assets/architecture.png) · [Stack and service boundaries](docs/architecture.md) · [Event contract](docs/api.md)

## End-to-end pipeline

| Stage | Target system | What you can run today |
| --- | --- | --- |
| **01 · Sense** | Collect optical, temperature and motion signals with capture time and source. | Choose one of three twelve-sample sequences. |
| **02 · Check** | Validate units, freshness, quality and patient assignment. | Simulate contact loss with a missing sample. |
| **03 · Compare** | Select awake or sleep references and evaluate changes before learning. | Compare against one fixed and one adaptive value. |
| **04 · Protect** | Accumulate directional evidence and preserve a reviewed checkpoint. | Freeze updates when either comparison fails. |
| **05 · Explain** | Present the reason, affected readings and uncertainty to the assigned reviewer. | See the deviation streak and local status. |
| **06 · Follow up** | Link a repeat reading to the request, record the outcome and audit any baseline change. | Replay recovery after contact returns. No event is sent or saved. |

## Run the demo

**No installation required.** Select **Code → Download ZIP**, extract the entire archive and open [index.html](index.html) in a browser with JavaScript enabled. Keep [engine.js](engine.js) alongside it. The file link on GitHub displays source code.

With Git, clone the project and open the same file locally. Developers can run the optional checks with Node.js 22, the version used by [CI](.github/workflows/test.yml).

```sh
git clone https://github.com/sandy1472006/vitaguard-health.git
cd vitaguard-health
node --test
```

No package installation, credentials, server, database or device pairing is required.

### A 90-second walkthrough for judges

| Choose | Move the slider | What to point out |
| --- | --- | --- |
| **Stable signal** | 1 → 6 | The amber line learns from small changes. The fixed reference stays at zero. |
| **Gradual drift** | 6 → 7 → 9 | The baseline holds at 0.66 before the status changes from *Watching* to *Review trend*. |
| **Contact loss** | 8 → 9 | The green trace has a gap. Missing input prompts *Check contact*. The next accepted sample resumes learning. |

![Working offline replay showing six consecutive deviations and a frozen baseline of 0.66](docs/assets/replay-drift.png)

*Working interface captured from this repository. The green signal rises while the amber reference holds at 0.66.*

## The decision behind the graph

Let $x_t$ be the next value, $b$ the fixed reference and $m_{t-1}$ the previous moving average. The replay accepts a present value only when **both** comparisons pass.

$$
|x_t-m_{t-1}| < 2 \quad \text{and} \quad |x_t-b| < 3
$$

An accepted value moves the average 20% toward the input. Otherwise the average stays put. Three consecutive present values outside either limit trigger local review. A missing value breaks the streak. The constants belong solely to this demonstration.

**Why the second comparison matters.** In the [fourth regression test](replay.test.js), twenty ones followed by twenty twos pull the moving average close to two. The next three is close enough to that average, yet exactly three units from the fixed reference. Only the fixed comparison prevents the update.

[Worked calculations and proposed CUSUM extension](docs/algorithm.md) · [Existing replay flowchart](design.md)

## Care experience

**Concept gallery · Generated mockups with illustrative names and values.** The earlier menus differ from the latest [five-tab patient design](docs/portals.md). Open either image for detail.

| Patient · Which reading needs another check? | Clinician · Which patient needs review? |
| --- | --- |
| [![Proposed patient overview with a pending recheck](docs/assets/patient-overview.png)](docs/assets/patient-overview.png) | [![Proposed clinician queue showing example patient rows](docs/assets/doctor-command-center.png)](docs/assets/doctor-command-center.png) |

A proposed recheck would carry the original reading, measurement quality, repeat result and reviewer response. A separate offline reminder would record acknowledgment without assuming a dose was taken. The recovery timeline would show these events alongside symptoms, activity and gaps in observation.

## Research and validation

Ward research on vital-sign trends motivates comparing trajectories. Statistical process control motivates testing accumulated deviations. Neither establishes how this system would perform at home. [Annotated research and data sources](docs/references.md) explain those boundaries.

**Four automated checks** cover stable adaptation, freeze before review, missing contact and the contribution of the fixed reference. The team’s earlier synthetic stress exercise also exposed a weakness worth investigating — learning paused even in the stable control. [Validation plan and failure cases](docs/validation.md) separate those observations from reproducible software tests.

## Engineering roadmap

1. **Make each decision reproducible.** Add timestamped fixtures, quality flags, separate rest profiles and versioned reference changes. Measure false freezes on stable controls.
2. **Close the review workflow.** Test clinician assignment, independent safety handling, rechecks and an auditable outcome for every review.
3. **Test offline care.** Verify device timing, reminder delivery, interrupted connections and duplicate suppression on the bench.
4. **Evaluate before expanding.** Compare methods on held-out streams. Gate additional sensors, models and 3D presentation on measurement and usability evidence.

[Implementation inventory and release limits](docs/limitations.md) · [Test runs](https://github.com/sandy1472006/vitaguard-health/actions) · [Challenge brief](https://techfiesta.pict.edu/problem-statements)

**Team VitaGuard** · Educational engineering prototype for HC-03. Use synthetic data only. No clinical deployment, regulatory clearance or license grant is implied.
