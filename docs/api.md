[VitaGuard Health](../README.md) / Interfaces

# Data contracts and reconnect behavior

## Current JavaScript interface

Call `replay(values, anchor = 0)` with the bundled arrays of finite numbers or `null`. The function makes no schema checks. Pass only prepared synthetic inputs. Each returned frame contains `index`, `value`, `baseline`, `held`, `streak` and `status`. The index starts at zero. The optional anchor initializes both references.

From the repository root with Node.js installed, inspect the ninth drift frame.

```sh
node -e "const e=require('./engine.js'); console.log(e.replay(e.scenarios.drift)[8])"
```

Expected fields include `value: 5`, `held: true`, `streak: 3` and `status: 'Review trend'`. There is **no HTTP API** in the current build.

## Proposed observation envelope

This fictional gateway event illustrates uncertain time. No importer consumes this JSON today.

```json
{
  "schema_version": 1,
  "event_id": "demo-event-001",
  "device_id": "VG-DEMO-01",
  "boot_id": "session-01",
  "sequence": 42,
  "patient_id": "P-DEMO-01",
  "capture_utc": null,
  "received_utc": "2026-12-14T10:00:00Z",
  "uptime_ms": 120000,
  "clock_synced": false,
  "metric": "heart_rate",
  "value": 74,
  "unit": "bpm",
  "source": "simulation",
  "quality_flags": ["capture_time_unknown"]
}
```

Validate assignment independently of the submitted patient identifier. Preserve device, simulation, manual and authorized replay provenance. With unknown capture time, retain the event and exclude it from timed slope estimates until a defensible time anchor exists.

## Proposed service surface

| Action | Candidate route | Required behavior |
| --- | --- | --- |
| Submit readings | `POST /observations` | Validate metric, unit and source. Commit before acknowledgment. |
| Recover queued data | `POST /device/sync` | Return committed identifiers and unresolved gaps. |
| Explain a decision | `GET /patients/{id}/evidence` | Authorize assignment. Include source, quality, reference version and reason. |
| Request a repeat | `POST /patients/{id}/rechecks` | Link the original event, request and response. |
| Record review | `POST /alerts/{id}/ack` | Record actor and time separately from resolution. |
| Schedule care | `POST /medication/schedules` | Require clinician authorization and version checks. |
| Record reminder response | `POST /medication/ack` | Deduplicate by schedule version and occurrence. |
| Replay a study | `POST /simulation/runs` | Isolate synthetic data and save seed, algorithm and config. |

## Failure sequence to test

1. A device buffers event 42 in a bounded queue and submits it. The service commits it, but its acknowledgment is lost.
2. On reconnect, the device retries the same device, boot and sequence tuple. The service returns the original receipt without repeating the review or reminder.
3. A different payload using the same identity should be quarantined for inspection. A reboot changes the boot identifier.
4. Show pending count, battery, last successful sync and uncertain times. Distinguish local SOS activation, gateway receipt, service receipt and human acknowledgment.
5. Exercise capacity and power loss. Document which events can be evicted, protect priority events and record any losses.

[Validation targets](validation.md) · [Device boundary](hardware.md)
