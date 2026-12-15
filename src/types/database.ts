export type Json =
  string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: '17.1';
  };
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: {
          extensions?: Json;
          operationName?: string;
          query?: string;
          variables?: Json;
        };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      profiles: {
        Row: {
          activity_level: Database['public']['Enums']['activity_t'] | null;
          allergies: string[] | null;
          avatar_url: string | null;
          birth_date: string | null;
          calorie_target: number | null;
          carb_target_g: number | null;
          created_at: string | null;
          cuisines: string[] | null;
          diet: Database['public']['Enums']['diet_t'] | null;
          display_name: string | null;
          eating_out_avg_cost: number | null;
          fat_target_g: number | null;
          goal: Database['public']['Enums']['goal_t'] | null;
          height_cm: number | null;
          hide_calories: boolean | null;
          id: string;
          onboarded: boolean | null;
          protein_target_g: number | null;
          role: Database['public']['Enums']['app_role_t'];
          sex: Database['public']['Enums']['sex_t'] | null;
          start_weight_kg: number | null;
          target_weight_kg: number | null;
          theme: string | null;
          timezone: string;
          unit_system: string | null;
          username: string;
          water_target_ml: number | null;
          weekly_pace_kg: number | null;
        };
        ComputedFields: never;
        Insert: {
          activity_level?: Database['public']['Enums']['activity_t'] | null;
          allergies?: string[] | null;
          avatar_url?: string | null;
          birth_date?: string | null;
          calorie_target?: number | null;
          carb_target_g?: number | null;
          created_at?: string | null;
          cuisines?: string[] | null;
          diet?: Database['public']['Enums']['diet_t'] | null;
          display_name?: string | null;
          eating_out_avg_cost?: number | null;
          fat_target_g?: number | null;
          goal?: Database['public']['Enums']['goal_t'] | null;
          height_cm?: number | null;
          hide_calories?: boolean | null;
          id: string;
          onboarded?: boolean | null;
          protein_target_g?: number | null;
          role?: Database['public']['Enums']['app_role_t'];
          sex?: Database['public']['Enums']['sex_t'] | null;
          start_weight_kg?: number | null;
          target_weight_kg?: number | null;
          theme?: string | null;
          timezone?: string;
          unit_system?: string | null;
          username: string;
          water_target_ml?: number | null;
          weekly_pace_kg?: number | null;
        };
        Update: {
          activity_level?: Database['public']['Enums']['activity_t'] | null;
          allergies?: string[] | null;
          avatar_url?: string | null;
          birth_date?: string | null;
          calorie_target?: number | null;
          carb_target_g?: number | null;
          created_at?: string | null;
          cuisines?: string[] | null;
          diet?: Database['public']['Enums']['diet_t'] | null;
          display_name?: string | null;
          eating_out_avg_cost?: number | null;
          fat_target_g?: number | null;
          goal?: Database['public']['Enums']['goal_t'] | null;
          height_cm?: number | null;
          hide_calories?: boolean | null;
          id?: string;
          onboarded?: boolean | null;
          protein_target_g?: number | null;
          role?: Database['public']['Enums']['app_role_t'];
          sex?: Database['public']['Enums']['sex_t'] | null;
          start_weight_kg?: number | null;
          target_weight_kg?: number | null;
          theme?: string | null;
          timezone?: string;
          unit_system?: string | null;
          username?: string;
          water_target_ml?: number | null;
          weekly_pace_kg?: number | null;
        };
        Relationships: [];
      };
    };
    Views: {
      public_profiles: {
        Row: {
          avatar_url: string | null;
          display_name: string | null;
          id: string;
          username: string;
        };
        ComputedFields: never;
        Insert: {
          avatar_url?: string | null;
          display_name?: string | null;
          id?: string | null;
          username?: string | null;
        };
        Update: {
          avatar_url?: string | null;
          display_name?: string | null;
          id?: string | null;
          username?: string | null;
        };
        Relationships: [];
      };
    };
    Functions: {
      is_username_available: { Args: { p_username: string }; Returns: boolean };
      sanitize_username_base: { Args: { raw_text: string }; Returns: string };
      show_limit: { Args: Record<PropertyKey, never>; Returns: number };
      show_trgm: { Args: { '': string }; Returns: string[] };
      unaccent: { Args: { '': string }; Returns: string };
    };
    Enums: {
      activity_t: 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active';
      app_role_t: 'user' | 'admin';
      diet_t:
        | 'omnivore'
        | 'vegetarian'
        | 'eggetarian'
        | 'vegan'
        | 'pescatarian'
        | 'keto'
        | 'other';
      food_source_t: 'seed' | 'user' | 'ai' | 'off' | 'usda';
      goal_t: 'lose' | 'maintain' | 'gain';
      group_role_t: 'owner' | 'admin' | 'member';
      habit_status_t: 'done' | 'skipped_protected' | 'missed';
      item_source_t: 'db' | 'ai' | 'manual';
      meal_t: 'breakfast' | 'lunch' | 'dinner' | 'snack';
      sex_t: 'male' | 'female' | 'other';
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] &
        DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] &
        DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      activity_t: ['sedentary', 'light', 'moderate', 'active', 'very_active'],
      app_role_t: ['user', 'admin'],
      diet_t: [
        'omnivore',
        'vegetarian',
        'eggetarian',
        'vegan',
        'pescatarian',
        'keto',
        'other',
      ],
      food_source_t: ['seed', 'user', 'ai', 'off', 'usda'],
      goal_t: ['lose', 'maintain', 'gain'],
      group_role_t: ['owner', 'admin', 'member'],
      habit_status_t: ['done', 'skipped_protected', 'missed'],
      item_source_t: ['db', 'ai', 'manual'],
      meal_t: ['breakfast', 'lunch', 'dinner', 'snack'],
      sex_t: ['male', 'female', 'other'],
    },
  },
} as const;
