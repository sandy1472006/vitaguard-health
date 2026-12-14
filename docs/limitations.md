[VitaGuard Health](../README.md) / Evidence register

# Implementation inventory and release boundaries

The [audited source revision](https://github.com/sandy1472006/vitaguard-health/commit/b05efe54d0d9148fad7ca3de9d051d780c0ab59d) contains a static demo, a deterministic engine, chart generation, tests and documentation.

| Evidence | Scope |
| --- | --- |
| Implemented and tested | [Engine](../engine.js), [four tests](../replay.test.js), generated banner comparison |
| Implemented and visually checked | [Local replay](../index.html), three cases, contact recovery and review transition |
| Untested | Full device/browser matrix, accessibility audit, malformed inputs and extended streams |
| Physical predecessor only | [Original enclosure and electronics](hardware.md) |
| Proposed | Multi-vital analytics, learning governance, clinical review, reminders, environment, authentication, APIs, persistence and gateway |
| Blocked pending evidence | Healthcare measurement accuracy, deployment, clinical outcomes and comparative performance |

## Known failure modes

- Index order supplies the entire time model. Twelve samples have no defined duration. A slope in BPM per minute cannot be inferred.
- Only `null` signals missing contact. Unsupported inputs such as `NaN` can corrupt the moving average. No external telemetry should be attached directly.
- Three alternating outliers can trigger review. One gap resets the streak. A later accepted value can clear the message with no acknowledgment.
- The reference starts at zero. Quality, scale, circadian state, calibration and patient identity are absent. No decision survives a reload.
- There are no live emergency services, notification delivery, authenticated accounts or clinician workflows. Do not use this demonstration for care.

## Release gates

Keep public examples synthetic. Before processing health data, establish consent, data minimization, retention, access control, transport protection, device authentication and log redaction. Test scope enforcement on the server, including revoked assignments. Keep credentials, private records and restricted datasets out of Git.

Confirm rights and event rules before transferring earlier firmware or distributing hardware designs. The project name and prototype lineage do not transfer a license from another repository. This documentation adds no license. Clinical thresholds, study approvals and hardware revision remain open decisions.

For any future claimed result, retain the source revision, test population, data provenance, configuration, exclusions, raw outputs and regeneration instructions. Keep generated artwork separate from captured screenshots.
