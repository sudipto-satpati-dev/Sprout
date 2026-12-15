import { redirect } from 'next/navigation';
import { WelcomeScreen } from '@/components/shared/welcome-screen';
import { parseClientEnv } from '@/lib/env';
import { createClient } from '@/lib/supabase/server';

export default async function HomePage() {
  const { NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY } = parseClientEnv();

  if (NEXT_PUBLIC_SUPABASE_URL && NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      const { data: profile } = await supabase
        .from('profiles')
        .select('onboarded')
        .eq('id', user.id)
        .maybeSingle();

      redirect(profile?.onboarded === true ? '/today' : '/onboarding');
    }
  }

  return <WelcomeScreen />;
}
