import type { Job } from '../types/api';

export const errorText = (err: unknown) => (err instanceof Error ? err.message : 'Something went wrong.');

export const words = (value: string) => value.replace(/_/g, ' ');

export const sentence = (value: string) => words(value).replace(/^./, (c) => c.toUpperCase());

export const splitList = (text: string, separator: string | RegExp) =>
  text.split(separator).map((s) => s.trim()).filter(Boolean);

/** Nothing when there is no salary, or when the employer hid it. */
export function salaryText(salary?: Job['salary']) {
  if (!salary || salary.isVisible === false || (salary.min == null && salary.max == null)) return '';
  const amount = (n: number) =>
    new Intl.NumberFormat(undefined, { style: 'currency', currency: salary.currency || 'INR', maximumFractionDigits: 0 }).format(n);
  if (salary.min == null) return `Up to ${amount(salary.max as number)}`;
  if (salary.max == null) return `From ${amount(salary.min)}`;
  return `${amount(salary.min)} – ${amount(salary.max)}`;
}

export function placeText(location?: Job['location']) {
  const place = [location?.city, location?.state, location?.country].filter(Boolean).join(', ');
  if (location?.isRemote) return location.city ? `Remote or ${place}` : 'Remote';
  return location?.city ? place : 'Location not given';
}

export const shortDate = (value: string) => new Date(value).toLocaleDateString(undefined, { dateStyle: 'medium' });

/** `YYYY-MM-DD` on the user's own calendar, as date inputs want it. */
export function localDate(value: string | Date) {
  const d = new Date(value);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

/** The last second of that day where the user is. Midnight UTC would close a job in the morning in India. */
export const endOfDay = (date: string) => new Date(`${date}T23:59:59`).toISOString();

export const dateTime = (value: string) =>
  new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

/** Only http(s) addresses become links: the text was typed by another person. */
export const asLink = (text?: string) => (text && /^https?:\/\//i.test(text) ? text : undefined);

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export const fileSize = (bytes: number) =>
  bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
