export type MedicationFrequency =
  | 'daily'
  | 'twice_daily'
  | 'three_times_daily'
  | 'alternate_days'
  | 'weekly'
  | 'as_needed';

export type PrescriptionStatus = 'active' | 'paused' | 'completed' | 'discontinued';
export type ReminderStatus = 'Pending' | 'Acknowledged' | 'Missed';
export type ScheduleStatus = 'Active' | 'Paused' | 'Completed' | 'Discontinued';
export type RawMedicationStatus = 'acknowledged_self_reported' | 'missed' | 'pending';

export const PRESCRIPTION_STATUS_VALUES: readonly PrescriptionStatus[] = [
  'active',
  'paused',
  'completed',
  'discontinued',
] as const;

export interface FrequencyOption {
  value: MedicationFrequency;
  label: string;
  shortLabel: string;
  scheduleLabel: string;
  defaultTimes: string[];
}

export const FREQUENCY_VALUES: readonly MedicationFrequency[] = [
  'daily',
  'twice_daily',
  'three_times_daily',
  'alternate_days',
  'weekly',
  'as_needed',
] as const;

export const FREQUENCY_OPTIONS: readonly FrequencyOption[] = [
  {
    value: 'daily',
    label: 'Once daily',
    shortLabel: 'Daily',
    scheduleLabel: 'Once Daily',
    defaultTimes: ['08:00'],
  },
  {
    value: 'twice_daily',
    label: 'Twice daily',
    shortLabel: '2x Daily',
    scheduleLabel: 'Twice Daily',
    defaultTimes: ['08:00', '20:00'],
  },
  {
    value: 'three_times_daily',
    label: 'Three times daily',
    shortLabel: '3x Daily',
    scheduleLabel: 'Three Times Daily',
    defaultTimes: ['08:00', '14:00', '20:00'],
  },
  {
    value: 'alternate_days',
    label: 'Every other day',
    shortLabel: 'Alternate Days',
    scheduleLabel: 'Every Other Day',
    defaultTimes: ['08:00'],
  },
  {
    value: 'weekly',
    label: 'Once weekly',
    shortLabel: 'Weekly',
    scheduleLabel: 'Once Weekly',
    defaultTimes: ['09:00'],
  },
  {
    value: 'as_needed',
    label: 'As needed',
    shortLabel: 'As Needed',
    scheduleLabel: 'As Needed',
    defaultTimes: ['09:00'],
  },
] as const;

