
import type {
  Habit,
  DailyAvailability,
  ScheduledActivity,
} from '../types';

type ScheduleInput = {
  habits: Habit[];
  availability: DailyAvailability[];
  startDate: string;
  endDate: string;
};

type ScheduleResult = {
  activities: ScheduledActivity[];
  unscheduled: {
    habitId: string;
    habitTitle: string;
    date: string;
    reason: string;
  }[];
};

// Convert YYYY-MM-DD into a date without timezone problems.
function parseDate(date: string): Date {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(year, month - 1, day);
}

// Convert a Date back into YYYY-MM-DD.
function formatDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

// Get every date between the start and end dates.
function getDates(startDate: string, endDate: string): string[] {
  const dates: string[] = [];
  const current = parseDate(startDate);
  const end = parseDate(endDate);

  while (current <= end) {
    dates.push(formatDate(current));
    current.setDate(current.getDate() + 1);
  }

  return dates;
}

// Calculate how many times a habit should occur
// during the selected planning period.
function calculateOccurrences(
  frequencyPerWeek: number,
  numberOfDays: number,
): number {
  return Math.ceil((frequencyPerWeek * numberOfDays) / 7);
}

// Generate a schedule for the selected habits.
export function generateSchedule(
  input: ScheduleInput,
): ScheduleResult {
  const { habits, availability, startDate, endDate } = input;

  const dates = getDates(startDate, endDate);

  const activities: ScheduledActivity[] = [];
  const unscheduled: ScheduleResult['unscheduled'] = [];

  // Track how many minutes are already assigned to each day.
  const usedMinutes: Record<string, number> = {};

  const availableMinutes: Record<string, number> = {};

  for (const day of availability) {
    availableMinutes[day.date] = day.availableMinutes;
    usedMinutes[day.date] = 0;
  }

  // Consider only active habits with valid planning details.
  const validHabits = habits.filter(
    (habit) =>
      !habit.archived &&
      (habit.durationMinutes ?? 0) > 0 &&
      (habit.frequencyPerWeek ?? 0) > 0,
  );

  // Schedule longer habits first to reduce the chance
  // of leaving activities that cannot fit into any day.
  const sortedHabits = [...validHabits].sort(
    (a, b) =>
      (b.durationMinutes ?? 0) -
      (a.durationMinutes ?? 0),
  );

  for (const habit of sortedHabits) {
    const duration = habit.durationMinutes!;
    const frequency = habit.frequencyPerWeek!;

    const occurrenceCount = calculateOccurrences(
      frequency,
      dates.length,
    );

    // Spread the occurrences across the planning period.
    for (let i = 0; i < occurrenceCount; i++) {
      const preferredIndex = Math.floor(
        (i * dates.length) / occurrenceCount,
      );

      // Start from the preferred date and find
      // the day with enough remaining availability.
      const candidateDates = [
        ...dates.slice(preferredIndex),
        ...dates.slice(0, preferredIndex),
      ];

      let assignedDate: string | undefined;

      for (const date of candidateDates) {
        const remaining =
          (availableMinutes[date] ?? 0) -
          (usedMinutes[date] ?? 0);

        if (remaining >= duration) {
          assignedDate = date;
          break;
        }
      }

      if (!assignedDate) {
        unscheduled.push({
          habitId: habit.id,
          habitTitle: habit.title,
          date: dates[preferredIndex],
          reason: 'Not enough available time on any day.',
        });

        continue;
      }

      usedMinutes[assignedDate] += duration;

      const now = new Date().toISOString();

      activities.push({
        id: crypto.randomUUID(),
        habitId: habit.id,
        resolutionId: habit.resolutionId,
        date: assignedDate,
        durationMinutes: duration,
        status: 'planned',
        createdAt: now,
        updatedAt: now,
      });
    }
  }

  return {
    activities,
    unscheduled,
  };
}
