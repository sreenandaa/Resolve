
import Dexie, { type Table } from 'dexie';

import type {
  CheckIn,
  Habit,
  ProgressEntry,
  Resolution,
  ResolutionReview,
  DailyAvailability,
  ScheduledActivity,
  ScheduleProposal,
} from '../domain/types';

export class ResolveDatabase extends Dexie {
  resolutions!: Table<Resolution, string>;
  entries!: Table<ProgressEntry, string>;
  habits!: Table<Habit, string>;
  checkIns!: Table<CheckIn, string>;
  reviews!: Table<ResolutionReview, string>;

  dailyAvailability!: Table<DailyAvailability, string>;
  scheduledActivities!: Table<ScheduledActivity, string>;
  scheduleProposals!: Table<ScheduleProposal, string>;

  constructor() {
    super('resolve-database');

    // Original database structure
    this.version(1).stores({
      resolutions: 'id, archived, deadline',
      entries: 'id, resolutionId, date',
      habits: 'id, archived, resolutionId',
      checkIns: 'id, &[habitId+date], habitId, date',
    });

    // Version 2: Added reviews
    this.version(2).stores({
      resolutions: 'id, archived, deadline',
      entries: 'id, resolutionId, date',
      habits: 'id, archived, resolutionId',
      checkIns: 'id, &[habitId+date], habitId, date',
      reviews: 'id, date',
    });

    // Version 3: Added adaptive planning
    this.version(3).stores({
      resolutions: 'id, archived, deadline',
      entries: 'id, resolutionId, date',
      habits: 'id, archived, resolutionId',
      checkIns: 'id, &[habitId+date], habitId, date',
      reviews: 'id, date',

      dailyAvailability: 'id, &date',
      scheduledActivities: 'id, habitId, resolutionId, date, status',
      scheduleProposals: 'id, status, createdAt',
    });
  }
}

export const db = new ResolveDatabase();

export function createId(): string {
  return crypto.randomUUID();
}
