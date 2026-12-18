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
  public: {
    Tables: {
      castaway_exits: {
        Row: {
          admin_note: string | null
          castaway_id: string
          created_at: string
          created_by: string | null
          episode_id: string
          exit_order: number
          exit_type: string
          id: string
          reopen_slot_on_return: boolean
          returned_in_episode_id: string | null
          season_id: string
          voided_at: string | null
        }
        ComputedFields: never
        Insert: {
          admin_note?: string | null
          castaway_id: string
          created_at?: string
          created_by?: string | null
          episode_id: string
          exit_order?: number
          exit_type: string
          id?: string
          reopen_slot_on_return?: boolean
          returned_in_episode_id?: string | null
          season_id: string
          voided_at?: string | null
        }
        Update: {
          admin_note?: string | null
          castaway_id?: string
          created_at?: string
          created_by?: string | null
          episode_id?: string
          exit_order?: number
          exit_type?: string
          id?: string
          reopen_slot_on_return?: boolean
          returned_in_episode_id?: string | null
          season_id?: string
          voided_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "castaway_exits_castaway_id_fkey"
            columns: ["castaway_id"]
            isOneToOne: false
            referencedRelation: "castaways"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "castaway_exits_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "castaway_exits_episode_id_fkey"
            columns: ["episode_id"]
            isOneToOne: false
            referencedRelation: "episodes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "castaway_exits_episode_id_fkey"
            columns: ["episode_id"]
            isOneToOne: false
            referencedRelation: "v_effective_lineups"
            referencedColumns: ["episode_id"]
          },
          {
            foreignKeyName: "castaway_exits_episode_id_fkey"
            columns: ["episode_id"]
            isOneToOne: false
            referencedRelation: "v_episode_user_scores"
            referencedColumns: ["episode_id"]
          },
          {
            foreignKeyName: "castaway_exits_returned_in_episode_id_fkey"
            columns: ["returned_in_episode_id"]
            isOneToOne: false
            referencedRelation: "episodes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "castaway_exits_returned_in_episode_id_fkey"
            columns: ["returned_in_episode_id"]
            isOneToOne: false
            referencedRelation: "v_effective_lineups"
            referencedColumns: ["episode_id"]
          },
          {
            foreignKeyName: "castaway_exits_returned_in_episode_id_fkey"
            columns: ["returned_in_episode_id"]
            isOneToOne: false
            referencedRelation: "v_episode_user_scores"
            referencedColumns: ["episode_id"]
          },
          {
            foreignKeyName: "castaway_exits_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      castaways: {
        Row: {
          created_at: string
          headshot_url: string | null
          id: string
          last_name: string | null
          name: string
          season_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          headshot_url?: string | null
          id?: string
          last_name?: string | null
          name: string
          season_id: string
        }
        Update: {
          created_at?: string
          headshot_url?: string | null
          id?: string
          last_name?: string | null
          name?: string
          season_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "castaways_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      episode_lineup_slots: {
        Row: {
          castaway_id: string
          id: string
          lineup_id: string
          slot_number: number
        }
        ComputedFields: never
        Insert: {
          castaway_id: string
          id?: string
          lineup_id: string
          slot_number: number
        }
        Update: {
          castaway_id?: string
          id?: string
          lineup_id?: string
          slot_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "episode_lineup_slots_castaway_id_fkey"
            columns: ["castaway_id"]
            isOneToOne: false
            referencedRelation: "castaways"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "episode_lineup_slots_lineup_id_fkey"
            columns: ["lineup_id"]
            isOneToOne: false
            referencedRelation: "episode_lineups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "episode_lineup_slots_lineup_id_fkey"
            columns: ["lineup_id"]
            isOneToOne: false
            referencedRelation: "v_effective_lineups"
            referencedColumns: ["source_lineup_id"]
          },
        ]
      }
      episode_lineups: {
        Row: {
          acted_by_admin_id: string | null
          admin_note: string | null
          entered_by_admin: boolean
          episode_id: string
          id: string
          is_auto_generated: boolean
          is_carry_over: boolean
          source: string
          submitted_at: string
          submitted_by_user_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          acted_by_admin_id?: string | null
          admin_note?: string | null
          entered_by_admin?: boolean
          episode_id: string
          id?: string
          is_auto_generated?: boolean
          is_carry_over?: boolean
          source?: string
          submitted_at?: string
          submitted_by_user_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          acted_by_admin_id?: string | null
          admin_note?: string | null
          entered_by_admin?: boolean
          episode_id?: string
          id?: string
          is_auto_generated?: boolean
          is_carry_over?: boolean
          source?: string
          submitted_at?: string
          submitted_by_user_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "episode_lineups_acted_by_admin_id_fkey"
            columns: ["acted_by_admin_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "episode_lineups_episode_id_fkey"
            columns: ["episode_id"]
            isOneToOne: false
            referencedRelation: "episodes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "episode_lineups_episode_id_fkey"
            columns: ["episode_id"]
            isOneToOne: false
            referencedRelation: "v_effective_lineups"
            referencedColumns: ["episode_id"]
          },
          {
            foreignKeyName: "episode_lineups_episode_id_fkey"
            columns: ["episode_id"]
            isOneToOne: false
            referencedRelation: "v_episode_user_scores"
            referencedColumns: ["episode_id"]
          },
          {
            foreignKeyName: "episode_lineups_submitted_by_user_id_fkey"
            columns: ["submitted_by_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "episode_lineups_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      episodes: {
        Row: {
          created_at: string
          edits_enabled: boolean
          episode_number: number
          id: string
          is_merge_episode: boolean
          is_scored: boolean | null
          is_swap_episode: boolean
          lock_at: string
          scored_at: string | null
          season_id: string
          status: string
          title: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          edits_enabled?: boolean
          episode_number: number
          id?: string
          is_merge_episode?: boolean
          is_scored?: never
          is_swap_episode?: boolean
          lock_at: string
          scored_at?: string | null
          season_id: string
          status?: string
          title?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          edits_enabled?: boolean
          episode_number?: number
          id?: string
          is_merge_episode?: boolean
          is_scored?: never
          is_swap_episode?: boolean
          lock_at?: string
          scored_at?: string | null
          season_id?: string
          status?: string
          title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "episodes_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      magic_link_tokens: {
        Row: {
          created_at: string
          created_by_admin_id: string | null
          expires_at: string
          id: string
          last_used_at: string | null
          max_uses: number
          purpose: string
          revoked_at: string | null
          season_id: string | null
          target_path: string
          token_hash: string
          use_count: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by_admin_id?: string | null
          expires_at: string
          id?: string
          last_used_at?: string | null
          max_uses?: number
          purpose: string
          revoked_at?: string | null
          season_id?: string | null
          target_path?: string
          token_hash: string
          use_count?: number
          user_id: string
        }
        Update: {
          created_at?: string
          created_by_admin_id?: string | null
          expires_at?: string
          id?: string
          last_used_at?: string | null
          max_uses?: number
          purpose?: string
          revoked_at?: string | null
          season_id?: string | null
          target_path?: string
          token_hash?: string
          use_count?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "magic_link_tokens_created_by_admin_id_fkey"
            columns: ["created_by_admin_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "magic_link_tokens_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "magic_link_tokens_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          display_name: string
          email: string
          id: string
          last_active_at: string | null
          role: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          display_name: string
          email: string
          id: string
          last_active_at?: string | null
          role?: string
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string
          email?: string
          id?: string
          last_active_at?: string | null
          role?: string
          updated_at?: string
        }
        Relationships: []
      }
      score_events: {
        Row: {
          admin_note: string | null
          batch_id: string | null
          category: string
          created_at: string
          created_by: string | null
          episode_id: string
          excluded_castaway_ids: string[]
          id: string
          label: string
          points: number
          rubric_id: string | null
          season_id: string
          target_id: string
          target_type: string
          voided_at: string | null
        }
        ComputedFields: never
        Insert: {
          admin_note?: string | null
          batch_id?: string | null
          category?: string
          created_at?: string
          created_by?: string | null
          episode_id: string
          excluded_castaway_ids?: string[]
          id?: string
          label: string
          points: number
          rubric_id?: string | null
          season_id: string
          target_id: string
          target_type: string
          voided_at?: string | null
        }
        Update: {
          admin_note?: string | null
          batch_id?: string | null
          category?: string
          created_at?: string
          created_by?: string | null
          episode_id?: string
          excluded_castaway_ids?: string[]
          id?: string
          label?: string
          points?: number
          rubric_id?: string | null
          season_id?: string
          target_id?: string
          target_type?: string
          voided_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "score_events_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "score_events_episode_id_fkey"
            columns: ["episode_id"]
            isOneToOne: false
            referencedRelation: "episodes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "score_events_episode_id_fkey"
            columns: ["episode_id"]
            isOneToOne: false
            referencedRelation: "v_effective_lineups"
            referencedColumns: ["episode_id"]
          },
          {
            foreignKeyName: "score_events_episode_id_fkey"
            columns: ["episode_id"]
            isOneToOne: false
            referencedRelation: "v_episode_user_scores"
            referencedColumns: ["episode_id"]
          },
          {
            foreignKeyName: "score_events_rubric_id_fkey"
            columns: ["rubric_id"]
            isOneToOne: false
            referencedRelation: "scoring_rubric"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "score_events_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      scoring_rubric: {
        Row: {
          category: string
          created_at: string
          default_points: number
          id: string
          is_active: boolean
          label: string
          scope: string
          season_id: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          default_points: number
          id?: string
          is_active?: boolean
          label: string
          scope: string
          season_id: string
          sort_order?: number
        }
        Update: {
          category?: string
          created_at?: string
          default_points?: number
          id?: string
          is_active?: boolean
          label?: string
          scope?: string
          season_id?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "scoring_rubric_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      season_slot_weights: {
        Row: {
          multiplier: number
          season_id: string
          slot_number: number
        }
        ComputedFields: never
        Insert: {
          multiplier: number
          season_id: string
          slot_number: number
        }
        Update: {
          multiplier?: number
          season_id?: string
          slot_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "season_slot_weights_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      seasons: {
        Row: {
          cadence_preset: string
          created_at: string
          draft_mode_enabled: boolean
          ep1_miss_policy: string
          id: string
          is_active: boolean
          name: string
          returnee_policy: string
          short_code: string
          timezone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cadence_preset?: string
          created_at?: string
          draft_mode_enabled?: boolean
          ep1_miss_policy?: string
          id?: string
          is_active?: boolean
          name: string
          returnee_policy?: string
          short_code: string
          timezone?: string
          updated_at?: string
        }
        Update: {
          cadence_preset?: string
          created_at?: string
          draft_mode_enabled?: boolean
          ep1_miss_policy?: string
          id?: string
          is_active?: boolean
          name?: string
          returnee_policy?: string
          short_code?: string
          timezone?: string
          updated_at?: string
        }
        Relationships: []
      }
      tribe_memberships: {
        Row: {
          castaway_id: string
          created_at: string
          created_by: string | null
          episode_id: string
          id: string
          tribe_id: string
        }
        ComputedFields: never
        Insert: {
          castaway_id: string
          created_at?: string
          created_by?: string | null
          episode_id: string
          id?: string
          tribe_id: string
        }
        Update: {
          castaway_id?: string
          created_at?: string
          created_by?: string | null
          episode_id?: string
          id?: string
          tribe_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tribe_memberships_castaway_id_fkey"
            columns: ["castaway_id"]
            isOneToOne: false
            referencedRelation: "castaways"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tribe_memberships_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tribe_memberships_episode_id_fkey"
            columns: ["episode_id"]
            isOneToOne: false
            referencedRelation: "episodes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tribe_memberships_episode_id_fkey"
            columns: ["episode_id"]
            isOneToOne: false
            referencedRelation: "v_effective_lineups"
            referencedColumns: ["episode_id"]
          },
          {
            foreignKeyName: "tribe_memberships_episode_id_fkey"
            columns: ["episode_id"]
            isOneToOne: false
            referencedRelation: "v_episode_user_scores"
            referencedColumns: ["episode_id"]
          },
          {
            foreignKeyName: "tribe_memberships_tribe_id_fkey"
            columns: ["tribe_id"]
            isOneToOne: false
            referencedRelation: "tribes"
            referencedColumns: ["id"]
          },
        ]
      }
      tribes: {
        Row: {
          color_hex: string
          created_at: string
          created_episode_number: number
          decommissioned_episode_number: number | null
          id: string
          is_merged_tribe: boolean
          name: string
          season_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          color_hex: string
          created_at?: string
          created_episode_number?: number
          decommissioned_episode_number?: number | null
          id?: string
          is_merged_tribe?: boolean
          name: string
          season_id: string
          status?: string
        }
        Update: {
          color_hex?: string
          created_at?: string
          created_episode_number?: number
          decommissioned_episode_number?: number | null
          id?: string
          is_merged_tribe?: boolean
          name?: string
          season_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "tribes_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      user_season_prefs: {
        Row: {
          created_at: string
          email_reminders_enabled: boolean
          is_active: boolean
          revealed_through_episode: number | null
          season_id: string
          spoiler_shield_enabled: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email_reminders_enabled?: boolean
          is_active?: boolean
          revealed_through_episode?: number | null
          season_id: string
          spoiler_shield_enabled?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          email_reminders_enabled?: boolean
          is_active?: boolean
          revealed_through_episode?: number | null
          season_id?: string
          spoiler_shield_enabled?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_season_prefs_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_season_prefs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      v_castaway_episode_points: {
        Row: {
          castaway_id: string | null
          challenge_points: number | null
          episode_id: string | null
          episode_number: number | null
          manual_points: number | null
          raw_points: number | null
          season_id: string | null
          survival_points: number | null
          twist_points: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_effective_lineups: {
        Row: {
          castaway_id: string | null
          episode_id: string | null
          episode_number: number | null
          is_inherited: boolean | null
          season_id: string | null
          slot_number: number | null
          source_lineup_id: string | null
          user_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "episode_lineup_slots_castaway_id_fkey"
            columns: ["castaway_id"]
            isOneToOne: false
            referencedRelation: "castaways"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "episodes_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_season_prefs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      v_episode_user_scores: {
        Row: {
          castaway_weighted_points: number | null
          episode_id: string | null
          episode_number: number | null
          episode_points: number | null
          manual_adjustment_points: number | null
          season_id: string | null
          user_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "episodes_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_season_prefs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      v_user_locked_slots: {
        Row: {
          exit_order: number | null
          exit_type: string | null
          locked_castaway_id: string | null
          locked_in_episode_id: string | null
          locked_in_episode_number: number | null
          reopen_slot_on_return: boolean | null
          returned_in_episode_number: number | null
          season_id: string | null
          slot_number: number | null
          user_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "castaway_exits_castaway_id_fkey"
            columns: ["locked_castaway_id"]
            isOneToOne: false
            referencedRelation: "castaways"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "castaway_exits_episode_id_fkey"
            columns: ["locked_in_episode_id"]
            isOneToOne: false
            referencedRelation: "episodes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "castaway_exits_episode_id_fkey"
            columns: ["locked_in_episode_id"]
            isOneToOne: false
            referencedRelation: "v_effective_lineups"
            referencedColumns: ["episode_id"]
          },
          {
            foreignKeyName: "castaway_exits_episode_id_fkey"
            columns: ["locked_in_episode_id"]
            isOneToOne: false
            referencedRelation: "v_episode_user_scores"
            referencedColumns: ["episode_id"]
          },
          {
            foreignKeyName: "episodes_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_season_prefs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      get_standings: {
        Args: { p_max_episode_number?: number; p_season_id: string }
        Returns: {
          avatar_url: string
          display_name: string
          last_episode_points: number
          open_slots_count: number
          prev_rank: number
          rank: number
          remaining_power_pct: number
          total_points: number
          total_slots_count: number
          user_id: string
        }[]
      }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      rpc_castaway_value: {
        Args: { p_max_episode_number?: number; p_season_id: string }
        Returns: {
          avg_points_per_episode: number
          castaway_id: string
          castaway_name: string
          challenge_points: number
          episodes_played: number
          exit_episode_number: number
          is_eliminated: boolean
          manual_points: number
          survival_points: number
          total_points: number
          tribe_color: string
          tribe_name: string
          twist_points: number
        }[]
      }
      rpc_consensus_delta: {
        Args: {
          p_episode_number?: number
          p_max_episode_number?: number
          p_season_id: string
        }
        Returns: {
          boldness_delta: number
          castaway_id: string
          castaway_name: string
          consensus_avg_slot: number
          display_name: string
          episode_number: number
          player_count: number
          tribe_color: string
          tribe_name: string
          user_id: string
          user_slot: number
        }[]
      }
      rpc_slot_graveyard: {
        Args: { p_max_episode_number?: number; p_season_id: string }
        Returns: {
          display_name: string
          exit_type: string
          is_locked: boolean
          locked_castaway_headshot_url: string
          locked_castaway_id: string
          locked_castaway_name: string
          locked_in_episode_number: number
          multiplier: number
          open_slots_count: number
          remaining_power_pct: number
          slot_number: number
          total_slots_count: number
          user_id: string
        }[]
      }
      rpc_standings_history: {
        Args: { p_max_episode_number?: number; p_season_id: string }
        Returns: {
          cumulative_points: number
          display_name: string
          episode_number: number
          episode_points: number
          episode_title: string
          rank: number
          user_id: string
        }[]
      }
      rpc_tribe_dominance: {
        Args: { p_max_episode_number?: number; p_season_id: string }
        Returns: {
          challenge_points: number
          episode_number: number
          is_merged_tribe: boolean
          member_count: number
          points_per_member: number
          survival_points: number
          total_points: number
          tribe_color: string
          tribe_id: string
          tribe_name: string
          twist_points: number
        }[]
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
  public: {
    Enums: {},
  },
} as const
