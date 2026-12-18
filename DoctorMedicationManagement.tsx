import {
  AlertTriangle,
  Ban,
  Bell,
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  History,
  Info,
  Pause,
  Pencil,
  Pill,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FREQUENCY_OPTIONS,
  addDays,
  buildAcknowledgmentHistory,
  buildDoseOccurrencesForRange,
  computePatientMedicationReport,
  diffDaysInclusive,
  escapeCsvCell,
  formatDisplayDate,
  formatDisplayTime,
  formatFrequencyLabel,
  formatHistoryActionLabel,
  getDefaultScheduleLabel,
  getDefaultUpcomingTime,
  getEffectiveEndDate,
  getEffectiveStartDate,
  getLocalDateStr,
  getMonthGridDays,
  getReminderTimes,
  getScheduleStatus,
  normalizeFrequency,
  normalizePrescriptionStatus,
  type DoseOccurrence,
  type MedicationFrequency,
  type MedicationHistoryEvent,
  type MedicationLogRecord,
  type MedicationRecord,
  type PatientMedicationReport,
  type PrescriptionStatus,
  type ReminderStatus,
} from '../../lib/medicationUtils';
import { exportMedicationReportPdf } from '../../lib/pdfReport';
import { StatusTag } from '../ui/PastelPrimitives';

export interface AssignedMedicationPatient {
  patientId: number;
  userId: number;
  fullName: string;
  email: string;
  age?: number | null;
  gender?: string | null;
  healthStatus: string;
}

export interface DoctorMedicationManagementProps {
  apiFetch: (path: string, init?: RequestInit) => Promise<Response>;
  doctorName: string;
  refreshKey: number;
  initialPatientId?: number | null;
  onNotify: (message: string) => void;
  onOpenPatientDetail?: (patientId: number) => void;
}

interface PrescriptionFormState {
  patientId: string;
  name: string;
  dosage: string;
  frequency: MedicationFrequency;
  reminderTimes: string[];
  startDate: string;
  endDate: string;
  durationDays: string;
  instructions: string;
  status: PrescriptionStatus;
  discontinuedReason: string;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const PRESCRIPTION_STATUS_OPTIONS: Array<{ value: PrescriptionStatus; label: string }> = [
  { value: 'active', label: 'Active' },
  { value: 'paused', label: 'Paused' },
  { value: 'completed', label: 'Completed' },
  { value: 'discontinued', label: 'Discontinued' },
];

function createInitialFormState(patientId = ''): PrescriptionFormState {
  return {
    patientId,
    name: '',
    dosage: '',
    frequency: 'daily',
    reminderTimes: [getDefaultUpcomingTime()],
    startDate: getLocalDateStr(),
    endDate: '',
    durationDays: '',
    instructions: '',
    status: 'active',
    discontinuedReason: '',
  };
}

function getRelativeDayLabel(dateStr: string, todayStr: string): string | null {
  if (dateStr === todayStr) return 'Today';
  if (dateStr === addDays(todayStr, 1)) return 'Tomorrow';
  if (dateStr === addDays(todayStr, -1)) return 'Yesterday';
  return null;
}

function mapScheduleStatusToTag(
  schedStatus: 'Active' | 'Paused' | 'Completed' | 'Discontinued',
): 'active' | 'paused' | 'completed' | 'discontinued' {
  if (schedStatus === 'Active') return 'active';
  if (schedStatus === 'Completed') return 'completed';
  if (schedStatus === 'Discontinued') return 'discontinued';
  return 'paused';
}

function mapHealthStatusToTag(status: string): 'normal' | 'attention' | 'critical' {
  if (status === 'critical') return 'critical';
  if (status === 'attention') return 'attention';
  return 'normal';
}

function ReminderStatusBadge({ status, isDueNow }: { status: ReminderStatus; isDueNow?: boolean }) {
  if (status === 'Acknowledged') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 bg-[#DCEDE2] text-[#166534]">
        <CheckCircle2 className="w-3 h-3 shrink-0" />
        <span>Acknowledged</span>
      </span>
    );
  }
  if (status === 'Missed') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 bg-[#F2B8B5] text-[#991B1B]">
        <AlertTriangle className="w-3 h-3 shrink-0" />
        <span>Missed</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 bg-[#F6E5AE] text-[#92400E]">
      <Clock className="w-3 h-3 shrink-0" />
      <span>{isDueNow ? 'Pending · Due' : 'Pending'}</span>
    </span>
  );
}

function HistoryActionBadge({ action }: { action: string }) {
  const label = formatHistoryActionLabel(action);
  if (action === 'medication_schedule_prescribed' || action === 'medication_schedule_created') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-lg text-[11px] font-semibold bg-[#DCEDE2] text-[#166534] whitespace-nowrap">
        {label}
      </span>
    );
  }
  if (action === 'medication_schedule_discontinued' || action === 'medication_schedule_deleted') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-lg text-[11px] font-semibold bg-[#F2B8B5] text-[#991B1B] whitespace-nowrap">
        {label}
      </span>
    );
  }
  if (action === 'medication_schedule_reactivated') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-lg text-[11px] font-semibold bg-[#C9DFF0] text-[#19324D] whitespace-nowrap">
        {label}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-lg text-[11px] font-semibold bg-[#D9D0F0] text-[#243B53] whitespace-nowrap">
      {label}
    </span>
  );
}

