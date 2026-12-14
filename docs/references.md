[VitaGuard Health](../README.md) / Reading list

# Research and provenance

| Source | How it informs this design | What it cannot establish |
| --- | --- | --- |
| [TechFiesta 2027 · Healthcare HC-03](https://techfiesta.pict.edu/problem-statements) | Remote monitoring, simulated streams and meaningful deviations | Completion of every organizer capability |
| [Churpek et al. · The value of vital sign trends for detecting clinical deterioration on the wards](https://pubmed.ncbi.nlm.nih.gov/26898412/) | Motivates comparing trend features with snapshot methods | Effectiveness of this prototype in post-discharge homes |
| [NIST · CUSUM control charts](https://www.itl.nist.gov/div898/handbook/pmc/section3/pmc323.htm) | Provides the statistical background for accumulating small departures | Clinical cutoffs, learning bounds or acceptable false-alarm rates |
| [Royal College of Physicians · NEWS2](https://www.rcp.ac.uk/resources/national-early-warning-score-news-2/) | Defines a possible independent comparison when complete inputs and appropriate oversight exist | A score inferred from an incomplete wearable signal |
| [FDA · Pulse Oximeter Basics](https://www.fda.gov/consumers/consumer-updates/pulse-oximeter-basics) | Motivates checking reading quality and limitations of optical estimates | Accuracy of the original upper-arm assembly |
| [PhysioNet · BIDMC PPG and Respiration Dataset v1.0.0](https://physionet.org/content/bidmc/1.0.0/) | Candidate signal-processing research resource, subject to dataset terms and attribution | A home recovery cohort or evidence that these files were used here |
| [Original VitaGuard repository](https://github.com/sandy1472006/VitaGuard) | Physical prototype history and documentation reference | Healthcare firmware availability, clinical validation or automatic reuse rights |

## Interpretation rules

A future NEWS2 comparison would require respiratory rate, oxygen saturation, supplemental oxygen status, systolic pressure, pulse, temperature and consciousness or new confusion. Use the official framework and qualified oversight. Never fill missing values with presumed normal readings or substitute skin temperature. The replay does not calculate NEWS2.

Personal baselines, moving averages and cumulative sums are established ideas. The proposed contribution is to test whether separately governed references, quality checks, review feedback and recoverable device events work together under the same evaluation protocol.

## Image provenance

Team VitaGuard supplied the two original hardware photographs, the architecture illustration, the historical plots and generated dashboard studies in its 14 December 2026 design dossier. The current interface captures were made from [index.html](../index.html). [chart.js](../chart.js) regenerates the root banner. The earlier promotional hero was omitted because its cardiac and life-saving claims exceed this evidence.
