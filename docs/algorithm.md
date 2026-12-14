[VitaGuard Health](../README.md) / Signal processing

# Learning from a changing signal

## What runs today

[replay(values, anchor)](../engine.js) initializes the baseline to the anchor and the streak to zero. Each call returns one frame per observation. The display counts from one, while the frame index starts at zero.

For a present sample define $g_t=1$ when both absolute differences are below their respective limits of 2 and 3. Otherwise $g_t=0$. A missing value is specifically JavaScript `null`. Skip arithmetic on that input.

$$
m_t = \begin{cases}
0.8m_{t-1}+0.2x_t & g_t=1 \\
m_{t-1} & g_t=0
\end{cases}
$$

| Sample in Gradual drift | Input | Previous average | Average after decision | Streak | Display |
| --- | ---: | ---: | ---: | ---: | --- |
| 6 | 2 | 0.328 | 0.6624 | 0 | Tracking |
| 7 | 3 | 0.6624 | 0.6624 | 1 | Watching |
| 8 | 4 | 0.6624 | 0.6624 | 2 | Watching |
| 9 | 5 | 0.6624 | 0.6624 | 3 | Review trend |

At sample 7 the moving difference is 2.3376 and the fixed difference is 3. Both reject the update. The interface rounds to two decimals. The engine keeps full JavaScript number precision.

**Counterexample.** With anchor zero, `[4, -4, 4]` also produces *Review trend*. The streak counts magnitude without direction. A subsequent accepted sample resets it. There is no retained alert lifecycle or permanent freeze.

## Proposed context-aware engine

The following specification remains outside the running demo. Its parameters require independent calibration.

### 1 · Separate context from reference type

Each patient, metric and eligible context gets **two references**. Awake rest and sleep rest therefore need four centers per metric. The trusted center changes only under versioned review. The adaptive center follows eligible observations within bounds. Inactivity alone is insufficient evidence of sleep. Active, recovery and unknown periods hold resting updates.

For an eligible calibration window $X$, use a metric-specific positive scale floor $\varepsilon$.

$$
b=\operatorname{median}(X),\qquad s_0=\max\left(1.4826\,\operatorname{median}_{x\in X}|x-b|,\varepsilon\right)
$$

A constant window yields a zero median absolute deviation. The floor prevents division by zero. Calibration still needs enough valid samples. Discharge readings remain provisional.

### 2 · Compare before updating

Compute two residuals from the **previous** state. Keep an independently versioned positive scale $s$ for the adaptive reference.

$$
z_b=\frac{x_t-b}{s_0},\qquad z_m=\frac{x_t-m_{t-1}}{s}
$$

For each residual $z$ maintain a positive and negative cumulative sum, initially zero. The allowance $k$ controls how much evidence accumulates.

$$
C_t^+=\max(0,C_{t-1}^+ + z-k),\qquad C_t^-=\max(0,C_{t-1}^- - z-k)
$$

This yields four accumulators per eligible context. A persistent shift can remain visible against the trusted reference even if the moving residual shrinks. Flag gaps explicitly and define reset behavior before evaluating long interruptions.

### 3 · Gate and bound the update

Evaluate freeze and review evidence separately, with $h_{\mathrm{freeze}} < h_{\mathrm{alert}}$. On a freeze, hold the previous value. For an eligible update, constrain movement around the trusted center.

$$
m_t=\operatorname{clip}\left(m_{t-1}+\alpha(x_t-m_{t-1}),b-\Delta_{\max},b+\Delta_{\max}\right)
$$

| State | Required action |
| --- | --- |
| Calibrating | Collect valid observations. Report unavailable references. |
| Adapting | Evaluate both residuals before any change. |
| Frozen | Preserve evidence and the prior checkpoint. Record the trigger. |
| Reopening | Require sustained eligible context and documented clearance. |
| Rebaseline pending | Obtain authorized review of a lasting change. Version the replacement. |

Rollback restores a reviewed reference checkpoint while retaining measurements, decisions and prior versions. Independent safety review and SOS remain available in every proposed state.

![Earlier constructed example of an adaptive line following a ramp and a protected line holding](assets/baseline-ramp.png)

*Historical illustration from the design dossier. The current replay does not implement the rollback depicted here.*

### 4 · Estimate rate on capture time

For valid pairs of capture time $u_i$ and value $x_i$, use the least-squares slope only when timing and coverage are adequate and the denominator is positive.

$$
\hat{\beta}=\frac{\sum_i (u_i-\bar u)(x_i-\bar x)}{\sum_i (u_i-\bar u)^2}
$$

![Two illustrative increases of ten beats per minute over two versus ten minutes](assets/rate-of-change.png)

The same 10 BPM rise over two or ten minutes gives slopes of 5 or 1 BPM per minute. Neither slope determines urgency alone. Compare activity, artifacts and persistence, and align corroborating channels by capture time. Arrival times after a reconnect can compress hours into seconds.

[Evaluation protocol](validation.md) · [Methods and sources](references.md)
