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
      activity_events: {
        Row: {
          created_at: string;
          id: string;
          payload: NonNullable<Json>;
          type: string;
          user_id: string;
          visibility_key: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          payload?: NonNullable<Json>;
          type: string;
          user_id: string;
          visibility_key: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          payload?: NonNullable<Json>;
          type?: string;
          user_id?: string;
          visibility_key?: string;
        };
        Relationships: [];
      };
      ai_cache: {
        Row: {
          created_at: string;
          feature: string;
          key: string;
          response: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          feature: string;
          key: string;
          response: NonNullable<Json>;
        };
        Update: {
          created_at?: string;
          feature?: string;
          key?: string;
          response?: NonNullable<Json>;
        };
        Relationships: [];
      };
      ai_usage: {
        Row: {
          created_at: string;
          feature: string;
          id: number;
          latency_ms: number | null;
          status: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          feature: string;
          id?: never;
          latency_ms?: number | null;
          status: string;
          user_id?: string | null;
        };
        Update: {
          created_at?: string;
          feature?: string;
          id?: never;
          latency_ms?: number | null;
          status?: string;
          user_id?: string | null;
        };
        Relationships: [];
      };
      body_measurements: {
        Row: {
          arm_cm: number | null;
          body_fat_pct: number | null;
          chest_cm: number | null;
          created_at: string;
          hips_cm: number | null;
          id: string;
          log_date: string;
          thigh_cm: number | null;
          user_id: string;
          waist_cm: number | null;
        };
        ComputedFields: never;
        Insert: {
          arm_cm?: number | null;
          body_fat_pct?: number | null;
          chest_cm?: number | null;
          created_at?: string;
          hips_cm?: number | null;
          id?: string;
          log_date: string;
          thigh_cm?: number | null;
          user_id: string;
          waist_cm?: number | null;
        };
        Update: {
          arm_cm?: number | null;
          body_fat_pct?: number | null;
          chest_cm?: number | null;
          created_at?: string;
          hips_cm?: number | null;
          id?: string;
          log_date?: string;
          thigh_cm?: number | null;
          user_id?: string;
          waist_cm?: number | null;
        };
        Relationships: [];
      };
      challenges: {
        Row: {
          created_at: string;
          created_by: string | null;
          ends_on: string;
          group_id: string;
          id: string;
          metric: string;
          starts_on: string;
          target: number;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          ends_on: string;
          group_id: string;
          id?: string;
          metric: string;
          starts_on: string;
          target: number;
          title: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          ends_on?: string;
          group_id?: string;
          id?: string;
          metric?: string;
          starts_on?: string;
          target?: number;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'challenges_group_id_fkey';
            columns: ['group_id'];
            isOneToOne: false;
            referencedRelation: 'groups';
            referencedColumns: ['id'];
          },
        ];
      };
      daily_checkins: {
        Row: {
          bed_time: string | null;
          created_at: string;
          energy: number | null;
          id: string;
          is_rest_day: boolean;
          is_sick_day: boolean;
          log_date: string;
          mood: number | null;
          note: string | null;
          sleep_hours: number | null;
          steps: number | null;
          stress: number | null;
          user_id: string;
          wake_time: string | null;
        };
        ComputedFields: never;
        Insert: {
          bed_time?: string | null;
          created_at?: string;
          energy?: number | null;
          id?: string;
          is_rest_day?: boolean;
          is_sick_day?: boolean;
          log_date: string;
          mood?: number | null;
          note?: string | null;
          sleep_hours?: number | null;
          steps?: number | null;
          stress?: number | null;
          user_id: string;
          wake_time?: string | null;
        };
        Update: {
          bed_time?: string | null;
          created_at?: string;
          energy?: number | null;
          id?: string;
          is_rest_day?: boolean;
          is_sick_day?: boolean;
          log_date?: string;
          mood?: number | null;
          note?: string | null;
          sleep_hours?: number | null;
          steps?: number | null;
          stress?: number | null;
          user_id?: string;
          wake_time?: string | null;
        };
        Relationships: [];
      };
      exercises: {
        Row: {
          created_at: string;
          created_by: string | null;
          equipment: string | null;
          id: string;
          instructions: string | null;
          is_cardio: boolean;
          met: number | null;
          name: string;
          primary_muscle: string;
          secondary_muscles: string[];
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          equipment?: string | null;
          id?: string;
          instructions?: string | null;
          is_cardio?: boolean;
          met?: number | null;
          name: string;
          primary_muscle: string;
          secondary_muscles?: string[];
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          equipment?: string | null;
          id?: string;
          instructions?: string | null;
          is_cardio?: boolean;
          met?: number | null;
          name?: string;
          primary_muscle?: string;
          secondary_muscles?: string[];
        };
        Relationships: [];
      };
      food_aliases: {
        Row: {
          alias: string;
          alias_norm: string | null;
          food_id: string;
          id: string;
        };
        ComputedFields: never;
        Insert: {
          alias: string;
          alias_norm?: never;
          food_id: string;
          id?: string;
        };
        Update: {
          alias?: string;
          alias_norm?: never;
          food_id?: string;
          id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'food_aliases_food_id_fkey';
            columns: ['food_id'];
            isOneToOne: false;
            referencedRelation: 'foods';
            referencedColumns: ['id'];
          },
        ];
      };
      food_favorites: {
        Row: {
          created_at: string;
          food_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          food_id: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          food_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'food_favorites_food_id_fkey';
            columns: ['food_id'];
            isOneToOne: false;
            referencedRelation: 'foods';
            referencedColumns: ['id'];
          },
        ];
      };
      food_reports: {
        Row: {
          created_at: string;
          food_id: string;
          id: string;
          reason: string | null;
          status: string;
          suggested: Json | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          food_id: string;
          id?: string;
          reason?: string | null;
          status?: string;
          suggested?: Json | null;
          user_id: string;
        };
        Update: {
          created_at?: string;
          food_id?: string;
          id?: string;
          reason?: string | null;
          status?: string;
          suggested?: Json | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'food_reports_food_id_fkey';
            columns: ['food_id'];
            isOneToOne: false;
            referencedRelation: 'foods';
            referencedColumns: ['id'];
          },
        ];
      };
      food_units: {
        Row: {
          food_id: string;
          grams: number;
          id: string;
          unit: string;
        };
        ComputedFields: never;
        Insert: {
          food_id: string;
          grams: number;
          id?: string;
          unit: string;
        };
        Update: {
          food_id?: string;
          grams?: number;
          id?: string;
          unit?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'food_units_food_id_fkey';
            columns: ['food_id'];
            isOneToOne: false;
            referencedRelation: 'foods';
            referencedColumns: ['id'];
          },
        ];
      };
      foods: {
        Row: {
          brand: string | null;
          carbs_100: number;
          confidence: number | null;
          created_at: string;
          created_by: string | null;
          cuisine: string | null;
          default_serving_g: number;
          default_serving_label: string;
          fat_100: number;
          fiber_100: number;
          id: string;
          is_liquid: boolean;
          kcal_100: number;
          merged_into: string | null;
          name: string;
          name_norm: string | null;
          protein_100: number;
          search: unknown;
          sodium_mg_100: number | null;
          source: Database['public']['Enums']['food_source_t'];
          source_ref: string | null;
          sugar_100: number | null;
          verified: boolean;
        };
        ComputedFields: never;
        Insert: {
          brand?: string | null;
          carbs_100?: number;
          confidence?: number | null;
          created_at?: string;
          created_by?: string | null;
          cuisine?: string | null;
          default_serving_g?: number;
          default_serving_label?: string;
          fat_100?: number;
          fiber_100?: number;
          id?: string;
          is_liquid?: boolean;
          kcal_100: number;
          merged_into?: string | null;
          name: string;
          name_norm?: never;
          protein_100?: number;
          search?: never;
          sodium_mg_100?: number | null;
          source?: Database['public']['Enums']['food_source_t'];
          source_ref?: string | null;
          sugar_100?: number | null;
          verified?: boolean;
        };
        Update: {
          brand?: string | null;
          carbs_100?: number;
          confidence?: number | null;
          created_at?: string;
          created_by?: string | null;
          cuisine?: string | null;
          default_serving_g?: number;
          default_serving_label?: string;
          fat_100?: number;
          fiber_100?: number;
          id?: string;
          is_liquid?: boolean;
          kcal_100?: number;
          merged_into?: string | null;
          name?: string;
          name_norm?: never;
          protein_100?: number;
          search?: never;
          sodium_mg_100?: number | null;
          source?: Database['public']['Enums']['food_source_t'];
          source_ref?: string | null;
          sugar_100?: number | null;
          verified?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: 'foods_merged_into_fkey';
            columns: ['merged_into'];
            isOneToOne: false;
            referencedRelation: 'foods';
            referencedColumns: ['id'];
          },
        ];
      };
      friendships: {
        Row: {
          addressee_id: string;
          created_at: string;
          id: string;
          requester_id: string;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          addressee_id: string;
          created_at?: string;
          id?: string;
          requester_id: string;
          status?: string;
        };
        Update: {
          addressee_id?: string;
          created_at?: string;
          id?: string;
          requester_id?: string;
          status?: string;
        };
        Relationships: [];
      };
      generic_units: {
        Row: {
          grams: number;
          note: string | null;
          unit: string;
        };
        ComputedFields: never;
        Insert: {
          grams: number;
          note?: string | null;
          unit: string;
        };
        Update: {
          grams?: number;
          note?: string | null;
          unit?: string;
        };
        Relationships: [];
      };
      group_members: {
        Row: {
          group_id: string;
          joined_at: string;
          role: Database['public']['Enums']['group_role_t'];
          share_settings: NonNullable<Json>;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          group_id: string;
          joined_at?: string;
          role?: Database['public']['Enums']['group_role_t'];
          share_settings?: NonNullable<Json>;
          user_id: string;
        };
        Update: {
          group_id?: string;
          joined_at?: string;
          role?: Database['public']['Enums']['group_role_t'];
          share_settings?: NonNullable<Json>;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'group_members_group_id_fkey';
            columns: ['group_id'];
            isOneToOne: false;
            referencedRelation: 'groups';
            referencedColumns: ['id'];
          },
        ];
      };
      groups: {
        Row: {
          created_at: string;
          description: string | null;
          icon: string;
          id: string;
          invite_code: string;
          name: string;
          owner_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          description?: string | null;
          icon?: string;
          id?: string;
          invite_code?: string;
          name: string;
          owner_id: string;
        };
        Update: {
          created_at?: string;
          description?: string | null;
          icon?: string;
          id?: string;
          invite_code?: string;
          name?: string;
          owner_id?: string;
        };
        Relationships: [];
      };
      habit_logs: {
        Row: {
          created_at: string;
          habit_id: string;
          id: string;
          log_date: string;
          status: Database['public']['Enums']['habit_status_t'];
          user_id: string;
          value: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          habit_id: string;
          id?: string;
          log_date: string;
          status?: Database['public']['Enums']['habit_status_t'];
          user_id: string;
          value?: number;
        };
        Update: {
          created_at?: string;
          habit_id?: string;
          id?: string;
          log_date?: string;
          status?: Database['public']['Enums']['habit_status_t'];
          user_id?: string;
          value?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'habit_logs_habit_id_fkey';
            columns: ['habit_id'];
            isOneToOne: false;
            referencedRelation: 'habits';
            referencedColumns: ['id'];
          },
        ];
      };
      habits: {
        Row: {
          color: string;
          created_at: string;
          icon: string;
          id: string;
          is_active: boolean;
          kind: string;
          name: string;
          position: number;
          reminder_time: string | null;
          schedule: NonNullable<Json>;
          target_value: number | null;
          unit: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          color?: string;
          created_at?: string;
          icon?: string;
          id?: string;
          is_active?: boolean;
          kind?: string;
          name: string;
          position?: number;
          reminder_time?: string | null;
          schedule?: NonNullable<Json>;
          target_value?: number | null;
          unit?: string | null;
          user_id: string;
        };
        Update: {
          color?: string;
          created_at?: string;
          icon?: string;
          id?: string;
          is_active?: boolean;
          kind?: string;
          name?: string;
          position?: number;
          reminder_time?: string | null;
          schedule?: NonNullable<Json>;
          target_value?: number | null;
          unit?: string | null;
          user_id?: string;
        };
        Relationships: [];
      };
      meal_log_items: {
        Row: {
          carbs_g: number;
          created_at: string;
          fat_g: number;
          fiber_g: number;
          food_id: string | null;
          grams: number;
          id: string;
          kcal: number;
          match_confidence: number | null;
          meal_log_id: string;
          name: string;
          protein_g: number;
          quantity: number;
          source: Database['public']['Enums']['item_source_t'];
          unit: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          carbs_g?: number;
          created_at?: string;
          fat_g?: number;
          fiber_g?: number;
          food_id?: string | null;
          grams: number;
          id?: string;
          kcal: number;
          match_confidence?: number | null;
          meal_log_id: string;
          name: string;
          protein_g?: number;
          quantity: number;
          source?: Database['public']['Enums']['item_source_t'];
          unit?: string;
          user_id: string;
        };
        Update: {
          carbs_g?: number;
          created_at?: string;
          fat_g?: number;
          fiber_g?: number;
          food_id?: string | null;
          grams?: number;
          id?: string;
          kcal?: number;
          match_confidence?: number | null;
          meal_log_id?: string;
          name?: string;
          protein_g?: number;
          quantity?: number;
          source?: Database['public']['Enums']['item_source_t'];
          unit?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'meal_log_items_food_id_fkey';
            columns: ['food_id'];
            isOneToOne: false;
            referencedRelation: 'foods';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'meal_log_items_meal_log_id_fkey';
            columns: ['meal_log_id'];
            isOneToOne: false;
            referencedRelation: 'meal_logs';
            referencedColumns: ['id'];
          },
        ];
      };
      meal_logs: {
        Row: {
          created_at: string;
          eaten_at: string;
          id: string;
          is_home_cooked: boolean;
          log_date: string;
          meal: Database['public']['Enums']['meal_t'];
          note: string | null;
          photo_path: string | null;
          recipe_id: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          eaten_at?: string;
          id?: string;
          is_home_cooked?: boolean;
          log_date: string;
          meal: Database['public']['Enums']['meal_t'];
          note?: string | null;
          photo_path?: string | null;
          recipe_id?: string | null;
          user_id: string;
        };
        Update: {
          created_at?: string;
          eaten_at?: string;
          id?: string;
          is_home_cooked?: boolean;
          log_date?: string;
          meal?: Database['public']['Enums']['meal_t'];
          note?: string | null;
          photo_path?: string | null;
          recipe_id?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'meal_logs_recipe_fk';
            columns: ['recipe_id'];
            isOneToOne: false;
            referencedRelation: 'recipes';
            referencedColumns: ['id'];
          },
        ];
      };
      notifications: {
        Row: {
          body: string | null;
          created_at: string;
          data: NonNullable<Json>;
          id: string;
          read_at: string | null;
          title: string;
          type: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          body?: string | null;
          created_at?: string;
          data?: NonNullable<Json>;
          id?: string;
          read_at?: string | null;
          title: string;
          type: string;
          user_id: string;
        };
        Update: {
          body?: string | null;
          created_at?: string;
          data?: NonNullable<Json>;
          id?: string;
          read_at?: string | null;
          title?: string;
          type?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      pantry_items: {
        Row: {
          category: string | null;
          expires_on: string | null;
          food_id: string | null;
          grams: number | null;
          id: string;
          is_staple: boolean;
          name: string;
          quantity: number | null;
          unit: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          category?: string | null;
          expires_on?: string | null;
          food_id?: string | null;
          grams?: number | null;
          id?: string;
          is_staple?: boolean;
          name: string;
          quantity?: number | null;
          unit?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          category?: string | null;
          expires_on?: string | null;
          food_id?: string | null;
          grams?: number | null;
          id?: string;
          is_staple?: boolean;
          name?: string;
          quantity?: number | null;
          unit?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'pantry_items_food_id_fkey';
            columns: ['food_id'];
            isOneToOne: false;
            referencedRelation: 'foods';
            referencedColumns: ['id'];
          },
        ];
      };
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
      progress_photos: {
        Row: {
          angle: string | null;
          created_at: string;
          id: string;
          log_date: string;
          storage_path: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          angle?: string | null;
          created_at?: string;
          id?: string;
          log_date: string;
          storage_path: string;
          user_id: string;
        };
        Update: {
          angle?: string | null;
          created_at?: string;
          id?: string;
          log_date?: string;
          storage_path?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      push_subscriptions: {
        Row: {
          created_at: string;
          endpoint: string;
          id: string;
          keys: NonNullable<Json>;
          user_agent: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          endpoint: string;
          id?: string;
          keys: NonNullable<Json>;
          user_agent?: string | null;
          user_id: string;
        };
        Update: {
          created_at?: string;
          endpoint?: string;
          id?: string;
          keys?: NonNullable<Json>;
          user_agent?: string | null;
          user_id?: string;
        };
        Relationships: [];
      };
      reactions: {
        Row: {
          created_at: string;
          emoji: string | null;
          event_ref: string | null;
          event_type: string;
          from_user: string;
          group_id: string | null;
          id: string;
          message: string | null;
          to_user: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          emoji?: string | null;
          event_ref?: string | null;
          event_type: string;
          from_user: string;
          group_id?: string | null;
          id?: string;
          message?: string | null;
          to_user: string;
        };
        Update: {
          created_at?: string;
          emoji?: string | null;
          event_ref?: string | null;
          event_type?: string;
          from_user?: string;
          group_id?: string | null;
          id?: string;
          message?: string | null;
          to_user?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'reactions_event_ref_fkey';
            columns: ['event_ref'];
            isOneToOne: false;
            referencedRelation: 'activity_events';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'reactions_group_id_fkey';
            columns: ['group_id'];
            isOneToOne: false;
            referencedRelation: 'groups';
            referencedColumns: ['id'];
          },
        ];
      };
      recipe_cooks: {
        Row: {
          cooked_on: string;
          created_at: string;
          id: string;
          rating: number | null;
          recipe_id: string | null;
          servings: number;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          cooked_on: string;
          created_at?: string;
          id?: string;
          rating?: number | null;
          recipe_id?: string | null;
          servings?: number;
          user_id: string;
        };
        Update: {
          cooked_on?: string;
          created_at?: string;
          id?: string;
          rating?: number | null;
          recipe_id?: string | null;
          servings?: number;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'recipe_cooks_recipe_id_fkey';
            columns: ['recipe_id'];
            isOneToOne: false;
            referencedRelation: 'recipes';
            referencedColumns: ['id'];
          },
        ];
      };
      recipe_favorites: {
        Row: {
          created_at: string;
          recipe_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          recipe_id: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          recipe_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'recipe_favorites_recipe_id_fkey';
            columns: ['recipe_id'];
            isOneToOne: false;
            referencedRelation: 'recipes';
            referencedColumns: ['id'];
          },
        ];
      };
      recipes: {
        Row: {
          carbs_per_serving: number | null;
          cook_min: number | null;
          created_at: string;
          cuisine: string | null;
          description: string | null;
          diet: Database['public']['Enums']['diet_t'] | null;
          difficulty: string | null;
          fat_per_serving: number | null;
          id: string;
          ingredients: NonNullable<Json>;
          is_public: boolean;
          kcal_per_serving: number | null;
          prep_min: number | null;
          protein_per_serving: number | null;
          review_status: string;
          servings: number;
          source: string;
          steps: NonNullable<Json>;
          tags: string[];
          title: string;
          user_id: string | null;
          verified: boolean;
        };
        ComputedFields: never;
        Insert: {
          carbs_per_serving?: number | null;
          cook_min?: number | null;
          created_at?: string;
          cuisine?: string | null;
          description?: string | null;
          diet?: Database['public']['Enums']['diet_t'] | null;
          difficulty?: string | null;
          fat_per_serving?: number | null;
          id?: string;
          ingredients?: NonNullable<Json>;
          is_public?: boolean;
          kcal_per_serving?: number | null;
          prep_min?: number | null;
          protein_per_serving?: number | null;
          review_status?: string;
          servings?: number;
          source?: string;
          steps?: NonNullable<Json>;
          tags?: string[];
          title: string;
          user_id?: string | null;
          verified?: boolean;
        };
        Update: {
          carbs_per_serving?: number | null;
          cook_min?: number | null;
          created_at?: string;
          cuisine?: string | null;
          description?: string | null;
          diet?: Database['public']['Enums']['diet_t'] | null;
          difficulty?: string | null;
          fat_per_serving?: number | null;
          id?: string;
          ingredients?: NonNullable<Json>;
          is_public?: boolean;
          kcal_per_serving?: number | null;
          prep_min?: number | null;
          protein_per_serving?: number | null;
          review_status?: string;
          servings?: number;
          source?: string;
          steps?: NonNullable<Json>;
          tags?: string[];
          title?: string;
          user_id?: string | null;
          verified?: boolean;
        };
        Relationships: [];
      };
      reminder_settings: {
        Row: {
          days: number[];
          enabled: boolean;
          end_time_local: string | null;
          interval_minutes: number | null;
          last_sent_slot: string | null;
          time_local: string;
          type: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          days?: number[];
          enabled?: boolean;
          end_time_local?: string | null;
          interval_minutes?: number | null;
          last_sent_slot?: string | null;
          time_local?: string;
          type: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          days?: number[];
          enabled?: boolean;
          end_time_local?: string | null;
          interval_minutes?: number | null;
          last_sent_slot?: string | null;
          time_local?: string;
          type?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      shopping_items: {
        Row: {
          category: string | null;
          created_at: string;
          id: string;
          is_checked: boolean;
          name: string;
          quantity: number | null;
          recipe_id: string | null;
          unit: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          category?: string | null;
          created_at?: string;
          id?: string;
          is_checked?: boolean;
          name: string;
          quantity?: number | null;
          recipe_id?: string | null;
          unit?: string | null;
          user_id: string;
        };
        Update: {
          category?: string | null;
          created_at?: string;
          id?: string;
          is_checked?: boolean;
          name?: string;
          quantity?: number | null;
          recipe_id?: string | null;
          unit?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'shopping_items_recipe_id_fkey';
            columns: ['recipe_id'];
            isOneToOne: false;
            referencedRelation: 'recipes';
            referencedColumns: ['id'];
          },
        ];
      };
      water_logs: {
        Row: {
          amount_ml: number;
          created_at: string;
          id: string;
          log_date: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          amount_ml: number;
          created_at?: string;
          id?: string;
          log_date: string;
          user_id: string;
        };
        Update: {
          amount_ml?: number;
          created_at?: string;
          id?: string;
          log_date?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      weekly_reviews: {
        Row: {
          ai_insights: Json | null;
          challenge_created_id: string | null;
          created_at: string;
          id: string;
          stats: NonNullable<Json>;
          updated_at: string;
          user_id: string;
          week_start: string;
        };
        ComputedFields: never;
        Insert: {
          ai_insights?: Json | null;
          challenge_created_id?: string | null;
          created_at?: string;
          id?: string;
          stats: NonNullable<Json>;
          updated_at?: string;
          user_id: string;
          week_start: string;
        };
        Update: {
          ai_insights?: Json | null;
          challenge_created_id?: string | null;
          created_at?: string;
          id?: string;
          stats?: NonNullable<Json>;
          updated_at?: string;
          user_id?: string;
          week_start?: string;
        };
        Relationships: [];
      };
      weight_logs: {
        Row: {
          created_at: string;
          id: string;
          log_date: string;
          note: string | null;
          user_id: string;
          weight_kg: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          log_date: string;
          note?: string | null;
          user_id: string;
          weight_kg: number;
        };
        Update: {
          created_at?: string;
          id?: string;
          log_date?: string;
          note?: string | null;
          user_id?: string;
          weight_kg?: number;
        };
        Relationships: [];
      };
      workout_sessions: {
        Row: {
          created_at: string;
          ended_at: string | null;
          est_kcal_burned: number | null;
          id: string;
          log_date: string;
          name: string;
          notes: string | null;
          started_at: string;
          template_id: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          ended_at?: string | null;
          est_kcal_burned?: number | null;
          id?: string;
          log_date: string;
          name: string;
          notes?: string | null;
          started_at?: string;
          template_id?: string | null;
          user_id: string;
        };
        Update: {
          created_at?: string;
          ended_at?: string | null;
          est_kcal_burned?: number | null;
          id?: string;
          log_date?: string;
          name?: string;
          notes?: string | null;
          started_at?: string;
          template_id?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'workout_sessions_template_id_fkey';
            columns: ['template_id'];
            isOneToOne: false;
            referencedRelation: 'workout_templates';
            referencedColumns: ['id'];
          },
        ];
      };
      workout_sets: {
        Row: {
          created_at: string;
          distance_m: number | null;
          duration_sec: number | null;
          est_1rm: number | null;
          exercise_id: string;
          exercise_position: number;
          id: string;
          is_pr: boolean;
          is_warmup: boolean;
          reps: number | null;
          rpe: number | null;
          session_id: string;
          set_index: number;
          user_id: string;
          weight_kg: number | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          distance_m?: number | null;
          duration_sec?: number | null;
          est_1rm?: number | null;
          exercise_id: string;
          exercise_position: number;
          id?: string;
          is_pr?: boolean;
          is_warmup?: boolean;
          reps?: number | null;
          rpe?: number | null;
          session_id: string;
          set_index: number;
          user_id: string;
          weight_kg?: number | null;
        };
        Update: {
          created_at?: string;
          distance_m?: number | null;
          duration_sec?: number | null;
          est_1rm?: number | null;
          exercise_id?: string;
          exercise_position?: number;
          id?: string;
          is_pr?: boolean;
          is_warmup?: boolean;
          reps?: number | null;
          rpe?: number | null;
          session_id?: string;
          set_index?: number;
          user_id?: string;
          weight_kg?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: 'workout_sets_exercise_id_fkey';
            columns: ['exercise_id'];
            isOneToOne: false;
            referencedRelation: 'exercises';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'workout_sets_session_id_fkey';
            columns: ['session_id'];
            isOneToOne: false;
            referencedRelation: 'workout_sessions';
            referencedColumns: ['id'];
          },
        ];
      };
      workout_template_exercises: {
        Row: {
          exercise_id: string;
          id: string;
          position: number;
          rest_seconds: number;
          target_reps_max: number;
          target_reps_min: number;
          target_sets: number;
          template_id: string;
        };
        ComputedFields: never;
        Insert: {
          exercise_id: string;
          id?: string;
          position: number;
          rest_seconds?: number;
          target_reps_max?: number;
          target_reps_min?: number;
          target_sets?: number;
          template_id: string;
        };
        Update: {
          exercise_id?: string;
          id?: string;
          position?: number;
          rest_seconds?: number;
          target_reps_max?: number;
          target_reps_min?: number;
          target_sets?: number;
          template_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'workout_template_exercises_exercise_id_fkey';
            columns: ['exercise_id'];
            isOneToOne: false;
            referencedRelation: 'exercises';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'workout_template_exercises_template_id_fkey';
            columns: ['template_id'];
            isOneToOne: false;
            referencedRelation: 'workout_templates';
            referencedColumns: ['id'];
          },
        ];
      };
      workout_templates: {
        Row: {
          created_at: string;
          id: string;
          name: string;
          notes: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          name: string;
          notes?: string | null;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          name?: string;
          notes?: string | null;
          user_id?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      daily_nutrition: {
        Row: {
          carbs_g: number | null;
          fat_g: number | null;
          fiber_g: number | null;
          kcal: number | null;
          log_date: string | null;
          protein_g: number | null;
          user_id: string | null;
        };
        ComputedFields: never;
        Relationships: [];
      };
      public_profiles: {
        Row: {
          avatar_url: string | null;
          display_name: string | null;
          id: string | null;
          username: string | null;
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
      admin_list_moderation_foods: {
        Args: { p_limit?: number };
        Returns: {
          brand: string;
          carbs_100: number;
          confidence: number;
          created_at: string;
          cuisine: string;
          default_serving_g: number;
          default_serving_label: string;
          fat_100: number;
          fiber_100: number;
          id: string;
          is_liquid: boolean;
          kcal_100: number;
          name: string;
          open_report_count: number;
          protein_100: number;
          source: Database['public']['Enums']['food_source_t'];
          usage_count: number;
          verified: boolean;
        }[];
      };
      admin_merge_food: {
        Args: { p_source_id: string; p_target_id: string };
        Returns: undefined;
      };
      friends_summary: {
        Args: Record<PropertyKey, never>;
        Returns: {
          avatar_url: string;
          created_at: string;
          direction: string;
          display_name: string;
          friend_id: string;
          friendship_id: string;
          status: string;
          streak: number;
          username: string;
        }[];
      };
      get_weekly_review_stats: { Args: { p_week_start: string }; Returns: Json };
      group_challenges_progress: {
        Args: { p_group: string };
        Returns: {
          created_by: string;
          ends_on: string;
          group_id: string;
          group_total: number;
          id: string;
          metric: string;
          my_progress: number;
          sharing_member_count: number;
          starts_on: string;
          target: number;
          title: string;
        }[];
      };
      group_feed: {
        Args: { p_group: string; p_limit?: number };
        Returns: {
          avatar_url: string;
          created_at: string;
          display_name: string;
          id: string;
          payload: Json;
          type: string;
          user_id: string;
          username: string;
          visibility_key: string;
        }[];
      };
      group_leaderboard: {
        Args: { p_group: string; p_week_start: string };
        Returns: {
          avatar_url: string;
          display_name: string;
          habit_pct: number;
          home_meals: number;
          logging_days: number;
          role: Database['public']['Enums']['group_role_t'];
          score: number;
          share_settings: Json;
          streak: number;
          user_id: string;
          username: string;
          water_days: number;
          workouts: number;
        }[];
      };
      immutable_unaccent: { Args: { input: string }; Returns: string };
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean };
      is_group_member: { Args: { gid: string }; Returns: boolean };
      is_username_available: { Args: { p_username: string }; Returns: boolean };
      join_group: { Args: { p_code: string }; Returns: string };
      preview_group_invite: {
        Args: { p_code: string };
        Returns: {
          already_member: boolean;
          description: string;
          icon: string;
          id: string;
          member_count: number;
          name: string;
        }[];
      };
      sanitize_username_base: { Args: { raw_text: string }; Returns: string };
      search_foods: {
        Args: { lim?: number; q: string };
        Returns: {
          brand: string;
          carbs_100: number;
          cuisine: string;
          default_serving_g: number;
          default_serving_label: string;
          fat_100: number;
          fiber_100: number;
          id: string;
          is_liquid: boolean;
          kcal_100: number;
          name: string;
          protein_100: number;
          score: number;
          source: Database['public']['Enums']['food_source_t'];
          verified: boolean;
        }[];
      };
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
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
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
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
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
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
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
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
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
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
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
