
export type Resolution = {
  id: string;
  title: string;
  description: string;
  category: string;
  target: number;
  unit: string;
  startDate: string;
  deadline: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
};

export type ProgressEntry = {
  id: string;
  resolutionId: string;
  value: number;
  date: string;
  note: string;
  createdAt: string;
  updatedAt: string;
};

export type Habit = {
  id: string;
  title: string;
  description: string;
  resolutionId?: string;

  // Adaptive planning fields
  what?: string;
  preferredTime?: string;
  where?: string;
  durationMinutes?: number;
  frequencyPerWeek?: number;

  archived: boolean;
  createdAt: string;
  updatedAt: string;
};

export type CheckIn = {
  id: string;
  habitId: string;
  date: string;
  createdAt: string;
};

export type ResolutionDraft = Omit<
  Resolution,
  'id' | 'archived' | 'createdAt' | 'updatedAt'
>;

export type ResolutionReview = {
  id: string;
  date: string;
  rating: number;
  reflection: string;
  nextStep: string;
  createdAt: string;
  updatedAt: string;
};

// --------------------------------
// ADAPTIVE PLANNING TYPES
// --------------------------------

export type DailyAvailability = {
  id: string;
  date: string;
  availableMinutes: number;
};

export type ScheduledActivity = {
  id: string;
  habitId: string;
  resolutionId?: string;
  date: string;
  durationMinutes: number;

  status: 'planned' | 'completed' | 'missed';

  // Identifies the original date if rescheduled
  rescheduledFrom?: string;

  createdAt: string;
  updatedAt: string;
};

export type ScheduleProposal = {
  id: string;
  reason: string;

  status: 'pending' | 'approved' | 'rejected';

  proposedActivities: ScheduledActivity[];

  // IDs of old planned activities being replaced
  replacedActivityIds?: string[];

  createdAt: string;
  updatedAt: string;
};
