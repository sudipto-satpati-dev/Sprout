import type { Database, Tables, TablesUpdate } from './database';

export type Profile = Tables<'profiles'>;
export type ProfileUpdate = TablesUpdate<'profiles'>;
export type PublicProfile = Tables<'public_profiles'>;

export type SexEnum = Database['public']['Enums']['sex_t'];
export type GoalEnum = Database['public']['Enums']['goal_t'];
export type ActivityEnum = Database['public']['Enums']['activity_t'];
export type DietEnum = Database['public']['Enums']['diet_t'];
export type UnitSystem = 'metric' | 'imperial';
export type ThemePreference = 'light' | 'dark' | 'system';

export type { Database };
