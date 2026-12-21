import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { exchangeCodeForSessionMock, verifyOtpMock, getUserMock, maybeSingleMock } =
  vi.hoisted(() => ({
    exchangeCodeForSessionMock: vi.fn(),
    verifyOtpMock: vi.fn(),
    getUserMock: vi.fn(),
    maybeSingleMock: vi.fn(),
  }));

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn().mockResolvedValue({
    auth: {
      exchangeCodeForSession: exchangeCodeForSessionMock,
      verifyOtp: verifyOtpMock,
      getUser: getUserMock,
    },
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          maybeSingle: maybeSingleMock,
        })),
      })),
    })),
  }),
}));

import { GET } from '@/app/auth/callback/route';

describe('GET /auth/callback', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    maybeSingleMock.mockResolvedValue({ data: { onboarded: true } });
    getUserMock.mockResolvedValue({ data: { user: { id: 'u1' } } });
  });

  it('redirects to /reset-password when PKCE exchange returns redirectType=recovery', async () => {
    exchangeCodeForSessionMock.mockResolvedValue({
      data: { user: { id: 'u1' }, session: {}, redirectType: 'recovery' },
      error: null,
    });

    const req = new NextRequest('https://sprout.app/auth/callback?code=pkce-123');
    const res = await GET(req);

    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe('https://sprout.app/reset-password');
  });

  it('redirects to /reset-password when verifyOtp runs with type=recovery', async () => {
    verifyOtpMock.mockResolvedValue({ data: {}, error: null });

    const req = new NextRequest(
      'https://sprout.app/auth/callback?token_hash=tok-1&type=recovery',
    );
    const res = await GET(req);

    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe('https://sprout.app/reset-password');
  });

  it('redirects onboarded non-recovery sign-ins to /today', async () => {
    exchangeCodeForSessionMock.mockResolvedValue({
      data: { user: { id: 'u1' }, session: {}, redirectType: null },
      error: null,
    });

    const req = new NextRequest('https://sprout.app/auth/callback?code=oauth-123');
    const res = await GET(req);

    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe('https://sprout.app/today');
  });
});
