
import { describe, expect, it } from 'vitest';

import { generateSchedule } from './scheduler';

import type {
  Habit,
  DailyAvailability,
} from '../types';

// Sample habits used for testing
const createHabit = (
  id: string,
  title: string,
  durationMinutes: number,
  frequencyPerWeek: number,
  archived = false,
): Habit => ({
  id,
  title,
  description: '',
  durationMinutes,
  frequencyPerWeek,
  archived,
  createdAt: '',
  updatedAt: '',
});

// Sample daily availability
const createAvailability = (
  date: string,
  availableMinutes: number,
): DailyAvailability => ({
  id: date,
  date,
  availableMinutes,
});

describe('generateSchedule', () => {
  const startDate = '2026-12-07';
  const endDate = '2026-12-13';

  it('generates activities for active habits', () => {
    const habits = [
      createHabit('h1', 'Reading', 30, 7),
    ];

    const availability = Array.from(
      { length: 7 },
      (_, index) =>
        createAvailability(
          `2026-12-${String(7 + index).padStart(2, '0')}`,
          60,
        ),
    );

    const result = generateSchedule({
      habits,
      availability,
      startDate,
      endDate,
    });

    expect(result.activities).toHaveLength(7);
    expect(result.unscheduled).toHaveLength(0);
  });

  it('does not schedule more time than available', () => {
    const habits = [
      createHabit('h1', 'Reading', 30, 7),
      createHabit('h2', 'Exercise', 40, 7),
    ];

    const availability = Array.from(
      { length: 7 },
      (_, index) =>
        createAvailability(
          `2026-12-${String(7 + index).padStart(2, '0')}`,
          60,
        ),
    );

    const result = generateSchedule({
      habits,
      availability,
      startDate,
      endDate,
    });

    const dailyTotals: Record<string, number> = {};

    for (const activity of result.activities) {
      dailyTotals[activity.date] =
        (dailyTotals[activity.date] ?? 0) +
        activity.durationMinutes;
    }

    for (const date in dailyTotals) {
      expect(dailyTotals[date]).toBeLessThanOrEqual(60);
    }
  });

  it('reports activities that cannot fit', () => {
    const habits = [
      createHabit('h1', 'Long study session', 120, 7),
    ];

    const availability = Array.from(
      { length: 7 },
      (_, index) =>
        createAvailability(
          `2026-12-${String(7 + index).padStart(2, '0')}`,
          60,
        ),
    );

    const result = generateSchedule({
      habits,
      availability,
      startDate,
      endDate,
    });

    expect(result.activities).toHaveLength(0);
    expect(result.unscheduled).toHaveLength(7);
  });

  it('does not schedule archived habits', () => {
    const habits = [
      createHabit('h1', 'Reading', 30, 7, true),
    ];

    const availability = Array.from(
      { length: 7 },
      (_, index) =>
        createAvailability(
          `2026-12-${String(7 + index).padStart(2, '0')}`,
          60,
        ),
    );

    const result = generateSchedule({
      habits,
      availability,
      startDate,
      endDate,
    });

    expect(result.activities).toHaveLength(0);
  });

  it('schedules fewer occurrences for less frequent habits', () => {
    const habits = [
      createHabit('h1', 'Exercise', 30, 3),
    ];

    const availability = Array.from(
      { length: 7 },
      (_, index) =>
        createAvailability(
          `2026-12-${String(7 + index).padStart(2, '0')}`,
          60,
        ),
    );

    const result = generateSchedule({
      habits,
      availability,
      startDate,
      endDate,
    });

    expect(result.activities).toHaveLength(3);
  });

  it('does not schedule activities on days without availability', () => {
    const habits = [
      createHabit('h1', 'Reading', 30, 7),
    ];

    const availability = [
      createAvailability('2026-12-07', 0),
      createAvailability('2026-12-08', 60),
      createAvailability('2026-12-09', 0),
      createAvailability('2026-12-10', 60),
      createAvailability('2026-12-11', 0),
      createAvailability('2026-12-12', 60),
      createAvailability('2026-12-13', 0),
    ];

    const result = generateSchedule({
      habits,
      availability,
      startDate,
      endDate,
    });

    expect(
      result.activities.every(
        (activity) =>
          availability.find(
            (day) => day.date === activity.date,
          )!.availableMinutes > 0,
      ),
    ).toBe(true);
  });
});
