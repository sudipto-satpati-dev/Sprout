'use client';

import * as Sentry from '@sentry/nextjs';
import { useEffect } from 'react';

export default function GlobalError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_SENTRY_DSN) {
      Sentry.captureException(error);
    }
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: '100dvh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#F7F8F5',
          color: '#1F2937',
          fontFamily: 'system-ui, -apple-system, sans-serif',
          padding: '16px',
        }}
      >
        <main
          style={{
            maxWidth: '360px',
            width: '100%',
            backgroundColor: '#FFFFFF',
            borderRadius: '20px',
            padding: '24px',
            textAlign: 'center',
            boxShadow: '0 4px 16px rgba(16, 24, 40, 0.06)',
          }}
        >
          <h1 style={{ fontSize: '20px', fontWeight: 700, margin: '0 0 8px' }}>
            Something went wrong
          </h1>
          <p style={{ fontSize: '14px', color: '#6B7280', margin: '0 0 20px' }}>
            Sprout ran into an unexpected error. Please try reloading this page.
          </p>
          <button
            type="button"
            onClick={() => retry()}
            style={{
              width: '100%',
              minHeight: '48px',
              border: 'none',
              borderRadius: '9999px',
              backgroundColor: '#047857',
              color: '#FFFFFF',
              fontWeight: 600,
              fontSize: '14px',
              cursor: 'pointer',
            }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
