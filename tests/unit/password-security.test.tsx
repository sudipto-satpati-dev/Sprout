import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { changePasswordSchema } from '@/features/auth/schemas';
import { getAuthSecurityStatus } from '@/features/auth/security';
import { PasswordSecurityView } from '@/features/profile/components/password-security-view';

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
    refresh: vi.fn(),
  }),
}));

describe('getAuthSecurityStatus', () => {
  it('detects Google-only accounts without a password', () => {
    const status = getAuthSecurityStatus({
      email: 'alex@gmail.com',
      app_metadata: { provider: 'google', providers: ['google'] },
      identities: [{ provider: 'google' }] as never,
    });

    expect(status).toEqual({
      email: 'alex@gmail.com',
      hasGoogle: true,
      hasPassword: false,
    });
  });

  it('detects accounts that have both Google and email/password linked', () => {
    const status = getAuthSecurityStatus({
      email: 'alex@gmail.com',
      app_metadata: { providers: ['google', 'email'] },
      identities: [{ provider: 'google' }, { provider: 'email' }] as never,
    });

    expect(status).toEqual({
      email: 'alex@gmail.com',
      hasGoogle: true,
      hasPassword: true,
    });
  });
});

describe('changePasswordSchema', () => {
  it('rejects mismatched confirmation or reusing the same password', () => {
    expect(
      changePasswordSchema.safeParse({
        currentPassword: 'oldpassword1',
        password: 'newpassword2',
        confirmPassword: 'different2',
      }).success,
    ).toBe(false);

    expect(
      changePasswordSchema.safeParse({
        currentPassword: 'samepassword1',
        password: 'samepassword1',
        confirmPassword: 'samepassword1',
      }).success,
    ).toBe(false);

    expect(
      changePasswordSchema.safeParse({
        currentPassword: 'oldpassword1',
        password: 'newpassword2',
        confirmPassword: 'newpassword2',
      }).success,
    ).toBe(true);
  });
});

describe('PasswordSecurityView', () => {
  it('shows Set a password mode for Google-only users without a current password field', () => {
    render(
      <PasswordSecurityView
        initialStatus={{
          email: 'alex@gmail.com',
          hasGoogle: true,
          hasPassword: false,
        }}
      />,
    );

    expect(screen.getByText('Google linked')).toBeInTheDocument();
    expect(screen.getByText('No password set yet')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Set a password' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Current password')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Set password' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Send setup link to email' }),
    ).toBeInTheDocument();
  });

  it('shows Change password mode with current password verification when password is set', () => {
    render(
      <PasswordSecurityView
        initialStatus={{
          email: 'alex@gmail.com',
          hasGoogle: true,
          hasPassword: true,
        }}
      />,
    );

    expect(screen.getByText('Password set')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Change password' })).toBeInTheDocument();
    expect(screen.getByLabelText('Current password')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Update password' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Send password reset email' }),
    ).toBeInTheDocument();
  });
});
