import { ADULT_MIN_AGE } from './constants';

interface CalendarDateParts {
  year: number;
  month: number;
  day: number;
}

function parseCalendarDate(input: string | Date): CalendarDateParts {
  if (input instanceof Date) {
    if (Number.isNaN(input.getTime())) {
      throw new RangeError('Invalid birth date');
    }
    return {
      year: input.getUTCFullYear(),
      month: input.getUTCMonth() + 1,
      day: input.getUTCDate(),
    };
  }

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input.trim());
  if (!match) {
    const parsed = new Date(input);
    if (Number.isNaN(parsed.getTime())) {
      throw new RangeError('Birth date must be a valid YYYY-MM-DD date');
    }
    return {
      year: parsed.getUTCFullYear(),
      month: parsed.getUTCMonth() + 1,
      day: parsed.getUTCDate(),
    };
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() + 1 !== month ||
    check.getUTCDate() !== day
  ) {
    throw new RangeError('Birth date is not a valid calendar date');
  }

  return { year, month, day };
}

function getLocalReferenceParts(referenceDate: Date): CalendarDateParts {
  return {
    year: referenceDate.getFullYear(),
    month: referenceDate.getMonth() + 1,
    day: referenceDate.getDate(),
  };
}

/**
 * Calculates completed years of age from a YYYY-MM-DD string or Date.
 * Uses calendar year/month/day comparison so timezone offsets never shift birthdays.
 */
export function calculateAge(
  birthDate: string | Date,
  referenceDate: Date = new Date(),
): number {
  const dob = parseCalendarDate(birthDate);
  const ref = getLocalReferenceParts(referenceDate);

  let age = ref.year - dob.year;
  const hasHadBirthdayThisYear =
    ref.month > dob.month || (ref.month === dob.month && ref.day >= dob.day);

  if (!hasHadBirthdayThisYear) {
    age -= 1;
  }

  if (age < 0) {
    throw new RangeError('Birth date cannot be in the future');
  }

  return age;
}

export function isAdult(
  birthDate: string | Date,
  referenceDate: Date = new Date(),
): boolean {
  return calculateAge(birthDate, referenceDate) >= ADULT_MIN_AGE;
}
