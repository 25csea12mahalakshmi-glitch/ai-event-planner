// Validates and cleans the user's form input before any agent sees it.

import { isValidDate, isValidTime, daysBetween, todayIso } from './time.js';

export const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP'];
const MAX_LEAD_DAYS = 730;

const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);

/**
 * @returns {{ ok: true, value: object } | { ok: false, errors: string[] }}
 */
export function validateInput(body, today = todayIso()) {
  const errors = [];
  const eventType = clean(body?.eventType, 60);
  const eventName = clean(body?.eventName, 80);
  const location = clean(body?.location, 80);
  const notes = clean(body?.notes, 500);
  const date = clean(body?.date, 10);
  const startTime = clean(body?.startTime || '10:00', 5);
  const currency = clean(body?.currency || 'INR', 3).toUpperCase();
  const budget = Number(body?.budget);
  const guests = Number(body?.guests);

  if (eventType.length < 2) errors.push('Event type is required.');
  if (!isValidDate(date)) {
    errors.push('Date must be a real date in YYYY-MM-DD format.');
  } else if (daysBetween(today, date) < 0) {
    errors.push(`The event date (${date}) is in the past.`);
  } else if (daysBetween(today, date) > MAX_LEAD_DAYS) {
    errors.push('The event date must be within the next two years.');
  }
  if (!isValidTime(startTime)) errors.push('Start time must be HH:MM (24-hour).');
  if (!Number.isFinite(budget) || budget < 100 || budget > 1e9) errors.push('Budget must be a number between 100 and 1,000,000,000.');
  if (!Number.isInteger(guests) || guests < 1 || guests > 100000) errors.push('Number of guests must be a whole number between 1 and 100,000.');
  if (!CURRENCIES.includes(currency)) errors.push(`Currency must be one of ${CURRENCIES.join(', ')}.`);

  if (errors.length) return { ok: false, errors };
  return {
    ok: true,
    value: { eventType, eventName, date, startTime, budget: Math.round(budget), currency, guests, location, notes },
  };
}