export interface MedicationRecord {
  id: number;
  patientId?: number;
  patientName?: string | null;
  patientEmail?: string | null;
  doctorId?: number | null;
  doctorName?: string | null;
  name: string;
  dosage: string;
  scheduleLabel: string;
  frequency?: string | null;
  reminderTime: string;
  reminderTimes?: string | string[] | null;
  startDate?: string | null;
  endDate?: string | null;
  durationDays?: number | null;
  instructions?: string | null;
  status?: string | null;
  isActive: boolean;
  discontinuedAt?: string | null;
  discontinuedReason?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface MedicationLogRecord {
  id: number;
  medicationId: number;
  patientId?: number;
  status: string;
  scheduledFor: string;
  acknowledgedAt?: string | null;
  notes?: string | null;
  clientEventId?: string | null;
  createdAt?: string | null;
}

export interface MedicationHistoryEvent {
  id: number;
  medicationId: number;
  medicationName?: string | null;
  patientId?: number | null;
  patientName?: string | null;
  actorName: string;
  actorRole: string;
  action: string;
  details: string;
  createdAt: string;
}

export interface DoseOccurrence {
  key: string;
  medicationId: number;
  medicationName: string;
  dosage: string;
  scheduleLabel: string;
  frequency: MedicationFrequency;
  patientId?: number;
  patientName?: string | null;
  doctorName?: string | null;
  date: string;
  time: string;
  scheduledFor: string;
  status: ReminderStatus;
  isAutoMissed: boolean;
  isDueNow: boolean;
  isDoctorManaged: boolean;
  logId?: number;
  acknowledgedAt?: string | null;
  notes?: string | null;
  instructions?: string | null;
}

export interface PatientMedicationReport {
  patientId: number;
  patientName: string;
  patientEmail: string;
  activePrescriptions: number;
  discontinuedPrescriptions: number;
  totalPrescriptions: number;
  totalScheduled: number;
  acknowledged: number;
  missed: number;
  pending: number;
  adherenceRate: number | null;
  history: DoseOccurrence[];
}

export const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
export const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
export const SCHEDULED_FOR_REGEX = /^\d{4}-\d{2}-\d{2}(?: ([01]\d|2[0-3]):[0-5]\d)?$/;

const MS_PER_DAY = 24 * 60 * 60 * 1000;
export const MISSED_GRACE_MINUTES = 60;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function isValidDateStr(value: string | null | undefined): value is string {
  if (!value || !DATE_REGEX.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  if (!y || !m || !d) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function isValidTimeStr(value: string | null | undefined): value is string {
  return Boolean(value && TIME_REGEX.test(value));
}

export function getLocalDateStr(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function getLocalTimeStr(date: Date = new Date()): string {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

export function getDefaultUpcomingTime(now: Date = new Date()): string {
  const hour = now.getHours();
  if (hour < 23) {
    return `${pad2(hour + 1)}:00`;
  }
  if (now.getMinutes() < 30) {
    return '23:30';
  }
  return '09:00';
}

function toUtcDayNumber(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / MS_PER_DAY);
}

export function addDays(dateStr: string, days: number): string {
  if (!isValidDateStr(dateStr)) return getLocalDateStr();
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

export function diffDays(startDate: string, endDate: string): number {
  if (!isValidDateStr(startDate) || !isValidDateStr(endDate)) return 0;
  return toUtcDayNumber(endDate) - toUtcDayNumber(startDate);
}

export function diffDaysInclusive(startDate: string, endDate: string): number {
  return diffDays(startDate, endDate) + 1;
}

export function normalizeFrequency(value: string | null | undefined): MedicationFrequency {
  if (value && (FREQUENCY_VALUES as readonly string[]).includes(value)) {
    return value as MedicationFrequency;
  }
  return 'daily';
}

export function normalizePrescriptionStatus(
  med: Pick<MedicationRecord, 'status' | 'isActive'>,
): PrescriptionStatus {
  const raw = (med.status || '').toLowerCase();
  if (raw === 'discontinued') return 'discontinued';
  if (raw === 'completed') return 'completed';
  if (raw === 'paused') return 'paused';
  if (raw === 'active') return med.isActive ? 'active' : 'paused';
  return med.isActive ? 'active' : 'discontinued';
}

export function getDefaultScheduleLabel(frequency: MedicationFrequency): string {
  return FREQUENCY_OPTIONS.find((opt) => opt.value === frequency)?.scheduleLabel ?? 'Once Daily';
}

export function formatFrequencyLabel(
  frequency?: string | null,
  fallback?: string,
): string {
  const normalized = normalizeFrequency(frequency);
  const match = FREQUENCY_OPTIONS.find((opt) => opt.value === normalized);
  if (match && frequency) return match.label;
  return fallback || match?.label || 'Once daily';
}

export function normalizeReminderTimes(
  reminderTimes: unknown,
  fallbackTime?: string | null,
): string[] {
  let rawList: unknown[] = [];
  if (Array.isArray(reminderTimes)) {
    rawList = reminderTimes;
  } else if (typeof reminderTimes === 'string' && reminderTimes.trim()) {
    const trimmed = reminderTimes.trim();
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) rawList = parsed;
      } catch {
        rawList = trimmed.split(',');
      }
    } else {
      rawList = trimmed.split(',');
    }
  }

  const unique = new Set<string>();
  for (const item of rawList) {
    if (typeof item === 'string') {
      const cleaned = item.trim();
      if (isValidTimeStr(cleaned)) {
        unique.add(cleaned);
      }
    }
    if (unique.size >= 12) break;
  }

  if (unique.size === 0 && isValidTimeStr(fallbackTime?.trim())) {
    unique.add(fallbackTime!.trim());
  }
  if (unique.size === 0) {
    unique.add('08:00');
  }

  return Array.from(unique).sort();
}

export function getReminderTimes(
  med: Pick<MedicationRecord, 'reminderTimes' | 'reminderTime'>,
): string[] {
  return normalizeReminderTimes(med.reminderTimes, med.reminderTime);
}

export function getEffectiveStartDate(
  med: Pick<MedicationRecord, 'startDate' | 'createdAt'>,
): string {
  if (isValidDateStr(med.startDate)) return med.startDate;
  if (med.createdAt) {
    const dt = new Date(med.createdAt);
    if (!Number.isNaN(dt.getTime())) {
      return getLocalDateStr(dt);
    }
    const isoPrefix = String(med.createdAt).slice(0, 10);
    if (isValidDateStr(isoPrefix)) return isoPrefix;
  }
  return getLocalDateStr();
}

export function getEffectiveEndDate(
  med: Pick<MedicationRecord, 'endDate' | 'startDate' | 'durationDays' | 'createdAt'>,
): string | null {
  if (isValidDateStr(med.endDate)) return med.endDate;
  if (
    typeof med.durationDays === 'number' &&
    Number.isInteger(med.durationDays) &&
    med.durationDays > 0
  ) {
    const start = getEffectiveStartDate(med);
    return addDays(start, med.durationDays - 1);
  }
  return null;
}

export function getScheduleStatus(
  med: Pick<MedicationRecord, 'status' | 'isActive' | 'endDate' | 'startDate' | 'durationDays' | 'createdAt'>,
  todayStr: string = getLocalDateStr(),
): ScheduleStatus {
  const norm = normalizePrescriptionStatus(med);
  if (norm === 'discontinued') return 'Discontinued';
  if (norm === 'paused') return 'Paused';
  if (norm === 'completed') return 'Completed';
  if (!med.isActive) return 'Paused';
  const endDate = getEffectiveEndDate(med);
  if (endDate && endDate < todayStr) return 'Completed';
  return 'Active';
}

export function isMedicationScheduledOnDate(
  med: MedicationRecord,
  dateStr: string,
  includeInactive = false,
): boolean {
  if (!isValidDateStr(dateStr)) return false;
  if (!includeInactive) {
    const norm = normalizePrescriptionStatus(med);
    if (norm !== 'active' || !med.isActive) return false;
  }
  const startDate = getEffectiveStartDate(med);
  if (dateStr < startDate) return false;
  const endDate = getEffectiveEndDate(med);
  if (endDate && dateStr > endDate) return false;

  const freq = normalizeFrequency(med.frequency);
  const delta = diffDays(startDate, dateStr);
  if (freq === 'alternate_days') return delta % 2 === 0;
  if (freq === 'weekly') return delta % 7 === 0;
  return true;
}

export function makeScheduledForKey(dateStr: string, timeStr: string): string {
  return `${dateStr} ${timeStr}`;
}

export function parseScheduledFor(
  scheduledFor: string,
  fallbackTime = '08:00',
): { date: string; time: string } {
  const trimmed = (scheduledFor || '').trim();
  const datePart = trimmed.slice(0, 10);
  const date = isValidDateStr(datePart) ? datePart : getLocalDateStr();
  let time = isValidTimeStr(fallbackTime) ? fallbackTime : '08:00';
  const timeMatch = trimmed.match(/(?: |T)(\d{2}:\d{2})/);
  if (timeMatch && isValidTimeStr(timeMatch[1])) {
    time = timeMatch[1];
  }
  return { date, time };
}

export function mapRawStatusToReminderStatus(raw?: string | null): ReminderStatus {
  if (raw === 'acknowledged_self_reported') return 'Acknowledged';
  if (raw === 'missed') return 'Missed';
  return 'Pending';
}

export function isDoseDueNow(
  dateStr: string,
  timeStr: string,
  now: Date = new Date(),
): boolean {
  if (dateStr !== getLocalDateStr(now) || !isValidTimeStr(timeStr)) return false;
  const [hh, mm] = timeStr.split(':').map(Number);
  const scheduledMinutes = (hh || 0) * 60 + (mm || 0);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  return nowMinutes >= scheduledMinutes && nowMinutes - scheduledMinutes <= MISSED_GRACE_MINUTES;
}

export function computeDoseStatus(
  dateStr: string,
  timeStr: string,
  frequency: MedicationFrequency,
  rawLogStatus?: string | null,
  now: Date = new Date(),
): { status: ReminderStatus; isAutoMissed: boolean; isDueNow: boolean } {
  if (rawLogStatus) {
    return {
      status: mapRawStatusToReminderStatus(rawLogStatus),
      isAutoMissed: false,
      isDueNow: false,
    };
  }
  if (frequency === 'as_needed') {
    return { status: 'Pending', isAutoMissed: false, isDueNow: false };
  }

  const todayStr = getLocalDateStr(now);
  if (dateStr < todayStr) {
    return { status: 'Missed', isAutoMissed: true, isDueNow: false };
  }
  if (dateStr > todayStr) {
    return { status: 'Pending', isAutoMissed: false, isDueNow: false };
  }

  const [hh, mm] = timeStr.split(':').map(Number);
  const scheduledMinutes = (hh || 0) * 60 + (mm || 0);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const elapsed = nowMinutes - scheduledMinutes;
  if (elapsed > MISSED_GRACE_MINUTES) {
    return { status: 'Missed', isAutoMissed: true, isDueNow: false };
  }
  if (elapsed >= 0) {
    return { status: 'Pending', isAutoMissed: false, isDueNow: true };
  }
  return { status: 'Pending', isAutoMissed: false, isDueNow: false };
}

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export function formatDisplayDate(dateStr: string | null | undefined): string {
  if (!isValidDateStr(dateStr)) return '—';
  const [y, m, d] = dateStr.split('-').map(Number);
  return `${pad2(d)} ${MONTH_SHORT[m - 1] ?? ''} ${y}`;
}

export function formatDisplayTime(timeStr: string | null | undefined): string {
  if (!isValidTimeStr(timeStr)) return timeStr || '—';
  const [hh, mm] = timeStr.split(':').map(Number);
  const suffix = hh >= 12 ? 'PM' : 'AM';
  const hour12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${hour12}:${pad2(mm)} ${suffix}`;
}

export function formatHistoryActionLabel(action: string): string {
  switch (action) {
    case 'medication_schedule_prescribed':
    case 'medication_schedule_created':
      return 'Prescribed';
    case 'medication_schedule_updated':
      return 'Modified';
    case 'medication_schedule_discontinued':
    case 'medication_schedule_deleted':
      return 'Discontinued';
    case 'medication_schedule_reactivated':
      return 'Reactivated';
    default:
      return action.replace(/_/g, ' ');
  }
}

function buildLogLookup(
  logs: MedicationLogRecord[],
  medMap: Map<number, MedicationRecord>,
): Map<string, MedicationLogRecord> {
  const map = new Map<string, MedicationLogRecord>();
  const ordered = logs.slice().sort((a, b) => {
    const ta = a.createdAt ? new Date(a.createdAt).getTime() : a.id;
    const tb = b.createdAt ? new Date(b.createdAt).getTime() : b.id;
    return ta - tb;
  });

  for (const log of ordered) {
    const med = medMap.get(log.medicationId);
    const fallbackTime = med ? getReminderTimes(med)[0] ?? med.reminderTime : '08:00';
    const { date, time } = parseScheduledFor(log.scheduledFor, fallbackTime);
    const slotKey = `${log.medicationId}|${date}|${time}`;
    map.set(slotKey, log);
  }
  return map;
}

export function buildDoseOccurrencesForRange(
  meds: MedicationRecord[],
  logs: MedicationLogRecord[],
  startDate: string,
  endDate: string,
  now: Date = new Date(),
): DoseOccurrence[] {
  if (!isValidDateStr(startDate) || !isValidDateStr(endDate) || endDate < startDate) {
    return [];
  }

  const totalDays = Math.min(diffDaysInclusive(startDate, endDate), 400);
  const medMap = new Map<number, MedicationRecord>();
  for (const med of meds) {
    medMap.set(med.id, med);
  }

  const logLookup = buildLogLookup(logs, medMap);
  const consumedLogIds = new Set<number>();
  const occurrences: DoseOccurrence[] = [];

  for (let i = 0; i < totalDays; i++) {
    const dateStr = addDays(startDate, i);
    for (const med of meds) {
      if (!isMedicationScheduledOnDate(med, dateStr, false)) continue;
      const times = getReminderTimes(med);
      const frequency = normalizeFrequency(med.frequency);
      for (const time of times) {
        const slotKey = `${med.id}|${dateStr}|${time}`;
        const matchedLog = logLookup.get(slotKey);
        if (matchedLog) consumedLogIds.add(matchedLog.id);

        const { status, isAutoMissed, isDueNow: dueNow } = computeDoseStatus(
          dateStr,
          time,
          frequency,
          matchedLog?.status,
          now,
        );
        occurrences.push({
          key: slotKey,
          medicationId: med.id,
          medicationName: med.name,
          dosage: med.dosage,
          scheduleLabel: med.scheduleLabel,
          frequency,
          patientId: med.patientId,
          patientName: med.patientName ?? null,
          doctorName: med.doctorName ?? null,
          date: dateStr,
          time,
          scheduledFor: makeScheduledForKey(dateStr, time),
          status,
          isAutoMissed,
          isDueNow: dueNow,
          isDoctorManaged: med.doctorId !== null && med.doctorId !== undefined,
          logId: matchedLog?.id,
          acknowledgedAt: matchedLog?.acknowledgedAt ?? null,
          notes: matchedLog?.notes ?? null,
          instructions: med.instructions ?? null,
        });
      }
    }
  }

  // Preserve explicit logged entries inside [startDate, endDate] for paused/discontinued/edited schedules
  for (const log of logLookup.values()) {
    if (consumedLogIds.has(log.id)) continue;
    const med = medMap.get(log.medicationId);
    if (!med && meds.length > 0 && meds.every((m) => m.patientId !== undefined && log.patientId !== undefined)) {
      const allowedPatients = new Set(meds.map((m) => m.patientId));
      if (!allowedPatients.has(log.patientId)) continue;
    }
    const fallbackTime = med ? getReminderTimes(med)[0] ?? med.reminderTime : '08:00';
    const { date, time } = parseScheduledFor(log.scheduledFor, fallbackTime);
    if (date < startDate || date > endDate) continue;
    const frequency = normalizeFrequency(med?.frequency);
    occurrences.push({
      key: `${log.medicationId}|${date}|${time}`,
      medicationId: log.medicationId,
      medicationName: med?.name ?? `Medication #${log.medicationId}`,
      dosage: med?.dosage ?? '—',
      scheduleLabel: med?.scheduleLabel ?? 'Scheduled',
      frequency,
      patientId: med?.patientId ?? log.patientId,
      patientName: med?.patientName ?? null,
      doctorName: med?.doctorName ?? null,
      date,
      time,
      scheduledFor: makeScheduledForKey(date, time),
      status: mapRawStatusToReminderStatus(log.status),
      isAutoMissed: false,
      isDueNow: false,
      isDoctorManaged: med ? med.doctorId !== null && med.doctorId !== undefined : false,
      logId: log.id,
      acknowledgedAt: log.acknowledgedAt ?? null,
      notes: log.notes ?? null,
      instructions: med?.instructions ?? null,
    });
  }

  occurrences.sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    if (a.time !== b.time) return a.time.localeCompare(b.time);
    return a.medicationName.localeCompare(b.medicationName);
  });

  return occurrences;
}

