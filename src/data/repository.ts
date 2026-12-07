
import { db, createId } from './database';

import type {
  CheckIn,
  Habit,
  ProgressEntry,
  Resolution,
  ResolutionDraft,
  ResolutionReview,
  DailyAvailability,
  ScheduledActivity,
  ScheduleProposal,
} from '../domain/types';

import { isFutureDate, isValidDateString } from '../domain/dates';

const timestamp = () => new Date().toISOString();

export const repository = {
  // --------------------------------
  // EXISTING DATA RETRIEVAL
  // --------------------------------

  resolutions: () => db.resolutions.toArray(),

  entries: () => db.entries.toArray(),

  habits: () => db.habits.toArray(),

  checkIns: () => db.checkIns.toArray(),

  latestReview: () => db.reviews.orderBy('date').last(),

  reviews: () => db.reviews.orderBy('date').reverse().toArray(),

  // --------------------------------
  // EXISTING REVIEW FUNCTIONS
  // --------------------------------

  async saveReview(
    draft: Pick<
      ResolutionReview,
      'date' | 'rating' | 'reflection' | 'nextStep'
    >,
  ) {
    if (!isValidDateString(draft.date) || isFutureDate(draft.date)) {
      throw new Error(
        'Enter a valid check-in date that is not in the future.',
      );
    }

    if (
      !Number.isInteger(draft.rating) ||
      draft.rating < 1 ||
      draft.rating > 5
    ) {
      throw new Error('Choose a rating from 1 to 5.');
    }

    const existing = await db.reviews
      .where('date')
      .equals(draft.date)
      .first();

    const now = timestamp();

    const record: ResolutionReview = {
      ...draft,
      id: existing?.id ?? createId(),
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };

    await db.reviews.put(record);

    return record.id;
  },

  // --------------------------------
  // EXISTING RESOLUTION FUNCTIONS
  // --------------------------------

  async saveResolution(
    draft: ResolutionDraft,
    id?: string,
  ): Promise<string> {
    if (!draft.title.trim()) {
      throw new Error('Resolution title cannot be blank.');
    }

    const now = timestamp();

    const existing = id
      ? await db.resolutions.get(id)
      : undefined;

    const record: Resolution = {
      ...draft,
      id: id ?? createId(),
      archived: existing?.archived ?? false,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };

    await db.resolutions.put(record);

    return record.id;
  },

  async archiveResolution(id: string, archived: boolean) {
    if (!archived) {
      const [resolution, entries] = await Promise.all([
        db.resolutions.get(id),
        db.entries.where('resolutionId').equals(id).toArray(),
      ]);

      if (
        resolution &&
        entries.reduce((sum, entry) => sum + entry.value, 0) >=
          resolution.target
      ) {
        return;
      }
    }

    await db.resolutions.update(id, {
      archived,
      updatedAt: timestamp(),
    });
  },

  async deleteResolution(id: string) {
    await db.transaction(
      'rw',
      db.resolutions,
      db.entries,
      db.habits,
      async () => {
        await db.entries.where('resolutionId').equals(id).delete();

        await db.habits
          .where('resolutionId')
          .equals(id)
          .modify({
            resolutionId: undefined,
            updatedAt: timestamp(),
          });

        await db.resolutions.delete(id);
      },
    );
  },

  // --------------------------------
  // EXISTING PROGRESS FUNCTIONS
  // --------------------------------

  async saveEntry(
    entry: Omit<
      ProgressEntry,
      'id' | 'createdAt' | 'updatedAt'
    >,
    id?: string,
  ) {
    if (!Number.isFinite(entry.value) || entry.value <= 0) {
      throw new Error('Progress must be positive.');
    }

    if (!isValidDateString(entry.date) || isFutureDate(entry.date)) {
      throw new Error(
        'Enter a valid progress date that is not in the future.',
      );
    }

    const now = timestamp();

    const existing = id
      ? await db.entries.get(id)
      : undefined;

    const record: ProgressEntry = {
      ...entry,
      id: id ?? createId(),
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };

    await db.entries.put(record);

    return record.id;
  },

  async deleteEntry(id: string) {
    await db.entries.delete(id);
  },

  // --------------------------------
  // EXISTING HABIT FUNCTIONS
  // --------------------------------

  async saveHabit(
    draft: Pick<
      Habit,
      | 'title'
      | 'description'
      | 'resolutionId'
      | 'what'
      | 'preferredTime'
      | 'where'
      | 'durationMinutes'
      | 'frequencyPerWeek'
    >,
    id?: string,
  ) {
    if (!draft.title.trim()) {
      throw new Error('Habit title cannot be blank.');
    }

    if (
      draft.durationMinutes !== undefined &&
      (!Number.isInteger(draft.durationMinutes) ||
        draft.durationMinutes <= 0)
    ) {
      throw new Error('Habit duration must be a positive number.');
    }

    if (
      draft.frequencyPerWeek !== undefined &&
      (!Number.isInteger(draft.frequencyPerWeek) ||
        draft.frequencyPerWeek < 1 ||
        draft.frequencyPerWeek > 7)
    ) {
      throw new Error('Habit frequency must be between 1 and 7.');
    }

    const now = timestamp();

    const existing = id
      ? await db.habits.get(id)
      : undefined;

    const record: Habit = {
      ...existing,
      ...draft,
      id: id ?? createId(),
      archived: existing?.archived ?? false,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };

    await db.habits.put(record);

    return record.id;
  },

  async archiveHabit(id: string, archived: boolean) {
    await db.habits.update(id, {
      archived,
      updatedAt: timestamp(),
    });
  },

  async deleteHabit(id: string) {
    await db.transaction(
      'rw',
      db.habits,
      db.checkIns,
      db.scheduledActivities,
      async () => {
        await db.checkIns.where('habitId').equals(id).delete();

        // Delete future/planned activities for this habit.
        await db.scheduledActivities
          .where('habitId')
          .equals(id)
          .filter((activity) => activity.status === 'planned')
          .delete();

        await db.habits.delete(id);
      },
    );
  },

  // --------------------------------
  // EXISTING CHECK-IN FUNCTIONS
  // --------------------------------

  async setCheckIn(
    habitId: string,
    date: string,
    checked: boolean,
  ) {
    if (checked) {
      if (!isValidDateString(date) || isFutureDate(date)) {
        throw new Error(
          'Check-ins need a valid date that is not in the future.',
        );
      }

      const record: CheckIn = {
        id: createId(),
        habitId,
        date,
        createdAt: timestamp(),
      };

      await db.checkIns.put(record);
    } else {
      await db.checkIns
        .where('[habitId+date]')
        .equals([habitId, date])
        .delete();
    }
  },

  // =================================
  // NEW ADAPTIVE PLANNING FUNCTIONS
  // =================================

  // --------------------------------
  // DAILY AVAILABILITY
  // --------------------------------

  dailyAvailability: () =>
    db.dailyAvailability.orderBy('date').toArray(),

  async availabilityForDate(date: string) {
    return db.dailyAvailability
      .where('date')
      .equals(date)
      .first();
  },

  async saveAvailability(
    date: string,
    availableMinutes: number,
  ) {
    if (!isValidDateString(date)) {
      throw new Error('Enter a valid date.');
    }

    if (
      !Number.isInteger(availableMinutes) ||
      availableMinutes < 0
    ) {
      throw new Error(
        'Available time must be a non-negative number of minutes.',
      );
    }

    const existing = await db.dailyAvailability
      .where('date')
      .equals(date)
      .first();

    const record: DailyAvailability = {
      id: existing?.id ?? createId(),
      date,
      availableMinutes,
    };

    await db.dailyAvailability.put(record);

    return record.id;
  },

  async deleteAvailability(date: string) {
    await db.dailyAvailability
      .where('date')
      .equals(date)
      .delete();
  },

  // --------------------------------
  // SCHEDULED ACTIVITIES
  // --------------------------------

  scheduledActivities: () =>
    db.scheduledActivities.orderBy('date').toArray(),

  async activitiesForDate(date: string) {
    return db.scheduledActivities
      .where('date')
      .equals(date)
      .toArray();
  },

  async activitiesBetween(
    startDate: string,
    endDate: string,
  ) {
    return db.scheduledActivities
      .where('date')
      .between(startDate, endDate, true, true)
      .toArray();
  },

  async saveScheduledActivities(
    activities: ScheduledActivity[],
  ) {
    if (activities.length === 0) return;

    for (const activity of activities) {
      if (
        !isValidDateString(activity.date) ||
        !Number.isInteger(activity.durationMinutes) ||
        activity.durationMinutes <= 0
      ) {
        throw new Error('Invalid scheduled activity.');
      }
    }

    await db.scheduledActivities.bulkPut(activities);
  },

  async updateActivityStatus(
    id: string,
    status: ScheduledActivity['status'],
  ) {
    const activity = await db.scheduledActivities.get(id);

    if (!activity) {
      throw new Error('Scheduled activity not found.');
    }

    await db.scheduledActivities.update(id, {
      status,
      updatedAt: timestamp(),
    });
  },

  // --------------------------------
  // SCHEDULE PROPOSALS
  // --------------------------------

  scheduleProposals: () =>
    db.scheduleProposals.orderBy('createdAt').reverse().toArray(),

  pendingProposals: () =>
    db.scheduleProposals
      .where('status')
      .equals('pending')
      .toArray(),

  async saveScheduleProposal(
    draft: Pick<
      ScheduleProposal,
      'reason' | 'proposedActivities' | 'replacedActivityIds'
    >,
  ) {
    if (!draft.reason.trim()) {
      throw new Error('A proposal reason is required.');
    }

    const now = timestamp();

    const proposal: ScheduleProposal = {
      id: createId(),
      reason: draft.reason,
      proposedActivities: draft.proposedActivities,
      replacedActivityIds: draft.replacedActivityIds ?? [],
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    };

    await db.scheduleProposals.add(proposal);

    return proposal.id;
  },

  async approveScheduleProposal(id: string) {
    const proposal = await db.scheduleProposals.get(id);

    if (!proposal) {
      throw new Error('Schedule proposal not found.');
    }

    if (proposal.status !== 'pending') {
      throw new Error('This proposal has already been reviewed.');
    }

    await db.transaction(
      'rw',
      db.scheduleProposals,
      db.scheduledActivities,
      async () => {
        // Remove only the old activities being replaced.
        // Completed and missed history remains untouched.
        if (proposal.replacedActivityIds?.length) {
          for (const activityId of proposal.replacedActivityIds) {
            const oldActivity =
              await db.scheduledActivities.get(activityId);

            if (oldActivity?.status === 'planned') {
              await db.scheduledActivities.delete(activityId);
            }
          }
        }

        // Add the newly approved activities.
        await db.scheduledActivities.bulkPut(
          proposal.proposedActivities,
        );

        // Mark the proposal as approved.
        await db.scheduleProposals.update(id, {
          status: 'approved',
          updatedAt: timestamp(),
        });
      },
    );
  },

  async rejectScheduleProposal(id: string) {
    const proposal = await db.scheduleProposals.get(id);

    if (!proposal) {
      throw new Error('Schedule proposal not found.');
    }

    if (proposal.status !== 'pending') {
      throw new Error('This proposal has already been reviewed.');
    }

    await db.scheduleProposals.update(id, {
      status: 'rejected',
      updatedAt: timestamp(),
    });
  },
};
