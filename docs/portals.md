[VitaGuard Health](../README.md) / Product design

# A recheck through three roles

**Design gallery.** The doctor dashboard shows a PulseCare simulation. The other images illustrate proposed designs. Example identities, dates, measurements, alert counts and medication text are illustrative. Earlier navigation and sample numbers may conflict. The written design below takes precedence. [See the running replay instead](validation.md).

## Patient · five destinations

![Concept for the patient overview with freshness, recheck request and example reading cards](assets/patient-overview.png)

| Destination | Patient question | Proposed interaction |
| --- | --- | --- |
| Overview | What needs attention now? | Show freshness, quality, next reminder, pending recheck and SOS access. |
| Baselines & Trends | What changed since discharge? | Compare eligible resting measurements with both references. Preserve gaps. |
| Medication & Symptoms | What is scheduled and how do I feel? | Read the prescribed calendar, acknowledge a reminder and timestamp a symptom. |
| Environment & Rechecks | Why repeat a measurement? | Show the reason, submit a repeat and track review. Keep exposure advice separate. |
| My Doctor | Who is following up? | Identify the assigned clinician and show feedback or a contact route. |

![Concept for contextual baseline history, with example values and earlier navigation](assets/patient-baselines.png)

*Trends concept · Pair the trace with readable messages such as “No recent reading” or “Recheck requested.” Keep statistical detail optional. Show activity, symptoms and missed intervals instead of inventing a recovery percentage.*

## Clinician · queue, evidence and care

### Doctor dashboard · PulseCare

[![My Patients view with heart rate trends, NEWS2 and separate awake and sleep baselines](assets/pulsecare-clinician.webp)](assets/pulsecare-clinician.webp)

*Simulation · The orange line shows observed heart rate. The green and blue dashed lines show the trusted and adaptive references. The table identifies which baselines have frozen.*

### Proposed review workflow

[View the original queue concept](assets/doctor-command-center.png)

1. **Command Center** orders assigned cases by review priority and distinguishes device faults from physiological evidence. Home monitoring does not need ward room labels.
2. **Patient Evidence** explains why learning paused. Display previous references, capture time, contact quality, context, exposure, recent symptoms and repeat measurements. Record review separately from resolution.
3. **Medication & Care** records an existing prescription and tracks schedule delivery, individual reminders and acknowledgments.

[View the original patient evidence concept](assets/doctor-patient-view.png)

*Evidence concept · An original reading and its repeat remain linked even if the repeat is within the personal reference. A negative symptom report alone should never close an urgent review.*

![Illustrative schedule editor, calendar and acknowledgment history](assets/medication-calendar.png)

*Calendar concept · The pictured regimen is fictional. The project provides no medication or dosing advice.*

### Offline reminder design

Store medicine label, displayed dose, frequency, local times, time zone, inclusive start and end dates and schedule version. A saved schedule awaits device confirmation. A device with reliable power and clock can then queue responses offline. Show an unanswered occurrence as unconfirmed. Acknowledgment does not prove ingestion.

Proposed haptics use two short pulses for a reminder, three for recheck, short–long–short for an advisory and a distinct repeated pattern for priority events. Test recognition and provide visual alternatives. Keep the SOS action separate.

## Administration and demo isolation

An administrator would see an overview and manage users, care assignments and device assignments. Record changes in an audit log. The service must restrict patients to their own records and clinicians to authorized assignments. A role selector must never grant access on its own.

![Generated simulation lab layout with unmeasured placeholder metrics](assets/simulation-lab.png)

*Research-only concept · All comparison values here are placeholders. Separate simulation controls and identities from real care workflows. The current app is a standalone replay.*

[System architecture](architecture.md) · [Proposed endpoints](api.md)
