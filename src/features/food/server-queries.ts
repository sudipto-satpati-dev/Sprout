import 'server-only';

import { createClient } from '@/lib/supabase/server';
import type { Food, FoodAlias, FoodUnit, GenericUnit } from '@/types';

export async function getStarterFoods(limit = 16): Promise<Food[]> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return [];

  const { data } = await supabase
    .from('foods')
    .select('*')
    .is('merged_into', null)
    .eq('verified', true)
    .eq('source', 'seed')
    .order('name', { ascending: true })
    .limit(limit);

  return data ?? [];
}

export async function getUserFavoriteFoodIds(): Promise<string[]> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return [];

  const { data } = await supabase
    .from('food_favorites')
    .select('food_id')
    .eq('user_id', user.id);

  return (data ?? []).map((row) => row.food_id);
}

export interface FoodDetailData {
  food: Food;
  units: FoodUnit[];
  aliases: FoodAlias[];
  genericUnits: GenericUnit[];
  isFavorite: boolean;
  isOwner: boolean;
  submittedForApproval: boolean;
}

export async function getFoodDetailById(foodId: string): Promise<FoodDetailData | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const [foodRes, unitsRes, aliasesRes, genericRes, favRes, reportRes] =
    await Promise.all([
      supabase
        .from('foods')
        .select('*')
        .eq('id', foodId)
        .is('merged_into', null)
        .maybeSingle(),
      supabase
        .from('food_units')
        .select('*')
        .eq('food_id', foodId)
        .order('grams', { ascending: true }),
      supabase
        .from('food_aliases')
        .select('*')
        .eq('food_id', foodId)
        .order('alias', { ascending: true }),
      supabase.from('generic_units').select('*').order('grams', { ascending: true }),
      supabase
        .from('food_favorites')
        .select('food_id')
        .eq('user_id', user.id)
        .eq('food_id', foodId)
        .maybeSingle(),
      supabase
        .from('food_reports')
        .select('id')
        .eq('food_id', foodId)
        .eq('user_id', user.id)
        .eq('reason', 'community_submission')
        .eq('status', 'open')
        .maybeSingle(),
    ]);

  if (!foodRes.data) return null;

  return {
    food: foodRes.data,
    units: unitsRes.data ?? [],
    aliases: aliasesRes.data ?? [],
    genericUnits: genericRes.data ?? [],
    isFavorite: Boolean(favRes.data),
    isOwner: foodRes.data.created_by === user.id,
    submittedForApproval: Boolean(reportRes.data),
  };
}
