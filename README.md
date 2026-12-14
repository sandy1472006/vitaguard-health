![VitaGuard Health — synthetic readings rise while the adaptive baseline freezes at sample seven](drift.svg)

# Can a monitor learn the wrong “normal”?

A patient returns home after discharge. Their readings start to drift a little each day. If the monitor keeps adjusting its reference, the change can become harder to see. **VitaGuard Health tests a simple idea. Pause learning when a signal drifts, and show the reviewer why.**

**[Run the replay](#run-the-replay)** · **[Inspect the algorithm](engine.js)** · **[Explore the design](design.md)** · **[Read the tests](replay.test.js)**

## Run the replay

Select **Code → Download ZIP**, extract the archive, then open `index.html` locally in a browser. The demo runs offline without an account, device or installation.

### A 60-second walkthrough for judges

| Choose | Try this | Watch for |
| --- | --- | --- |
| Stable signal | Move the slider from 1 to 6 | The amber baseline follows small changes. |
| Gradual drift | Compare samples 6, 7 and 9 | Learning freezes at 7. The third consecutive deviation triggers review at 9. |
| Contact loss | Advance from 8 to 9 | The gap stays visible. Learning resumes when a usable sample returns. |

The green trace shows invented, unitless values. The dotted line is the initial reference. The amber line shows what the algorithm has learned.

> **Prototype scope** · A single-signal simulation for TechFiesta ’27 HC-03. No real patients, clinical thresholds, diagnoses, external alerts or medical performance claims.

## What the team is building

The proposed system connects a wearable to patient and clinician views. A reviewer should be able to trace an alert back to the readings, their quality and the moment the baseline stopped updating.

| Available here | Planned integration |
| --- | --- |
| Synthetic replay and missing-sample handling | Wearable ingestion and contact-quality checks |
| Fixed and adaptive references | Separate awake and sleep profiles, multiple vital signs |
| Local review state with an explanation | Clinician queue, patient follow-up and offline sync |

## Verify the prototype

With Node.js 22, run the following from the repository root. No packages are required.

```sh
node --test
```

After changing the drift example, regenerate the chart with `node chart.js > drift.svg` from a POSIX shell. Keep all examples synthetic and include a regression test for each change to the replay rules.
