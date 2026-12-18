import { jsPDF } from 'jspdf';

export interface PdfReadingRow {
  heartRate: number;
  spo2: number;
  bodyTemperature: number;
  respiratoryRate?: number | null;
  systolicBp: number;
  diastolicBp: number;
  steps: number;
  news2Score?: number;
  dataStatus?: string;
  sleepContext?: string;
  sensorSource?: string;
  overallStatus: string;
  isSimulated: boolean;
  recordedAt: string;
}

export interface PdfAlertRow {
  parameterName: string;
  recordedValue: string;
  severity: string;
  alertCategory?: string;
  status: string;
  acknowledgementStatus?: string;
  trustedBaselineSnapshot?: string | null;
  doctorRemarks?: string | null;
  createdAt: string;
}

export interface PdfNoteRow {
  doctorName: string;
  note: string;
  followUpAction?: string | null;
  createdAt: string;
}

export interface PdfBaselineRow {
  anchorType: string;
  parameterName: string;
  trustedMean: number;
  adaptiveMean: number;
  isFrozen: boolean;
}

export function exportPatientHealthPdf(params: {
  patientName: string;
  age?: number | null;
  gender?: string | null;
  healthStatus: string;
  doctorName?: string | null;
  rangeLabel: string;
  readings: PdfReadingRow[];
  alerts: PdfAlertRow[];
  notes: PdfNoteRow[];
  baselines?: PdfBaselineRow[];
}) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const margin = 44;
  let y = 52;

  const ensureSpace = (needed: number) => {
    if (y + needed > 780) {
      doc.addPage();
      y = 52;
    }
  };

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(52, 58, 64);
  doc.text('PulseCare · VitaGuard Clinical Monitoring Report', margin, y);
  y += 20;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(108, 117, 125);
  doc.text(
    `Generated: ${new Date().toLocaleString()}   ·   Range: ${params.rangeLabel}`,
    margin,
    y,
  );
  y += 18;

  doc.setDrawColor(220, 224, 220);
  doc.line(margin, y, 550, y);
  y += 18;

  // Patient Summary
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(52, 58, 64);
  doc.text('Patient Profile', margin, y);
  y += 16;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`Name: ${params.patientName}`, margin, y);
  doc.text(
    `Age / Gender: ${params.age ?? 'N/A'} / ${params.gender ?? 'N/A'}`,
    margin + 240,
    y,
  );
  y += 15;
  doc.text(`Current Status: ${params.healthStatus.toUpperCase()}`, margin, y);
  doc.text(`Assigned Clinician: ${params.doctorName ?? 'Not assigned'}`, margin + 240, y);
  y += 22;

  // Aggregate Vitals & NEWS2
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Vital & Clinical Decision Summary', margin, y);
  y += 16;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);

  const validReadings = params.readings.filter((r) => r.dataStatus !== 'MISSING' && r.heartRate > 0);
  if (validReadings.length === 0) {
    doc.text('No valid telemetry readings in the selected date range.', margin, y);
    y += 20;
  } else {
    const avgHr = Math.round(validReadings.reduce((s, r) => s + r.heartRate, 0) / validReadings.length);
    const avgSpo2 = (validReadings.reduce((s, r) => s + r.spo2, 0) / validReadings.length).toFixed(1);
    const avgTemp = (validReadings.reduce((s, r) => s + r.bodyTemperature, 0) / validReadings.length).toFixed(1);
    const avgSys = Math.round(validReadings.reduce((s, r) => s + r.systolicBp, 0) / validReadings.length);
    const avgDia = Math.round(validReadings.reduce((s, r) => s + r.diastolicBp, 0) / validReadings.length);
    const maxNews2 = Math.max(...validReadings.map((r) => r.news2Score ?? 0));
    const goodPct = Math.round(
      (params.readings.filter((r) => (r.dataStatus ?? 'GOOD') === 'GOOD').length / params.readings.length) * 100,
    );
    const hasSim = params.readings.some((r) => r.isSimulated);

    doc.text(
      `Total Readings: ${params.readings.length} (${goodPct}% GOOD quality · Peak NEWS2=${maxNews2})${hasSim ? ' · DEMO DATA' : ''}`,
      margin,
      y,
    );
    y += 15;
    doc.text(
      `Avg HR: ${avgHr} BPM   ·   Avg SpO2: ${avgSpo2}%   ·   Avg Temp: ${avgTemp} °C   ·   Avg BP: ${avgSys}/${avgDia} mmHg`,
      margin,
      y,
    );
    y += 22;
  }

  // Protected Baseline Summary
  if (params.baselines && params.baselines.length > 0) {
    ensureSpace(80);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text('Protected Dual-Anchor Baselines (Trusted vs Adaptive)', margin, y);
    y += 16;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    for (const b of params.baselines.slice(0, 8)) {
      ensureSpace(15);
      doc.text(
        `${b.anchorType} · ${b.parameterName}: Trusted=${b.trustedMean} | Adaptive=${b.adaptiveMean}${b.isFrozen ? ' [FROZEN]' : ''}`,
        margin,
        y,
      );
      y += 13;
    }
    y += 12;
  }

  // Recent Readings Table
  ensureSpace(90);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Recent Telemetry Readings (Latest 12)', margin, y);
  y += 16;

  doc.setFontSize(8.5);
  doc.setTextColor(80, 86, 92);
  doc.text('Timestamp', margin, y);
  doc.text('HR', margin + 135, y);
  doc.text('SpO2', margin + 180, y);
  doc.text('Temp', margin + 225, y);
  doc.text('BP', margin + 275, y);
  doc.text('NEWS2', margin + 330, y);
  doc.text('Quality', margin + 375, y);
  doc.text('Source', margin + 435, y);
  y += 12;

  doc.setFont('helvetica', 'normal');
  for (const r of params.readings.slice(-12).reverse()) {
    ensureSpace(16);
    doc.text(new Date(r.recordedAt).toLocaleString(), margin, y);
    doc.text(`${r.heartRate} bpm`, margin + 135, y);
    doc.text(`${r.spo2}%`, margin + 180, y);
    doc.text(`${r.bodyTemperature} °C`, margin + 225, y);
    doc.text(`${r.systolicBp}/${r.diastolicBp}`, margin + 275, y);
    doc.text(`${r.news2Score ?? 0}`, margin + 330, y);
    doc.text(`${r.dataStatus ?? 'GOOD'}`, margin + 375, y);
    doc.text(r.isSimulated ? 'DEMO' : r.sensorSource ?? 'Hardware', margin + 435, y);
    y += 14;
  }
  y += 14;

  // Alerts
  ensureSpace(70);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(52, 58, 64);
  doc.text('Detected Alerts & Clinical Review History', margin, y);
  y += 16;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  if (params.alerts.length === 0) {
    doc.text('No abnormal alerts recorded.', margin, y);
    y += 18;
  } else {
    for (const a of params.alerts.slice(0, 12)) {
      ensureSpace(34);
      doc.text(
        `[${a.alertCategory ?? a.severity.toUpperCase()} · ${a.status}] ${a.parameterName}: ${a.recordedValue} (${new Date(a.createdAt).toLocaleString()})`,
        margin,
        y,
      );
      y += 13;
      if (a.doctorRemarks) {
        doc.setTextColor(95, 105, 115);
        doc.text(`   Doctor Remarks: ${a.doctorRemarks}`, margin, y);
        doc.setTextColor(52, 58, 64);
        y += 13;
      }
    }
  }
  y += 12;

  // Clinical Notes
  ensureSpace(70);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Clinician Follow-Up Notes', margin, y);
  y += 16;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);

  if (params.notes.length === 0) {
    doc.text('No clinician notes recorded yet.', margin, y);
    y += 18;
  } else {
    for (const n of params.notes.slice(0, 8)) {
      ensureSpace(28);
      const line = `${new Date(n.createdAt).toLocaleDateString()} · ${n.doctorName}: ${n.note}`;
      const wrapped = doc.splitTextToSize(line, 500) as string[];
      doc.text(wrapped, margin, y);
      y += wrapped.length * 13 + 4;
    }
  }

  ensureSpace(50);
  y += 12;
  doc.setDrawColor(220, 224, 220);
  doc.line(margin, y, 550, y);
  y += 14;
  doc.setFontSize(8.5);
  doc.setTextColor(120, 128, 136);
  const disclaimer = doc.splitTextToSize(
    'Important Notice: VitaGuard / PulseCare NEWS2 scores and thresholds are clinical decision-support demonstration settings and do not diagnose medical conditions. Seek qualified medical care if readings appear concerning.',
    500,
  ) as string[];
  doc.text(disclaimer, margin, y);

  const safeName = params.patientName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  doc.save(`vitaguard-pulsecare-report-${safeName}.pdf`);
}

