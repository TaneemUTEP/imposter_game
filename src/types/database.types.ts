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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      achievements: {
        Row: {
          awarded_at: string
          id: number
          match_id: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          awarded_at?: string
          id?: never
          match_id?: string | null
          title: string
          user_id: string
        }
        Update: {
          awarded_at?: string
          id?: never
          match_id?: string | null
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "achievements_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
        ]
      }
      ballots: {
        Row: {
          round_id: string
          submitted_at: string
          suspect_id: string
          voter_id: string
        }
        ComputedFields: never
        Insert: {
          round_id: string
          submitted_at?: string
          suspect_id: string
          voter_id: string
        }
        Update: {
          round_id?: string
          submitted_at?: string
          suspect_id?: string
          voter_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ballots_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "rounds"
            referencedColumns: ["id"]
          },
        ]
      }
      clues: {
        Row: {
          clue: string
          clue_pass: number
          id: number
          round_id: string
          submitted_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          clue: string
          clue_pass: number
          id?: never
          round_id: string
          submitted_at?: string
          user_id: string
        }
        Update: {
          clue?: string
          clue_pass?: number
          id?: never
          round_id?: string
          submitted_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "clues_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "rounds"
            referencedColumns: ["id"]
          },
        ]
      }
      continuation_votes: {
        Row: {
          choice: string
          round_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          choice: string
          round_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          choice?: string
          round_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "continuation_votes_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "rounds"
            referencedColumns: ["id"]
          },
        ]
      }
      game_rate_limits: {
        Row: {
          action: string
          bucket_start: string
          requests: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          bucket_start: string
          requests: number
          user_id: string
        }
        Update: {
          action?: string
          bucket_start?: string
          requests?: number
          user_id?: string
        }
        Relationships: []
      }
      match_clue_words: {
        Row: {
          match_id: string
          normalized_word: string
        }
        Insert: {
          match_id: string
          normalized_word: string
        }
        Update: {
          match_id?: string
          normalized_word?: string
        }
        Relationships: [
          {
            foreignKeyName: "match_clue_words_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
        ]
      }
      match_word_pool: {
        Row: {
          hint: string
          match_id: string
          normalized_word: string
          word: string
        }
        ComputedFields: never
        Insert: {
          hint: string
          match_id: string
          normalized_word: string
          word: string
        }
        Update: {
          hint?: string
          match_id?: string
          normalized_word?: string
          word?: string
        }
        Relationships: [
          {
            foreignKeyName: "match_word_pool_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
        ]
      }
      matches: {
        Row: {
          finished_at: string | null
          id: string
          imposter_count: number
          room_id: string
          scoring_mode: Database["public"]["Enums"]["scoring_mode"]
          started_at: string
          status: string
          word_categories: string[]
          word_pack_ids: string[]
        }
        ComputedFields: never
        Insert: {
          finished_at?: string | null
          id?: string
          imposter_count?: number
          room_id: string
          scoring_mode?: Database["public"]["Enums"]["scoring_mode"]
          started_at?: string
          status?: string
          word_categories?: string[]
          word_pack_ids?: string[]
        }
        Update: {
          finished_at?: string | null
          id?: string
          imposter_count?: number
          room_id?: string
          scoring_mode?: Database["public"]["Enums"]["scoring_mode"]
          started_at?: string
          status?: string
          word_categories?: string[]
          word_pack_ids?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "matches_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_path: string | null
          created_at: string
          display_name: string
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_path?: string | null
          created_at?: string
          display_name: string
          id: string
          updated_at?: string
        }
        Update: {
          avatar_path?: string | null
          created_at?: string
          display_name?: string
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      role_acknowledgements: {
        Row: {
          acknowledged_at: string
          round_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          acknowledged_at?: string
          round_id: string
          user_id: string
        }
        Update: {
          acknowledged_at?: string
          round_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "role_acknowledgements_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "rounds"
            referencedColumns: ["id"]
          },
        ]
      }
      room_members: {
        Row: {
          disconnected_at: string | null
          joined_at: string
          last_seen_at: string
          ready: boolean
          room_id: string
          seat: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          disconnected_at?: string | null
          joined_at?: string
          last_seen_at?: string
          ready?: boolean
          room_id: string
          seat: number
          user_id: string
        }
        Update: {
          disconnected_at?: string | null
          joined_at?: string
          last_seen_at?: string
          ready?: boolean
          room_id?: string
          seat?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "room_members_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      room_waitlist: {
        Row: {
          ready: boolean
          requested_at: string
          room_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ready?: boolean
          requested_at?: string
          room_id: string
          user_id: string
        }
        Update: {
          ready?: boolean
          requested_at?: string
          room_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "room_waitlist_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      rooms: {
        Row: {
          code: string
          create_command_id: string | null
          created_at: string
          enabled_categories: string[]
          enabled_pack_ids: string[]
          host_id: string
          id: string
          imposter_count: number
          scoring_mode: Database["public"]["Enums"]["scoring_mode"]
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          create_command_id?: string | null
          created_at?: string
          enabled_categories?: string[]
          enabled_pack_ids?: string[]
          host_id: string
          id?: string
          imposter_count?: number
          scoring_mode?: Database["public"]["Enums"]["scoring_mode"]
          status?: string
          updated_at?: string
        }
        Update: {
          code?: string
          create_command_id?: string | null
          created_at?: string
          enabled_categories?: string[]
          enabled_pack_ids?: string[]
          host_id?: string
          id?: string
          imposter_count?: number
          scoring_mode?: Database["public"]["Enums"]["scoring_mode"]
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      round_results: {
        Row: {
          caught: boolean | null
          fooled: number
          hits: number
          points_half_units: number
          round_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          caught?: boolean | null
          fooled?: number
          hits?: number
          points_half_units?: number
          round_id: string
          user_id: string
        }
        Update: {
          caught?: boolean | null
          fooled?: number
          hits?: number
          points_half_units?: number
          round_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "round_results_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "rounds"
            referencedColumns: ["id"]
          },
        ]
      }
      round_roles: {
        Row: {
          display_name: string
          is_imposter: boolean
          round_id: string
          seat: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          display_name: string
          is_imposter: boolean
          round_id: string
          seat: number
          user_id: string
        }
        Update: {
          display_name?: string
          is_imposter?: boolean
          round_id?: string
          seat?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "round_roles_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "rounds"
            referencedColumns: ["id"]
          },
        ]
      }
      round_secrets: {
        Row: {
          created_at: string
          hint: string
          round_id: string
          secret_word: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          hint: string
          round_id: string
          secret_word: string
        }
        Update: {
          created_at?: string
          hint?: string
          round_id?: string
          secret_word?: string
        }
        Relationships: [
          {
            foreignKeyName: "round_secrets_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: true
            referencedRelation: "rounds"
            referencedColumns: ["id"]
          },
        ]
      }
      rounds: {
        Row: {
          clue_pass: number
          created_at: string
          deadline_at: string | null
          id: string
          match_id: string
          phase: Database["public"]["Enums"]["round_phase"]
          reveal_at: string | null
          room_id: string
          round_number: number
          start_command_id: string | null
          starting_user: string
          version: number
        }
        ComputedFields: never
        Insert: {
          clue_pass?: number
          created_at?: string
          deadline_at?: string | null
          id?: string
          match_id: string
          phase?: Database["public"]["Enums"]["round_phase"]
          reveal_at?: string | null
          room_id: string
          round_number: number
          start_command_id?: string | null
          starting_user: string
          version?: number
        }
        Update: {
          clue_pass?: number
          created_at?: string
          deadline_at?: string | null
          id?: string
          match_id?: string
          phase?: Database["public"]["Enums"]["round_phase"]
          reveal_at?: string | null
          room_id?: string
          round_number?: number
          start_command_id?: string | null
          starting_user?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "rounds_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rounds_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      word_pack_entries: {
        Row: {
          hint: string
          id: number
          pack_id: string
          sort_order: number
          word: string
        }
        ComputedFields: never
        Insert: {
          hint: string
          id?: never
          pack_id: string
          sort_order: number
          word: string
        }
        Update: {
          hint?: string
          id?: never
          pack_id?: string
          sort_order?: number
          word?: string
        }
        Relationships: [
          {
            foreignKeyName: "word_pack_entries_pack_id_fkey"
            columns: ["pack_id"]
            isOneToOne: false
            referencedRelation: "word_packs"
            referencedColumns: ["id"]
          },
        ]
      }
      word_pack_reports: {
        Row: {
          created_at: string
          id: number
          pack_id: string
          reason: string
          reporter_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: never
          pack_id: string
          reason: string
          reporter_id: string
        }
        Update: {
          created_at?: string
          id?: never
          pack_id?: string
          reason?: string
          reporter_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "word_pack_reports_pack_id_fkey"
            columns: ["pack_id"]
            isOneToOne: false
            referencedRelation: "word_packs"
            referencedColumns: ["id"]
          },
        ]
      }
      word_packs: {
        Row: {
          created_at: string
          id: string
          name: string
          owner_id: string
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          share_token: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          owner_id: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          share_token?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          owner_id?: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          share_token?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      word_pairs: {
        Row: {
          category: string
          hint: string
          id: number
          word: string
        }
        ComputedFields: never
        Insert: {
          category: string
          hint: string
          id?: never
          word: string
        }
        Update: {
          category?: string
          hint?: string
          id?: never
          word?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      acknowledge_role: { Args: { p_round: string }; Returns: string }
      advance_continuation: { Args: { p_round: string }; Returns: string }
      advance_reveal: { Args: { p_round: string }; Returns: undefined }
      can_access_room: { Args: { p_room: string }; Returns: boolean }
      check_game_rate_limit: { Args: { p_action: string }; Returns: undefined }
      choose_more_clues: {
        Args: { p_choice: string; p_round: string; p_version: number }
        Returns: string
      }
      copy_shared_word_pack: { Args: { p_token: string }; Returns: Json }
      create_room:
        | { Args: { p_display_name: string }; Returns: Json }
        | {
            Args: { p_command_id: string; p_display_name: string }
            Returns: Json
          }
      delete_my_account: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      delete_word_pack: { Args: { p_pack: string }; Returns: undefined }
      expire_inactive_rooms: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      finalize_round: { Args: { p_round: string }; Returns: undefined }
      finish_match: { Args: { p_match: string }; Returns: Json }
      get_my_profile: { Args: Record<PropertyKey, never>; Returns: Json }
      get_private_round: { Args: { p_round: string }; Returns: Json }
      get_room_snapshot: { Args: { p_room: string }; Returns: Json }
      get_room_snapshot_base: { Args: { p_room: string }; Returns: Json }
      get_shared_word_pack: { Args: { p_token: string }; Returns: Json }
      get_word_pack: { Args: { p_pack: string }; Returns: Json }
      heartbeat_room: { Args: { p_room: string }; Returns: undefined }
      is_room_member: {
        Args: { p_room: string; p_user?: string }
        Returns: boolean
      }
      join_room: {
        Args: { p_code: string; p_display_name: string }
        Returns: Json
      }
      leave_room: { Args: { p_room: string }; Returns: undefined }
      list_word_pack_moderation: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      list_word_packs: { Args: { p_search?: string }; Returns: Json }
      moderate_word_pack: {
        Args: { p_action: string; p_note?: string; p_pack: string }
        Returns: string
      }
      normalize_game_word: { Args: { p_text: string }; Returns: string }
      reconcile_room: { Args: { p_room: string }; Returns: undefined }
      report_word_pack: {
        Args: { p_pack: string; p_reason: string }
        Returns: undefined
      }
      save_word_pack: {
        Args: { p_entries: Json; p_name: string; p_pack: string }
        Returns: Json
      }
      set_ready: {
        Args: { p_ready: boolean; p_room: string }
        Returns: undefined
      }
      set_word_pack_share: {
        Args: { p_enabled: boolean; p_pack: string }
        Returns: string
      }
      start_round: { Args: { p_room: string }; Returns: string }
      submit_ballot: {
        Args: { p_round: string; p_suspects: string[]; p_version: number }
        Returns: number
      }
      submit_clue: {
        Args: { p_clue: string; p_round: string; p_version: number }
        Returns: number
      }
      submit_word_pack: { Args: { p_pack: string }; Returns: string }
      update_my_profile: { Args: { p_name: string }; Returns: undefined }
      update_room_settings:
        | {
            Args: {
              p_imposters: number
              p_mode: Database["public"]["Enums"]["scoring_mode"]
              p_room: string
            }
            Returns: undefined
          }
        | {
            Args: {
              p_categories: string[]
              p_imposters: number
              p_mode: Database["public"]["Enums"]["scoring_mode"]
              p_room: string
            }
            Returns: undefined
          }
        | {
            Args: {
              p_categories: string[]
              p_imposters: number
              p_mode: Database["public"]["Enums"]["scoring_mode"]
              p_pack_ids: string[]
              p_room: string
            }
            Returns: undefined
          }
    }
    Enums: {
      round_phase:
        | "roles"
        | "clues"
        | "discussion"
        | "voting"
        | "continue_vote"
        | "reveal"
        | "results"
        | "aborted"
      scoring_mode: "team" | "partial" | "deception"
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
    Enums: {
      round_phase: [
        "roles",
        "clues",
        "discussion",
        "voting",
        "continue_vote",
        "reveal",
        "results",
        "aborted",
      ],
      scoring_mode: ["team", "partial", "deception"],
    },
  },
} as const