export function buildAcknowledgmentHistory(
  meds: MedicationRecord[],
  logs: MedicationLogRecord[],
  lookbackDays = 60,
  now: Date = new Date(),
  includeAllOlderLogs = true,
): DoseOccurrence[] {
  const todayStr = getLocalDateStr(now);
  const startStr = addDays(todayStr, -Math.max(0, lookbackDays - 1));
  const medMap = new Map<number, MedicationRecord>();
  for (const med of meds) {
    medMap.set(med.id, med);
  }

  const windowOccurrences = buildDoseOccurrencesForRange(meds, logs, startStr, todayStr, now);
  const seenKeys = new Set<string>();
  const history: DoseOccurrence[] = [];

  for (const occ of windowOccurrences) {
    const isRelevant =
      occ.logId !== undefined ||
      occ.isAutoMissed ||
      occ.date === todayStr ||
      (occ.date < todayStr && occ.frequency !== 'as_needed');
    if (isRelevant) {
      history.push(occ);
      seenKeys.add(occ.key);
    }
  }

  if (includeAllOlderLogs) {
    const logLookup = buildLogLookup(logs, medMap);
    for (const log of logLookup.values()) {
      const med = medMap.get(log.medicationId);
      const fallbackTime = med ? getReminderTimes(med)[0] ?? med.reminderTime : '08:00';
      const { date, time } = parseScheduledFor(log.scheduledFor, fallbackTime);
      const key = `${log.medicationId}|${date}|${time}`;
      if (seenKeys.has(key)) continue;
      history.push({
        key,
        medicationId: log.medicationId,
        medicationName: med?.name ?? `Medication #${log.medicationId}`,
        dosage: med?.dosage ?? '—',
        scheduleLabel: med?.scheduleLabel ?? 'Scheduled',
        frequency: normalizeFrequency(med?.frequency),
        patientId: med?.patientId ?? log.patientId,
        patientName: med?.patientName ?? null,
        doctorName: med?.doctorName ?? null,
        date,
        time,
        scheduledFor: makeScheduledForKey(date, time),
        status: mapRawStatusToReminderStatus(log.status),
        isAutoMissed: false,
        isDueNow: false,
        isDoctorManaged: med ? med.doctorId !== null && med.doctorId !== undefined : false,
        logId: log.id,
        acknowledgedAt: log.acknowledgedAt ?? null,
        notes: log.notes ?? null,
        instructions: med?.instructions ?? null,
      });
    }
  }

  history.sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    if (a.time !== b.time) return b.time.localeCompare(a.time);
    return b.medicationName.localeCompare(a.medicationName);
  });

  return history;
}