export interface PdfMedicationPrescriptionRow {
  name: string;
  dosage: string;
  frequencyLabel: string;
  timesLabel: string;
  startDateLabel: string;
  endDateLabel: string;
  statusLabel: string;
  doctorName?: string | null;
  instructions?: string | null;
}

export interface PdfMedicationHistoryRow {
  dateLabel: string;
  timeLabel: string;
  medicationName: string;
  dosage: string;
  status: string;
}

export function exportMedicationReportPdf(params: {
  patientName: string;
  patientEmail?: string | null;
  age?: number | null;
  gender?: string | null;
  doctorName?: string | null;
  rangeLabel: string;
  activePrescriptions: number;
  discontinuedPrescriptions: number;
  totalScheduled: number;
  acknowledged: number;
  missed: number;
  pending: number;
  adherenceRate: number | null;
  prescriptions: PdfMedicationPrescriptionRow[];
  history: PdfMedicationHistoryRow[];
}) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const margin = 44;
  let y = 52;

  const ensureSpace = (needed: number) => {
    if (y + needed > 780) {
      doc.addPage();
      y = 52;
    }
  };

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(25, 50, 77); // #19324D
  doc.text('VitaGuard Health · Medication Adherence Report', margin, y);
  y += 20;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(100, 116, 139); // #64748B
  doc.text(
    `Generated: ${new Date().toLocaleString()}   ·   Window: ${params.rangeLabel}`,
    margin,
    y,
  );
  y += 18;

  doc.setDrawColor(220, 214, 236);
  doc.line(margin, y, 550, y);
  y += 18;

  // Patient Details
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(36, 59, 83); // #243B53
  doc.text('Patient Details', margin, y);
  y += 16;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105); // #475569
  doc.text(`Name: ${params.patientName}`, margin, y);
  doc.text(`Age / Gender: ${params.age ?? 'N/A'} / ${params.gender ?? 'N/A'}`, margin + 250, y);
  y += 15;
  if (params.patientEmail) {
    doc.text(`Email: ${params.patientEmail}`, margin, y);
  }
  doc.text(`Clinician: ${params.doctorName ?? 'Assigned Clinician'}`, margin + 250, y);
  y += 22;

  // Summary Metrics
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(36, 59, 83);
  doc.text('Reminder & Acknowledgment Summary', margin, y);
  y += 16;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Active Prescriptions: ${params.activePrescriptions}   ·   Discontinued: ${params.discontinuedPrescriptions}   ·   Adherence Rate: ${
      params.adherenceRate === null ? 'N/A' : `${params.adherenceRate}%`
    }`,
    margin,
    y,
  );
  y += 15;
  doc.text(
    `Total Scheduled: ${params.totalScheduled}   ·   Acknowledged: ${params.acknowledged}   ·   Missed: ${params.missed}   ·   Pending: ${params.pending}`,
    margin,
    y,
  );
  y += 22;

  // Prescriptions
  ensureSpace(70);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(36, 59, 83);
  doc.text('Prescriptions', margin, y);
  y += 16;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  if (params.prescriptions.length === 0) {
    doc.text('No prescriptions recorded for this patient.', margin, y);
    y += 18;
  } else {
    for (const rx of params.prescriptions) {
      ensureSpace(34);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(25, 50, 77);
      doc.text(
        `${rx.name} (${rx.dosage}) — ${rx.statusLabel}`,
        margin,
        y,
      );
      y += 13;
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(71, 85, 105);
      const detailLine = `${rx.frequencyLabel} · Timings: ${rx.timesLabel} · ${rx.startDateLabel} to ${rx.endDateLabel}${
        rx.doctorName ? ` · Prescribed by ${rx.doctorName}` : ''
      }`;
      const wrappedDetail = doc.splitTextToSize(detailLine, 500) as string[];
      doc.text(wrappedDetail, margin, y);
      y += wrappedDetail.length * 12;
      if (rx.instructions) {
        doc.setTextColor(100, 116, 139);
        const wrappedInst = doc.splitTextToSize(`Instructions: ${rx.instructions}`, 490) as string[];
        doc.text(wrappedInst, margin + 8, y);
        y += wrappedInst.length * 12;
      }
      y += 6;
    }
  }
  y += 10;

  // Acknowledgment History
  ensureSpace(80);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(36, 59, 83);
  doc.text('Medication Adherence History (Latest 40)', margin, y);
  y += 16;

  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85); // #334155
  doc.text('Date', margin, y);
  doc.text('Time', margin + 80, y);
  doc.text('Medicine', margin + 145, y);
  doc.text('Dosage', margin + 320, y);
  doc.text('Status', margin + 415, y);
  y += 12;

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  if (params.history.length === 0) {
    doc.text('No scheduled reminder history in this window.', margin, y);
    y += 16;
  } else {
    for (const row of params.history.slice(0, 40)) {
      ensureSpace(15);
      doc.text(row.dateLabel, margin, y);
      doc.text(row.timeLabel, margin + 80, y);
      doc.text(row.medicationName.slice(0, 30), margin + 145, y);
      doc.text(row.dosage.slice(0, 16), margin + 320, y);
      if (row.status === 'Acknowledged') doc.setTextColor(22, 101, 52);
      else if (row.status === 'Missed') doc.setTextColor(153, 27, 27);
      else doc.setTextColor(146, 64, 14);
      doc.text(row.status, margin + 415, y);
      doc.setTextColor(71, 85, 105);
      y += 13;
    }
  }

  ensureSpace(50);
  y += 14;
  doc.setDrawColor(220, 214, 236);
  doc.line(margin, y, 550, y);
  y += 14;
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  const disclaimer = doc.splitTextToSize(
    'Safety Notice: A reminder acknowledgment records that the patient confirmed the reminder; it does not prove that the medication was consumed. VitaGuard Health does not generate diagnoses or recommend medication changes.',
    500,
  ) as string[];
  doc.text(disclaimer, margin, y);

  const safeName = params.patientName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  doc.save(`vitaguard-medication-report-${safeName}.pdf`);
}
