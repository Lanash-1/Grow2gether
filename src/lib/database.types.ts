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
      challenges: {
        Row: {
          circle_id: string
          color: string
          created_at: string
          created_by: string | null
          emoji: string
          end_date: string | null
          ended_at: string | null
          id: string
          kind: string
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
          circle_id: string
          color?: string
          created_at?: string
          created_by?: string | null
          emoji?: string
          end_date?: string | null
          ended_at?: string | null
          id?: string
          kind?: string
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
          circle_id?: string
          color?: string
          created_at?: string
          created_by?: string | null
          emoji?: string
          end_date?: string | null
          ended_at?: string | null
          id?: string
          kind?: string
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
            foreignKeyName: "challenges_circle_id_fkey"
            columns: ["circle_id"]
            isOneToOne: false
            referencedRelation: "circles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "challenges_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_reads: {
        Row: {
          circle_id: string
          read_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          circle_id: string
          read_at?: string
          user_id: string
        }
        Update: {
          circle_id?: string
          read_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_reads_circle_id_fkey"
            columns: ["circle_id"]
            isOneToOne: false
            referencedRelation: "circles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_reads_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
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
          user_id: string
        }
        ComputedFields: never
        Insert: {
          circle_id: string
          joined_at?: string
          user_id: string
        }
        Update: {
          circle_id?: string
          joined_at?: string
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
      circle_mutes: {
        Row: {
          circle_id: string
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          circle_id: string
          created_at?: string
          user_id: string
        }
        Update: {
          circle_id?: string
          created_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "circle_mutes_circle_id_user_id_fkey"
            columns: ["circle_id", "user_id"]
            isOneToOne: true
            referencedRelation: "circle_members"
            referencedColumns: ["circle_id", "user_id"]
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
          actor_id: string | null
          challenge_id: string | null
          checkin_id: string | null
          circle_id: string
          created_at: string
          data: NonNullable<Json>
          goal_id: string | null
          goal_update_id: string | null
          habit_id: string | null
          id: string
          kind: string
          recap_id: string | null
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          challenge_id?: string | null
          checkin_id?: string | null
          circle_id: string
          created_at?: string
          data?: NonNullable<Json>
          goal_id?: string | null
          goal_update_id?: string | null
          habit_id?: string | null
          id?: string
          kind: string
          recap_id?: string | null
        }
        Update: {
          actor_id?: string | null
          challenge_id?: string | null
          checkin_id?: string | null
          circle_id?: string
          created_at?: string
          data?: NonNullable<Json>
          goal_id?: string | null
          goal_update_id?: string | null
          habit_id?: string | null
          id?: string
          kind?: string
          recap_id?: string | null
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
            foreignKeyName: "feed_events_challenge_id_fkey"
            columns: ["challenge_id"]
            isOneToOne: false
            referencedRelation: "challenges"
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
            foreignKeyName: "feed_events_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feed_events_goal_update_id_fkey"
            columns: ["goal_update_id"]
            isOneToOne: false
            referencedRelation: "goal_updates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feed_events_habit_id_fkey"
            columns: ["habit_id"]
            isOneToOne: false
            referencedRelation: "habits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feed_events_recap_id_fkey"
            columns: ["recap_id"]
            isOneToOne: false
            referencedRelation: "weekly_recaps"
            referencedColumns: ["id"]
          },
        ]
      }
      goal_milestones: {
        Row: {
          completed_at: string | null
          created_at: string
          goal_id: string
          id: string
          position: number
          title: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          goal_id: string
          id?: string
          position: number
          title: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          goal_id?: string
          id?: string
          position?: number
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "goal_milestones_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goals"
            referencedColumns: ["id"]
          },
        ]
      }
      goal_shares: {
        Row: {
          circle_id: string
          created_at: string
          goal_id: string
        }
        ComputedFields: never
        Insert: {
          circle_id: string
          created_at?: string
          goal_id: string
        }
        Update: {
          circle_id?: string
          created_at?: string
          goal_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "goal_shares_circle_id_fkey"
            columns: ["circle_id"]
            isOneToOne: false
            referencedRelation: "circles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goal_shares_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goals"
            referencedColumns: ["id"]
          },
        ]
      }
      goal_updates: {
        Row: {
          created_at: string
          goal_id: string
          id: string
          milestone_id: string | null
          note: string | null
          photo_path: string | null
          user_id: string
          value: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          goal_id: string
          id?: string
          milestone_id?: string | null
          note?: string | null
          photo_path?: string | null
          user_id: string
          value?: number | null
        }
        Update: {
          created_at?: string
          goal_id?: string
          id?: string
          milestone_id?: string | null
          note?: string | null
          photo_path?: string | null
          user_id?: string
          value?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "goal_updates_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goal_updates_milestone_id_fkey"
            columns: ["milestone_id"]
            isOneToOne: true
            referencedRelation: "goal_milestones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goal_updates_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      goals: {
        Row: {
          achieved_at: string | null
          color: string
          created_at: string
          current_value: number | null
          deadline: string | null
          emoji: string
          id: string
          kind: string
          owner_id: string
          start_value: number | null
          status: string
          target_value: number | null
          title: string
          unit: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          achieved_at?: string | null
          color?: string
          created_at?: string
          current_value?: number | null
          deadline?: string | null
          emoji?: string
          id?: string
          kind: string
          owner_id: string
          start_value?: number | null
          status?: string
          target_value?: number | null
          title: string
          unit?: string | null
          updated_at?: string
        }
        Update: {
          achieved_at?: string | null
          color?: string
          created_at?: string
          current_value?: number | null
          deadline?: string | null
          emoji?: string
          id?: string
          kind?: string
          owner_id?: string
          start_value?: number | null
          status?: string
          target_value?: number | null
          title?: string
          unit?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "goals_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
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
          challenge_id: string | null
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
          challenge_id?: string | null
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
          challenge_id?: string | null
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
            foreignKeyName: "habits_challenge_id_fkey"
            columns: ["challenge_id"]
            isOneToOne: false
            referencedRelation: "challenges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "habits_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          body: string
          circle_id: string
          created_at: string
          id: string
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          circle_id: string
          created_at?: string
          id?: string
          sender_id: string
        }
        Update: {
          body?: string
          circle_id?: string
          created_at?: string
          id?: string
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_circle_id_fkey"
            columns: ["circle_id"]
            isOneToOne: false
            referencedRelation: "circles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          actor_id: string | null
          body: string
          challenge_id: string | null
          circle_id: string | null
          created_at: string
          event_id: string | null
          goal_id: string | null
          habit_id: string | null
          id: string
          message_id: string | null
          nudge_id: string | null
          push_note: string | null
          push_state: string
          pushed_at: string | null
          read_at: string | null
          title: string
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          body: string
          challenge_id?: string | null
          circle_id?: string | null
          created_at?: string
          event_id?: string | null
          goal_id?: string | null
          habit_id?: string | null
          id?: string
          message_id?: string | null
          nudge_id?: string | null
          push_note?: string | null
          push_state: string
          pushed_at?: string | null
          read_at?: string | null
          title: string
          type: string
          user_id: string
        }
        Update: {
          actor_id?: string | null
          body?: string
          challenge_id?: string | null
          circle_id?: string | null
          created_at?: string
          event_id?: string | null
          goal_id?: string | null
          habit_id?: string | null
          id?: string
          message_id?: string | null
          nudge_id?: string | null
          push_note?: string | null
          push_state?: string
          pushed_at?: string | null
          read_at?: string | null
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_challenge_id_fkey"
            columns: ["challenge_id"]
            isOneToOne: false
            referencedRelation: "challenges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_circle_id_fkey"
            columns: ["circle_id"]
            isOneToOne: false
            referencedRelation: "circles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "feed_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_habit_id_fkey"
            columns: ["habit_id"]
            isOneToOne: false
            referencedRelation: "habits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_nudge_id_fkey"
            columns: ["nudge_id"]
            isOneToOne: false
            referencedRelation: "nudges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      nudges: {
        Row: {
          circle_id: string
          created_at: string
          habit_id: string
          id: string
          local_date: string
          message: string
          recipient_id: string
          replied_at: string | null
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          circle_id: string
          created_at?: string
          habit_id: string
          id?: string
          local_date: string
          message: string
          recipient_id: string
          replied_at?: string | null
          sender_id: string
        }
        Update: {
          circle_id?: string
          created_at?: string
          habit_id?: string
          id?: string
          local_date?: string
          message?: string
          recipient_id?: string
          replied_at?: string | null
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nudges_circle_id_fkey"
            columns: ["circle_id"]
            isOneToOne: false
            referencedRelation: "circles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nudges_habit_id_fkey"
            columns: ["habit_id"]
            isOneToOne: false
            referencedRelation: "habits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nudges_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nudges_sender_id_fkey"
            columns: ["sender_id"]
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
      push_tokens: {
        Row: {
          created_at: string
          id: string
          last_seen_at: string
          platform: string
          token: string
          user_id: string
          web_keys: Json | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          last_seen_at?: string
          platform: string
          token: string
          user_id: string
          web_keys?: Json | null
        }
        Update: {
          created_at?: string
          id?: string
          last_seen_at?: string
          platform?: string
          token?: string
          user_id?: string
          web_keys?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "push_tokens_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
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
      user_settings: {
        Row: {
          end_of_day_time: string
          muted_types: string[]
          quiet_end: string
          quiet_hours: boolean
          quiet_start: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          end_of_day_time?: string
          muted_types?: string[]
          quiet_end?: string
          quiet_hours?: boolean
          quiet_start?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          end_of_day_time?: string
          muted_types?: string[]
          quiet_end?: string
          quiet_hours?: boolean
          quiet_start?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_settings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      weekly_recaps: {
        Row: {
          circle_id: string
          created_at: string
          data: NonNullable<Json>
          id: string
          week_start: string
        }
        ComputedFields: never
        Insert: {
          circle_id: string
          created_at?: string
          data: NonNullable<Json>
          id?: string
          week_start: string
        }
        Update: {
          circle_id?: string
          created_at?: string
          data?: NonNullable<Json>
          id?: string
          week_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "weekly_recaps_circle_id_fkey"
            columns: ["circle_id"]
            isOneToOne: false
            referencedRelation: "circles"
            referencedColumns: ["id"]
          },
        ]
      }
      xp_events: {
        Row: {
          amount: number
          created_at: string
          id: string
          kind: string
          label: string | null
          local_date: string
          source: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          id?: string
          kind: string
          label?: string | null
          local_date: string
          source: string
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          kind?: string
          label?: string | null
          local_date?: string
          source?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "xp_events_user_id_fkey"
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
      chat_unread: {
        Args: Record<PropertyKey, never>
        Returns: {
          circle_id: string
          unread: number
        }[]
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
      circle_leaderboard: {
        Args: { p_circle_id: string }
        Returns: {
          checkins: number
          done: number
          rank: number
          scheduled: number
          user_id: string
          week_start: string
        }[]
      }
      claim_pushes: {
        Args: { p_limit?: number }
        Returns: {
          body: string
          circle_id: string
          event_id: string
          habit_id: string
          notification_id: string
          nudge_id: string
          title: string
          tokens: Json
          type: string
        }[]
      }
      create_challenge: {
        Args: {
          p_circle_id: string
          p_color: string
          p_emoji: string
          p_end_date: string
          p_kind: string
          p_schedule_type: string
          p_start_date: string
          p_target: number
          p_times_per_week: number
          p_title: string
          p_unit: string
          p_weekdays: number[]
        }
        Returns: {
          circle_id: string
          color: string
          created_at: string
          created_by: string | null
          emoji: string
          end_date: string | null
          ended_at: string | null
          id: string
          kind: string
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
          to: "challenges"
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
      create_goal: {
        Args: {
          p_circle_ids: string[]
          p_color: string
          p_deadline: string
          p_emoji: string
          p_kind: string
          p_milestones: Json
          p_start_value: number
          p_target_value: number
          p_title: string
          p_unit: string
        }
        Returns: {
          achieved_at: string | null
          color: string
          created_at: string
          current_value: number | null
          deadline: string | null
          emoji: string
          id: string
          kind: string
          owner_id: string
          start_value: number | null
          status: string
          target_value: number | null
          title: string
          unit: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "goals"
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
          challenge_id: string | null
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
      delete_challenge: { Args: { p_challenge_id: string }; Returns: undefined }
      delete_circle: { Args: { p_circle_id: string }; Returns: undefined }
      delete_comment: { Args: { p_comment_id: string }; Returns: undefined }
      delete_goal: { Args: { p_goal_id: string }; Returns: undefined }
      delete_goal_update: {
        Args: { p_update_id: string }
        Returns: {
          achieved_at: string | null
          color: string
          created_at: string
          current_value: number | null
          deadline: string | null
          emoji: string
          id: string
          kind: string
          owner_id: string
          start_value: number | null
          status: string
          target_value: number | null
          title: string
          unit: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "goals"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      delete_message: { Args: { p_message_id: string }; Returns: undefined }
      end_challenge: {
        Args: { p_challenge_id: string }
        Returns: {
          circle_id: string
          color: string
          created_at: string
          created_by: string | null
          emoji: string
          end_date: string | null
          ended_at: string | null
          id: string
          kind: string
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
          to: "challenges"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      finish_pushes: {
        Args: { p_dead_token_ids?: string[]; p_results: Json }
        Returns: undefined
      }
      join_challenge: {
        Args: { p_challenge_id: string; p_reminder_times?: string[] }
        Returns: {
          archived_at: string | null
          challenge_id: string | null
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
      leave_challenge: { Args: { p_challenge_id: string }; Returns: undefined }
      leave_circle: { Args: { p_circle_id: string }; Returns: undefined }
      log_goal_progress: {
        Args: {
          p_goal_id: string
          p_note?: string
          p_photo_path?: string
          p_value: number
        }
        Returns: {
          achieved_at: string | null
          color: string
          created_at: string
          current_value: number | null
          deadline: string | null
          emoji: string
          id: string
          kind: string
          owner_id: string
          start_value: number | null
          status: string
          target_value: number | null
          title: string
          unit: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "goals"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      mark_chat_read: { Args: { p_circle_id: string }; Returns: undefined }
      mark_notifications_read: {
        Args: { p_ids?: string[] }
        Returns: undefined
      }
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
      register_push_token: {
        Args: { p_platform: string; p_token: string; p_web_keys?: Json }
        Returns: undefined
      }
      remove_circle_member: {
        Args: { p_circle_id: string; p_user_id: string }
        Returns: undefined
      }
      reply_to_nudge: {
        Args: { p_nudge_id: string }
        Returns: {
          circle_id: string
          created_at: string
          habit_id: string
          id: string
          local_date: string
          message: string
          recipient_id: string
          replied_at: string | null
          sender_id: string
        }
        SetofOptions: {
          from: "*"
          to: "nudges"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      reset_invite_code: { Args: { p_circle_id: string }; Returns: string }
      send_message: {
        Args: { p_body: string; p_circle_id: string }
        Returns: {
          body: string
          circle_id: string
          created_at: string
          id: string
          sender_id: string
        }
        SetofOptions: {
          from: "*"
          to: "messages"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      send_nudge: {
        Args: { p_circle_id: string; p_habit_id: string; p_message?: string }
        Returns: {
          circle_id: string
          created_at: string
          habit_id: string
          id: string
          local_date: string
          message: string
          recipient_id: string
          replied_at: string | null
          sender_id: string
        }
        SetofOptions: {
          from: "*"
          to: "nudges"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_circle_muted: {
        Args: { p_circle_id: string; p_muted: boolean }
        Returns: undefined
      }
      set_goal_abandoned: {
        Args: { p_abandoned: boolean; p_goal_id: string }
        Returns: {
          achieved_at: string | null
          color: string
          created_at: string
          current_value: number | null
          deadline: string | null
          emoji: string
          id: string
          kind: string
          owner_id: string
          start_value: number | null
          status: string
          target_value: number | null
          title: string
          unit: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "goals"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_habit_archived: {
        Args: { p_archived: boolean; p_habit_id: string }
        Returns: {
          archived_at: string | null
          challenge_id: string | null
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
      set_milestone_done: {
        Args: {
          p_done: boolean
          p_milestone_id: string
          p_note?: string
          p_photo_path?: string
        }
        Returns: {
          achieved_at: string | null
          color: string
          created_at: string
          current_value: number | null
          deadline: string | null
          emoji: string
          id: string
          kind: string
          owner_id: string
          start_value: number | null
          status: string
          target_value: number | null
          title: string
          unit: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "goals"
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
      unregister_push_token: { Args: { p_token: string }; Returns: undefined }
      update_challenge: {
        Args: {
          p_challenge_id: string
          p_color: string
          p_emoji: string
          p_end_date: string
          p_title: string
        }
        Returns: {
          circle_id: string
          color: string
          created_at: string
          created_by: string | null
          emoji: string
          end_date: string | null
          ended_at: string | null
          id: string
          kind: string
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
          to: "challenges"
          isOneToOne: true
          isSetofReturn: false
        }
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
      update_goal: {
        Args: {
          p_circle_ids: string[]
          p_color: string
          p_deadline: string
          p_emoji: string
          p_goal_id: string
          p_milestones: Json
          p_start_value: number
          p_target_value: number
          p_title: string
          p_unit: string
        }
        Returns: {
          achieved_at: string | null
          color: string
          created_at: string
          current_value: number | null
          deadline: string | null
          emoji: string
          id: string
          kind: string
          owner_id: string
          start_value: number | null
          status: string
          target_value: number | null
          title: string
          unit: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "goals"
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
          challenge_id: string | null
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
      update_settings: {
        Args: {
          p_end_of_day_time?: string
          p_muted_types?: string[]
          p_quiet_end?: string
          p_quiet_hours?: boolean
          p_quiet_start?: string
        }
        Returns: {
          end_of_day_time: string
          muted_types: string[]
          quiet_end: string
          quiet_hours: boolean
          quiet_start: string
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "user_settings"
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
