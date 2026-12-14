[VitaGuard Health](../README.md) / Physical prototype

# From industrial cuff to experimental gateway

The team supplied both photographs from the [original VitaGuard project](https://github.com/sandy1472006/VitaGuard). They establish the form factor and assembly history. No healthcare firmware or measured sensor stream accompanies the replay.

![Original upper-arm enclosure viewed from different angles with straps, indicator and red button](assets/prototype-exterior.jpg)

*Exterior · The rectangular module sits on the upper arm. The photos do not establish signal quality at that site.*

![Back plate, sensor board, cabling and electronics within the opened enclosure](assets/prototype-internals.jpg)

*Interior · The board and wiring illustrate the available space. Identify the fitted revision before producing a wiring diagram.*

## Candidate hardware inventory

| Team records | Intended use | Check before integration |
| --- | --- | --- |
| ESP32 WROOM-32 | Sample collection, persistent queue and reminder timing | Board identity, firmware version, clock drift, restart behavior |
| MAX30102 | Optical waveform and experimental pulse or oxygen estimates | Fit, motion, optical contact, missing data and comparison with reference instruments |
| MLX90614 or DS18B20 | Temperature channel in different revisions | Identify the installed variant and measurement site. Do not substitute a surface reading for clinical temperature. |
| ADXL345 | Movement context | Compare with labeled activity. Stillness alone cannot confirm sleep. |
| MQ-9 | Exploratory gas response | Check exact variant, heater load, calibration and thermal behavior. Keep particulate and humidity channels separate. |
| RA-02 LoRa and gateway | Optional low-rate transfer | Verify regional radio settings, packet integrity and delivery receipts |
| Motor, indicator and SOS control | Local feedback and user input | Test recognition, accessibility, simultaneous events and battery effects |
| Earlier 2500 mAh cell, XL6009 and 3.3 V rail | Power design reference | Confirm fitted parts, protection, operating temperature and current under load |

**Channel boundary.** The demo uses no physical measurements. Respiratory rate and blood pressure require a separate validated source or an explicitly marked simulation. An optical channel alone supplies no ECG trace. The MQ-9 cannot supply PM2.5 readings.

## Bench evidence required

Record the unit identifier, firmware commit, reference instrument, setup, clock alignment and conditions. Collect paired measurements in rest and motion conditions, keep rejected windows and explain exclusions. Report bias, absolute error, agreement spread and coverage by condition.

Measure current during acquisition, radio transfer, motor use and disconnected buffering. Report measured runtime only after a defined discharge test. Confirm hardware reuse permissions and review device safety before any human evaluation.

[Connectivity requirements](api.md) · [Optical limitations and sources](references.md)
