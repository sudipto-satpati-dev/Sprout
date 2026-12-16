import * as Sentry from '@sentry/nextjs';
import type { Instrumentation } from 'next';

export function register() {
  const dsn = process.env.SENTRY_DSN?.trim();
  if (!dsn) return;

  Sentry.init({
    dsn,
    tracesSampleRate: 0.1,
  });
}

export const onRequestError: Instrumentation.onRequestError = (
  err,
  request,
  context,
) => {
  if (!process.env.SENTRY_DSN?.trim()) return;
  Sentry.captureRequestError(err, request, context);
};
