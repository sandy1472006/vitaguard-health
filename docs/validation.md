[VitaGuard Health](../README.md) / Verification

# What has been tested?

## Reproduce the software checks

The review used the code at [b05efe5](https://github.com/sandy1472006/vitaguard-health/commit/b05efe54d0d9148fad7ca3de9d051d780c0ab59d). From the repository root, run the following in a POSIX shell.

```sh
node --test
node chart.js | diff - drift.svg
```

The four [Node tests](../replay.test.js) passed during the documentation audit. The second command produced no difference. [GitHub Actions](../.github/workflows/test.yml) runs the Node tests only. The comparison checks chart consistency separately.

| Test | Observable behavior | Boundary |
| --- | --- | --- |
| Stable fixture | No hold, second average equals 0.2 | One sequence of twelve values |
| Gradual drift | Watching twice before review, held average unchanged | Absolute deviations only |
| Missing contact | A null breaks a streak and an accepted value reopens learning | No signal-quality estimator |
| Slow approach | Fixed comparison rejects a value the moving comparison would accept | Constructed sequence, no physiological units |

## Working screenshots

Captured from the repository’s local HTML in Qt WebEngine. These are real application screens using synthetic data.

| Stable signal · sample 12 | Contact loss · sample 8 |
| --- | --- |
| ![Working replay with a moving baseline and Tracking status](assets/replay-stable.png) | ![Working replay showing a contact gap and Check contact status](assets/replay-contact.png) |

Select **Contact loss** and advance to sample 9. The trace should resume without joining the missing values. On **Gradual drift**, compare samples 7 and 9 to see learning pause before review.

![Working drift replay at sample 12 showing the held reference below the signal](assets/replay-drift.png)

## An earlier failure worth retaining

![Historical synthetic stress exercise comparing a noisy stable control with a ramp](assets/noisy-context-test.png)

*Historical team artifact · The reported stable control experienced false freezes. The study generator, raw logs and configuration are absent here. This plot is not a benchmark of the current JavaScript code.*

The dossier describes seed 42, three calibration days, seven evaluation days, five-minute intervals, Gaussian noise with standard deviation 2 BPM, a daily wave of amplitude 6 BPM and simulated sleep from 22:00 to 06:00. The comparison added a 1 BPM/day ramp. The notes list an allowance of 0.8, freeze threshold 12, update weight 0.05, a bound of 1.5 reference scales and no reopening.

A rest bucket can still contain substantial within-day variation. Repeat the stable control before tuning on decline. Preserve false freezes, time spent frozen and recovery behavior alongside successful detections.

## Proposed evaluation protocol

1. **Lock inputs.** Generate 200 synthetic profiles over 14 days with 288 windows per day, or 806,400 planned windows. Separate development and held-out profiles before tuning. Save seed, generator, configuration, commit and event labels.
2. **Specify events in advance.** Define onset, observation horizon, allowed lead window, late detection, refractory period and one-to-one event matching. Count missed episodes even when coverage is poor. Record abstentions.
3. **Compare identical streams.** Evaluate fixed limits, unrestricted EWMA, single protected reference, two protected references and the context-aware variant. Include NEWS2 only when its inputs and setting are appropriate. Match sensitivity on development data and lock settings.
4. **Challenge the design.** Include exercise and recovery, circadian noise, wrong sleep labels, missing windows, sensor artifacts, gradual and abrupt drift, unwell calibration, legitimate rebaseline and exposure confounding. Remove one mechanism at a time.
5. **Report uncertainty.** Report event sensitivity as detected labeled episodes divided by all labeled episodes. Precision is matched alerts divided by all alerts. Count false alerts, rechecks and false freezes per patient-day. Report onset minus alert time with sign, missed cases, baseline displacement, reopening latency and valid coverage. Use patient-level resampling for intervals and flag undefined denominators.
6. **Test operations separately.** Target 100 controlled reconnect cycles within queue capacity. Interrupt before and after acknowledgment. Count missing or duplicate events, clock error, schedule expiry failures and remote SOS receipts. Include rejected cross-patient reads and writes.

These are proposed experiments. Neither a completed cohort study nor clinical performance has been demonstrated.

[Algorithm](algorithm.md) · [Current limits](limitations.md) · [Data sources](references.md)
