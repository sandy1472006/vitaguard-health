import { and, eq, inArray } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  doctors,
  medicationLogs,
  medications,
  notifications,
  patients,
  users,
} from '../db/schema.ts';
import {
  MISSED_GRACE_MINUTES,
  formatDisplayTime,
  getLocalDateStr,
  getReminderTimes,
  isMedicationScheduledOnDate,
  makeScheduledForKey,
  normalizeFrequency,
} from '../lib/medicationUtils.ts';
import { emitToPatient, emitToUser } from './realtime.ts';

declare global {
  var _pulseCareMedReminderTimer: ReturnType<typeof setInterval> | undefined;
}

export async function getDoctorNameMap(
  doctorIds: Array<number | null | undefined>,
): Promise<Map<number, string>> {
  const uniqueIds = Array.from(
    new Set(doctorIds.filter((id): id is number => typeof id === 'number' && id > 0)),
  );
  const map = new Map<number, string>();
  if (uniqueIds.length === 0) return map;

  const rows = await db
    .select({
      id: doctors.id,
      fullName: users.fullName,
    })
    .from(doctors)
    .innerJoin(users, eq(doctors.userId, users.id))
    .where(inArray(doctors.id, uniqueIds));

  for (const row of rows) {
    map.set(row.id, row.fullName);
  }
  return map;
}

export async function checkDueRemindersForPatient(
  patientId: number,
  now: Date = new Date(),
): Promise<number> {
  return dispatchDueReminders({ patientId, now });
}

export async function checkAndDispatchDueMedicationReminders(
  now: Date = new Date(),
): Promise<number> {
  return dispatchDueReminders({ now });
}

async function dispatchDueReminders(options: {
  patientId?: number;
  now: Date;
}): Promise<number> {
  try {
    const { patientId, now } = options;
    const todayStr = getLocalDateStr(now);
    const nowMinutes = now.getHours() * 60 + now.getMinutes();

    const conditions = [eq(medications.isActive, true), eq(medications.status, 'active')];
    if (patientId !== undefined) {
      conditions.push(eq(medications.patientId, patientId));
    }

    const activeRows = await db
      .select({
        med: medications,
        patientUserId: patients.userId,
      })
      .from(medications)
      .innerJoin(patients, eq(medications.patientId, patients.id))
      .where(and(...conditions));

    if (activeRows.length === 0) return 0;

    // Collect candidate due slots
    const candidates: Array<{
      med: typeof medications.$inferSelect;
      patientUserId: number;
      time: string;
      scheduledFor: string;
      dedupKey: string;
    }> = [];

    for (const row of activeRows) {
      const { med, patientUserId } = row;
      if (normalizeFrequency(med.frequency) === 'as_needed') continue;
      if (
        !isMedicationScheduledOnDate(
          {
            ...med,
            createdAt: med.createdAt?.toISOString() ?? null,
            updatedAt: med.updatedAt?.toISOString() ?? null,
            discontinuedAt: med.discontinuedAt?.toISOString() ?? null,
          },
          todayStr,
          false,
        )
      ) {
        continue;
      }

      const times = getReminderTimes(med);
      for (const time of times) {
        const [hh, mm] = time.split(':').map(Number);
        const schedMinutes = (hh || 0) * 60 + (mm || 0);
        const elapsed = nowMinutes - schedMinutes;
        if (elapsed >= 0 && elapsed <= MISSED_GRACE_MINUTES) {
          const scheduledFor = makeScheduledForKey(todayStr, time);
          candidates.push({
            med,
            patientUserId,
            time,
            scheduledFor,
            dedupKey: `med_due:${med.id}:${todayStr}:${time}`,
          });
        }
      }
    }

    if (candidates.length === 0) return 0;

    const medIds = Array.from(new Set(candidates.map((c) => c.med.id)));
    const existingLogs = await db
      .select({
        medicationId: medicationLogs.medicationId,
        scheduledFor: medicationLogs.scheduledFor,
        status: medicationLogs.status,
      })
      .from(medicationLogs)
      .where(inArray(medicationLogs.medicationId, medIds));

    const handledSlots = new Set<string>();
    for (const log of existingLogs) {
      if (log.status === 'acknowledged_self_reported' || log.status === 'missed') {
        handledSlots.add(`${log.medicationId}|${log.scheduledFor.trim()}`);
      }
    }

    let dispatched = 0;
    const touchedPatients = new Set<number>();

    for (const item of candidates) {
      if (
        handledSlots.has(`${item.med.id}|${item.scheduledFor}`) ||
        handledSlots.has(`${item.med.id}|${todayStr}`)
      ) {
        continue;
      }

      const inserted = await db
        .insert(notifications)
        .values({
          userId: item.patientUserId,
          title: `Medication Reminder Due: ${item.med.name}`,
          message: `${item.med.dosage} scheduled for ${formatDisplayTime(item.time)}.${
            item.med.instructions ? ` Instructions: ${item.med.instructions}` : ''
          } Please acknowledge in Medication & Care.`,
          category: 'medication',
          severity: 'info',
          dedupKey: item.dedupKey,
        })
        .onConflictDoNothing({
          target: [notifications.userId, notifications.dedupKey],
        })
        .returning();

      if (inserted[0]) {
        dispatched++;
        touchedPatients.add(item.med.patientId);
        emitToUser(item.patientUserId, 'notification:new', inserted[0]);
      }
    }

    for (const pid of touchedPatients) {
      emitToPatient(pid, 'medication:updated', { patientId: pid });
    }

    return dispatched;
  } catch (err) {
    console.error('Due medication reminder check failed:', err);
    return 0;
  }
}

export function startMedicationReminderScheduler(): void {
  if (global._pulseCareMedReminderTimer) return;

  // Initial pass shortly after boot so due reminders are surfaced promptly
  setTimeout(() => {
    void checkAndDispatchDueMedicationReminders();
  }, 5_000);

  global._pulseCareMedReminderTimer = setInterval(() => {
    void checkAndDispatchDueMedicationReminders();
  }, 60_000);
}
