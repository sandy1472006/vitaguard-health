<div align="center">

# 🩺 VitaGuard Health

**Remote patient monitoring and personalized early warning for adults recovering at home.**

**🏛️ TechFiesta ’27 · PICT Pune**　 |　 **Healthcare · HC-03**　 |　 **🟢 Working simulation**

[▶ Watch demo](docs/assets/replay-demo.gif)　·　[Download video](docs/assets/replay-demo.mp4)　·　[Architecture](docs/architecture.md)　·　[Hardware](docs/hardware.md)　·　[Validation](docs/validation.md)

</div>

## 🎬 Demo

**Watch the amber line.** It follows small changes in the green signal, then stops moving as the signal drifts. The status changes to *Review trend* two samples later.

<p align="center">
  <a href="docs/assets/replay-demo.gif"><img src="docs/assets/replay-demo.gif" width="640" alt="Recorded browser demo showing stable readings, a frozen baseline during gradual drift and a gap when contact is lost"></a>
</p>

<p align="center"><sub>30-second recording of the working browser replay · Synthetic samples · <a href="docs/validation.md">Static screenshots</a></sub></p>

## 🎯 Problem & Solution

**The problem**　A patient’s resting pulse can rise a little each day between follow-ups. A moving average may follow that change so closely that the most recent reading looks routine. A loose sensor can complicate the picture further.

**Our solution**　VitaGuard Health checks each reading against two references before updating its moving average. A fixed reference remembers the starting point. An adaptive reference follows small variations. When a reading falls outside either limit, learning pauses and the interface explains why.

> [!NOTE]
> The browser demonstrates the decision logic. The upper-arm prototype is photographed below. Live device ingestion, clinician notifications and the care portals remain proposed integrations. Use synthetic data only.

## 🏗️ System Architecture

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

### 🔄 End-to-end pipeline

| Stage | Target system | What you can run today |
| --- | --- | --- |
| **01 · Sense** | Collect optical, temperature and motion signals with capture time and source. | Choose one of three twelve-sample sequences. |
| **02 · Check** | Validate units, freshness, quality and patient assignment. | Simulate contact loss with a missing sample. |
| **03 · Compare** | Select awake or sleep references and evaluate changes before learning. | Compare against one fixed and one adaptive value. |
| **04 · Protect** | Accumulate directional evidence and preserve a reviewed checkpoint. | Freeze updates when either comparison fails. |
| **05 · Explain** | Present the reason, affected readings and uncertainty to the assigned reviewer. | See the deviation streak and local status. |
| **06 · Follow up** | Link a repeat reading to the request, record the outcome and audit any baseline change. | Replay recovery after contact returns. No event is sent or saved. |

## 📊 Key Features & Results