export function computePatientMedicationReport(
  patient: { patientId: number; fullName: string; email: string },
  allMeds: MedicationRecord[],
  allLogs: MedicationLogRecord[],
  rangeDays = 30,
  now: Date = new Date(),
): PatientMedicationReport {
  const todayStr = getLocalDateStr(now);
  const startStr = addDays(todayStr, -Math.max(0, rangeDays - 1));
  const pMeds = allMeds.filter((m) => m.patientId === patient.patientId);
  const pMedIds = new Set(pMeds.map((m) => m.id));
  const pLogs = allLogs.filter(
    (l) => l.patientId === patient.patientId || pMedIds.has(l.medicationId),
  );

  const occurrences = buildDoseOccurrencesForRange(pMeds, pLogs, startStr, todayStr, now);
  let acknowledged = 0;
  let missed = 0;
  let pending = 0;
  for (const occ of occurrences) {
    if (occ.status === 'Acknowledged') acknowledged++;
    else if (occ.status === 'Missed') missed++;
    else pending++;
  }

  let activePrescriptions = 0;
  let discontinuedPrescriptions = 0;
  for (const m of pMeds) {
    const st = getScheduleStatus(m, todayStr);
    if (st === 'Active') activePrescriptions++;
    else if (st === 'Discontinued') discontinuedPrescriptions++;
  }

  const resolvedTotal = acknowledged + missed;
  const adherenceRate =
    resolvedTotal > 0 ? Math.round((acknowledged / resolvedTotal) * 100) : null;

  const history = occurrences.slice().sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return b.time.localeCompare(a.time);
  });

  return {
    patientId: patient.patientId,
    patientName: patient.fullName,
    patientEmail: patient.email,
    activePrescriptions,
    discontinuedPrescriptions,
    totalPrescriptions: pMeds.length,
    totalScheduled: occurrences.length,
    acknowledged,
    missed,
    pending,
    adherenceRate,
    history,
  };
}

