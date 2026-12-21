import React, { useState } from 'react';
import { localDate } from '../../services/format';
import type { Interview } from '../../types/api';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const time = (value: string) => new Date(value).toLocaleTimeString(undefined, { timeStyle: 'short' });

/** One month of interviews. Selecting one shows its details below. */
export const MonthView: React.FC<{ interviews: Interview[]; selected: string; onSelect: (id: string) => void }> = ({
  interviews, selected, onSelect,
}) => {
  const now = new Date();
  const [month, setMonth] = useState(new Date(now.getFullYear(), now.getMonth(), 1));
  const move = (by: number) => {
    setMonth(new Date(month.getFullYear(), month.getMonth() + by, 1));
    onSelect('');
  };
  const name = month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  const offset = (month.getDay() + 6) % 7; // Weeks start on Monday.
  const length = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const weeks = Array.from({ length: Math.ceil((offset + length) / 7) }, (_, week) =>
    DAYS.map((_day, i) => new Date(month.getFullYear(), month.getMonth(), week * 7 + i - offset + 1))
  );
  const byDay = new Map<string, Interview[]>();
  [...interviews].sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt)).forEach((iv) => {
    const day = localDate(iv.scheduledAt);
    byDay.set(day, [...(byDay.get(day) || []), iv]);
  });

  return (
    <div className="stack">
      <div className="row">
        <h2 aria-live="polite">{name}</h2>
        <div className="row push">
          <button type="button" className="btn btn-secondary" onClick={() => move(-1)}>Previous</button>
          <button type="button" className="btn btn-secondary" onClick={() => move(1)}>Next</button>
        </div>
      </div>
      <table className="month" aria-label={name}>
        <thead><tr>{DAYS.map((d) => <th key={d} scope="col">{d}</th>)}</tr></thead>
        <tbody>
          {weeks.map((week) => (
            <tr key={week[0].toISOString()}>
              {week.map((day) => {
                const key = localDate(day);
                return (
                  <td key={key} className={`${day.getMonth() === month.getMonth() ? '' : 'is-other'} ${key === localDate(now) ? 'is-today' : ''}`}>
                    <span className="day">{day.getDate()}</span>
                    {(byDay.get(key) || []).map((iv) => {
                      const label = `${time(iv.scheduledAt)} ${iv.candidate?.name || iv.job?.title || ''}`;
                      return (
                        <button
                          key={iv._id} type="button" className={`month-item ${iv.status === 'cancelled' ? 'is-cancelled' : ''}`}
                          aria-pressed={iv._id === selected} aria-label={`${label}, ${iv.status}`} title={label} onClick={() => onSelect(iv._id)}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {!selected && <p className="muted small">Select an interview to see its details.</p>}
    </div>
  );
};