function formatTimestamp(iso?: string | null): string {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '—';
  return dt.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function DoctorMedicationManagement({
  apiFetch,
  doctorName,
  refreshKey,
  initialPatientId,
  onNotify,
  onOpenPatientDetail,
}: DoctorMedicationManagementProps) {
  const [now, setNow] = useState<Date>(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const todayStr = getLocalDateStr(now);

  // Loaded data
  const [patients, setPatients] = useState<AssignedMedicationPatient[]>([]);
  const [medications, setMedications] = useState<MedicationRecord[]>([]);
  const [medicationLogs, setMedicationLogs] = useState<MedicationLogRecord[]>([]);
  const [historyEvents, setHistoryEvents] = useState<MedicationHistoryEvent[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string>('');

  // Section refs for smooth jump navigation (no URL hash)
  const overviewRef = useRef<HTMLDivElement | null>(null);
  const patientsRef = useRef<HTMLDivElement | null>(null);
  const createRef = useRef<HTMLDivElement | null>(null);
  const calendarRef = useRef<HTMLDivElement | null>(null);
  const remindersRef = useRef<HTMLDivElement | null>(null);
  const reportsRef = useRef<HTMLDivElement | null>(null);
  const historyRef = useRef<HTMLDivElement | null>(null);
  const medNameInputRef = useRef<HTMLInputElement | null>(null);

  // Section B: Patient Prescriptions state
  const [patientSearch, setPatientSearch] = useState<string>('');
  const [selectedPatientId, setSelectedPatientId] = useState<number | null>(
    initialPatientId ?? null,
  );
  const [patientRxFilter, setPatientRxFilter] = useState<
    'all' | 'active' | 'paused' | 'completed' | 'discontinued'
  >('all');
  const [patientPanelTab, setPatientPanelTab] = useState<'prescriptions' | 'acks' | 'history'>(
    'prescriptions',
  );

  // Section C: Create / Edit Prescription form state
  const [editingMedId, setEditingMedId] = useState<number | null>(null);
  const [form, setForm] = useState<PrescriptionFormState>(() =>
    createInitialFormState(initialPatientId ? String(initialPatientId) : ''),
  );
  const [formError, setFormError] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);

  // Section D: Calendar state
  const [calendarPatientFilter, setCalendarPatientFilter] = useState<string>('all');
  const [viewYear, setViewYear] = useState<number>(() => now.getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(() => now.getMonth());
  const [selectedDate, setSelectedDate] = useState<string>(() => todayStr);

  // Section E: Reminder Management state
  const [reminderPatientFilter, setReminderPatientFilter] = useState<string>('all');
  const [reminderStatusFilter, setReminderStatusFilter] = useState<
    'all' | 'active' | 'paused' | 'completed' | 'discontinued'
  >('all');
  const [reminderSearch, setReminderSearch] = useState<string>('');
  const [inlineTimeMedId, setInlineTimeMedId] = useState<number | null>(null);
  const [inlineTimes, setInlineTimes] = useState<string[]>([]);
  const [discontinueConfirmId, setDiscontinueConfirmId] = useState<number | null>(null);
  const [discontinueReasonDraft, setDiscontinueReasonDraft] = useState<string>('');
  const [busyMedId, setBusyMedId] = useState<number | null>(null);

  // Section F: Medication Reports state
  const [reportWindowDays, setReportWindowDays] = useState<7 | 30 | 90>(30);
  const [expandedReportPatientId, setExpandedReportPatientId] = useState<number | null>(null);

  // Section G: Medication History state
  const [historyPatientFilter, setHistoryPatientFilter] = useState<string>('all');
  const [historyTab, setHistoryTab] = useState<
    'prescriptions' | 'modifications' | 'discontinued' | 'reminders'
  >('modifications');
  const [historyReminderStatus, setHistoryReminderStatus] = useState<'all' | ReminderStatus>('all');
  const [showAllReminderHistory, setShowAllReminderHistory] = useState<boolean>(false);

  const loadData = useCallback(
    async (silent = false) => {
      if (silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setLoadError('');
      try {
        const res = await apiFetch('/api/doctor/medications');
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          setLoadError(json.error ?? 'Unable to load medication management data.');
          return;
        }
        const loadedPatients: AssignedMedicationPatient[] = Array.isArray(json.patients)
          ? json.patients
          : [];
        setPatients(loadedPatients);
        setMedications(Array.isArray(json.medications) ? json.medications : []);
        setMedicationLogs(Array.isArray(json.medicationLogs) ? json.medicationLogs : []);
        setHistoryEvents(Array.isArray(json.historyEvents) ? json.historyEvents : []);

        setSelectedPatientId((prev) => {
          if (initialPatientId && loadedPatients.some((p) => p.patientId === initialPatientId)) {
            return initialPatientId;
          }
          if (prev && loadedPatients.some((p) => p.patientId === prev)) {
            return prev;
          }
          return loadedPatients[0]?.patientId ?? null;
        });

        setForm((prev) => {
          if (prev.patientId && loadedPatients.some((p) => String(p.patientId) === prev.patientId)) {
            return prev;
          }
          const fallbackId =
            initialPatientId && loadedPatients.some((p) => p.patientId === initialPatientId)
              ? String(initialPatientId)
              : loadedPatients[0]
                ? String(loadedPatients[0].patientId)
                : '';
          return { ...prev, patientId: fallbackId };
        });
      } catch {
        setLoadError('Network error while loading medication records.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [apiFetch, initialPatientId],
  );

  useEffect(() => {
    void loadData(refreshKey > 0);
  }, [loadData, refreshKey]);

  useEffect(() => {
    if (initialPatientId && patients.some((p) => p.patientId === initialPatientId)) {
      setSelectedPatientId(initialPatientId);
      setForm((prev) => (editingMedId === null ? { ...prev, patientId: String(initialPatientId) } : prev));
    }
  }, [initialPatientId, patients, editingMedId]);

  const scrollToRef = (ref: React.RefObject<HTMLDivElement | null>) => {
    ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const patientMap = useMemo(
    () => new Map(patients.map((p) => [p.patientId, p])),
    [patients],
  );

  const filterLogsForPatient = useCallback(
    (patientId: number, pMeds: MedicationRecord[]) => {
      const pMedIds = new Set(pMeds.map((m) => m.id));
      return medicationLogs.filter(
        (l) => l.patientId === patientId || pMedIds.has(l.medicationId),
      );
    },
    [medicationLogs],
  );

  // A. Overview KPI metrics (real data across all assigned patients)
  const overviewStats = useMemo(() => {
    let activePrescriptions = 0;
    const activePatientIds = new Set<number>();
    for (const med of medications) {
      if (getScheduleStatus(med, todayStr) === 'Active') {
        activePrescriptions++;
        if (med.patientId !== undefined) activePatientIds.add(med.patientId);
      }
    }

    const weekStart = addDays(todayStr, -6);
    const futureEnd = addDays(todayStr, 3);
    const allOccurrences = buildDoseOccurrencesForRange(
      medications,
      medicationLogs,
      weekStart,
      futureEnd,
      now,
    );

    let upcomingReminders = 0;
    let pendingToday = 0;
    let dueNowCount = 0;
    let missed7Days = 0;
    let missedToday = 0;
    let acknowledgedToday = 0;

    for (const occ of allOccurrences) {
      if (occ.date >= todayStr && occ.status === 'Pending') {
        upcomingReminders++;
      }
      if (occ.date === todayStr) {
        if (occ.status === 'Pending') {
          pendingToday++;
          if (occ.isDueNow) dueNowCount++;
        } else if (occ.status === 'Missed') {
          missedToday++;
        } else if (occ.status === 'Acknowledged') {
          acknowledgedToday++;
        }
      }
      if (occ.date <= todayStr && occ.status === 'Missed') {
        missed7Days++;
      }
    }

    return {
      activePrescriptions,
      patientsWithActive: activePatientIds.size,
      upcomingReminders,
      pendingToday,
      dueNowCount,
      missed7Days,
      missedToday,
      acknowledgedToday,
    };
  }, [medications, medicationLogs, todayStr, now]);

  // B. Filtered patients & selected patient details
  const filteredPatients = useMemo(() => {
    const q = patientSearch.trim().toLowerCase();
    if (!q) return patients;
    return patients.filter(
      (p) => p.fullName.toLowerCase().includes(q) || p.email.toLowerCase().includes(q),
    );
  }, [patients, patientSearch]);

  const patientMedCounts = useMemo(() => {
    const map = new Map<number, { active: number; total: number }>();
    for (const med of medications) {
      if (med.patientId === undefined) continue;
      const entry = map.get(med.patientId) ?? { active: 0, total: 0 };
      entry.total++;
      if (getScheduleStatus(med, todayStr) === 'Active') entry.active++;
      map.set(med.patientId, entry);
    }
    return map;
  }, [medications, todayStr]);

  const selectedPatient = selectedPatientId ? patientMap.get(selectedPatientId) ?? null : null;

  const selectedPatientMeds = useMemo(() => {
    if (!selectedPatientId) return [];
    return medications.filter((m) => m.patientId === selectedPatientId);
  }, [medications, selectedPatientId]);

  const selectedPatientFilteredMeds = useMemo(() => {
    if (patientRxFilter === 'all') return selectedPatientMeds;
    return selectedPatientMeds.filter(
      (m) => getScheduleStatus(m, todayStr).toLowerCase() === patientRxFilter,
    );
  }, [selectedPatientMeds, patientRxFilter, todayStr]);

  const selectedPatientAcks = useMemo(() => {
    if (!selectedPatientId) return [];
    const pLogs = filterLogsForPatient(selectedPatientId, selectedPatientMeds);
    return buildAcknowledgmentHistory(selectedPatientMeds, pLogs, 60, now);
  }, [selectedPatientId, selectedPatientMeds, filterLogsForPatient, now]);

  const selectedPatientHistoryEvents = useMemo(() => {
    if (!selectedPatientId) return [];
    return historyEvents.filter((ev) => ev.patientId === selectedPatientId);
  }, [historyEvents, selectedPatientId]);

  // D. Calendar calculations (pre-filtered by patient)
  const monthGridDays = useMemo(() => getMonthGridDays(viewYear, viewMonth), [viewYear, viewMonth]);
  const monthPrefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}`;

  const { calendarMeds, calendarLogs } = useMemo(() => {
    if (calendarPatientFilter === 'all') {
      return { calendarMeds: medications, calendarLogs: medicationLogs };
    }
    const pid = Number(calendarPatientFilter);
    const pMeds = medications.filter((m) => m.patientId === pid);
    return { calendarMeds: pMeds, calendarLogs: filterLogsForPatient(pid, pMeds) };
  }, [calendarPatientFilter, medications, medicationLogs, filterLogsForPatient]);

  const monthOccurrencesByDate = useMemo(() => {
    const map = new Map<string, DoseOccurrence[]>();
    if (monthGridDays.length === 0) return map;
    const list = buildDoseOccurrencesForRange(
      calendarMeds,
      calendarLogs,
      monthGridDays[0],
      monthGridDays[monthGridDays.length - 1],
      now,
    );
    for (const occ of list) {
      const bucket = map.get(occ.date);
      if (bucket) bucket.push(occ);
      else map.set(occ.date, [occ]);
    }
    return map;
  }, [calendarMeds, calendarLogs, monthGridDays, now]);

  const selectedDateOccurrences = useMemo(() => {
    const cached = monthOccurrencesByDate.get(selectedDate);
    if (cached) return cached;
    return buildDoseOccurrencesForRange(calendarMeds, calendarLogs, selectedDate, selectedDate, now);
  }, [monthOccurrencesByDate, selectedDate, calendarMeds, calendarLogs, now]);

  const calendarUpcomingOccurrences = useMemo(() => {
    const list = buildDoseOccurrencesForRange(
      calendarMeds,
      calendarLogs,
      todayStr,
      addDays(todayStr, 3),
      now,
    );
    return list.filter((occ) => occ.status === 'Pending').slice(0, 10);
  }, [calendarMeds, calendarLogs, todayStr, now]);

  // E. Reminder Management filtered schedules
  const filteredReminderMeds = useMemo(() => {
    const q = reminderSearch.trim().toLowerCase();
    return medications.filter((m) => {
      if (reminderPatientFilter !== 'all' && String(m.patientId) !== reminderPatientFilter) {
        return false;
      }
      if (
        reminderStatusFilter !== 'all' &&
        getScheduleStatus(m, todayStr).toLowerCase() !== reminderStatusFilter
      ) {
        return false;
      }
      if (q) {
        const hay = `${m.name} ${m.dosage} ${m.patientName ?? ''} ${m.doctorName ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [medications, reminderPatientFilter, reminderStatusFilter, reminderSearch, todayStr]);

  // F. Patient-wise Medication Reports
  const patientReports = useMemo<PatientMedicationReport[]>(() => {
    return patients.map((p) =>
      computePatientMedicationReport(p, medications, medicationLogs, reportWindowDays, now),
    );
  }, [patients, medications, medicationLogs, reportWindowDays, now]);

  const expandedReport = useMemo(() => {
    if (!expandedReportPatientId) return null;
    return patientReports.find((r) => r.patientId === expandedReportPatientId) ?? null;
  }, [patientReports, expandedReportPatientId]);

  // G. History computations (pre-filtered by patient)
  const historyMeds = useMemo(() => {
    if (historyPatientFilter === 'all') return medications;
    const pid = Number(historyPatientFilter);
    return medications.filter((m) => m.patientId === pid);
  }, [medications, historyPatientFilter]);

  const historyDiscontinuedMeds = useMemo(() => {
    return historyMeds.filter((m) => getScheduleStatus(m, todayStr) === 'Discontinued');
  }, [historyMeds, todayStr]);

  const historyFilteredEvents = useMemo(() => {
    if (historyPatientFilter === 'all') return historyEvents;
    const pid = Number(historyPatientFilter);
    return historyEvents.filter((ev) => ev.patientId === pid);
  }, [historyEvents, historyPatientFilter]);

  const historyReminderList = useMemo(() => {
    const logsForScope =
      historyPatientFilter === 'all'
        ? medicationLogs
        : filterLogsForPatient(Number(historyPatientFilter), historyMeds);
    const all = buildAcknowledgmentHistory(historyMeds, logsForScope, 90, now);
    if (historyReminderStatus === 'all') return all;
    return all.filter((item) => item.status === historyReminderStatus);
  }, [
    historyPatientFilter,
    medicationLogs,
    filterLogsForPatient,
    historyMeds,
    now,
    historyReminderStatus,
  ]);

  // Form helpers
  const handleFrequencyChange = (nextFreq: MedicationFrequency) => {
    setForm((prev) => {
      if (editingMedId !== null) return { ...prev, frequency: nextFreq };
      const option = FREQUENCY_OPTIONS.find((o) => o.value === nextFreq);
      const nextTimes =
        nextFreq === 'daily'
          ? [getDefaultUpcomingTime()]
          : option
            ? [...option.defaultTimes]
            : ['08:00'];
      return { ...prev, frequency: nextFreq, reminderTimes: nextTimes };
    });
  };

  const handleStartDateChange = (nextStart: string) => {
    setForm((prev) => {
      const updated = { ...prev, startDate: nextStart };
      const dur = Number(prev.durationDays);
      if (nextStart && prev.durationDays && Number.isInteger(dur) && dur >= 1) {
        updated.endDate = addDays(nextStart, dur - 1);
      } else if (nextStart && prev.endDate && prev.endDate >= nextStart) {
        updated.durationDays = String(diffDaysInclusive(nextStart, prev.endDate));
      }
      return updated;
    });
  };

  const handleEndDateChange = (nextEnd: string) => {
    setForm((prev) => {
      const updated = { ...prev, endDate: nextEnd };
      if (!nextEnd) {
        updated.durationDays = '';
      } else if (prev.startDate && nextEnd >= prev.startDate) {
        updated.durationDays = String(diffDaysInclusive(prev.startDate, nextEnd));
      } else {
        updated.durationDays = '';
      }
      return updated;
    });
  };

  const handleDurationChange = (nextDurStr: string) => {
    setForm((prev) => {
      const updated = { ...prev, durationDays: nextDurStr };
      const dur = Number(nextDurStr);
      if (!nextDurStr) {
        updated.endDate = '';
      } else if (prev.startDate && Number.isInteger(dur) && dur >= 1 && dur <= 3650) {
        updated.endDate = addDays(prev.startDate, dur - 1);
      }
      return updated;
    });
  };

  const handleFormTimeChange = (idx: number, val: string) => {
    setForm((prev) => {
      const copy = [...prev.reminderTimes];
      copy[idx] = val;
      return { ...prev, reminderTimes: copy };
    });
  };

  const handleAddFormTime = () => {
    setForm((prev) => {
      if (prev.reminderTimes.length >= 12) return prev;
      const last = prev.reminderTimes[prev.reminderTimes.length - 1] ?? '08:00';
      const [hh, mm] = last.split(':').map(Number);
      const nextHour = ((hh || 0) + 4) % 24;
      const nextTime = `${String(nextHour).padStart(2, '0')}:${String(mm || 0).padStart(2, '0')}`;
      return { ...prev, reminderTimes: [...prev.reminderTimes, nextTime] };
    });
  };

  const handleRemoveFormTime = (idx: number) => {
    setForm((prev) => {
      if (prev.reminderTimes.length <= 1) return prev;
      return { ...prev, reminderTimes: prev.reminderTimes.filter((_, i) => i !== idx) };
    });
  };

  const handleOpenCreateForPatient = (patientId?: number) => {
    setEditingMedId(null);
    setFormError('');
    const targetId = patientId
      ? String(patientId)
      : selectedPatientId
        ? String(selectedPatientId)
        : patients[0]
          ? String(patients[0].patientId)
          : '';
    setForm(createInitialFormState(targetId));
    scrollToRef(createRef);
    window.setTimeout(() => medNameInputRef.current?.focus(), 200);
  };

  const handleStartEdit = (med: MedicationRecord) => {
    setEditingMedId(med.id);
    setFormError('');
    setForm({
      patientId: med.patientId ? String(med.patientId) : '',
      name: med.name,
      dosage: med.dosage,
      frequency: normalizeFrequency(med.frequency),
      reminderTimes: getReminderTimes(med),
      startDate: med.startDate || getEffectiveStartDate(med),
      endDate: med.endDate || getEffectiveEndDate(med) || '',
      durationDays: med.durationDays ? String(med.durationDays) : '',
      instructions: med.instructions || '',
      status: normalizePrescriptionStatus(med),
      discontinuedReason: med.discontinuedReason || '',
    });
    scrollToRef(createRef);
    window.setTimeout(() => medNameInputRef.current?.focus(), 200);
  };

  const handleCancelEdit = () => {
    setEditingMedId(null);
    setFormError('');
    setForm(createInitialFormState(selectedPatientId ? String(selectedPatientId) : ''));
  };

  const handleSubmitPrescription = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const targetPatientId = Number(form.patientId);
    if (editingMedId === null && (!Number.isInteger(targetPatientId) || targetPatientId <= 0)) {
      setFormError('Please select an assigned patient.');
      return;
    }
    if (!form.name.trim() || form.name.trim().length < 2) {
      setFormError('Medicine name must be at least 2 characters.');
      return;
    }
    if (!form.dosage.trim()) {
      setFormError('Dosage is required (for example, 500 mg).');
      return;
    }

    const cleanedTimes = Array.from(
      new Set(form.reminderTimes.map((t) => t.trim()).filter((t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t))),
    ).sort();
    if (cleanedTimes.length === 0) {
      setFormError('Add at least one valid reminder time.');
      return;
    }
    if (form.startDate && form.endDate && form.endDate < form.startDate) {
      setFormError('End date cannot be earlier than start date.');
      return;
    }

    const parsedDuration = form.durationDays.trim() ? Number(form.durationDays) : null;
    if (
      parsedDuration !== null &&
      (!Number.isInteger(parsedDuration) || parsedDuration < 1 || parsedDuration > 3650)
    ) {
      setFormError('Duration must be a whole number between 1 and 3650 days.');
      return;
    }

    const payload: Record<string, unknown> = {
      name: form.name.trim(),
      dosage: form.dosage.trim(),
      frequency: form.frequency,
      scheduleLabel: getDefaultScheduleLabel(form.frequency),
      reminderTime: cleanedTimes[0],
      reminderTimes: cleanedTimes,
      startDate: form.startDate || null,
      endDate: form.endDate || null,
      durationDays: parsedDuration,
      instructions: form.instructions.trim() || null,
      status: form.status,
      discontinuedReason:
        form.status === 'discontinued' ? form.discontinuedReason.trim() || null : null,
    };

    setSubmitting(true);
    try {
      const endpoint =
        editingMedId !== null
          ? `/api/doctor/medications/${editingMedId}`
          : `/api/doctor/patients/${targetPatientId}/medications`;
      const method = editingMedId !== null ? 'PATCH' : 'POST';
      const res = await apiFetch(endpoint, {
        method,
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFormError(json.error ?? 'Unable to save prescription.');
        return;
      }

      const wasEditing = editingMedId !== null;
      const savedPatientId = wasEditing
        ? Number(json.medication?.patientId ?? form.patientId)
        : targetPatientId;
      setEditingMedId(null);
      setForm(createInitialFormState(savedPatientId ? String(savedPatientId) : ''));
      if (savedPatientId) setSelectedPatientId(savedPatientId);
      onNotify(
        wasEditing
          ? 'Prescription updated and synced with the patient portal.'
          : 'Prescription created and patient notified.',
      );
      await loadData(true);
    } catch {
      setFormError('Network error while saving prescription.');
    } finally {
      setSubmitting(false);
    }
  };

  // Inline quick timing update in Section E
  const handleOpenInlineTimes = (med: MedicationRecord) => {
    setInlineTimeMedId(med.id);
    setInlineTimes(getReminderTimes(med));
    setDiscontinueConfirmId(null);
  };

  const handleSaveInlineTimes = async (med: MedicationRecord) => {
    const cleaned = Array.from(
      new Set(inlineTimes.map((t) => t.trim()).filter((t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t))),
    ).sort();
    if (cleaned.length === 0) {
      onNotify('Please keep at least one valid reminder time.');
      return;
    }
    setBusyMedId(med.id);
    try {
      const res = await apiFetch(`/api/doctor/medications/${med.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ reminderTime: cleaned[0], reminderTimes: cleaned }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        onNotify(json.error ?? 'Unable to update reminder timings.');
        return;
      }
      setInlineTimeMedId(null);
      onNotify(`Updated reminder timings for ${med.name} and notified patient.`);
      await loadData(true);
    } finally {
      setBusyMedId(null);
    }
  };

  // Status update (Pause / Reactivate / Complete)
  const handleChangeStatus = async (med: MedicationRecord, nextStatus: PrescriptionStatus) => {
    setBusyMedId(med.id);
    try {
      const res = await apiFetch(`/api/doctor/medications/${med.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        onNotify(json.error ?? 'Unable to update prescription status.');
        return;
      }
      const label =
        nextStatus === 'active'
          ? 'reactivated'
          : nextStatus === 'paused'
            ? 'paused'
            : nextStatus === 'completed'
              ? 'marked completed'
              : 'discontinued';
      onNotify(`${med.name} ${label}. Patient portal updated.`);
      await loadData(true);
    } finally {
      setBusyMedId(null);
    }
  };

  // Soft-discontinue prescription (never hard-deletes)
  const handleConfirmDiscontinue = async (med: MedicationRecord) => {
    setBusyMedId(med.id);
    try {
      const res = await apiFetch(`/api/doctor/medications/${med.id}`, {
        method: 'DELETE',
        body: JSON.stringify({ discontinuedReason: discontinueReasonDraft.trim() }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        onNotify(json.error ?? 'Unable to discontinue prescription.');
        return;
      }
      setDiscontinueConfirmId(null);
      setDiscontinueReasonDraft('');
      if (editingMedId === med.id) handleCancelEdit();
      onNotify(`${med.name} discontinued and preserved in history. Patient notified.`);
      await loadData(true);
    } finally {
      setBusyMedId(null);
    }
  };

  // Report downloads (PDF & CSV)
  const handleDownloadPdf = (report: PatientMedicationReport) => {
    const patient = patientMap.get(report.patientId);
    const pMeds = medications.filter((m) => m.patientId === report.patientId);
    exportMedicationReportPdf({
      patientName: report.patientName,
      patientEmail: report.patientEmail,
      age: patient?.age ?? null,
      gender: patient?.gender ?? null,
      doctorName,
      rangeLabel: `Last ${reportWindowDays} days`,
      activePrescriptions: report.activePrescriptions,
      discontinuedPrescriptions: report.discontinuedPrescriptions,
      totalScheduled: report.totalScheduled,
      acknowledged: report.acknowledged,
      missed: report.missed,
      pending: report.pending,
      adherenceRate: report.adherenceRate,
      prescriptions: pMeds.map((m) => ({
        name: m.name,
        dosage: m.dosage,
        frequencyLabel: formatFrequencyLabel(m.frequency, m.scheduleLabel),
        timesLabel: getReminderTimes(m).map(formatDisplayTime).join(', '),
        startDateLabel: formatDisplayDate(getEffectiveStartDate(m)),
        endDateLabel: getEffectiveEndDate(m)
          ? formatDisplayDate(getEffectiveEndDate(m))
          : 'Ongoing',
        statusLabel: getScheduleStatus(m, todayStr),
        doctorName: m.doctorName ?? doctorName,
        instructions: m.instructions ?? null,
      })),
      history: report.history.map((h) => ({
        dateLabel: formatDisplayDate(h.date),
        timeLabel: formatDisplayTime(h.time),
        medicationName: h.medicationName,
        dosage: h.dosage,
        status: h.status,
      })),
    });
    onNotify(`Downloaded PDF medication report for ${report.patientName}.`);
  };

  const handleDownloadCsv = (report: PatientMedicationReport) => {
    const lines: string[] = [];
    lines.push(
      ['Patient', 'Email', 'Window', 'Active Rx', 'Total Scheduled', 'Acknowledged', 'Missed', 'Pending', 'Adherence Rate']
        .map(escapeCsvCell)
        .join(','),
    );
    lines.push(
      [
        report.patientName,
        report.patientEmail,
        `Last ${reportWindowDays} days`,
        report.activePrescriptions,
        report.totalScheduled,
        report.acknowledged,
        report.missed,
        report.pending,
        report.adherenceRate === null ? 'N/A' : `${report.adherenceRate}%`,
      ]
        .map(escapeCsvCell)
        .join(','),
    );
    lines.push('');
    lines.push(
      ['Date', 'Scheduled Time', 'Medicine', 'Dosage', 'Frequency', 'Status', 'Acknowledged At']
        .map(escapeCsvCell)
        .join(','),
    );
    for (const row of report.history) {
      lines.push(
        [
          row.date,
          formatDisplayTime(row.time),
          row.medicationName,
          row.dosage,
          formatFrequencyLabel(row.frequency, row.scheduleLabel),
          row.status,
          row.acknowledgedAt ? formatTimestamp(row.acknowledgedAt) : '',
        ]
          .map(escapeCsvCell)
          .join(','),
      );
    }

    const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    const safeName = report.patientName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    anchor.href = url;
    anchor.download = `vitaguard-medication-report-${safeName}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
    onNotify(`Downloaded CSV medication report for ${report.patientName}.`);
  };

  // Calendar navigation
  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };
  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };
  const handleJumpToday = () => {
    const current = new Date();
    setViewYear(current.getFullYear());
    setViewMonth(current.getMonth());
    setSelectedDate(getLocalDateStr(current));
  };

  const selectedRelLabel = getRelativeDayLabel(selectedDate, todayStr);
  const visibleReminderHistory = showAllReminderHistory
    ? historyReminderList
    : historyReminderList.slice(0, 15);

  if (loading) {
    return (
      <div className="rounded-[20px] bg-white border border-[#DCD6EC] p-10 text-center space-y-2">
        <RefreshCw className="w-5 h-5 text-[#64748B] animate-spin mx-auto" />
        <p className="text-sm text-[#475569]">Loading medication management records…</p>
      </div>
    );
  }

  return (
    <section className="space-y-6" aria-label="Medication Management">
      {/* Header + Quick Section Jump Bar */}
      <div className="rounded-[20px] bg-white border border-[#DCD6EC] p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#D9D0F0]/80 text-[#19324D] flex items-center justify-center shrink-0">
              <Pill className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display font-bold text-xl text-[#19324D]">
                Medication Management
              </h2>
              <p className="text-xs sm:text-sm text-[#64748B]">
                Manage prescriptions, reminder schedules, adherence reports, and history for your assigned patients. Changes sync automatically with each patient&apos;s portal.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadData(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#DCD6EC] bg-[#F5F4FA] text-xs font-semibold text-[#243B53] hover:bg-[#EAE6F6] disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => handleOpenCreateForPatient()}
              disabled={patients.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#D9D0F0] text-[#19324D] text-xs font-semibold hover:bg-[#C9BCEB] disabled:opacity-60 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>New Prescription</span>
            </button>
          </div>
        </div>

        {/* Section Jump Navigation */}
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#EFECF7]">
          {[
            { label: 'Overview', ref: overviewRef },
            { label: 'Patient Prescriptions', ref: patientsRef },
            { label: 'Create Prescription', ref: createRef },
            { label: 'Calendar', ref: calendarRef },
            { label: 'Reminder Management', ref: remindersRef },
            { label: 'Reports', ref: reportsRef },
            { label: 'History', ref: historyRef },
          ].map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => scrollToRef(item.ref)}
              className="px-3 py-1.5 rounded-lg bg-[#F5F4FA] border border-[#E6E1F2] text-xs font-medium text-[#334155] hover:bg-[#D9D0F0]/60 hover:text-[#19324D] transition-colors cursor-pointer"
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Safety Disclaimer */}
        <div className="rounded-xl bg-[#F5F4FA] border border-[#E4DEF2] px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-[#475569]">
          <Info className="w-4 h-4 text-[#243B53] shrink-0 mt-0.5" />
          <p>
            Reminder acknowledgments confirm that the patient saw the reminder; they do not prove that the medication was consumed. VitaGuard Health does not generate diagnoses or recommend medication changes.
          </p>
        </div>

        {loadError && (
          <div className="rounded-xl bg-[#F2B8B5]/45 border border-[#E8A09C] px-3.5 py-2.5 text-xs text-[#991B1B] flex items-center justify-between gap-2">
            <span>{loadError}</span>
            <button
              type="button"
              onClick={() => void loadData(true)}
              className="font-semibold underline cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}
      </div>

      {/* A. Medication Overview */}
      <div ref={overviewRef} className="scroll-mt-24 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display font-bold text-base text-[#243B53]">Medication Overview</h3>
          <span className="text-xs text-[#64748B]">
            Scoped to {patients.length} assigned {patients.length === 1 ? 'patient' : 'patients'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="rounded-[20px] bg-white border border-[#DCD6EC] p-4 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#64748B]">Active Prescriptions</span>
              <span className="w-7 h-7 rounded-lg bg-[#DCEDE2] text-[#166534] flex items-center justify-center">
                <Pill className="w-3.5 h-3.5" />
              </span>
            </div>
            <p className="font-mono font-bold text-2xl tabular-nums text-[#19324D]">
              {overviewStats.activePrescriptions}
            </p>
            <p className="text-[11px] text-[#64748B]">
              {medications.length} total recorded schedules
            </p>
          </div>

          <div className="rounded-[20px] bg-white border border-[#DCD6EC] p-4 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#64748B]">Patients with Active Rx</span>
              <span className="w-7 h-7 rounded-lg bg-[#D9D0F0]/80 text-[#243B53] flex items-center justify-center">
                <Users className="w-3.5 h-3.5" />
              </span>
            </div>
            <p className="font-mono font-bold text-2xl tabular-nums text-[#19324D]">
              {overviewStats.patientsWithActive}
            </p>
            <p className="text-[11px] text-[#64748B]">
              of {patients.length} assigned patients
            </p>
          </div>

          <div className="rounded-[20px] bg-white border border-[#DCD6EC] p-4 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#64748B]">Upcoming Reminders</span>
              <span className="w-7 h-7 rounded-lg bg-[#C9DFF0] text-[#19324D] flex items-center justify-center">
                <Bell className="w-3.5 h-3.5" />
              </span>
            </div>
            <p className="font-mono font-bold text-2xl tabular-nums text-[#19324D]">
              {overviewStats.upcomingReminders}
            </p>
            <p className="text-[11px] text-[#64748B]">Today &amp; next 3 days (pending)</p>
          </div>

          <div className="rounded-[20px] bg-white border border-[#DCD6EC] p-4 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#64748B]">Pending Acknowledgments</span>
              <span className="w-7 h-7 rounded-lg bg-[#F6E5AE] text-[#92400E] flex items-center justify-center">
                <Clock className="w-3.5 h-3.5" />
              </span>
            </div>
            <p className="font-mono font-bold text-2xl tabular-nums text-[#92400E]">
              {overviewStats.pendingToday}
            </p>
            <p className="text-[11px] text-[#64748B]">
              {overviewStats.dueNowCount} due now · {overviewStats.acknowledgedToday} acknowledged today
            </p>
          </div>

          <div className="rounded-[20px] bg-white border border-[#DCD6EC] p-4 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#64748B]">Missed Reminders</span>
              <span className="w-7 h-7 rounded-lg bg-[#F2B8B5] text-[#991B1B] flex items-center justify-center">
                <AlertTriangle className="w-3.5 h-3.5" />
              </span>
            </div>
            <p className="font-mono font-bold text-2xl tabular-nums text-[#991B1B]">
              {overviewStats.missed7Days}
            </p>
            <p className="text-[11px] text-[#64748B]">
              Last 7 days ({overviewStats.missedToday} today)
            </p>
          </div>
        </div>
      </div>

      {/* B. Patient Prescriptions + C. Create Prescription */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* B. Patient Prescriptions */}
        <div
          ref={patientsRef}
          className="xl:col-span-7 scroll-mt-24 rounded-[20px] bg-white border border-[#DCD6EC] p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display font-bold text-base text-[#243B53]">
                Patient Prescriptions
              </h3>
              <p className="text-xs text-[#64748B]">
                Search and select an assigned patient to review prescriptions, history, and acknowledgments.
              </p>
            </div>
          </div>

          {patients.length === 0 ? (
            <div className="rounded-xl bg-[#F5F4FA] border border-[#E6E1F2] p-6 text-center text-xs text-[#64748B]">
              No patients are currently assigned to your care list.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
              {/* Assigned Patient Selector */}
              <div className="md:col-span-4 space-y-2.5">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={patientSearch}
                    onChange={(e) => setPatientSearch(e.target.value)}
                    placeholder="Search assigned patient…"
                    aria-label="Search assigned patients"
                    className="w-full pl-8 pr-3 py-2 rounded-xl border border-[#DCD6EC] bg-[#FAF9F6] text-xs text-[#334155] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#A89CD4]"
                  />
                </div>

                <div className="space-y-1.5 max-h-[380px] overflow-y-auto pr-1">
                  {filteredPatients.length === 0 ? (
                    <p className="text-xs text-[#64748B] px-2 py-4 text-center">
                      No matching patients.
                    </p>
                  ) : (
                    filteredPatients.map((p) => {
                      const active = p.patientId === selectedPatientId;
                      const counts = patientMedCounts.get(p.patientId) ?? { active: 0, total: 0 };
                      return (
                        <button
                          key={p.patientId}
                          type="button"
                          onClick={() => setSelectedPatientId(p.patientId)}
                          className={`w-full text-left rounded-xl border px-3 py-2.5 transition-colors cursor-pointer space-y-1 ${
                            active
                              ? 'bg-[#D9D0F0]/55 border-[#B5A7DF]'
                              : 'bg-[#FAF9F6] border-[#E8E4DC] hover:bg-[#F5F4FA]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[#19324D] truncate">
                              {p.fullName}
                            </span>
                            <span className="text-[10px] font-mono tabular-nums font-semibold px-1.5 py-0.5 rounded-md bg-white text-[#243B53] border border-[#E4DEF2] shrink-0">
                              {counts.active} active
                            </span>
                          </div>
                          <p className="text-[11px] text-[#64748B] truncate">{p.email}</p>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Selected Patient Detail Panel */}
              <div className="md:col-span-8 rounded-2xl bg-[#FAF9F6] border border-[#E8E4DC] p-4 space-y-3.5">
                {!selectedPatient ? (
                  <p className="text-xs text-[#64748B] py-8 text-center">
                    Select a patient to view their medication records.
                  </p>
                ) : (
                  <>
                    <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-[#EAE5DA]">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="font-display font-bold text-sm text-[#19324D]">
                            {selectedPatient.fullName}
                          </h4>
                          <StatusTag status={mapHealthStatusToTag(selectedPatient.healthStatus)} />
                        </div>
                        <p className="text-[11px] text-[#64748B] mt-0.5">
                          {selectedPatient.age ? `${selectedPatient.age} yrs` : 'Age N/A'}
                          {selectedPatient.gender ? ` · ${selectedPatient.gender}` : ''} ·{' '}
                          {selectedPatient.email}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {onOpenPatientDetail && (
                          <button
                            type="button"
                            onClick={() => onOpenPatientDetail(selectedPatient.patientId)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-[#DCD6EC] text-[11px] font-medium text-[#334155] hover:bg-[#F5F4FA] cursor-pointer"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>Clinical Record</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleOpenCreateForPatient(selectedPatient.patientId)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#D9D0F0] text-[11px] font-semibold text-[#19324D] hover:bg-[#C9BCEB] cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Prescribe</span>
                        </button>
                      </div>
                    </div>

                    {/* Inner Tabs */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1 bg-white border border-[#E6E1F2] rounded-xl p-1">
                        {[
                          {
                            id: 'prescriptions' as const,
                            label: `Prescriptions (${selectedPatientMeds.length})`,
                          },
                          {
                            id: 'acks' as const,
                            label: `Acknowledgments (${selectedPatientAcks.length})`,
                          },
                          {
                            id: 'history' as const,
                            label: `History (${selectedPatientHistoryEvents.length})`,
                          },
                        ].map((tab) => (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setPatientPanelTab(tab.id)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-medium cursor-pointer transition-colors ${
                              patientPanelTab === tab.id
                                ? 'bg-[#D9D0F0]/80 text-[#19324D] font-semibold'
                                : 'text-[#64748B] hover:text-[#19324D]'
                            }`}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>

                      {patientPanelTab === 'prescriptions' && (
                        <select
                          value={patientRxFilter}
                          onChange={(e) =>
                            setPatientRxFilter(
                              e.target.value as
                                | 'all'
                                | 'active'
                                | 'paused'
                                | 'completed'
                                | 'discontinued',
                            )
                          }
                          aria-label="Filter patient prescriptions by status"
                          className="px-2.5 py-1 rounded-lg bg-white border border-[#DCD6EC] text-[11px] text-[#334155]"
                        >
                          <option value="all">All statuses</option>
                          <option value="active">Active</option>
                          <option value="paused">Paused</option>
                          <option value="completed">Completed</option>
                          <option value="discontinued">Discontinued</option>
                        </select>
                      )}
                    </div>

                    {patientPanelTab === 'prescriptions' && (
                      <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1">
                        {selectedPatientFilteredMeds.length === 0 ? (
                          <p className="text-xs text-[#64748B] bg-white rounded-xl border border-[#ECE8DF] px-4 py-5 text-center">
                            {selectedPatientMeds.length === 0
                              ? 'No prescriptions recorded for this patient yet.'
                              : `No ${patientRxFilter} prescriptions for this patient.`}
                          </p>
                        ) : (
                          selectedPatientFilteredMeds.map((med) => {
                            const schedStatus = getScheduleStatus(med, todayStr);
                            const times = getReminderTimes(med);
                            const startStr = getEffectiveStartDate(med);
                            const endStr = getEffectiveEndDate(med);
                            const isDiscontinued = schedStatus === 'Discontinued';
                            return (
                              <div
                                key={med.id}
                                className="rounded-xl bg-white border border-[#E6E1F2] p-3 space-y-2"
                              >
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <p className="text-xs sm:text-sm font-semibold text-[#19324D]">
                                      {med.name}{' '}
                                      <span className="font-normal text-[#475569]">
                                        · {med.dosage}
                                      </span>
                                    </p>
                                    <p className="text-[11px] text-[#64748B]">
                                      {formatFrequencyLabel(med.frequency, med.scheduleLabel)} ·{' '}
                                      <span className="font-mono text-[#334155]">
                                        {times.map(formatDisplayTime).join(', ')}
                                      </span>
                                    </p>
                                    <p className="text-[11px] text-[#64748B] tabular-nums">
                                      {formatDisplayDate(startStr)} to{' '}
                                      {endStr ? formatDisplayDate(endStr) : 'Ongoing'}
                                      {med.doctorName ? ` · Prescribed by ${med.doctorName}` : ''}
                                    </p>
                                  </div>
                                  <StatusTag
                                    status={mapScheduleStatusToTag(schedStatus)}
                                    label={schedStatus}
                                  />
                                </div>

                                {med.instructions && (
                                  <p className="text-[11px] text-[#475569] bg-[#FAF9F6] rounded-lg px-2.5 py-1.5 border border-[#EFECE4]">
                                    Instructions: {med.instructions}
                                  </p>
                                )}

                                {isDiscontinued && (
                                  <p className="text-[11px] text-[#991B1B] bg-[#F2B8B5]/30 rounded-lg px-2.5 py-1.5">
                                    Discontinued {formatTimestamp(med.discontinuedAt)}
                                    {med.discontinuedReason ? ` · ${med.discontinuedReason}` : ''}
                                  </p>
                                )}

                                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                  <button
                                    type="button"
                                    disabled={busyMedId === med.id}
                                    onClick={() => handleStartEdit(med)}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#F5F4FA] border border-[#DCD6EC] text-[11px] font-medium text-[#243B53] hover:bg-[#D9D0F0]/50 cursor-pointer"
                                  >
                                    <Pencil className="w-3 h-3" />
                                    <span>Edit</span>
                                  </button>
                                  {schedStatus !== 'Active' && (
                                    <button
                                      type="button"
                                      disabled={busyMedId === med.id}
                                      onClick={() => void handleChangeStatus(med, 'active')}
                                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#DCEDE2] text-[11px] font-semibold text-[#166534] hover:bg-[#CBE3D3] cursor-pointer"
                                    >
                                      <RotateCcw className="w-3 h-3" />
                                      <span>Reactivate</span>
                                    </button>
                                  )}
                                  {!isDiscontinued && (
                                    <button
                                      type="button"
                                      disabled={busyMedId === med.id}
                                      onClick={() => {
                                        setReminderPatientFilter('all');
                                        setReminderStatusFilter('all');
                                        setReminderSearch('');
                                        setInlineTimeMedId(null);
                                        setDiscontinueConfirmId(med.id);
                                        setDiscontinueReasonDraft('');
                                        scrollToRef(remindersRef);
                                      }}
                                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#F2B8B5]/65 text-[11px] font-semibold text-[#991B1B] hover:bg-[#F2B8B5] cursor-pointer"
                                    >
                                      <Ban className="w-3 h-3" />
                                      <span>Discontinue</span>
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    )}

                    {patientPanelTab === 'acks' && (
                      <div className="space-y-1.5 max-h-[300px] overflow-y-auto pr-1">
                        {selectedPatientAcks.length === 0 ? (
                          <p className="text-xs text-[#64748B] bg-white rounded-xl border border-[#ECE8DF] px-4 py-5 text-center">
                            No reminder or acknowledgment records yet.
                          </p>
                        ) : (
                          selectedPatientAcks.slice(0, 30).map((occ) => (
                            <div
                              key={occ.key}
                              className="rounded-xl bg-white border border-[#ECE8DF] px-3 py-2 flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-[#19324D] truncate">
                                  {occ.medicationName}{' '}
                                  <span className="font-normal text-[#475569]">· {occ.dosage}</span>
                                </p>
                                <p className="text-[11px] text-[#64748B] tabular-nums">
                                  {formatDisplayDate(occ.date)} at {formatDisplayTime(occ.time)}
                                  {occ.acknowledgedAt
                                    ? ` · Confirmed ${formatTimestamp(occ.acknowledgedAt)}`
                                    : ''}
                                </p>
                              </div>
                              <ReminderStatusBadge status={occ.status} isDueNow={occ.isDueNow} />
                            </div>
                          ))
                        )}
                      </div>
                    )}

                    {patientPanelTab === 'history' && (
                      <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                        {selectedPatientHistoryEvents.length === 0 ? (
                          <p className="text-xs text-[#64748B] bg-white rounded-xl border border-[#ECE8DF] px-4 py-5 text-center">
                            No prescription modification events recorded yet.
                          </p>
                        ) : (
                          selectedPatientHistoryEvents.slice(0, 25).map((ev) => (
                            <div
                              key={ev.id}
                              className="rounded-xl bg-white border border-[#ECE8DF] px-3 py-2.5 space-y-1"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5">
                                  <HistoryActionBadge action={ev.action} />
                                  <span className="text-xs font-semibold text-[#19324D]">
                                    {ev.medicationName ?? `Prescription #${ev.medicationId}`}
                                  </span>
                                </div>
                                <span className="text-[10px] text-[#64748B] tabular-nums">
                                  {formatTimestamp(ev.createdAt)}
                                </span>
                              </div>
                              <p className="text-[11px] text-[#475569]">{ev.details}</p>
                              <p className="text-[10px] text-[#64748B]">By {ev.actorName}</p>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        {/* C. Create / Edit Prescription */}
        <div
          ref={createRef}
          className="xl:col-span-5 scroll-mt-24 rounded-[20px] bg-white border border-[#DCD6EC] p-5 space-y-4"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="font-display font-bold text-base text-[#243B53]">
                {editingMedId !== null ? 'Update Prescription' : 'Create Prescription'}
              </h3>
              <p className="text-xs text-[#64748B]">
                {editingMedId !== null
                  ? 'Edits are logged to history and notify the patient automatically.'
                  : 'Create a linked prescription and reminder schedule for an assigned patient.'}
              </p>
            </div>
            {editingMedId !== null && (
              <button
                type="button"
                onClick={handleCancelEdit}
                className="text-xs font-semibold text-[#64748B] hover:text-[#19324D] underline cursor-pointer shrink-0"
              >
                Cancel edit
              </button>
            )}
          </div>

          {formError && (
            <div className="rounded-xl bg-[#F2B8B5]/45 border border-[#E8A09C] px-3 py-2 text-xs text-[#991B1B]">
              {formError}
            </div>
          )}

          <form onSubmit={(e) => void handleSubmitPrescription(e)} className="space-y-3">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[#334155]">Patient (assigned)</span>
              <select
                required
                disabled={editingMedId !== null || patients.length === 0}
                value={form.patientId}
                onChange={(e) => setForm({ ...form, patientId: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-[#DCD6EC] bg-[#FAF9F6] text-xs text-[#334155] disabled:opacity-70"
              >
                <option value="">Select assigned patient…</option>
                {patients.map((p) => (
                  <option key={p.patientId} value={p.patientId}>
                    {p.fullName} ({p.email})
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[#334155]">Medicine name</span>
                <input
                  ref={medNameInputRef}
                  type="text"
                  required
                  placeholder="e.g. Amlodipine"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-[#DCD6EC] bg-[#FAF9F6] text-xs text-[#334155] placeholder:text-[#94A3B8]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[#334155]">Dosage</span>
                <input
                  type="text"
                  required
                  placeholder="e.g. 5 mg"
                  value={form.dosage}
                  onChange={(e) => setForm({ ...form, dosage: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-[#DCD6EC] bg-[#FAF9F6] text-xs text-[#334155] placeholder:text-[#94A3B8]"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[#334155]">Frequency</span>
                <select
                  value={form.frequency}
                  onChange={(e) => handleFrequencyChange(e.target.value as MedicationFrequency)}
                  className="w-full px-3 py-2 rounded-xl border border-[#DCD6EC] bg-[#FAF9F6] text-xs text-[#334155]"
                >
                  {FREQUENCY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[#334155]">Prescription status</span>
                <select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value as PrescriptionStatus })}
                  className="w-full px-3 py-2 rounded-xl border border-[#DCD6EC] bg-[#FAF9F6] text-xs text-[#334155]"
                >
                  {PRESCRIPTION_STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[#334155]">Start date</span>
                <input
                  type="date"
                  value={form.startDate}
                  onChange={(e) => handleStartDateChange(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-[#DCD6EC] bg-[#FAF9F6] text-xs text-[#334155]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[#334155]">End date</span>
                <input
                  type="date"
                  value={form.endDate}
                  min={form.startDate || undefined}
                  onChange={(e) => handleEndDateChange(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-[#DCD6EC] bg-[#FAF9F6] text-xs text-[#334155]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[#334155]">Duration (days)</span>
                <input
                  type="number"
                  min={1}
                  max={3650}
                  placeholder="Ongoing"
                  value={form.durationDays}
                  onChange={(e) => handleDurationChange(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-[#DCD6EC] bg-[#FAF9F6] text-xs text-[#334155] placeholder:text-[#94A3B8]"
                />
              </label>
            </div>

            {/* Multi-time reminder inputs */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#334155]">Reminder timings</span>
                <button
                  type="button"
                  onClick={handleAddFormTime}
                  disabled={form.reminderTimes.length >= 12}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#243B53] hover:text-[#19324D] disabled:opacity-50 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>Add time</span>
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {form.reminderTimes.map((timeVal, idx) => (
                  <div
                    key={idx}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#DCD6EC] bg-[#FAF9F6] px-2 py-1"
                  >
                    <input
                      type="time"
                      required
                      value={timeVal}
                      onChange={(e) => handleFormTimeChange(idx, e.target.value)}
                      className="bg-transparent text-xs font-mono text-[#334155] focus:outline-none"
                      aria-label={`Reminder time ${idx + 1}`}
                    />
                    {form.reminderTimes.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveFormTime(idx)}
                        className="p-0.5 text-[#64748B] hover:text-[#991B1B] cursor-pointer"
                        aria-label={`Remove reminder time ${idx + 1}`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[#334155]">Special instructions</span>
              <textarea
                rows={2}
                maxLength={500}
                placeholder="e.g. Take after breakfast with a full glass of water."
                value={form.instructions}
                onChange={(e) => setForm({ ...form, instructions: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-[#DCD6EC] bg-[#FAF9F6] text-xs text-[#334155] placeholder:text-[#94A3B8] resize-none"
              />
            </label>

            {form.status === 'discontinued' && (
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[#991B1B]">
                  Discontinuation reason (optional)
                </span>
                <input
                  type="text"
                  maxLength={400}
                  placeholder="e.g. Completed course or regimen adjusted"
                  value={form.discontinuedReason}
                  onChange={(e) => setForm({ ...form, discontinuedReason: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-[#E8A09C] bg-[#FAF9F6] text-xs text-[#334155] placeholder:text-[#94A3B8]"
                />
              </label>
            )}

            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-[11px] text-[#64748B]">
                Prescriber: <span className="font-medium text-[#334155]">{doctorName}</span>
              </span>
              <button
                type="submit"
                disabled={submitting || patients.length === 0}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D9D0F0] text-[#19324D] text-xs font-semibold hover:bg-[#C9BCEB] disabled:opacity-60 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>
                  {submitting
                    ? 'Saving…'
                    : editingMedId !== null
                      ? 'Update Prescription'
                      : 'Save Prescription'}
                </span>
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* D. Medication Calendar */}
      <div
        ref={calendarRef}
        className="scroll-mt-24 rounded-[20px] bg-white border border-[#DCD6EC] p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CalendarIcon className="w-4 h-4 text-[#243B53]" />
            <div>
              <h3 className="font-display font-bold text-base text-[#243B53]">
                Medication Calendar
              </h3>
              <p className="text-xs text-[#64748B]">
                Review scheduled reminders across assigned patients or filter to an individual patient.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={calendarPatientFilter}
              onChange={(e) => setCalendarPatientFilter(e.target.value)}
              aria-label="Filter calendar by patient"
              className="px-3 py-1.5 rounded-xl border border-[#DCD6EC] bg-[#FAF9F6] text-xs text-[#334155]"
            >
              <option value="all">All assigned patients</option>
              {patients.map((p) => (
                <option key={p.patientId} value={p.patientId}>
                  {p.fullName}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handlePrevMonth}
                className="p-1.5 rounded-lg border border-[#DCD6EC] bg-[#F5F4FA] text-[#334155] hover:bg-[#EAE6F6] cursor-pointer"
                aria-label="Previous month"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="min-w-[130px] text-center text-xs sm:text-sm font-semibold text-[#19324D]">
                {MONTH_NAMES[viewMonth]} {viewYear}
              </span>
              <button
                type="button"
                onClick={handleNextMonth}
                className="p-1.5 rounded-lg border border-[#DCD6EC] bg-[#F5F4FA] text-[#334155] hover:bg-[#EAE6F6] cursor-pointer"
                aria-label="Next month"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleJumpToday}
                className="ml-1 px-2.5 py-1 rounded-lg border border-[#DCD6EC] bg-[#F5F4FA] text-xs font-medium text-[#334155] hover:bg-[#EAE6F6] cursor-pointer"
              >
                Today
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          {/* Month Grid */}
          <div className="xl:col-span-7 space-y-2">
            <div className="grid grid-cols-7 gap-1 text-center">
              {WEEKDAYS.map((day) => (
                <div key={day} className="text-[11px] font-semibold text-[#64748B] py-1">
                  {day}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {monthGridDays.map((dateStr) => {
                const inMonth = dateStr.startsWith(monthPrefix);
                const isToday = dateStr === todayStr;
                const isSelected = dateStr === selectedDate;
                const dayNum = Number(dateStr.slice(8, 10));
                const dayOccs = monthOccurrencesByDate.get(dateStr) ?? [];
                const hasAck = dayOccs.some((o) => o.status === 'Acknowledged');
                const hasPending = dayOccs.some((o) => o.status === 'Pending');
                const hasMissed = dayOccs.some((o) => o.status === 'Missed');

                return (
                  <button
                    key={dateStr}
                    type="button"
                    onClick={() => {
                      setSelectedDate(dateStr);
                      if (!inMonth) {
                        setViewYear(Number(dateStr.slice(0, 4)));
                        setViewMonth(Number(dateStr.slice(5, 7)) - 1);
                      }
                    }}
                    className={`h-12 rounded-xl border text-xs flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#D9D0F0]/80 border-[#A89CD4] text-[#19324D] font-bold'
                        : isToday
                          ? 'bg-[#C9DFF0]/65 border-[#8FB4D4] text-[#19324D] font-bold'
                          : inMonth
                            ? dayOccs.length > 0
                              ? 'bg-[#F5F4FA] border-[#E6E1F2] hover:border-[#C5BBE4] text-[#334155]'
                              : 'bg-[#FAF9F6]/70 border-transparent hover:border-[#E6E1F2] text-[#334155]'
                            : 'bg-transparent border-transparent text-[#94A3B8] hover:bg-[#FAF9F6]/50'
                    }`}
                    aria-label={`${formatDisplayDate(dateStr)}, ${dayOccs.length} scheduled`}
                    aria-pressed={isSelected}
                  >
                    <span className="tabular-nums leading-none">{dayNum}</span>
                    <span className="flex items-center gap-0.5 h-2">
                      {hasAck && <span className="w-1.5 h-1.5 rounded-full bg-[#166534]" />}
                      {hasPending && <span className="w-1.5 h-1.5 rounded-full bg-[#92400E]" />}
                      {hasMissed && <span className="w-1.5 h-1.5 rounded-full bg-[#991B1B]" />}
                      {dayOccs.length > 0 && (
                        <span className="text-[9px] font-mono tabular-nums text-[#64748B] ml-0.5">
                          {dayOccs.length}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-[#64748B]">
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-[#166534]" /> Acknowledged
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-[#92400E]" /> Pending
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-[#991B1B]" /> Missed
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#C9DFF0] border border-[#8FB4D4]" /> Today
              </span>
            </div>
          </div>

          {/* Selected Date Details + Upcoming */}
          <div className="xl:col-span-5 space-y-4">
            <div className="rounded-2xl bg-[#FAF9F6] border border-[#E8E4DC] p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-semibold text-[#243B53]">
                  {formatDisplayDate(selectedDate)}
                  {selectedRelLabel ? (
                    <span className="ml-1.5 font-normal text-[#64748B]">({selectedRelLabel})</span>
                  ) : null}
                </h4>
                <span className="text-[11px] text-[#64748B] tabular-nums">
                  {selectedDateOccurrences.length}{' '}
                  {selectedDateOccurrences.length === 1 ? 'reminder' : 'reminders'}
                </span>
              </div>

              {selectedDateOccurrences.length === 0 ? (
                <p className="text-xs text-[#64748B] bg-white rounded-xl border border-[#ECE8DF] px-3 py-4 text-center">
                  No medications scheduled on this date.
                </p>
              ) : (
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {selectedDateOccurrences.map((occ) => (
                    <div
                      key={occ.key}
                      className="rounded-xl bg-white border border-[#ECE8DF] px-3 py-2 flex items-start justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#19324D] truncate">
                          {occ.patientName ?? `Patient #${occ.patientId ?? ''}`} — {occ.medicationName}
                        </p>
                        <p className="text-[11px] text-[#475569] tabular-nums">
                          {occ.dosage} · {formatDisplayTime(occ.time)}
                        </p>
                        {occ.instructions && (
                          <p className="text-[10px] text-[#64748B] truncate">{occ.instructions}</p>
                        )}
                      </div>
                      <ReminderStatusBadge status={occ.status} isDueNow={occ.isDueNow} />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl bg-[#F5F4FA] border border-[#E6E1F2] p-4 space-y-2">
              <h4 className="text-xs font-semibold text-[#243B53]">
                Upcoming Schedules (Next 3 Days)
              </h4>
              {calendarUpcomingOccurrences.length === 0 ? (
                <p className="text-xs text-[#64748B]">No pending upcoming reminders in the next 3 days.</p>
              ) : (
                <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                  {calendarUpcomingOccurrences.map((occ) => (
                    <div
                      key={occ.key}
                      className="rounded-xl bg-white border border-[#E6E1F2] px-3 py-1.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-[#19324D] truncate">
                          {occ.patientName ?? 'Patient'} · {occ.medicationName}{' '}
                          <span className="font-normal text-[#475569]">({occ.dosage})</span>
                        </p>
                        <p className="text-[11px] text-[#64748B] tabular-nums">
                          {getRelativeDayLabel(occ.date, todayStr) ?? formatDisplayDate(occ.date)} at{' '}
                          {formatDisplayTime(occ.time)}
                        </p>
                      </div>
                      <ReminderStatusBadge status={occ.status} isDueNow={occ.isDueNow} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* E. Reminder Management */}
      <div
        ref={remindersRef}
        className="scroll-mt-24 rounded-[20px] bg-white border border-[#DCD6EC] p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display font-bold text-base text-[#243B53]">
              Reminder Management
            </h3>
            <p className="text-xs text-[#64748B]">
              Quickly edit reminder timings, update prescriptions, pause, reactivate, or discontinue schedules. Discontinued prescriptions remain stored in history.
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleOpenCreateForPatient()}
            disabled={patients.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#D9D0F0] text-[#19324D] text-xs font-semibold hover:bg-[#C9BCEB] disabled:opacity-60 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Schedule</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={reminderSearch}
              onChange={(e) => setReminderSearch(e.target.value)}
              placeholder="Filter by medicine, dosage, or patient…"
              className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-[#DCD6EC] bg-[#FAF9F6] text-xs text-[#334155] placeholder:text-[#94A3B8]"
            />
          </div>
          <select
            value={reminderPatientFilter}
            onChange={(e) => setReminderPatientFilter(e.target.value)}
            aria-label="Filter reminders by patient"
            className="px-3 py-1.5 rounded-xl border border-[#DCD6EC] bg-[#FAF9F6] text-xs text-[#334155]"
          >
            <option value="all">All patients</option>
            {patients.map((p) => (
              <option key={p.patientId} value={p.patientId}>
                {p.fullName}
              </option>
            ))}
          </select>
          <select
            value={reminderStatusFilter}
            onChange={(e) =>
              setReminderStatusFilter(
                e.target.value as 'all' | 'active' | 'paused' | 'completed' | 'discontinued',
              )
            }
            aria-label="Filter reminders by status"
            className="px-3 py-1.5 rounded-xl border border-[#DCD6EC] bg-[#FAF9F6] text-xs text-[#334155]"
          >
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="paused">Paused</option>
            <option value="completed">Completed</option>
            <option value="discontinued">Discontinued</option>
          </select>
        </div>

        {filteredReminderMeds.length === 0 ? (
          <div className="rounded-xl bg-[#FAF9F6] border border-[#ECE8DF] p-6 text-center text-xs text-[#64748B]">
            No medication schedules match the selected filters.
          </div>
        ) : (
          <div className="overflow-x-auto -mx-2 px-2">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E6E1F2] text-[#334155]">
                  <th className="py-2 pr-3 font-semibold">Patient</th>
                  <th className="py-2 pr-3 font-semibold">Medicine &amp; Dosage</th>
                  <th className="py-2 pr-3 font-semibold">Frequency</th>
                  <th className="py-2 pr-3 font-semibold">Reminder Timings</th>
                  <th className="py-2 pr-3 font-semibold whitespace-nowrap">Schedule Window</th>
                  <th className="py-2 pr-3 font-semibold">Status</th>
                  <th className="py-2 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0ECF7]">
                {filteredReminderMeds.map((med) => {
                  const schedStatus = getScheduleStatus(med, todayStr);
                  const times = getReminderTimes(med);
                  const startStr = getEffectiveStartDate(med);
                  const endStr = getEffectiveEndDate(med);
                  const isBusy = busyMedId === med.id;
                  const isEditingTimes = inlineTimeMedId === med.id;
                  const isConfirmingDiscontinue = discontinueConfirmId === med.id;

                  return (
                    <React.Fragment key={med.id}>
                      <tr className="align-top">
                        <td className="py-3 pr-3 font-semibold text-[#19324D] whitespace-nowrap">
                          {med.patientName ?? `Patient #${med.patientId ?? ''}`}
                        </td>
                        <td className="py-3 pr-3">
                          <p className="font-semibold text-[#19324D]">{med.name}</p>
                          <p className="text-[11px] text-[#475569]">{med.dosage}</p>
                        </td>
                        <td className="py-3 pr-3 text-[#475569] whitespace-nowrap">
                          {formatFrequencyLabel(med.frequency, med.scheduleLabel)}
                        </td>
                        <td className="py-3 pr-3">
                          {isEditingTimes ? (
                            <div className="space-y-2 min-w-[200px]">
                              <div className="flex flex-wrap gap-1.5">
                                {inlineTimes.map((t, idx) => (
                                  <div
                                    key={idx}
                                    className="inline-flex items-center gap-1 rounded-lg border border-[#DCD6EC] bg-[#FAF9F6] px-1.5 py-0.5"
                                  >
                                    <input
                                      type="time"
                                      value={t}
                                      onChange={(e) => {
                                        const copy = [...inlineTimes];
                                        copy[idx] = e.target.value;
                                        setInlineTimes(copy);
                                      }}
                                      className="bg-transparent text-[11px] font-mono text-[#334155]"
                                    />
                                    {inlineTimes.length > 1 && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setInlineTimes((prev) => prev.filter((_, i) => i !== idx))
                                        }
                                        className="text-[#64748B] hover:text-[#991B1B] cursor-pointer"
                                        aria-label="Remove time"
                                      >
                                        <X className="w-3 h-3" />
                                      </button>
                                    )}
                                  </div>
                                ))}
                                {inlineTimes.length < 12 && (
                                  <button
                                    type="button"
                                    onClick={() => setInlineTimes((prev) => [...prev, '12:00'])}
                                    className="px-1.5 py-0.5 rounded-lg border border-[#DCD6EC] bg-[#F5F4FA] text-[11px] text-[#243B53] cursor-pointer"
                                  >
                                    + Time
                                  </button>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleSaveInlineTimes(med)}
                                  className="px-2 py-1 rounded-lg bg-[#DCEDE2] text-[#166534] text-[11px] font-semibold cursor-pointer disabled:opacity-60"
                                >
                                  Save Timings
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setInlineTimeMedId(null)}
                                  className="px-2 py-1 rounded-lg bg-[#ECE9E2] text-[#475569] text-[11px] cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            <span className="font-mono text-[#334155] tabular-nums">
                              {times.map(formatDisplayTime).join(', ')}
                            </span>
                          )}
                        </td>
                        <td className="py-3 pr-3 text-[#475569] whitespace-nowrap tabular-nums">
                          {formatDisplayDate(startStr)} —{' '}
                          {endStr ? formatDisplayDate(endStr) : 'Ongoing'}
                        </td>
                        <td className="py-3 pr-3">
                          <StatusTag
                            status={mapScheduleStatusToTag(schedStatus)}
                            label={schedStatus}
                          />
                        </td>
                        <td className="py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {schedStatus !== 'Discontinued' && !isEditingTimes && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleOpenInlineTimes(med)}
                                className="p-1.5 rounded-lg bg-[#F5F4FA] border border-[#DCD6EC] text-[#334155] hover:bg-[#C9DFF0]/60 cursor-pointer"
                                title="Edit reminder timings"
                                aria-label={`Edit timings for ${med.name}`}
                              >
                                <Clock className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleStartEdit(med)}
                              className="p-1.5 rounded-lg bg-[#F5F4FA] border border-[#DCD6EC] text-[#334155] hover:bg-[#D9D0F0]/60 cursor-pointer"
                              title="Edit prescription details"
                              aria-label={`Edit ${med.name}`}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            {schedStatus === 'Active' ? (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleChangeStatus(med, 'paused')}
                                className="p-1.5 rounded-lg bg-[#F5F4FA] border border-[#DCD6EC] text-[#92400E] hover:bg-[#F6E5AE]/70 cursor-pointer"
                                title="Pause schedule"
                                aria-label={`Pause ${med.name}`}
                              >
                                <Pause className="w-3.5 h-3.5" />
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleChangeStatus(med, 'active')}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#DCEDE2] text-[#166534] text-[11px] font-semibold hover:bg-[#CBE3D3] cursor-pointer"
                                title="Reactivate schedule"
                              >
                                <Play className="w-3 h-3" />
                                <span>Reactivate</span>
                              </button>
                            )}
                            {schedStatus !== 'Discontinued' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => {
                                  setDiscontinueConfirmId(med.id);
                                  setDiscontinueReasonDraft('');
                                  setInlineTimeMedId(null);
                                }}
                                className="p-1.5 rounded-lg bg-[#F5F4FA] border border-[#DCD6EC] text-[#991B1B] hover:bg-[#F2B8B5]/65 cursor-pointer"
                                title="Discontinue prescription"
                                aria-label={`Discontinue ${med.name}`}
                              >
                                <Ban className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                      {isConfirmingDiscontinue && (
                        <tr className="bg-[#F2B8B5]/20">
                          <td colSpan={7} className="px-3 py-2.5">
                            <div className="flex flex-wrap items-center gap-2 justify-between">
                              <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
                                <span className="text-xs font-semibold text-[#991B1B]">
                                  Discontinue {med.name}?
                                </span>
                                <input
                                  type="text"
                                  maxLength={400}
                                  value={discontinueReasonDraft}
                                  onChange={(e) => setDiscontinueReasonDraft(e.target.value)}
                                  placeholder="Optional reason (saved in history)…"
                                  className="flex-1 min-w-[180px] px-2.5 py-1 rounded-lg border border-[#E8A09C] bg-white text-xs text-[#334155] placeholder:text-[#94A3B8]"
                                />
                              </div>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleConfirmDiscontinue(med)}
                                  className="px-3 py-1 rounded-lg bg-[#F2B8B5] text-[#991B1B] text-xs font-semibold hover:bg-[#EAA39F] disabled:opacity-60 cursor-pointer"
                                >
                                  Confirm Discontinue
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDiscontinueConfirmId(null);
                                    setDiscontinueReasonDraft('');
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-white border border-[#DCD6EC] text-[#475569] text-xs cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* F. Medication Reports */}
      <div
        ref={reportsRef}
        className="scroll-mt-24 rounded-[20px] bg-white border border-[#DCD6EC] p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#243B53]" />
            <div>
              <h3 className="font-display font-bold text-base text-[#243B53]">
                Medication Reports
              </h3>
              <p className="text-xs text-[#64748B]">
                Patient-wise reminder acknowledgment summaries. Export individual reports as PDF or CSV.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 bg-[#F5F4FA] border border-[#E6E1F2] rounded-xl p-1">
            {([7, 30, 90] as const).map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => setReportWindowDays(days)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                  reportWindowDays === days
                    ? 'bg-[#D9D0F0] text-[#19324D] font-semibold'
                    : 'text-[#64748B] hover:text-[#19324D]'
                }`}
              >
                {days} days
              </button>
            ))}
          </div>
        </div>

        {patientReports.length === 0 ? (
          <p className="text-xs text-[#64748B] bg-[#FAF9F6] rounded-xl border border-[#ECE8DF] p-6 text-center">
            No assigned patients to report on.
          </p>
        ) : (
          <div className="overflow-x-auto -mx-2 px-2">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E6E1F2] text-[#334155]">
                  <th className="py-2 pr-3 font-semibold">Patient</th>
                  <th className="py-2 pr-3 font-semibold text-right">Active Rx</th>
                  <th className="py-2 pr-3 font-semibold text-right">Scheduled</th>
                  <th className="py-2 pr-3 font-semibold text-right">Acknowledged</th>
                  <th className="py-2 pr-3 font-semibold text-right">Missed</th>
                  <th className="py-2 pr-3 font-semibold text-right">Pending</th>
                  <th className="py-2 pr-3 font-semibold text-right">Adherence</th>
                  <th className="py-2 font-semibold text-right">Report</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0ECF7]">
                {patientReports.map((rep) => {
                  const isExpanded = expandedReportPatientId === rep.patientId;
                  return (
                    <tr key={rep.patientId}>
                      <td className="py-2.5 pr-3">
                        <p className="font-semibold text-[#19324D]">{rep.patientName}</p>
                        <p className="text-[11px] text-[#64748B]">{rep.patientEmail}</p>
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-[#334155]">
                        {rep.activePrescriptions}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-[#19324D] font-semibold">
                        {rep.totalScheduled}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-[#166534] font-semibold">
                        {rep.acknowledged}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-[#991B1B] font-semibold">
                        {rep.missed}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-[#92400E] font-semibold">
                        {rep.pending}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums font-bold">
                        {rep.adherenceRate === null ? (
                          <span className="text-[#64748B]">—</span>
                        ) : (
                          <span
                            className={
                              rep.adherenceRate >= 80
                                ? 'text-[#166534]'
                                : rep.adherenceRate >= 50
                                  ? 'text-[#92400E]'
                                  : 'text-[#991B1B]'
                            }
                          >
                            {rep.adherenceRate}%
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedReportPatientId(isExpanded ? null : rep.patientId)
                            }
                            className="px-2.5 py-1 rounded-lg bg-[#F5F4FA] border border-[#DCD6EC] text-[11px] font-medium text-[#243B53] hover:bg-[#D9D0F0]/60 cursor-pointer"
                          >
                            {isExpanded ? 'Hide' : 'View'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadPdf(rep)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#C9DFF0] text-[#19324D] text-[11px] font-semibold hover:bg-[#B8D3E8] cursor-pointer"
                            title="Download PDF report"
                          >
                            <Download className="w-3 h-3" />
                            <span>PDF</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadCsv(rep)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#DCEDE2] text-[#166534] text-[11px] font-semibold hover:bg-[#CBE3D3] cursor-pointer"
                            title="Download CSV report"
                          >
                            <FileSpreadsheet className="w-3 h-3" />
                            <span>CSV</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {expandedReport && (
          <div className="rounded-2xl bg-[#F5F4FA] border border-[#DCD6EC] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="font-display font-bold text-sm text-[#19324D]">
                  Adherence Detail · {expandedReport.patientName} (Last {reportWindowDays} days)
                </h4>
                <p className="text-[11px] text-[#64748B]">
                  {expandedReport.totalScheduled} scheduled · {expandedReport.acknowledged} acknowledged ·{' '}
                  {expandedReport.missed} missed · {expandedReport.pending} pending ·{' '}
                  {expandedReport.adherenceRate === null
                    ? 'No resolved reminders yet'
                    : `${expandedReport.adherenceRate}% acknowledgment rate`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setExpandedReportPatientId(null)}
                className="text-xs font-medium text-[#64748B] hover:text-[#19324D] cursor-pointer"
              >
                Close
              </button>
            </div>

            {expandedReport.history.length === 0 ? (
              <p className="text-xs text-[#64748B] bg-white rounded-xl border border-[#E6E1F2] p-4 text-center">
                No scheduled reminders during this period.
              </p>
            ) : (
              <div className="max-h-56 overflow-y-auto rounded-xl bg-white border border-[#E6E1F2] divide-y divide-[#F0ECF7]">
                {expandedReport.history.slice(0, 40).map((row) => (
                  <div
                    key={row.key}
                    className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-mono text-[11px] text-[#64748B] tabular-nums mr-2">
                        {formatDisplayDate(row.date)} · {formatDisplayTime(row.time)}
                      </span>
                      <span className="font-semibold text-[#19324D]">{row.medicationName}</span>
                      <span className="text-[#475569]"> ({row.dosage})</span>
                    </div>
                    <ReminderStatusBadge status={row.status} isDueNow={row.isDueNow} />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* G. Medication History */}
      <div
        ref={historyRef}
        className="scroll-mt-24 rounded-[20px] bg-white border border-[#DCD6EC] p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-[#243B53]" />
            <div>
              <h3 className="font-display font-bold text-base text-[#243B53]">
                Medication History
              </h3>
              <p className="text-xs text-[#64748B]">
                Complete audit trail of prescriptions, modifications, permanently retained discontinued medications, and reminder acknowledgments.
              </p>
            </div>
          </div>

          <select
            value={historyPatientFilter}
            onChange={(e) => setHistoryPatientFilter(e.target.value)}
            aria-label="Filter medication history by patient"
            className="px-3 py-1.5 rounded-xl border border-[#DCD6EC] bg-[#FAF9F6] text-xs text-[#334155]"
          >
            <option value="all">All assigned patients</option>
            {patients.map((p) => (
              <option key={p.patientId} value={p.patientId}>
                {p.fullName}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 bg-[#F5F4FA] border border-[#E6E1F2] rounded-xl p-1 w-fit">
          {[
            { id: 'prescriptions' as const, label: `All Prescriptions (${historyMeds.length})` },
            { id: 'modifications' as const, label: `Modifications (${historyFilteredEvents.length})` },
            { id: 'discontinued' as const, label: `Discontinued (${historyDiscontinuedMeds.length})` },
            { id: 'reminders' as const, label: `Reminder & Ack History (${historyReminderList.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setHistoryTab(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                historyTab === tab.id
                  ? 'bg-[#D9D0F0] text-[#19324D] font-semibold'
                  : 'text-[#64748B] hover:text-[#19324D]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {historyTab === 'prescriptions' && (
          historyMeds.length === 0 ? (
            <p className="text-xs text-[#64748B] bg-[#FAF9F6] rounded-xl border border-[#ECE8DF] p-5 text-center">
              No prescriptions found.
            </p>
          ) : (
            <div className="overflow-x-auto -mx-2 px-2">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E6E1F2] text-[#334155]">
                    <th className="py-2 pr-3 font-semibold">Patient</th>
                    <th className="py-2 pr-3 font-semibold">Medicine</th>
                    <th className="py-2 pr-3 font-semibold">Dosage</th>
                    <th className="py-2 pr-3 font-semibold">Prescriber</th>
                    <th className="py-2 pr-3 font-semibold">Dates</th>
                    <th className="py-2 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0ECF7]">
                  {historyMeds.map((med) => {
                    const st = getScheduleStatus(med, todayStr);
                    return (
                      <tr key={med.id}>
                        <td className="py-2.5 pr-3 font-semibold text-[#19324D]">
                          {med.patientName ?? `Patient #${med.patientId ?? ''}`}
                        </td>
                        <td className="py-2.5 pr-3 text-[#19324D] font-medium">{med.name}</td>
                        <td className="py-2.5 pr-3 text-[#475569]">{med.dosage}</td>
                        <td className="py-2.5 pr-3 text-[#475569]">
                          {med.doctorName ?? 'Care Team'}
                        </td>
                        <td className="py-2.5 pr-3 text-[#64748B] tabular-nums whitespace-nowrap">
                          {formatDisplayDate(getEffectiveStartDate(med))} —{' '}
                          {getEffectiveEndDate(med)
                            ? formatDisplayDate(getEffectiveEndDate(med))
                            : 'Ongoing'}
                        </td>
                        <td className="py-2.5">
                          <StatusTag status={mapScheduleStatusToTag(st)} label={st} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        )}

        {historyTab === 'modifications' && (
          historyFilteredEvents.length === 0 ? (
            <p className="text-xs text-[#64748B] bg-[#FAF9F6] rounded-xl border border-[#ECE8DF] p-5 text-center">
              No prescription modification records yet. Creating, editing, reactivating, or discontinuing a prescription logs an entry here.
            </p>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {historyFilteredEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-xl bg-[#FAF9F6] border border-[#E6E1F2] px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <HistoryActionBadge action={ev.action} />
                      <span className="text-xs font-semibold text-[#19324D]">
                        {ev.patientName ?? 'Patient'} —{' '}
                        {ev.medicationName ?? `Prescription #${ev.medicationId}`}
                      </span>
                    </div>
                    <p className="text-xs text-[#475569]">{ev.details}</p>
                    <p className="text-[11px] text-[#64748B] inline-flex items-center gap-1">
                      <UserCheck className="w-3 h-3" />
                      <span>{ev.actorName}</span>
                    </p>
                  </div>
                  <span className="text-[11px] text-[#64748B] tabular-nums whitespace-nowrap shrink-0">
                    {formatTimestamp(ev.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          )
        )}

        {historyTab === 'discontinued' && (
          historyDiscontinuedMeds.length === 0 ? (
            <p className="text-xs text-[#64748B] bg-[#FAF9F6] rounded-xl border border-[#ECE8DF] p-5 text-center">
              No discontinued prescriptions. When a prescription is discontinued, it is retained here permanently along with its reminder logs.
            </p>
          ) : (
            <div className="space-y-2.5">
              {historyDiscontinuedMeds.map((med) => (
                <div
                  key={med.id}
                  className="rounded-xl bg-[#FAF9F6] border border-[#E6E1F2] p-3.5 flex flex-wrap items-start justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-xs sm:text-sm font-semibold text-[#19324D]">
                        {med.patientName ?? `Patient #${med.patientId ?? ''}`} — {med.name}{' '}
                        <span className="font-normal text-[#475569]">({med.dosage})</span>
                      </p>
                      <StatusTag status="discontinued" label="Discontinued" />
                    </div>
                    <p className="text-[11px] text-[#64748B]">
                      Discontinued: {formatTimestamp(med.discontinuedAt)} · Prescribed by{' '}
                      {med.doctorName ?? 'Care Team'} · Original window{' '}
                      {formatDisplayDate(getEffectiveStartDate(med))} —{' '}
                      {getEffectiveEndDate(med)
                        ? formatDisplayDate(getEffectiveEndDate(med))
                        : 'Ongoing'}
                    </p>
                    {med.discontinuedReason && (
                      <p className="text-xs text-[#991B1B]">Reason: {med.discontinuedReason}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={busyMedId === med.id}
                    onClick={() => void handleChangeStatus(med, 'active')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#DCEDE2] text-[#166534] text-xs font-semibold hover:bg-[#CBE3D3] disabled:opacity-60 cursor-pointer shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reactivate</span>
                  </button>
                </div>
              ))}
            </div>
          )
        )}

        {historyTab === 'reminders' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['all', 'Acknowledged', 'Missed', 'Pending'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setHistoryReminderStatus(st)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                    historyReminderStatus === st
                      ? 'bg-[#C9DFF0] text-[#19324D] font-semibold'
                      : 'bg-[#FAF9F6] border border-[#E8E4DC] text-[#64748B] hover:text-[#19324D]'
                  }`}
                >
                  {st === 'all' ? 'All statuses' : st}
                </button>
              ))}
            </div>

            {visibleReminderHistory.length === 0 ? (
              <p className="text-xs text-[#64748B] bg-[#FAF9F6] rounded-xl border border-[#ECE8DF] p-5 text-center">
                No reminder records found for this filter.
              </p>
            ) : (
              <>
                <div className="overflow-x-auto -mx-2 px-2">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[#E6E1F2] text-[#334155]">
                        <th className="py-2 pr-3 font-semibold">Date &amp; Time</th>
                        <th className="py-2 pr-3 font-semibold">Patient</th>
                        <th className="py-2 pr-3 font-semibold">Medicine</th>
                        <th className="py-2 pr-3 font-semibold">Dosage</th>
                        <th className="py-2 pr-3 font-semibold">Status</th>
                        <th className="py-2 font-semibold">Acknowledged At</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0ECF7]">
                      {visibleReminderHistory.map((occ) => (
                        <tr key={occ.key}>
                          <td className="py-2 pr-3 font-mono text-[#334155] tabular-nums whitespace-nowrap">
                            {formatDisplayDate(occ.date)} · {formatDisplayTime(occ.time)}
                          </td>
                          <td className="py-2 pr-3 font-medium text-[#19324D]">
                            {occ.patientName ?? `Patient #${occ.patientId ?? ''}`}
                          </td>
                          <td className="py-2 pr-3 font-semibold text-[#19324D]">
                            {occ.medicationName}
                          </td>
                          <td className="py-2 pr-3 text-[#475569]">{occ.dosage}</td>
                          <td className="py-2 pr-3">
                            <ReminderStatusBadge status={occ.status} isDueNow={occ.isDueNow} />
                          </td>
                          <td className="py-2 text-[#64748B] tabular-nums whitespace-nowrap">
                            {occ.acknowledgedAt ? formatTimestamp(occ.acknowledgedAt) : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {historyReminderList.length > 15 && (
                  <button
                    type="button"
                    onClick={() => setShowAllReminderHistory((prev) => !prev)}
                    className="text-xs font-semibold text-[#243B53] hover:text-[#19324D] underline cursor-pointer"
                  >
                    {showAllReminderHistory
                      ? 'Show fewer rows'
                      : `Show all ${historyReminderList.length} records`}
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