export interface ScheduleWindowResult {
  startDate: string | null;
  endDate: string | null;
  durationDays: number | null;
  error?: string;
}

export function resolveScheduleWindow(
  input: {
    startDate?: string | null;
    endDate?: string | null;
    durationDays?: number | null;
  },
  defaultStartToToday = false,
): ScheduleWindowResult {
  let startDate = input.startDate ? input.startDate.trim() : null;
  let endDate = input.endDate ? input.endDate.trim() : null;
  let durationDays =
    typeof input.durationDays === 'number' && Number.isFinite(input.durationDays)
      ? Math.trunc(input.durationDays)
      : null;

  if (startDate === '') startDate = null;
  if (endDate === '') endDate = null;

  if (startDate && !isValidDateStr(startDate)) {
    return {
      startDate: null,
      endDate: null,
      durationDays: null,
      error: 'Start date must be a valid YYYY-MM-DD date.',
    };
  }
  if (endDate && !isValidDateStr(endDate)) {
    return {
      startDate: null,
      endDate: null,
      durationDays: null,
      error: 'End date must be a valid YYYY-MM-DD date.',
    };
  }
  if (durationDays !== null && (durationDays < 1 || durationDays > 3650)) {
    return {
      startDate: null,
      endDate: null,
      durationDays: null,
      error: 'Duration must be between 1 and 3650 days.',
    };
  }

  if (!startDate && defaultStartToToday && !endDate) {
    startDate = getLocalDateStr();
  }

  if (startDate && endDate) {
    if (endDate < startDate) {
      return {
        startDate,
        endDate,
        durationDays: null,
        error: 'End date cannot be earlier than start date.',
      };
    }
    durationDays = diffDaysInclusive(startDate, endDate);
  } else if (startDate && durationDays !== null) {
    endDate = addDays(startDate, durationDays - 1);
  } else if (endDate && durationDays !== null) {
    startDate = addDays(endDate, -(durationDays - 1));
  } else if (!startDate && !endDate && durationDays !== null && defaultStartToToday) {
    startDate = getLocalDateStr();
    endDate = addDays(startDate, durationDays - 1);
  }

  return { startDate, endDate, durationDays };
}

export function getMonthGridDays(year: number, monthIndex: number): string[] {
  const firstDay = new Date(Date.UTC(year, monthIndex, 1));
  const startWeekday = firstDay.getUTCDay(); // 0 = Sun
  const firstDateStr = `${year}-${pad2(monthIndex + 1)}-01`;
  const gridStart = addDays(firstDateStr, -startWeekday);
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const totalCells = Math.ceil((startWeekday + daysInMonth) / 7) * 7;
  const cells: string[] = [];
  for (let i = 0; i < totalCells; i++) {
    cells.push(addDays(gridStart, i));
  }
  return cells;
}

export function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}
