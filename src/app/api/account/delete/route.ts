import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

const deleteAccountSchema = z.object({
  confirmation: z.literal('DELETE'),
});

const USER_STORAGE_BUCKETS = ['progress-photos', 'meal-photos', 'avatars'] as const;

async function removeUserStorageBucketObjects(
  adminClient: ReturnType<typeof createAdminClient>,
  bucket: string,
  userId: string,
) {
  const { data: files, error } = await adminClient.storage
    .from(bucket)
    .list(userId, { limit: 1000 });

  if (error || !files || files.length === 0) return;

  const paths = files
    .filter((f) => Boolean(f.name))
    .map((f) => `${userId}/${f.name}`);

  if (paths.length > 0) {
    await adminClient.storage.from(bucket).remove(paths);
  }
}

export async function POST(request: NextRequest) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: { code: 'INVALID_JSON', message: 'Request body must be valid JSON.' } },
      { status: 400 },
    );
  }

  const parsed = deleteAccountSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: 'CONFIRMATION_REQUIRED',
          message: 'Type DELETE to confirm permanent account deletion.',
        },
      },
      { status: 400 },
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: { code: 'UNAUTHORIZED', message: 'Please sign in first.' } },
      { status: 401 },
    );
  }

  const adminClient = createAdminClient();

  // Remove all private & public storage objects owned by this user before deleting the auth user.
  await Promise.all(
    USER_STORAGE_BUCKETS.map((bucket) =>
      removeUserStorageBucketObjects(adminClient, bucket, user.id),
    ),
  );

  // Also explicitly delete any progress photo paths recorded in DB in case nested subfolders exist.
  const { data: photoRows } = await adminClient
    .from('progress_photos')
    .select('storage_path')
    .eq('user_id', user.id);

  const extraPaths = (photoRows ?? [])
    .map((r) => r.storage_path)
    .filter((p): p is string => Boolean(p));

  if (extraPaths.length > 0) {
    await adminClient.storage.from('progress-photos').remove(extraPaths);
  }

  const { error: deleteErr } = await adminClient.auth.admin.deleteUser(user.id);
  if (deleteErr) {
    return NextResponse.json(
      { error: { code: 'DELETE_FAILED', message: deleteErr.message } },
      { status: 500 },
    );
  }

  await supabase.auth.signOut().catch(() => undefined);

  return NextResponse.json({ deleted: true }, { status: 200 });
}
