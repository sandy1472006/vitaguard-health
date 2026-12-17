# 🩺 VitaGuard Health · Post-Discharge Monitoring

<p align="center"><strong><em>Track recovery at home. Catch gradual changes. Know when to recheck.</em></strong></p>

<p align="center">
  <picture>
    <source media="(max-width: 640px)" srcset="docs/assets/hc03-overview-mobile.svg">
    <img src="docs/assets/hc03-overview.svg" width="892" alt="VitaGuard Health by Team VitaGuard · TechFiesta ’27 at PICT Pune · Healthcare HC-03 · Remote patient monitoring">
  </picture>
</p>

<p align="center">
  <a href="https://pulsecare-2.ai.studio/"><img src="docs/assets/open-pulsecare.svg" width="456" alt="Open the PulseCare website"></a>
</p>

<p align="center">
  <a href="https://drive.google.com/file/d/1MhcIjERFuM-q_PqTInVR-YZETdpAqVxV/view"><img src="docs/assets/watch-demo.svg" width="456" alt="Watch the VitaGuard Health project demo on Google Drive"></a>
</p>

<details>
<summary align="center"><strong>Project details and direct links</strong></summary>

| Project | VitaGuard Health |
| --- | --- |
| Team | Team VitaGuard |
| Hackathon | TechFiesta ’27 · PICT Pune · Healthcare · HC-03 |
| Focus | Remote monitoring for adults recovering at home after discharge |
| Website | [pulsecare-2.ai.studio](https://pulsecare-2.ai.studio/) |
| Demo video | [VitaGuard Health × PulseCare on Google Drive](https://drive.google.com/file/d/1MhcIjERFuM-q_PqTInVR-YZETdpAqVxV/view) |
| Local demo | [Run the signal replay](#run-the-replay) · [Download the 30-second recording](docs/assets/replay-demo.mp4) |

</details>

<p align="center">
  <a href="#the-wearable">Wearable</a> ·
  <a href="#signal-replay">Signal replay</a> ·
  <a href="#run-the-replay">Quick start</a> ·
  <a href="docs/architecture.md">Architecture</a> ·
  <a href="docs/validation.md">Validation</a> ·
  <a href="docs/references.md">Research</a>
</p>

## When does a change become the new normal?

A patient recovering at home sees their resting pulse rise a little each day. If a monitor keeps updating its idea of “normal,” it can gradually absorb the very change a care team wants to see.

**VitaGuard Health keeps two points of comparison.** One remembers the starting value. The other follows small changes. When a reading moves too far from either, the replay pauses learning. Three consecutive deviations flag the trend for review. If contact drops, the chart leaves a gap and asks for a sensor check.

> [!NOTE]
> **Hackathon prototype.** The [PulseCare website](https://pulsecare-2.ai.studio/) and [project video](https://drive.google.com/file/d/1MhcIjERFuM-q_PqTInVR-YZETdpAqVxV/view) show the broader project. This repository runs the decision logic on synthetic samples. Live telemetry, clinical notifications and emergency delivery are outside the replay. Use fictional data only.

## The wearable

We built an upper-arm prototype so we could experiment with sensor placement, a physical SOS button and feedback the wearer can feel. The two photos show the housing and the electronics inside.

| Upper-arm cuff | Inside the enclosure |
| --- | --- |
| ![Physical prototype with straps, indicator and red pushbutton](docs/assets/prototype-exterior.jpg) | ![Removable back plate and internal wiring of the team’s prototype](docs/assets/prototype-internals.jpg) |

The [hardware plan](docs/hardware.md) pairs an ESP32 with a MAX30102 optical sensor and an ADXL345 accelerometer. Motion and contact quality would help decide whether to request a repeat measurement. Sensor accuracy, placement and radio delivery still need bench testing.

## Signal replay

**Watch the amber line.** It follows the green signal initially. At sample **7** the amber baseline freezes. At sample **9** the replay displays **Review trend**.

<p align="center">
  <a href="docs/assets/replay-demo.mp4"><img src="docs/assets/replay-demo.gif" width="690" alt="Browser replay of stable readings, a frozen baseline during gradual drift and a gap during contact loss"></a>
</p>

<p align="center"><sub>30-second local replay · Synthetic, unitless samples · <a href="docs/assets/replay-demo.mp4">MP4</a> · <a href="docs/validation.md">Still images</a></sub></p>

| Try this scenario | What to look for | Evidence |
| --- | --- | --- |
| **Stable signal** | All 12 samples update the baseline. The status stays on **Tracking**. | [Stable trace](docs/assets/replay-stable.png) |
| **Gradual drift** | At sample 7 the baseline holds at 0.6624, displayed as 0.66. The third deviation triggers review. | [Worked example](docs/algorithm.md) |
| **Contact loss** | Samples 7–8 show **Check contact**. At 9 tracking resumes without connecting the line across the gap. | [Contact trace](docs/assets/replay-contact.png) |

<details>
<summary><b>How the two references work</b></summary>

Let $x_t$ be the next value, $b$ the fixed reference and $m_{t-1}$ the previous moving average. The replay accepts a present value only when **both** comparisons pass.

$$
|x_t-m_{t-1}| < 2 \quad \text{and} \quad |x_t-b| < 3
$$

An accepted value moves the average 20% toward the input. Otherwise the average stays put. Three consecutive present values outside either limit trigger local review. A missing value breaks the streak. The constants belong solely to this demonstration.

**Why the second comparison matters.** In the [fourth regression test](replay.test.js), twenty ones followed by twenty twos pull the moving average close to two. The next value, 3, is close enough to that average, yet exactly three units from the fixed reference. Only the fixed comparison prevents the update.

[Worked calculations and proposed CUSUM extension](docs/algorithm.md) · [Existing replay flowchart](design.md)

</details>

## Run the replay

[Download the source ZIP](https://github.com/sandy1472006/vitaguard-health/archive/refs/heads/main.zip), extract the entire archive and open **index.html** in a browser. Keep **engine.js** beside it. No account, sensor, package install or API key is required.

**With Git**　Clone the repository and launch a local preview with Python 3.

```bash
git clone https://github.com/sandy1472006/vitaguard-health.git
cd vitaguard-health
python3 -m http.server 8000 --bind 127.0.0.1
```

Open `http://127.0.0.1:8000` on the same computer. Press **Ctrl+C** to stop the server. On Windows, use `py -m http.server 8000 --bind 127.0.0.1` if the Python launcher is installed.

**Optional checks**　Run the four regression tests with Node.js 22 or newer. The second command checks that the generated chart matches the saved SVG in a POSIX shell.

```bash
node --test
node chart.js | diff - drift.svg
```

> [!TIP]
> Select **Gradual drift** and move the slider from 6 to 7 to 9. Then select **Contact loss** and advance from 8 to 9. Compare how the system handles a persistent change and a missing reading.

## System architecture

**Proposed integration** · The independent SOS path bypasses baseline learning. The reminder path continues locally when a confirmed schedule and a reliable clock are available.

```mermaid
flowchart TD
    W[Upper-arm wearable] --> Q[Timestamped local queue]
    Q --> G[Gateway and event store]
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

<details>
<summary><strong>Compare the running demo with the proposed system</strong></summary>


| Stage | Target system | What you can run today |
| --- | --- | --- |
| **01 · Sense** | Collect optical, temperature and motion signals with capture time and source. | Choose one of three twelve-sample sequences. |
| **02 · Check** | Validate units, freshness, quality and patient assignment. | Simulate contact loss with a missing sample. |
| **03 · Compare** | Select awake or sleep references and evaluate changes before learning. | Compare against one fixed and one adaptive value. |
| **04 · Protect** | Accumulate directional evidence and preserve a reviewed checkpoint. | Freeze updates when either comparison fails. |
| **05 · Explain** | Present the reason, affected readings and uncertainty to the assigned reviewer. | See the deviation streak and local status. |
| **06 · Follow up** | Link a repeat reading to the request, record the outcome and audit any baseline change. | Replay recovery after contact returns. No event is sent or saved. |

</details>

## Technology stack

| Layer | Working demo | Proposed system |
| --- | --- | --- |
| 🧩 Hardware & embedded | Synthetic signal fixtures | ESP32, MAX30102, ADXL345, haptic motor and optional LoRa gateway |
| ⚙️ Core logic | [JavaScript replay engine](engine.js) running locally | Python, NumPy and FastAPI for timestamped streams |
| 🖥️ Interface | HTML, CSS, JavaScript and SVG | React, TypeScript and Vite for role-based dashboards |
| 🔌 APIs & tools | Node.js test runner and GitHub Actions. No external API required. | [REST and device sync](docs/api.md), WebSockets and persistent event storage |

<details>
<summary><strong>How the wearable and software would work together</strong></summary>

Consider a pulse reading that jumps as someone climbs stairs. The sensor value alone cannot explain whether the change happened at rest, during motion or after poor contact. The proposed integration keeps that context with the reading.

| Situation | Wearable responsibility | Software responsibility | What to verify |
| --- | --- | --- | --- |
| Motion during measurement | Attach motion and contact flags to the optical sample. | Hold resting updates and explain why the reading needs a repeat. | A motion artifact cannot silently change the resting reference. |
| A persistent change at rest | Capture a repeat after a distinct vibration prompt. | Show the first reading, repeat and reference history together. | Both observations remain available to the reviewer. |
| A reminder during an outage | Run a locally confirmed schedule and queue the button response. | Reconcile the event once after reconnect. | Acknowledgment is recorded once, without assuming ingestion. |
| SOS during a data gap | Provide local feedback and prioritize the event. | Track gateway receipt, service receipt and human acknowledgment separately. | Local activation is never displayed as confirmed delivery. |

</details>

<details>
<summary><strong>Design comparison with Dozee and VitalPatch</strong></summary>

| System | Sensing approach | Monitoring workflow | Design lesson for HC-03 |
| --- | --- | --- | --- |
| [Dozee · published ward study](https://www.frontiersin.org/journals/medical-technology/articles/10.3389/fmedt.2024.1436034/full) | An under-mattress sheet captures mechanical signals without a body-worn sensor. | A bedside pod relays observations for cloud processing and ward monitoring. | Bed-based capture avoids wearing a sensor. Our design targets feedback while the person moves around the home. |
| [VitalConnect VitalPatch](https://vitalconnect.com/remote-patient-monitoring/) | An [adhesive wireless patch](https://vitalconnect.com/patients/faqs/) captures physiological and activity data. | Remote monitoring includes heart rate, respiration and configurable notifications. | A wearable can support monitoring away from a bed. We also want to test patient input and local prompts on the same unit. |
| **VitaGuard Health · HC-03 prototype** | A strapped enclosure with physical controls. The demo currently reads simulated samples. | The replay explains when learning pauses. Haptic rechecks, offline acknowledgment and assigned review remain design targets. | A custom build gives us control over event timing and feedback, with extra work to validate comfort, accuracy and battery life. |

This comparison describes design choices. It does not establish feature exclusivity, relative accuracy or clinical superiority.

</details>

## Patient and clinician views

[Open PulseCare](https://pulsecare-2.ai.studio/) · [Explore the proposed review workflow](docs/portals.md)

### Doctor dashboard · PulseCare

The **My Patients** view compares observed heart rate with trusted and adaptive baselines. The table below the charts shows which awake and sleep baselines have stopped updating and why.

[![PulseCare doctor dashboard showing heart rate trends, NEWS2 and frozen baselines for a simulated patient](docs/assets/pulsecare-clinician.webp)](docs/assets/pulsecare-clinician.webp)

*Simulated patient data · [View the full-size dashboard](docs/assets/pulsecare-clinician.webp)*

### Patient dashboard · Design concept

[![Proposed patient overview with a pending recheck](docs/assets/patient-overview.png)](docs/assets/patient-overview.png)

A proposed recheck would carry the original reading, measurement quality, repeat result and reviewer response. A separate offline reminder would record acknowledgment without assuming a dose was taken. The recovery timeline would show these events alongside symptoms, activity and gaps in observation.

## Research and validation

Ward research on vital-sign trends motivates comparing trajectories. Statistical process control motivates testing accumulated deviations. Neither establishes how this system would perform at home. [Annotated research and data sources](docs/references.md) explain those boundaries.

[Four automated checks](replay.test.js) cover stable adaptation, freeze before review, missing contact and the contribution of the fixed reference. The team’s earlier synthetic stress exercise also exposed a weakness worth investigating — learning paused even in the stable control. [Validation plan and failure cases](docs/validation.md) separate those observations from reproducible software tests.

## Next steps

1. **Make each decision reproducible.** Add timestamped fixtures, quality flags, separate rest profiles and versioned reference changes. Measure false freezes on stable controls.
2. **Close the review workflow.** Test clinician assignment, independent safety handling, rechecks and an auditable outcome for every review.
3. **Test offline care.** Verify device timing, reminder delivery, interrupted connections and duplicate suppression on the bench.
4. **Evaluate before expanding.** Compare methods on held-out streams. Gate additional sensors, models and 3D presentation on measurement and usability evidence.

[Implementation inventory and release limits](docs/limitations.md) · [Test runs](https://github.com/sandy1472006/vitaguard-health/actions) · [Challenge brief](https://techfiesta.pict.edu/problem-statements)

**Team VitaGuard** · Educational engineering prototype for HC-03. Use synthetic data only. This prototype has no clinical validation and must not be used for patient care or emergencies.
