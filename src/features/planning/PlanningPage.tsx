
import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { repository } from '../../data/repository';
import { generateSchedule } from '../../domain/planning/scheduler';
import type { Habit, DailyAvailability } from '../../domain/types';
import { ErrorMessage } from '../../components/ErrorMessage';

function getNextSevenDays(): string[] {
  const dates: string[] = [];
  const today = new Date();

  for (let i = 0; i < 7; i++) {
    const date = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() + i,
    );

    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');

    dates.push(`${year}-${month}-${day}`);
  }

  return dates;
}

function formatDate(date: string): string {
  return new Date(`${date}T00:00:00`).toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

export function PlanningPage() {
  const [habits, setHabits] = useState<Habit[]>([]);
  const [availability, setAvailability] = useState<
    Record<string, string>
  >({});
  const [preview, setPreview] = useState<
    ReturnType<typeof generateSchedule> | null
  >(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const dates = getNextSevenDays();

  useEffect(() => {
    async function loadData() {
      try {
        const [savedHabits, savedAvailability] = await Promise.all([
          repository.habits(),
          repository.dailyAvailability(),
        ]);

        setHabits(savedHabits.filter((habit) => !habit.archived));

        const values: Record<string, string> = {};

        for (const date of dates) {
          const saved = savedAvailability.find(
            (item) => item.date === date,
          );

          values[date] = saved
            ? String(saved.availableMinutes)
            : '';
        }

        setAvailability(values);
      } catch {
        setError('Could not load your planning data.');
      } finally {
        setLoading(false);
      }
    }

    void loadData();
  }, []);

  function updateAvailability(date: string, value: string) {
    setAvailability((current) => ({
      ...current,
      [date]: value,
    }));

    setPreview(null);
    setMessage('');
  }

  function getAvailabilityRecords(): DailyAvailability[] {
    return dates.map((date) => ({
      id: date,
      date,
      availableMinutes: Number(availability[date] || 0),
    }));
  }

  async function saveAvailability(event: FormEvent) {
    event.preventDefault();
    setError('');
    setMessage('');
    setSaving(true);

    try {
      for (const date of dates) {
        const value = availability[date] || '0';
        const minutes = Number(value);

        if (
          !Number.isInteger(minutes) ||
          minutes < 0 ||
          minutes > 1440
        ) {
          throw new Error(
            'Enter a whole number between 0 and 1440 minutes.',
          );
        }
      }

      const records = getAvailabilityRecords();

      await Promise.all(
        records.map((record) =>
          repository.saveAvailability(
            record.date,
            record.availableMinutes,
          ),
        ),
      );

      setMessage('Your daily availability has been saved!');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not save your availability.',
      );
    } finally {
      setSaving(false);
    }
  }

  function handleGenerateSchedule() {
    setError('');
    setMessage('');
    setPreview(null);

    const records = getAvailabilityRecords();

    const hasAvailability = records.some(
      (record) => record.availableMinutes > 0,
    );

    if (!hasAvailability) {
      setError('Enter your available time for at least one day.');
      return;
    }

    const result = generateSchedule({
      habits,
      availability: records,
      startDate: dates[0],
      endDate: dates[dates.length - 1],
    });

    setPreview(result);
  }

  const totalAvailable = dates.reduce(
    (sum, date) => sum + Number(availability[date] || 0),
    0,
  );

  if (loading) {
    return <p className="text-sm text-stone-500">Loading your plan...</p>;
  }

  return (
    <section>
      <div className="page-heading-row">
        <div>
          <p className="eyebrow">MAKE ROOM FOR WHAT MATTERS</p>
          <h1 className="page-title">Planning</h1>
          <p className="mt-2 text-sm text-stone-500">
            Build a schedule around the time you actually have.
          </p>
        </div>
      </div>

      {error && <ErrorMessage>{error}</ErrorMessage>}

      {message && (
        <p className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">
          {message}
        </p>
      )}

      <form
        onSubmit={saveAvailability}
        className="surface-panel mt-6 p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="section-title">Your available time</h2>
            <p className="text-xs text-stone-500">
              How many minutes can you spend on habits each day?
            </p>
          </div>

          <span className="text-sm font-semibold text-emerald-800">
            {totalAvailable} minutes this week
          </span>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {dates.map((date) => (
            <label key={date} className="field">
              <span>{formatDate(date)}</span>

              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="0"
                  max="1440"
                  step="1"
                  placeholder="e.g. 60"
                  value={availability[date] ?? ''}
                  onChange={(event) =>
                    updateAvailability(date, event.target.value)
                  }
                />

                <span className="text-xs text-stone-500">min</span>
              </div>
            </label>
          ))}
        </div>

        <div className="mt-5 flex flex-wrap gap-3">
          <button
            type="submit"
            className="button-primary"
            disabled={saving}
          >
            {saving ? 'Saving...' : 'Save availability'}
          </button>

          <button
            type="button"
            className="button-secondary"
            onClick={handleGenerateSchedule}
          >
            Generate schedule
          </button>
        </div>
      </form>

      <section className="surface-panel mt-6 p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="section-title">Your habits</h2>
          <Link to="/habits" className="text-link text-xs">
            Manage habits
          </Link>
        </div>

        {habits.length === 0 ? (
          <p className="text-sm text-stone-500">
            You haven't added any habits yet.{' '}
            <Link to="/habits" className="text-link">
              Add your first habit
            </Link>{' '}
            to start planning.
          </p>
        ) : (
          <ul className="divide-y divide-stone-100">
            {habits.map((habit) => (
              <li key={habit.id} className="py-3">
                <p className="text-sm font-medium">{habit.title}</p>
                <p className="mt-1 text-xs text-stone-500">
                  {habit.durationMinutes
                    ? `${habit.durationMinutes} minutes`
                    : 'Duration not set'}
                  {' · '}
                  {habit.frequencyPerWeek
                    ? `${habit.frequencyPerWeek} times per week`
                    : 'Frequency not set'}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {preview && (
        <section className="surface-panel mt-6 p-5">
          <h2 className="section-title">Schedule preview</h2>

          <p className="mb-4 text-xs text-stone-500">
            {preview.activities.length} activities scheduled ·{' '}
            {preview.unscheduled.length} could not be scheduled.
          </p>

          {dates.map((date) => {
            const dayActivities = preview.activities.filter(
              (activity) => activity.date === date,
            );

            const usedMinutes = dayActivities.reduce(
              (sum, activity) => sum + activity.durationMinutes,
              0,
            );

            const availableMinutes = Number(
              availability[date] || 0,
            );

            return (
              <div key={date} className="border-t border-stone-100 py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold">
                    {formatDate(date)}
                  </h3>

                  <span className="text-xs text-stone-500">
                    {usedMinutes} / {availableMinutes} minutes planned
                  </span>
                </div>

                {dayActivities.length === 0 ? (
                  <p className="mt-2 text-xs text-stone-400">
                    No activities planned.
                  </p>
                ) : (
                  <ul className="mt-2 space-y-2">
                    {dayActivities.map((activity) => {
                      const habit = habits.find(
                        (item) => item.id === activity.habitId,
                      );

                      return (
                        <li
                          key={activity.id}
                          className="flex justify-between gap-3 rounded-lg bg-stone-50 p-3 text-sm"
                        >
                          <span>{habit?.title ?? 'Unknown habit'}</span>
                          <span className="text-xs text-stone-500">
                            {activity.durationMinutes} min
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            );
          })}

          {preview.unscheduled.length > 0 && (
            <div className="mt-4 rounded-lg bg-amber-50 p-4">
              <h3 className="text-sm font-semibold text-amber-900">
                Activities that couldn't fit
              </h3>

              <ul className="mt-2 space-y-2">
                {preview.unscheduled.map((item, index) => (
                  <li
                    key={`${item.habitId}-${index}`}
                    className="text-xs text-amber-900"
                  >
                    **{item.habitTitle}** — {formatDate(item.date)}:
                    {' '}{item.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <p className="mt-4 text-xs text-stone-400">
            This is a preview. Your activities have not been added to
            your saved schedule yet.
          </p>
        </section>
      )}
    </section>
  );
}
