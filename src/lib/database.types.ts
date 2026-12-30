export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.2"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      checkins: {
        Row: {
          backfilled: boolean
          completed: boolean
          created_at: string
          habit_id: string
          id: string
          local_date: string
          note: string | null
          photo_path: string | null
          updated_at: string
          user_id: string
          value: number
        }
        ComputedFields: never
        Insert: {
          backfilled?: boolean
          completed?: boolean
          created_at?: string
          habit_id: string
          id?: string
          local_date: string
          note?: string | null
          photo_path?: string | null
          updated_at?: string
          user_id: string
          value?: number
        }
        Update: {
          backfilled?: boolean
          completed?: boolean
          created_at?: string
          habit_id?: string
          id?: string
          local_date?: string
          note?: string | null
          photo_path?: string | null
          updated_at?: string
          user_id?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "checkins_habit_id_fkey"
            columns: ["habit_id"]
            isOneToOne: false
            referencedRelation: "habits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checkins_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      circle_members: {
        Row: {
          circle_id: string
          joined_at: string
          muted: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          circle_id: string
          joined_at?: string
          muted?: boolean
          user_id: string
        }
        Update: {
          circle_id?: string
          joined_at?: string
          muted?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "circle_members_circle_id_fkey"
            columns: ["circle_id"]
            isOneToOne: false
            referencedRelation: "circles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "circle_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      circles: {
        Row: {
          color: string
          created_at: string
          emoji: string
          id: string
          invite_code: string
          name: string
          owner_id: string
          timezone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          color?: string
          created_at?: string
          emoji?: string
          id?: string
          invite_code: string
          name: string
          owner_id: string
          timezone?: string
          updated_at?: string
        }
        Update: {
          color?: string
          created_at?: string
          emoji?: string
          id?: string
          invite_code?: string
          name?: string
          owner_id?: string
          timezone?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "circles_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      comments: {
        Row: {
          body: string
          created_at: string
          event_id: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          event_id: string
          id?: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          event_id?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "comments_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "feed_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      feed_events: {
        Row: {
          actor_id: string
          checkin_id: string | null
          circle_id: string
          created_at: string
          data: NonNullable<Json>
          habit_id: string | null
          id: string
          kind: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          checkin_id?: string | null
          circle_id: string
          created_at?: string
          data?: NonNullable<Json>
          habit_id?: string | null
          id?: string
          kind: string
        }
        Update: {
          actor_id?: string
          checkin_id?: string | null
          circle_id?: string
          created_at?: string
          data?: NonNullable<Json>
          habit_id?: string | null
          id?: string
          kind?: string
        }
        Relationships: [
          {
            foreignKeyName: "feed_events_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feed_events_checkin_id_fkey"
            columns: ["checkin_id"]
            isOneToOne: false
            referencedRelation: "checkins"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feed_events_circle_id_fkey"
            columns: ["circle_id"]
            isOneToOne: false
            referencedRelation: "circles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feed_events_habit_id_fkey"
            columns: ["habit_id"]
            isOneToOne: false
            referencedRelation: "habits"
            referencedColumns: ["id"]
          },
        ]
      }
      habit_shares: {
        Row: {
          circle_id: string
          created_at: string
          habit_id: string
        }
        ComputedFields: never
        Insert: {
          circle_id: string
          created_at?: string
          habit_id: string
        }
        Update: {
          circle_id?: string
          created_at?: string
          habit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "habit_shares_circle_id_fkey"
            columns: ["circle_id"]
            isOneToOne: false
            referencedRelation: "circles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "habit_shares_habit_id_fkey"
            columns: ["habit_id"]
            isOneToOne: false
            referencedRelation: "habits"
            referencedColumns: ["id"]
          },
        ]
      }
      habit_stats: {
        Row: {
          best_streak: number
          current_streak: number
          end_handled_for: string | null
          habit_id: string
          last_completed_date: string | null
          streak_end: string | null
          total_completions: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          best_streak?: number
          current_streak?: number
          end_handled_for?: string | null
          habit_id: string
          last_completed_date?: string | null
          streak_end?: string | null
          total_completions?: number
          updated_at?: string
        }
        Update: {
          best_streak?: number
          current_streak?: number
          end_handled_for?: string | null
          habit_id?: string
          last_completed_date?: string | null
          streak_end?: string | null
          total_completions?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "habit_stats_habit_id_fkey"
            columns: ["habit_id"]
            isOneToOne: true
            referencedRelation: "habits"
            referencedColumns: ["id"]
          },
        ]
      }
      habits: {
        Row: {
          archived_at: string | null
          color: string
          created_at: string
          emoji: string
          id: string
          kind: string
          owner_id: string
          reminder_times: string[]
          schedule_type: string
          start_date: string
          target: number | null
          times_per_week: number | null
          title: string
          unit: string | null
          updated_at: string
          weekdays: number[] | null
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          color?: string
          created_at?: string
          emoji?: string
          id?: string
          kind?: string
          owner_id: string
          reminder_times?: string[]
          schedule_type?: string
          start_date: string
          target?: number | null
          times_per_week?: number | null
          title: string
          unit?: string | null
          updated_at?: string
          weekdays?: number[] | null
        }
        Update: {
          archived_at?: string | null
          color?: string
          created_at?: string
          emoji?: string
          id?: string
          kind?: string
          owner_id?: string
          reminder_times?: string[]
          schedule_type?: string
          start_date?: string
          target?: number | null
          times_per_week?: number | null
          title?: string
          unit?: string | null
          updated_at?: string
          weekdays?: number[] | null
        }
        Relationships: [
          {
            foreignKeyName: "habits_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          character_color: string
          character_kind: string
          character_name: string
          created_at: string
          display_name: string
          id: string
          timezone: string
          updated_at: string
          xp: number
        }
        ComputedFields: never
        Insert: {
          character_color?: string
          character_kind?: string
          character_name: string
          created_at?: string
          display_name: string
          id: string
          timezone?: string
          updated_at?: string
          xp?: number
        }
        Update: {
          character_color?: string
          character_kind?: string
          character_name?: string
          created_at?: string
          display_name?: string
          id?: string
          timezone?: string
          updated_at?: string
          xp?: number
        }
        Relationships: []
      }
      reactions: {
        Row: {
          created_at: string
          emoji: string
          event_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          emoji: string
          event_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          emoji?: string
          event_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reactions_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "feed_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      add_comment: {
        Args: { p_body: string; p_event_id: string }
        Returns: {
          body: string
          created_at: string
          event_id: string
          id: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "comments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      check_in: {
        Args: {
          p_date: string
          p_habit_id: string
          p_note?: string
          p_photo_path?: string
          p_value?: number
        }
        Returns: {
          backfilled: boolean
          completed: boolean
          created_at: string
          habit_id: string
          id: string
          local_date: string
          note: string | null
          photo_path: string | null
          updated_at: string
          user_id: string
          value: number
        }
        SetofOptions: {
          from: "*"
          to: "checkins"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_circle: {
        Args: { p_color?: string; p_emoji?: string; p_name: string }
        Returns: {
          color: string
          created_at: string
          emoji: string
          id: string
          invite_code: string
          name: string
          owner_id: string
          timezone: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "circles"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_habit: {
        Args: {
          p_circle_ids: string[]
          p_color: string
          p_emoji: string
          p_kind: string
          p_reminder_times: string[]
          p_schedule_type: string
          p_target: number
          p_times_per_week: number
          p_title: string
          p_unit: string
          p_weekdays: number[]
        }
        Returns: {
          archived_at: string | null
          color: string
          created_at: string
          emoji: string
          id: string
          kind: string
          owner_id: string
          reminder_times: string[]
          schedule_type: string
          start_date: string
          target: number | null
          times_per_week: number | null
          title: string
          unit: string | null
          updated_at: string
          weekdays: number[] | null
        }
        SetofOptions: {
          from: "*"
          to: "habits"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      delete_circle: { Args: { p_circle_id: string }; Returns: undefined }
      delete_comment: { Args: { p_comment_id: string }; Returns: undefined }
      join_circle: {
        Args: { p_code: string }
        Returns: {
          color: string
          created_at: string
          emoji: string
          id: string
          invite_code: string
          name: string
          owner_id: string
          timezone: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "circles"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      leave_circle: { Args: { p_circle_id: string }; Returns: undefined }
      preview_circle: {
        Args: { p_code: string }
        Returns: {
          color: string
          emoji: string
          id: string
          is_member: boolean
          member_count: number
          name: string
        }[]
      }
      remove_circle_member: {
        Args: { p_circle_id: string; p_user_id: string }
        Returns: undefined
      }
      reset_invite_code: { Args: { p_circle_id: string }; Returns: string }
      set_habit_archived: {
        Args: { p_archived: boolean; p_habit_id: string }
        Returns: {
          archived_at: string | null
          color: string
          created_at: string
          emoji: string
          id: string
          kind: string
          owner_id: string
          reminder_times: string[]
          schedule_type: string
          start_date: string
          target: number | null
          times_per_week: number | null
          title: string
          unit: string | null
          updated_at: string
          weekdays: number[] | null
        }
        SetofOptions: {
          from: "*"
          to: "habits"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      toggle_reaction: {
        Args: { p_emoji: string; p_event_id: string }
        Returns: boolean
      }
      transfer_circle_ownership: {
        Args: { p_circle_id: string; p_user_id: string }
        Returns: undefined
      }
      undo_check_in: {
        Args: { p_date: string; p_habit_id: string }
        Returns: undefined
      }
      update_circle: {
        Args: {
          p_circle_id: string
          p_color: string
          p_emoji: string
          p_name: string
        }
        Returns: {
          color: string
          created_at: string
          emoji: string
          id: string
          invite_code: string
          name: string
          owner_id: string
          timezone: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "circles"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      update_habit: {
        Args: {
          p_circle_ids: string[]
          p_color: string
          p_emoji: string
          p_habit_id: string
          p_kind: string
          p_reminder_times: string[]
          p_schedule_type: string
          p_target: number
          p_times_per_week: number
          p_title: string
          p_unit: string
          p_weekdays: number[]
        }
        Returns: {
          archived_at: string | null
          color: string
          created_at: string
          emoji: string
          id: string
          kind: string
          owner_id: string
          reminder_times: string[]
          schedule_type: string
          start_date: string
          target: number | null
          times_per_week: number | null
          title: string
          unit: string | null
          updated_at: string
          weekdays: number[] | null
        }
        SetofOptions: {
          from: "*"
          to: "habits"
          isOneToOne: true
          isSetofReturn: false
        }
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const