| Replay feature | What you can reproduce | Evidence |
| --- | --- | --- |
| 🟢 Stable adaptation | The moving average follows small changes across all 12 samples without a hold. | [Stable trace](docs/assets/replay-stable.png) |
| 🟠 Drift protection | Learning freezes at sample **7** with a baseline of **0.6624**. Review begins at sample **9**. | [Worked example](docs/algorithm.md) |
| 🔵 Contact check | Samples **7–8** are missing. Tracking resumes at **9** without drawing across the gap. | [Contact trace](docs/assets/replay-contact.png) |
| 🧪 Regression tests | **4 of 4** software checks passed at the documentation review. | [Tests](replay.test.js) · [CI runs](https://github.com/sandy1472006/vitaguard-health/actions) |

These results describe deterministic software behavior. No clinical accuracy, response time or patient outcome has been established.

<details>
<summary><b>🧮 How the two references work</b></summary>

Let $x_t$ be the next value, $b$ the fixed reference and $m_{t-1}$ the previous moving average. The replay accepts a present value only when **both** comparisons pass.

$$
|x_t-m_{t-1}| < 2 \quad \text{and} \quad |x_t-b| < 3
$$

An accepted value moves the average 20% toward the input. Otherwise the average stays put. Three consecutive present values outside either limit trigger local review. A missing value breaks the streak. The constants belong solely to this demonstration.

**Why the second comparison matters.** In the [fourth regression test](replay.test.js), twenty ones followed by twenty twos pull the moving average close to two. The next three is close enough to that average, yet exactly three units from the fixed reference. Only the fixed comparison prevents the update.

[Worked calculations and proposed CUSUM extension](docs/algorithm.md) · [Existing replay flowchart](design.md)

</details>

## 🛠️ Tech Stack

| Layer | Working demo | Planned integration |
| --- | --- | --- |
| 🧩 Hardware & embedded | Synthetic signal fixtures | ESP32, MAX30102, ADXL345, haptic motor and optional LoRa gateway |
| ⚙️ Core logic | [JavaScript replay engine](engine.js) running locally | Python, NumPy and FastAPI for timestamped streams |
| 🖥️ Interface | HTML, CSS, JavaScript and SVG | React, TypeScript and Vite for role-based dashboards |
| 🔌 APIs & tools | Node.js test runner and GitHub Actions. No external API required. | [REST and device sync](docs/api.md), WebSockets and persistent event storage |

## 🚀 Getting Started

**Without Git**　Select **Code → Download ZIP**, extract the entire archive and open **index.html** in a browser. Keep **engine.js** beside it. No account, sensor, package install or API key is required.

**With Git**　Clone the repository and launch a local preview with Python 3.

```bash
git clone https://github.com/sandy1472006/vitaguard-health.git
cd vitaguard-health
python3 -m http.server 8000 --bind 127.0.0.1
```

Open `http://127.0.0.1:8000` on the same computer. Press **Ctrl+C** to stop the server. On Windows, use `py -m http.server 8000 --bind 127.0.0.1` if the Python launcher is installed.

**Optional checks**　From the repository root, run the following with Node.js 22 or newer.

```bash
node --test
```

> [!TIP]
> Select **Gradual drift** and move the slider from 6 to 7 to 9. Then select **Contact loss** and advance from 8 to 9. Compare how the system handles a persistent change and a missing reading.

## 🔬 Custom Wearable

For HC-03 we wanted to control the entire path from sensing to feedback. Our team could not identify an off-the-shelf device that met all of our integration needs together — access to sample quality and motion, programmable haptic prompts, a dedicated SOS control and a local queue we could test during outages. Designing around our own electronics lets us test each boundary separately.

| Upper-arm enclosure · physical prototype | Internal assembly · physical prototype |
| --- | --- |
| ![Straps, indicator and red pushbutton on the upper-arm housing](docs/assets/prototype-exterior.jpg) | ![Removable back plate and internal sensor wiring](docs/assets/prototype-internals.jpg) |

The proposed device uses an ESP32 for acquisition, a MAX30102 optical channel and an ADXL345 for motion context. Temperature sensing, placement, thermal behavior and radio delivery need bench verification. Blood pressure and respiratory rate require separately sourced data.

[Explore the component inventory and bench checks](docs/hardware.md)

## 🤝 Hardware + Software Synergy

Consider a pulse reading that jumps as someone climbs stairs. The sensor value alone cannot explain whether the change happened at rest, during motion or after poor contact. The proposed integration keeps that context with the reading.

| Situation | Wearable responsibility | Software responsibility | What to verify |
| --- | --- | --- | --- |
| Motion during measurement | Attach motion and contact flags to the optical sample. | Hold resting updates and explain why the reading needs a repeat. | A motion artifact cannot silently change the resting reference. |
| A persistent change at rest | Capture a repeat after a distinct vibration prompt. | Show the first reading, repeat and reference history together. | Both observations remain available to the reviewer. |
| A reminder during an outage | Run a locally confirmed schedule and queue the button response. | Reconcile the event once after reconnect. | Acknowledgment is recorded once, without assuming ingestion. |
| SOS during a data gap | Provide local feedback and prioritize the event. | Track gateway receipt, service receipt and human acknowledgment separately. | Local activation is never displayed as confirmed delivery. |

## ⚖️ Comparison With Existing Products

| System | Sensing approach | Monitoring workflow | Design lesson for HC-03 |
| --- | --- | --- | --- |
| [Dozee · published ward study](https://www.frontiersin.org/journals/medical-technology/articles/10.3389/fmedt.2024.1436034/full) | An under-mattress sheet captures mechanical signals without a body-worn sensor. | A bedside pod relays observations for cloud processing and ward monitoring. | Bed-based capture avoids wearing a sensor. Our design targets feedback while the person moves around the home. |
| [VitalConnect VitalPatch](https://vitalconnect.com/remote-patient-monitoring/) | An [adhesive wireless patch](https://vitalconnect.com/patients/faqs/) captures physiological and activity data. | Remote monitoring includes heart rate, respiration and configurable notifications. | A wearable can support monitoring away from a bed. We also want to test patient input and local prompts on the same unit. |
| **VitaGuard Health · HC-03 prototype** | A strapped enclosure with physical controls. The demo currently reads simulated samples. | The replay explains when learning pauses. Haptic rechecks, offline acknowledgment and assigned review remain design targets. | A custom build gives us control over event timing and feedback, with extra work to validate comfort, accuracy and battery life. |

This comparison describes design choices. It does not establish feature exclusivity, relative accuracy or clinical superiority.

## 🏥 Patient & Clinician Dashboards

**Concept gallery · Generated mockups with illustrative names and values.** The earlier menus differ from the latest [five-tab patient design](docs/portals.md). Open either image for detail.

| Patient · Which reading needs another check? | Clinician · Which patient needs review? |
| --- | --- |
| [![Proposed patient overview with a pending recheck](docs/assets/patient-overview.png)](docs/assets/patient-overview.png) | [![Proposed clinician queue showing example patient rows](docs/assets/doctor-command-center.png)](docs/assets/doctor-command-center.png) |

A proposed recheck would carry the original reading, measurement quality, repeat result and reviewer response. A separate offline reminder would record acknowledgment without assuming a dose was taken. The recovery timeline would show these events alongside symptoms, activity and gaps in observation.

## 📚 Research & Validation

Ward research on vital-sign trends motivates comparing trajectories. Statistical process control motivates testing accumulated deviations. Neither establishes how this system would perform at home. [Annotated research and data sources](docs/references.md) explain those boundaries.

**Four automated checks** cover stable adaptation, freeze before review, missing contact and the contribution of the fixed reference. The team’s earlier synthetic stress exercise also exposed a weakness worth investigating — learning paused even in the stable control. [Validation plan and failure cases](docs/validation.md) separate those observations from reproducible software tests.

## 🧭 Future Scope

1. **Make each decision reproducible.** Add timestamped fixtures, quality flags, separate rest profiles and versioned reference changes. Measure false freezes on stable controls.
2. **Close the review workflow.** Test clinician assignment, independent safety handling, rechecks and an auditable outcome for every review.
3. **Test offline care.** Verify device timing, reminder delivery, interrupted connections and duplicate suppression on the bench.
4. **Evaluate before expanding.** Compare methods on held-out streams. Gate additional sensors, models and 3D presentation on measurement and usability evidence.

[Implementation inventory and release limits](docs/limitations.md) · [Test runs](https://github.com/sandy1472006/vitaguard-health/actions) · [Challenge brief](https://techfiesta.pict.edu/problem-statements)

**Team VitaGuard** · Educational engineering prototype for HC-03. Use synthetic data only. No clinical deployment, regulatory clearance or license grant is implied.
