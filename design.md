# How the replay works

[Back to the walkthrough](README.md)

The fixed reference stays at the starting value. The adaptive reference moves 20% of the distance toward each accepted sample. Both start at zero in this example.

```mermaid
flowchart TD
    A[Next sample] --> B{Value present?}
    B -->|No| C[Hold baseline and reset streak]
    B -->|Yes| D{Close to both references?}
    D -->|Yes| E[Update baseline and reset streak]
    D -->|No| F[Freeze baseline and count deviation]
    F --> G{Three in a row?}
    G -->|Yes| H[Show review reason]
    G -->|No| I[Keep watching]
```

A sample must be less than two units from the adaptive reference and less than three from the fixed reference to qualify for learning. These constants illustrate software behavior only.

### Why keep both?

In the fourth test, twenty ones followed by twenty twos move the adaptive reference close to two. A three would pass the adaptive comparison alone. The fixed comparison blocks it. This test isolates the contribution of the second reference.

### Where this breaks

Three alternating high and low deviations also trigger review. A missing sample breaks the streak, and the next accepted sample clears the review state. The prototype has no persistent alert history. A real review workflow would need separate event records and acknowledgment.

### Proposed integration

1. Attach timestamps, units, device identity and quality flags to each reading. Reject duplicates and stale samples before updating state.
2. Maintain separate awake and sleep references per patient. Record which reference and signal contributed to a review.
3. Show clinicians the original series and missing intervals alongside optional symptom, medication and environmental context. Keep acknowledgment separate from signal recovery.
4. Test reconnects, motion artifacts and sustained drift against labeled sequences. Compare missed events, review frequency and time to detection with a fixed-reference system before making performance claims.
