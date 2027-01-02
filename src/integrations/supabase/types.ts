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
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      contact_history_events: {
        Row: { id: string; organization_id: string; contact_id: string; contact_type: string; source_table: string; source_id: string; action: string; actor_id: string | null; actor_kind: string; assignee_before: string | null; assignee_after: string | null; access_ids: string[]; before_values: Json; after_values: Json; changed_fields: string[]; recorded_at: string; capture_version: number }
        Insert: never
        Update: never
        Relationships: []
      }

      agent_inbound_settings: {
        Row: {
          agent_id: string
          created_at: string
          mobile_forward_enabled: boolean
          mobile_forward_number: string | null
          organization_id: string
          updated_at: string
          voicemail_greeting_text: string | null
          voicemail_greeting_url: string | null
        }
        Insert: {
          agent_id: string
          created_at?: string
          mobile_forward_enabled?: boolean
          mobile_forward_number?: string | null
          organization_id: string
          updated_at?: string
          voicemail_greeting_text?: string | null
          voicemail_greeting_url?: string | null
        }
        Update: {
          agent_id?: string
          created_at?: string
          mobile_forward_enabled?: boolean
          mobile_forward_number?: string | null
          organization_id?: string
          updated_at?: string
          voicemail_greeting_text?: string | null
          voicemail_greeting_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "agent_inbound_settings_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_inbound_settings_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_phone_registrations: {
        Row: {
          agent_id: string
          created_at: string
          last_detail: string | null
          last_seen_at: string
          last_state: string
          organization_id: string
          registered: boolean
          registered_at: string | null
          registration_id: string
          seq: number
          updated_at: string
        }
        Insert: {
          agent_id: string
          created_at?: string
          last_detail?: string | null
          last_seen_at?: string
          last_state?: string
          organization_id: string
          registered?: boolean
          registered_at?: string | null
          registration_id: string
          seq?: number
          updated_at?: string
        }
        Update: {
          agent_id?: string
          created_at?: string
          last_detail?: string | null
          last_seen_at?: string
          last_state?: string
          organization_id?: string
          registered?: boolean
          registered_at?: string | null
          registration_id?: string
          seq?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_phone_registrations_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_phone_registrations_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      inbound_route_attempts: {
        Row: {
          browser_ring_timeout_sent: number | null
          call_id: string
          created_at: string
          eligibility_reason: string
          final_outcome: string | null
          id: string
          missed_marked_at: string | null
          mobile_accept_result: string | null
          mobile_accepted_at: string | null
          mobile_bridge_evidence: string | null
          mobile_bridged_at: string | null
          mobile_child_call_sid: string | null
          mobile_leg_ended_at: string | null
          mobile_number_dialed: string | null
          mode: string
          organization_id: string
          owner_agent_id: string | null
          owner_source: string | null
          provider_outcomes: Json
          reserved_agent_ids: string[]
          stage: string
          stage_started_at: string
          terminal: boolean
          updated_at: string
          voicemail_agent_id: string | null
          voicemail_group_ids: string[] | null
          voicemail_kind: string | null
        }
        Insert: {
          browser_ring_timeout_sent?: number | null
          call_id: string
          created_at?: string
          eligibility_reason: string
          final_outcome?: string | null
          id?: string
          missed_marked_at?: string | null
          mobile_accept_result?: string | null
          mobile_accepted_at?: string | null
          mobile_bridge_evidence?: string | null
          mobile_bridged_at?: string | null
          mobile_child_call_sid?: string | null
          mobile_leg_ended_at?: string | null
          mobile_number_dialed?: string | null
          mode: string
          organization_id: string
          owner_agent_id?: string | null
          owner_source?: string | null
          provider_outcomes?: Json
          reserved_agent_ids?: string[]
          stage: string
          stage_started_at?: string
          terminal?: boolean
          updated_at?: string
          voicemail_agent_id?: string | null
          voicemail_group_ids?: string[] | null
          voicemail_kind?: string | null
        }
        Update: {
          browser_ring_timeout_sent?: number | null
          call_id?: string
          created_at?: string
          eligibility_reason?: string
          final_outcome?: string | null
          id?: string
          missed_marked_at?: string | null
          mobile_accept_result?: string | null
          mobile_accepted_at?: string | null
          mobile_bridge_evidence?: string | null
          mobile_bridged_at?: string | null
          mobile_child_call_sid?: string | null
          mobile_leg_ended_at?: string | null
          mobile_number_dialed?: string | null
          mode?: string
          organization_id?: string
          owner_agent_id?: string | null
          owner_source?: string | null
          provider_outcomes?: Json
          reserved_agent_ids?: string[]
          stage?: string
          stage_started_at?: string
          terminal?: boolean
          updated_at?: string
          voicemail_agent_id?: string | null
          voicemail_group_ids?: string[] | null
          voicemail_kind?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "inbound_route_attempts_call_id_fkey"
            columns: ["call_id"]
            isOneToOne: true
            referencedRelation: "calls"
            referencedColumns: ["id"]
          },
        ]
      }
      voicemails: {
        Row: {
          attempt_id: string | null
          call_id: string
          created_at: string
          duration_seconds: number | null
          id: string
          listened_at: string | null
          notified_at: string | null
          notify_attempts: number
          notify_error: string | null
          notify_next_at: string | null
          organization_id: string
          provider_account_sid: string | null
          recipient_agent_id: string | null
          recipient_group_ids: string[]
          recipient_kind: string
          recording_sid: string
          recording_source: string
          source_cleanup_attempts: number
          source_cleanup_error: string | null
          source_cleanup_next_at: string | null
          source_cleanup_state: string
          status: string
          storage_bucket: string
          storage_path: string | null
          updated_at: string
        }
        Insert: {
          attempt_id?: string | null
          call_id: string
          created_at?: string
          duration_seconds?: number | null
          id?: string
          listened_at?: string | null
          notified_at?: string | null
          notify_attempts?: number
          notify_error?: string | null
          notify_next_at?: string | null
          organization_id: string
          provider_account_sid?: string | null
          recipient_agent_id?: string | null
          recipient_group_ids?: string[]
          recipient_kind: string
          recording_sid: string
          recording_source?: string
          source_cleanup_attempts?: number
          source_cleanup_error?: string | null
          source_cleanup_next_at?: string | null
          source_cleanup_state?: string
          status?: string
          storage_bucket?: string
          storage_path?: string | null
          updated_at?: string
        }
        Update: {
          attempt_id?: string | null
          call_id?: string
          created_at?: string
          duration_seconds?: number | null
          id?: string
          listened_at?: string | null
          notified_at?: string | null
          notify_attempts?: number
          notify_error?: string | null
          notify_next_at?: string | null
          organization_id?: string
          provider_account_sid?: string | null
          recipient_agent_id?: string | null
          recipient_group_ids?: string[]
          recipient_kind?: string
          recording_sid?: string
          recording_source?: string
          source_cleanup_attempts?: number
          source_cleanup_error?: string | null
          source_cleanup_next_at?: string | null
          source_cleanup_state?: string
          status?: string
          storage_bucket?: string
          storage_path?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "voicemails_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: false
            referencedRelation: "inbound_route_attempts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "voicemails_call_id_fkey"
            columns: ["call_id"]
            isOneToOne: false
            referencedRelation: "calls"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "voicemails_recipient_agent_id_fkey"
            columns: ["recipient_agent_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      activity_logs: {
        Row: {
          action: string
          category: string | null
          created_at: string
          entity_id: string | null
          entity_type: string | null
          id: string
          ip_address: string | null
          metadata: Json | null
          organization_id: string | null
          user_id: string | null
          user_name: string | null
        }
        Insert: {
          action: string
          category?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          ip_address?: string | null
          metadata?: Json | null
          organization_id?: string | null
          user_id?: string | null
          user_name?: string | null
        }
        Update: {
          action?: string
          category?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          ip_address?: string | null
          metadata?: Json | null
          organization_id?: string | null
          user_id?: string | null
          user_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "activity_logs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      agency_group_members: {
        Row: {
          agency_group_id: string
          created_at: string | null
          id: string
          invite_email: string | null
          invite_expires_at: string | null
          invite_token: string | null
          invited_at: string | null
          invited_by: string | null
          joined_at: string | null
          organization_id: string | null
          role: string
          status: string
        }
        Insert: {
          agency_group_id: string
          created_at?: string | null
          id?: string
          invite_email?: string | null
          invite_expires_at?: string | null
          invite_token?: string | null
          invited_at?: string | null
          invited_by?: string | null
          joined_at?: string | null
          organization_id?: string | null
          role?: string
          status?: string
        }
        Update: {
          agency_group_id?: string
          created_at?: string | null
          id?: string
          invite_email?: string | null
          invite_expires_at?: string | null
          invite_token?: string | null
          invited_at?: string | null
          invited_by?: string | null
          joined_at?: string | null
          organization_id?: string | null
          role?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "agency_group_members_agency_group_id_fkey"
            columns: ["agency_group_id"]
            isOneToOne: false
            referencedRelation: "agency_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agency_group_members_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      agency_group_resources: {
        Row: {
          agency_group_id: string
          created_at: string | null
          description: string | null
          file_name: string | null
          file_size_bytes: number | null
          file_url: string
          id: string
          resource_type: string
          title: string
          updated_at: string | null
          uploaded_by_org_id: string
          uploaded_by_user_id: string
        }
        Insert: {
          agency_group_id: string
          created_at?: string | null
          description?: string | null
          file_name?: string | null
          file_size_bytes?: number | null
          file_url: string
          id?: string
          resource_type?: string
          title: string
          updated_at?: string | null
          uploaded_by_org_id: string
          uploaded_by_user_id: string
        }
        Update: {
          agency_group_id?: string
          created_at?: string | null
          description?: string | null
          file_name?: string | null
          file_size_bytes?: number | null
          file_url?: string
          id?: string
          resource_type?: string
          title?: string
          updated_at?: string | null
          uploaded_by_org_id?: string
          uploaded_by_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agency_group_resources_agency_group_id_fkey"
            columns: ["agency_group_id"]
            isOneToOne: false
            referencedRelation: "agency_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agency_group_resources_uploaded_by_org_id_fkey"
            columns: ["uploaded_by_org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      agency_groups: {
        Row: {
          created_at: string | null
          created_by: string
          id: string
          master_organization_id: string
          name: string
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          created_by: string
          id?: string
          master_organization_id: string
          name: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          created_by?: string
          id?: string
          master_organization_id?: string
          name?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "agency_groups_master_organization_id_fkey"
            columns: ["master_organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      agency_resource_categories: {
        Row: {
          created_at: string | null
          id: string
          name: string
          organization_id: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          name: string
          organization_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          name?: string
          organization_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agency_resource_categories_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      agency_resources: {
        Row: {
          category_id: string | null
          content_url: string | null
          created_at: string | null
          id: string
          organization_id: string
          title: string
        }
        Insert: {
          category_id?: string | null
          content_url?: string | null
          created_at?: string | null
          id?: string
          organization_id: string
          title: string
        }
        Update: {
          category_id?: string | null
          content_url?: string | null
          created_at?: string | null
          id?: string
          organization_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "agency_resources_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "agency_resource_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agency_resources_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_scorecards: {
        Row: {
          agent_id: string | null
          appointments_set: number | null
          calls_made: number | null
          coaching_notes: string | null
          conversion_rate: number | null
          created_at: string | null
          goal_appointments_hit: boolean | null
          goal_calls_hit: boolean | null
          goal_policies_hit: boolean | null
          id: string
          organization_id: string | null
          policies_sold: number | null
          talk_time: number | null
          week_end: string
          week_start: string
        }
        Insert: {
          agent_id?: string | null
          appointments_set?: number | null
          calls_made?: number | null
          coaching_notes?: string | null
          conversion_rate?: number | null
          created_at?: string | null
          goal_appointments_hit?: boolean | null
          goal_calls_hit?: boolean | null
          goal_policies_hit?: boolean | null
          id?: string
          organization_id?: string | null
          policies_sold?: number | null
          talk_time?: number | null
          week_end: string
          week_start: string
        }
        Update: {
          agent_id?: string | null
          appointments_set?: number | null
          calls_made?: number | null
          coaching_notes?: string | null
          conversion_rate?: number | null
          created_at?: string | null
          goal_appointments_hit?: boolean | null
          goal_calls_hit?: boolean | null
          goal_policies_hit?: boolean | null
          id?: string
          organization_id?: string | null
          policies_sold?: number | null
          talk_time?: number | null
          week_end?: string
          week_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_scorecards_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_state_licenses: {
        Row: {
          agent_id: string
          created_at: string
          expiration_date: string | null
          id: string
          license_number: string | null
          organization_id: string
          state: string
        }
        Insert: {
          agent_id: string
          created_at?: string
          expiration_date?: string | null
          id?: string
          license_number?: string | null
          organization_id: string
          state: string
        }
        Update: {
          agent_id?: string
          created_at?: string
          expiration_date?: string | null
          id?: string
          license_number?: string | null
          organization_id?: string
          state?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_state_licenses_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_test_sessions: {
        Row: {
          bridge_token: string | null
          created_at: string
          created_by: string | null
          debug_log: Json
          error_message: string | null
          from_number: string
          id: string
          interruption_sensitivity: string | null
          lead_context: Json
          model_id: string | null
          organization_id: string
          prompt: string
          speaking_rate: number | null
          stack: string
          status: string
          temperature: number | null
          to_number: string
          transcript: Json
          tunables: Json
          twilio_call_sid: string | null
          updated_at: string
          usage_metrics: Json
          voice_id: string | null
        }
        Insert: {
          bridge_token?: string | null
          created_at?: string
          created_by?: string | null
          debug_log?: Json
          error_message?: string | null
          from_number: string
          id?: string
          interruption_sensitivity?: string | null
          lead_context?: Json
          model_id?: string | null
          organization_id: string
          prompt: string
          speaking_rate?: number | null
          stack: string
          status?: string
          temperature?: number | null
          to_number: string
          transcript?: Json
          tunables?: Json
          twilio_call_sid?: string | null
          updated_at?: string
          usage_metrics?: Json
          voice_id?: string | null
        }
        Update: {
          bridge_token?: string | null
          created_at?: string
          created_by?: string | null
          debug_log?: Json
          error_message?: string | null
          from_number?: string
          id?: string
          interruption_sensitivity?: string | null
          lead_context?: Json
          model_id?: string | null
          organization_id?: string
          prompt?: string
          speaking_rate?: number | null
          stack?: string
          status?: string
          temperature?: number | null
          to_number?: string
          transcript?: Json
          tunables?: Json
          twilio_call_sid?: string | null
          updated_at?: string
          usage_metrics?: Json
          voice_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_test_sessions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_test_sessions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      app_config: {
        Row: {
          key: string
          value: string | null
        }
        Insert: {
          key: string
          value?: string | null
        }
        Update: {
          key?: string
          value?: string | null
        }
        Relationships: []
      }
      appointment_types: {
        Row: {
          color: string
          created_at: string
          created_by: string | null
          duration_minutes: number
          id: string
          is_active: boolean
          is_default: boolean
          is_locked: boolean
          name: string
          organization_id: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          color: string
          created_at?: string
          created_by?: string | null
          duration_minutes?: number
          id?: string
          is_active?: boolean
          is_default?: boolean
          is_locked?: boolean
          name: string
          organization_id: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          color?: string
          created_at?: string
          created_by?: string | null
          duration_minutes?: number
          id?: string
          is_active?: boolean
          is_default?: boolean
          is_locked?: boolean
          name?: string
          organization_id?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "appointment_types_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      appointments: {
        Row: {
          contact_id: string | null
          contact_name: string | null
          created_at: string | null
          created_by: string | null
          end_time: string | null
          external_event_id: string | null
          external_last_synced_at: string | null
          external_provider: string | null
          id: string
          notes: string | null
          organization_id: string
          start_time: string
          status: string
          sync_source: string
          title: string
          type: string
          updated_at: string | null
          user_id: string | null
        }
        Insert: {
          contact_id?: string | null
          contact_name?: string | null
          created_at?: string | null
          created_by?: string | null
          end_time?: string | null
          external_event_id?: string | null
          external_last_synced_at?: string | null
          external_provider?: string | null
          id?: string
          notes?: string | null
          organization_id: string
          start_time: string
          status?: string
          sync_source?: string
          title: string
          type?: string
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          contact_id?: string | null
          contact_name?: string | null
          created_at?: string | null
          created_by?: string | null
          end_time?: string | null
          external_event_id?: string | null
          external_last_synced_at?: string | null
          external_provider?: string | null
          id?: string
          notes?: string | null
          organization_id?: string
          start_time?: string
          status?: string
          sync_source?: string
          title?: string
          type?: string
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "appointments_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      area_code_mapping: {
        Row: {
          area_code: string
          city: string | null
          created_at: string | null
          id: string
          state: string
          timezone: string | null
        }
        Insert: {
          area_code: string
          city?: string | null
          created_at?: string | null
          id?: string
          state: string
          timezone?: string | null
        }
        Update: {
          area_code?: string
          city?: string | null
          created_at?: string | null
          id?: string
          state?: string
          timezone?: string | null
        }
        Relationships: []
      }
      business_hours: {
        Row: {
          close_time: string | null
          created_at: string | null
          day_of_week: number
          id: string
          is_open: boolean | null
          open_time: string | null
          organization_id: string
          updated_at: string | null
        }
        Insert: {
          close_time?: string | null
          created_at?: string | null
          day_of_week: number
          id?: string
          is_open?: boolean | null
          open_time?: string | null
          organization_id: string
          updated_at?: string | null
        }
        Update: {
          close_time?: string | null
          created_at?: string | null
          day_of_week?: number
          id?: string
          is_open?: boolean | null
          open_time?: string | null
          organization_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "business_hours_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      calendar_integrations: {
        Row: {
          access_token: string | null
          calendar_id: string | null
          created_at: string
          id: string
          last_sync_at: string | null
          last_sync_token: string | null
          oauth_state: string | null
          oauth_state_expires_at: string | null
          provider: string
          refresh_token: string | null
          sync_enabled: boolean
          sync_mode: string
          token_expires_at: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          access_token?: string | null
          calendar_id?: string | null
          created_at?: string
          id?: string
          last_sync_at?: string | null
          last_sync_token?: string | null
          oauth_state?: string | null
          oauth_state_expires_at?: string | null
          provider?: string
          refresh_token?: string | null
          sync_enabled?: boolean
          sync_mode?: string
          token_expires_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          access_token?: string | null
          calendar_id?: string | null
          created_at?: string
          id?: string
          last_sync_at?: string | null
          last_sync_token?: string | null
          oauth_state?: string | null
          oauth_state_expires_at?: string | null
          provider?: string
          refresh_token?: string | null
          sync_enabled?: boolean
          sync_mode?: string
          token_expires_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      call_logs: {
        Row: {
          created_at: string
          direction: string
          duration: number
          id: string
          lead_id: string | null
          organization_id: string | null
          status: string
          user_id: string
        }
        Insert: {
          created_at?: string
          direction: string
          duration?: number
          id?: string
          lead_id?: string | null
          organization_id?: string | null
          status: string
          user_id?: string
        }
        Update: {
          created_at?: string
          direction?: string
          duration?: number
          id?: string
          lead_id?: string | null
          organization_id?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "call_logs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      call_scripts: {
        Row: {
          active: boolean | null
          content: string | null
          created_at: string | null
          id: string
          name: string
          organization_id: string
          product_type: string
          updated_at: string | null
        }
        Insert: {
          active?: boolean | null
          content?: string | null
          created_at?: string | null
          id?: string
          name: string
          organization_id: string
          product_type: string
          updated_at?: string | null
        }
        Update: {
          active?: boolean | null
          content?: string | null
          created_at?: string | null
          id?: string
          name?: string
          organization_id?: string
          product_type?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "call_scripts_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      calls: {
        Row: {
          dialer_admission_required: boolean
          agent_id: string | null
          amd_result: string | null
          caller_id_used: string | null
          campaign_id: string | null
          campaign_lead_id: string | null
          contact_id: string | null
          contact_name: string | null
          contact_phone: string | null
          contact_type: string | null
          created_at: string | null
          direction: string | null
          disposition_id: string | null
          disposition_name: string | null
          duration: number | null
          ended_at: string | null
          flagged_for_coaching: boolean | null
          hangup_details: string | null
          id: string
          is_missed: boolean | null
          lead_id: string | null
          mos: number | null
          notes: string | null
          organization_id: string | null
          outcome: string | null
          pdd_seconds: number | null
          provider_error_code: string | null
          provider_session_id: string | null
          quality_percentage: number | null
          recording_duration: number | null
          recording_source_sid: string | null
          recording_storage_path: string | null
          routed_agent_ids: string[] | null
          routing_engine: string | null
          recording_url: string | null
          shaken_stir: string | null
          sip_response_code: number | null
          started_at: string | null
          status: string | null
          transcript: Json | null
          twilio_call_sid: string | null
          updated_at: string | null
          answered_by_agent_id: string | null
          missed_for_agent_id: string | null
          missed_notified_at: string | null
          missed_notify_attempts: number
          missed_notify_error: string | null
          missed_notify_next_at: string | null
          missed_reason: string | null
          missed_recipient_ids: string[]
          voicemail_id: string | null
        }
        Insert: {
          dialer_admission_required?: boolean
          agent_id?: string | null
          amd_result?: string | null
          caller_id_used?: string | null
          campaign_id?: string | null
          campaign_lead_id?: string | null
          contact_id?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          contact_type?: string | null
          created_at?: string | null
          direction?: string | null
          disposition_id?: string | null
          disposition_name?: string | null
          duration?: number | null
          ended_at?: string | null
          flagged_for_coaching?: boolean | null
          hangup_details?: string | null
          id?: string
          is_missed?: boolean | null
          lead_id?: string | null
          mos?: number | null
          notes?: string | null
          organization_id?: string | null
          outcome?: string | null
          pdd_seconds?: number | null
          provider_error_code?: string | null
          provider_session_id?: string | null
          quality_percentage?: number | null
          recording_duration?: number | null
          recording_source_sid?: string | null
          recording_storage_path?: string | null
          routed_agent_ids?: string[] | null
          routing_engine?: string | null
          recording_url?: string | null
          shaken_stir?: string | null
          sip_response_code?: number | null
          started_at?: string | null
          status?: string | null
          transcript?: Json | null
          twilio_call_sid?: string | null
          updated_at?: string | null
          answered_by_agent_id?: string | null
          missed_for_agent_id?: string | null
          missed_notified_at?: string | null
          missed_notify_attempts?: number
          missed_notify_error?: string | null
          missed_notify_next_at?: string | null
          missed_reason?: string | null
          missed_recipient_ids?: string[]
          voicemail_id?: string | null
        }
        Update: {
          dialer_admission_required?: boolean
          agent_id?: string | null
          amd_result?: string | null
          caller_id_used?: string | null
          campaign_id?: string | null
          campaign_lead_id?: string | null
          contact_id?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          contact_type?: string | null
          created_at?: string | null
          direction?: string | null
          disposition_id?: string | null
          disposition_name?: string | null
          duration?: number | null
          ended_at?: string | null
          flagged_for_coaching?: boolean | null
          hangup_details?: string | null
          id?: string
          is_missed?: boolean | null
          lead_id?: string | null
          mos?: number | null
          notes?: string | null
          organization_id?: string | null
          outcome?: string | null
          pdd_seconds?: number | null
          provider_error_code?: string | null
          provider_session_id?: string | null
          quality_percentage?: number | null
          recording_duration?: number | null
          recording_source_sid?: string | null
          recording_storage_path?: string | null
          routed_agent_ids?: string[] | null
          routing_engine?: string | null
          recording_url?: string | null
          shaken_stir?: string | null
          sip_response_code?: number | null
          started_at?: string | null
          status?: string | null
          transcript?: Json | null
          twilio_call_sid?: string | null
          updated_at?: string | null
          answered_by_agent_id?: string | null
          missed_for_agent_id?: string | null
          missed_notified_at?: string | null
          missed_notify_attempts?: number
          missed_notify_error?: string | null
          missed_notify_next_at?: string | null
          missed_reason?: string | null
          missed_recipient_ids?: string[]
          voicemail_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "calls_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calls_campaign_lead_id_fkey"
            columns: ["campaign_lead_id"]
            isOneToOne: false
            referencedRelation: "campaign_leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calls_disposition_id_fkey"
            columns: ["disposition_id"]
            isOneToOne: false
            referencedRelation: "dispositions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calls_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calls_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_lead_agent_suppressions: {
        Row: {
          agent_id: string
          campaign_id: string
          campaign_lead_id: string
          created_at: string
          id: string
          organization_id: string
          reason: string
          suppressed_until: string
          updated_at: string
        }
        Insert: {
          agent_id: string
          campaign_id: string
          campaign_lead_id: string
          created_at?: string
          id?: string
          organization_id: string
          reason?: string
          suppressed_until: string
          updated_at?: string
        }
        Update: {
          agent_id?: string
          campaign_id?: string
          campaign_lead_id?: string
          created_at?: string
          id?: string
          organization_id?: string
          reason?: string
          suppressed_until?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaign_lead_agent_suppressions_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_lead_agent_suppressions_campaign_lead_id_fkey"
            columns: ["campaign_lead_id"]
            isOneToOne: false
            referencedRelation: "campaign_leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_lead_agent_suppressions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_leads: {
        Row: {
          disposition_version: number
          age: number | null
          call_attempts: number | null
          callback_agent_id: string | null
          callback_due_at: string | null
          callback_note: string | null
          campaign_id: string
          claimed_at: string | null
          claimed_by: string | null
          created_at: string | null
          disposition: string | null
          email: string | null
          first_name: string | null
          id: string
          import_history_id: string | null
          last_advance_call_id: string | null
          last_called_at: string | null
          last_name: string | null
          lead_id: string | null
          locked_at: string | null
          locked_by: string | null
          organization_id: string | null
          phone: string | null
          retry_eligible_at: string | null
          scheduled_callback_at: string | null
          sort_order: number | null
          source: string | null
          state: string | null
          status: string | null
          updated_at: string | null
          user_id: string | null
        }
        Insert: {
          disposition_version?: number
          age?: number | null
          call_attempts?: number | null
          callback_agent_id?: string | null
          callback_due_at?: string | null
          callback_note?: string | null
          campaign_id: string
          claimed_at?: string | null
          claimed_by?: string | null
          created_at?: string | null
          disposition?: string | null
          email?: string | null
          first_name?: string | null
          id?: string
          import_history_id?: string | null
          last_advance_call_id?: string | null
          last_called_at?: string | null
          last_name?: string | null
          lead_id?: string | null
          locked_at?: string | null
          locked_by?: string | null
          organization_id?: string | null
          phone?: string | null
          retry_eligible_at?: string | null
          scheduled_callback_at?: string | null
          sort_order?: number | null
          source?: string | null
          state?: string | null
          status?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          disposition_version?: number
          age?: number | null
          call_attempts?: number | null
          callback_agent_id?: string | null
          callback_due_at?: string | null
          callback_note?: string | null
          campaign_id?: string
          claimed_at?: string | null
          claimed_by?: string | null
          created_at?: string | null
          disposition?: string | null
          email?: string | null
          first_name?: string | null
          id?: string
          import_history_id?: string | null
          last_advance_call_id?: string | null
          last_called_at?: string | null
          last_name?: string | null
          lead_id?: string | null
          locked_at?: string | null
          locked_by?: string | null
          organization_id?: string | null
          phone?: string | null
          retry_eligible_at?: string | null
          scheduled_callback_at?: string | null
          sort_order?: number | null
          source?: string | null
          state?: string | null
          status?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "campaign_leads_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_leads_import_history_id_fkey"
            columns: ["import_history_id"]
            isOneToOne: false
            referencedRelation: "import_history"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_leads_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_leads_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_settings_permissions: {
        Row: {
          campaign_id: string
          created_at: string
          granted_by: string | null
          id: string
          organization_id: string
          permission: string
          user_id: string
        }
        Insert: {
          campaign_id: string
          created_at?: string
          granted_by?: string | null
          id?: string
          organization_id: string
          permission?: string
          user_id: string
        }
        Update: {
          campaign_id?: string
          created_at?: string
          granted_by?: string | null
          id?: string
          organization_id?: string
          permission?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaign_settings_permissions_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_settings_permissions_granted_by_fkey"
            columns: ["granted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_settings_permissions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_settings_permissions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      campaigns: {
        Row: {
          assigned_agent_ids: Json | null
          auto_dial_enabled: boolean | null
          calling_hours_end: string | null
          calling_hours_start: string | null
          created_at: string | null
          created_by: string | null
          description: string | null
          id: string
          leads_called: number
          leads_contacted: number | null
          leads_converted: number | null
          local_presence_enabled: boolean | null
          max_attempts: number | null
          name: string
          number_group_id: string | null
          organization_id: string | null
          queue_filters: Json
          require_licensed_state_access: boolean
          retry_interval_hours: number | null
          retry_interval_minutes: number
          ring_timeout_seconds: number | null
          settings_edit_policy: string
          status: string
          tags: Json | null
          total_leads: number | null
          type: string
          updated_at: string | null
          user_id: string | null
        }
        Insert: {
          assigned_agent_ids?: Json | null
          auto_dial_enabled?: boolean | null
          calling_hours_end?: string | null
          calling_hours_start?: string | null
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          id?: string
          leads_called?: number
          leads_contacted?: number | null
          leads_converted?: number | null
          local_presence_enabled?: boolean | null
          max_attempts?: number | null
          name: string
          number_group_id?: string | null
          organization_id?: string | null
          queue_filters?: Json
          require_licensed_state_access?: boolean
          retry_interval_hours?: number | null
          retry_interval_minutes?: number
          ring_timeout_seconds?: number | null
          settings_edit_policy?: string
          status?: string
          tags?: Json | null
          total_leads?: number | null
          type?: string
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          assigned_agent_ids?: Json | null
          auto_dial_enabled?: boolean | null
          calling_hours_end?: string | null
          calling_hours_start?: string | null
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          id?: string
          leads_called?: number
          leads_contacted?: number | null
          leads_converted?: number | null
          local_presence_enabled?: boolean | null
          max_attempts?: number | null
          name?: string
          number_group_id?: string | null
          organization_id?: string | null
          queue_filters?: Json
          require_licensed_state_access?: boolean
          retry_interval_hours?: number | null
          retry_interval_minutes?: number
          ring_timeout_seconds?: number | null
          settings_edit_policy?: string
          status?: string
          tags?: Json | null
          total_leads?: number | null
          type?: string
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "campaigns_number_group_id_fkey"
            columns: ["number_group_id"]
            isOneToOne: false
            referencedRelation: "number_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaigns_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      carriers: {
        Row: {
          contact_emails: Json
          contact_phones: Json
          created_at: string
          id: string
          is_appointed: boolean | null
          logo_url: string | null
          name: string
          organization_id: string
          portal_url: string | null
          resource_links: Json
          updated_at: string
        }
        Insert: {
          contact_emails?: Json
          contact_phones?: Json
          created_at?: string
          id?: string
          is_appointed?: boolean | null
          logo_url?: string | null
          name: string
          organization_id: string
          portal_url?: string | null
          resource_links?: Json
          updated_at?: string
        }
        Update: {
          contact_emails?: Json
          contact_phones?: Json
          created_at?: string
          id?: string
          is_appointed?: boolean | null
          logo_url?: string | null
          name?: string
          organization_id?: string
          portal_url?: string | null
          resource_links?: Json
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "carriers_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_group_members: {
        Row: {
          group_id: string
          id: string
          joined_at: string
          user_id: string
        }
        Insert: {
          group_id: string
          id?: string
          joined_at?: string
          user_id: string
        }
        Update: {
          group_id?: string
          id?: string
          joined_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_group_members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "chat_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_groups: {
        Row: {
          created_at: string
          created_by: string
          id: string
          name: string
          organization_id: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by: string
          id?: string
          name: string
          organization_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          name?: string
          organization_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_groups_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_messages: {
        Row: {
          content: string
          created_at: string
          group_id: string
          id: string
          sender_id: string
        }
        Insert: {
          content: string
          created_at?: string
          group_id: string
          id?: string
          sender_id: string
        }
        Update: {
          content?: string
          created_at?: string
          group_id?: string
          id?: string
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "chat_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      clients: {
        Row: {
          age: number | null
          assigned_agent_id: string | null
          beneficiary_name: string | null
          beneficiary_phone: string | null
          beneficiary_relationship: string | null
          best_time_to_call: string | null
          carrier: string | null
          created_at: string
          custom_fields: Json | null
          date_of_birth: string | null
          draft_date: string | null
          effective_date: string | null
          email: string
          face_amount: number | null
          first_name: string
          id: string
          issue_date: string | null
          last_name: string
          lead_conversion: Json | null
          lead_id: string | null
          notes: string | null
          organization_id: string | null
          payment_frequency: string | null
          phone: string
          policy_number: string | null
          policy_type: string
          premium: number | null
          premium_amount: number | null
          sold_date: string | null
          spouse_info: Json | null
          state: string | null
          updated_at: string
        }
        Insert: {
          age?: number | null
          assigned_agent_id?: string | null
          beneficiary_name?: string | null
          beneficiary_phone?: string | null
          beneficiary_relationship?: string | null
          best_time_to_call?: string | null
          carrier?: string | null
          created_at?: string
          custom_fields?: Json | null
          date_of_birth?: string | null
          draft_date?: string | null
          effective_date?: string | null
          email?: string
          face_amount?: number | null
          first_name?: string
          id?: string
          issue_date?: string | null
          last_name?: string
          lead_conversion?: Json | null
          lead_id?: string | null
          notes?: string | null
          organization_id?: string | null
          payment_frequency?: string | null
          phone?: string
          policy_number?: string | null
          policy_type?: string
          premium?: number | null
          premium_amount?: number | null
          sold_date?: string | null
          spouse_info?: Json | null
          state?: string | null
          updated_at?: string
        }
        Update: {
          age?: number | null
          assigned_agent_id?: string | null
          beneficiary_name?: string | null
          beneficiary_phone?: string | null
          beneficiary_relationship?: string | null
          best_time_to_call?: string | null
          carrier?: string | null
          created_at?: string
          custom_fields?: Json | null
          date_of_birth?: string | null
          draft_date?: string | null
          effective_date?: string | null
          email?: string
          face_amount?: number | null
          first_name?: string
          id?: string
          issue_date?: string | null
          last_name?: string
          lead_conversion?: Json | null
          lead_id?: string | null
          notes?: string | null
          organization_id?: string | null
          payment_frequency?: string | null
          phone?: string
          policy_number?: string | null
          policy_type?: string
          premium?: number | null
          premium_amount?: number | null
          sold_date?: string | null
          spouse_info?: Json | null
          state?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "clients_assigned_agent_id_fkey"
            columns: ["assigned_agent_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clients_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      company_settings: {
        Row: {
          company_name: string
          company_phone: string | null
          created_at: string
          date_format: string | null
          favicon_name: string | null
          favicon_url: string | null
          id: string
          leaderboard_tv_banner_text: string | null
          logo_name: string | null
          logo_url: string | null
          organization_id: string | null
          primary_color: string | null
          time_format: string | null
          timezone: string | null
          updated_at: string
          website_url: string | null
        }
        Insert: {
          company_name: string
          company_phone?: string | null
          created_at?: string
          date_format?: string | null
          favicon_name?: string | null
          favicon_url?: string | null
          id?: string
          leaderboard_tv_banner_text?: string | null
          logo_name?: string | null
          logo_url?: string | null
          organization_id?: string | null
          primary_color?: string | null
          time_format?: string | null
          timezone?: string | null
          updated_at?: string
          website_url?: string | null
        }
        Update: {
          company_name?: string
          company_phone?: string | null
          created_at?: string
          date_format?: string | null
          favicon_name?: string | null
          favicon_url?: string | null
          id?: string
          leaderboard_tv_banner_text?: string | null
          logo_name?: string | null
          logo_url?: string | null
          organization_id?: string | null
          primary_color?: string | null
          time_format?: string | null
          timezone?: string | null
          updated_at?: string
          website_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "company_settings_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      contact_activities: {
        Row: {
          activity_type: string
          agent_id: string | null
          contact_id: string
          contact_type: string
          created_at: string
          description: string
          id: string
          metadata: Json | null
          organization_id: string | null
        }
        Insert: {
          activity_type?: string
          agent_id?: string | null
          contact_id: string
          contact_type?: string
          created_at?: string
          description?: string
          id?: string
          metadata?: Json | null
          organization_id?: string | null
        }
        Update: {
          activity_type?: string
          agent_id?: string | null
          contact_id?: string
          contact_type?: string
          created_at?: string
          description?: string
          id?: string
          metadata?: Json | null
          organization_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "contact_activities_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      contact_emails: {
        Row: {
          bcc_emails: Json
          body_html: string | null
          body_text: string | null
          cc_emails: Json
          connection_id: string | null
          contact_id: string | null
          created_at: string
          delivery_status: string
          direction: string
          external_message_id: string
          from_email: string
          id: string
          in_reply_to: string | null
          internet_message_id: string | null
          organization_id: string
          owner_user_id: string
          provider: string
          provider_error: string | null
          received_at: string | null
          reference_ids: string | null
          sent_at: string | null
          subject: string | null
          thread_id: string | null
          to_emails: Json
          updated_at: string
        }
        Insert: {
          bcc_emails?: Json
          body_html?: string | null
          body_text?: string | null
          cc_emails?: Json
          connection_id?: string | null
          contact_id?: string | null
          created_at?: string
          delivery_status?: string
          direction: string
          external_message_id: string
          from_email: string
          id?: string
          in_reply_to?: string | null
          internet_message_id?: string | null
          organization_id: string
          owner_user_id: string
          provider: string
          provider_error?: string | null
          received_at?: string | null
          reference_ids?: string | null
          sent_at?: string | null
          subject?: string | null
          thread_id?: string | null
          to_emails?: Json
          updated_at?: string
        }
        Update: {
          bcc_emails?: Json
          body_html?: string | null
          body_text?: string | null
          cc_emails?: Json
          connection_id?: string | null
          contact_id?: string | null
          created_at?: string
          delivery_status?: string
          direction?: string
          external_message_id?: string
          from_email?: string
          id?: string
          in_reply_to?: string | null
          internet_message_id?: string | null
          organization_id?: string
          owner_user_id?: string
          provider?: string
          provider_error?: string | null
          received_at?: string | null
          reference_ids?: string | null
          sent_at?: string | null
          subject?: string | null
          thread_id?: string | null
          to_emails?: Json
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contact_emails_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "user_email_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contact_emails_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contact_emails_owner_user_id_fkey"
            columns: ["owner_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      contact_management_settings: {
        Row: {
          assignment_method: string
          assignment_rotation: Json
          assignment_specific_agent_id: string | null
          created_at: string
          csv_action: string
          duplicate_detection_rule: string
          duplicate_detection_scope: string
          field_order_client: Json | null
          field_order_lead: Json | null
          field_order_recruit: Json | null
          id: string
          import_method: string
          import_override: boolean
          import_rotation: Json
          import_specific_agent_id: string | null
          manual_action: string
          organization_id: string
          required_fields_client: Json
          required_fields_lead: Json
          required_fields_recruit: Json
          updated_at: string
        }
        Insert: {
          assignment_method?: string
          assignment_rotation?: Json
          assignment_specific_agent_id?: string | null
          created_at?: string
          csv_action?: string
          duplicate_detection_rule?: string
          duplicate_detection_scope?: string
          field_order_client?: Json | null
          field_order_lead?: Json | null
          field_order_recruit?: Json | null
          id?: string
          import_method?: string
          import_override?: boolean
          import_rotation?: Json
          import_specific_agent_id?: string | null
          manual_action?: string
          organization_id: string
          required_fields_client?: Json
          required_fields_lead?: Json
          required_fields_recruit?: Json
          updated_at?: string
        }
        Update: {
          assignment_method?: string
          assignment_rotation?: Json
          assignment_specific_agent_id?: string | null
          created_at?: string
          csv_action?: string
          duplicate_detection_rule?: string
          duplicate_detection_scope?: string
          field_order_client?: Json | null
          field_order_lead?: Json | null
          field_order_recruit?: Json | null
          id?: string
          import_method?: string
          import_override?: boolean
          import_rotation?: Json
          import_specific_agent_id?: string | null
          manual_action?: string
          organization_id?: string
          required_fields_client?: Json
          required_fields_lead?: Json
          required_fields_recruit?: Json
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contact_management_settings_assignment_specific_agent_id_fkey"
            columns: ["assignment_specific_agent_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contact_management_settings_import_specific_agent_id_fkey"
            columns: ["import_specific_agent_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contact_management_settings_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      contact_notes: {
        Row: {
          author_id: string | null
          contact_id: string
          contact_type: string
          content: string
          created_at: string
          id: string
          organization_id: string | null
          pinned: boolean
        }
        Insert: {
          author_id?: string | null
          contact_id: string
          contact_type?: string
          content?: string
          created_at?: string
          id?: string
          organization_id?: string | null
          pinned?: boolean
        }
        Update: {
          author_id?: string | null
          contact_id?: string
          contact_type?: string
          content?: string
          created_at?: string
          id?: string
          organization_id?: string | null
          pinned?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "contact_notes_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      control_center_features: {
        Row: {
          blocked_reason: string | null
          category: string
          created_at: string
          description: string | null
          feature_key: string
          id: string
          is_blocked: boolean
          is_customer_visible: boolean
          is_internal_only: boolean
          last_reviewed_at: string | null
          metadata: Json
          name: string
          organization_id: string | null
          owner: string | null
          priority: string
          status: string
          updated_at: string
        }
        Insert: {
          blocked_reason?: string | null
          category: string
          created_at?: string
          description?: string | null
          feature_key: string
          id?: string
          is_blocked?: boolean
          is_customer_visible?: boolean
          is_internal_only?: boolean
          last_reviewed_at?: string | null
          metadata?: Json
          name: string
          organization_id?: string | null
          owner?: string | null
          priority: string
          status: string
          updated_at?: string
        }
        Update: {
          blocked_reason?: string | null
          category?: string
          created_at?: string
          description?: string | null
          feature_key?: string
          id?: string
          is_blocked?: boolean
          is_customer_visible?: boolean
          is_internal_only?: boolean
          last_reviewed_at?: string | null
          metadata?: Json
          name?: string
          organization_id?: string | null
          owner?: string | null
          priority?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "control_center_features_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      control_center_health_check_runs: {
        Row: {
          created_at: string
          duration_ms: number | null
          error_message: string | null
          finished_at: string | null
          health_check_id: string
          id: string
          metadata: Json
          result_summary: string | null
          started_at: string
          status: string
        }
        Insert: {
          created_at?: string
          duration_ms?: number | null
          error_message?: string | null
          finished_at?: string | null
          health_check_id: string
          id?: string
          metadata?: Json
          result_summary?: string | null
          started_at?: string
          status: string
        }
        Update: {
          created_at?: string
          duration_ms?: number | null
          error_message?: string | null
          finished_at?: string | null
          health_check_id?: string
          id?: string
          metadata?: Json
          result_summary?: string | null
          started_at?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "control_center_health_check_runs_health_check_id_fkey"
            columns: ["health_check_id"]
            isOneToOne: false
            referencedRelation: "control_center_health_checks"
            referencedColumns: ["id"]
          },
        ]
      }
      control_center_health_checks: {
        Row: {
          category: string
          check_key: string
          check_type: string
          created_at: string
          description: string | null
          expected_result: string | null
          failure_count: number
          id: string
          is_enabled: boolean
          last_error: string | null
          last_failure_at: string | null
          last_run_at: string | null
          last_success_at: string | null
          metadata: Json
          name: string
          severity: string
          status: string
          target: string | null
          updated_at: string
        }
        Insert: {
          category: string
          check_key: string
          check_type: string
          created_at?: string
          description?: string | null
          expected_result?: string | null
          failure_count?: number
          id?: string
          is_enabled?: boolean
          last_error?: string | null
          last_failure_at?: string | null
          last_run_at?: string | null
          last_success_at?: string | null
          metadata?: Json
          name: string
          severity?: string
          status?: string
          target?: string | null
          updated_at?: string
        }
        Update: {
          category?: string
          check_key?: string
          check_type?: string
          created_at?: string
          description?: string | null
          expected_result?: string | null
          failure_count?: number
          id?: string
          is_enabled?: boolean
          last_error?: string | null
          last_failure_at?: string | null
          last_run_at?: string | null
          last_success_at?: string | null
          metadata?: Json
          name?: string
          severity?: string
          status?: string
          target?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      control_center_issues: {
        Row: {
          assigned_to: string | null
          created_at: string
          description: string | null
          feature_id: string | null
          first_seen_at: string
          id: string
          issue_key: string | null
          last_seen_at: string | null
          metadata: Json
          organization_id: string | null
          reported_by: string | null
          resolution_notes: string | null
          resolved_at: string | null
          severity: string
          source: string
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          assigned_to?: string | null
          created_at?: string
          description?: string | null
          feature_id?: string | null
          first_seen_at?: string
          id?: string
          issue_key?: string | null
          last_seen_at?: string | null
          metadata?: Json
          organization_id?: string | null
          reported_by?: string | null
          resolution_notes?: string | null
          resolved_at?: string | null
          severity: string
          source: string
          status: string
          title: string
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          created_at?: string
          description?: string | null
          feature_id?: string | null
          first_seen_at?: string
          id?: string
          issue_key?: string | null
          last_seen_at?: string | null
          metadata?: Json
          organization_id?: string | null
          reported_by?: string | null
          resolution_notes?: string | null
          resolved_at?: string | null
          severity?: string
          source?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "control_center_issues_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "control_center_issues_feature_id_fkey"
            columns: ["feature_id"]
            isOneToOne: false
            referencedRelation: "control_center_features"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "control_center_issues_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "control_center_issues_reported_by_fkey"
            columns: ["reported_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      control_center_runtime_events: {
        Row: {
          component_name: string | null
          created_at: string
          event_key: string | null
          event_type: string
          first_seen_at: string
          id: string
          last_seen_at: string
          message: string | null
          metadata: Json
          occurrence_count: number
          organization_id: string | null
          route: string | null
          severity: string
          source: string
          stack: string | null
          status: string
          title: string
          updated_at: string
          user_id: string | null
        }
        Insert: {
          component_name?: string | null
          created_at?: string
          event_key?: string | null
          event_type: string
          first_seen_at?: string
          id?: string
          last_seen_at?: string
          message?: string | null
          metadata?: Json
          occurrence_count?: number
          organization_id?: string | null
          route?: string | null
          severity: string
          source: string
          stack?: string | null
          status?: string
          title: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          component_name?: string | null
          created_at?: string
          event_key?: string | null
          event_type?: string
          first_seen_at?: string
          id?: string
          last_seen_at?: string
          message?: string | null
          metadata?: Json
          occurrence_count?: number
          organization_id?: string | null
          route?: string | null
          severity?: string
          source?: string
          stack?: string | null
          status?: string
          title?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "control_center_runtime_events_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "control_center_runtime_events_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      control_center_tracker_issues: {
        Row: {
          created_at: string
          description: string | null
          discovered_at: string
          id: string
          issue_key: string
          item_id: string | null
          last_reviewed_at: string | null
          next_action: string | null
          notes: string | null
          organization_id: string | null
          owner: string | null
          resolved_at: string | null
          severity: string
          status: string
          system_id: string | null
          title: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          discovered_at?: string
          id?: string
          issue_key: string
          item_id?: string | null
          last_reviewed_at?: string | null
          next_action?: string | null
          notes?: string | null
          organization_id?: string | null
          owner?: string | null
          resolved_at?: string | null
          severity: string
          status?: string
          system_id?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          discovered_at?: string
          id?: string
          issue_key?: string
          item_id?: string | null
          last_reviewed_at?: string | null
          next_action?: string | null
          notes?: string | null
          organization_id?: string | null
          owner?: string | null
          resolved_at?: string | null
          severity?: string
          status?: string
          system_id?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "control_center_tracker_issues_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "control_center_tracker_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "control_center_tracker_issues_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "control_center_tracker_issues_system_id_fkey"
            columns: ["system_id"]
            isOneToOne: false
            referencedRelation: "control_center_tracker_systems"
            referencedColumns: ["id"]
          },
        ]
      }
      control_center_tracker_items: {
        Row: {
          created_at: string
          description: string | null
          id: string
          item_key: string
          last_reviewed_at: string | null
          marketable_status: string
          mobile_visible: boolean
          next_action: string | null
          notes: string | null
          organization_id: string | null
          priority: string
          production_critical: boolean
          sort_order: number
          source_of_truth: string | null
          status: string
          system_id: string
          title: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          item_key: string
          last_reviewed_at?: string | null
          marketable_status?: string
          mobile_visible?: boolean
          next_action?: string | null
          notes?: string | null
          organization_id?: string | null
          priority?: string
          production_critical?: boolean
          sort_order?: number
          source_of_truth?: string | null
          status: string
          system_id: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          item_key?: string
          last_reviewed_at?: string | null
          marketable_status?: string
          mobile_visible?: boolean
          next_action?: string | null
          notes?: string | null
          organization_id?: string | null
          priority?: string
          production_critical?: boolean
          sort_order?: number
          source_of_truth?: string | null
          status?: string
          system_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "control_center_tracker_items_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "control_center_tracker_items_system_id_fkey"
            columns: ["system_id"]
            isOneToOne: false
            referencedRelation: "control_center_tracker_systems"
            referencedColumns: ["id"]
          },
        ]
      }
      control_center_tracker_marketing_claims: {
        Row: {
          action_needed: string
          actual_status: string | null
          claim_key: string
          created_at: string
          feature_claim: string
          id: string
          last_reviewed_at: string | null
          marketed_location: string | null
          notes: string | null
          organization_id: string | null
          priority: string
          reality_status: string
          system_id: string | null
          updated_at: string
        }
        Insert: {
          action_needed: string
          actual_status?: string | null
          claim_key: string
          created_at?: string
          feature_claim: string
          id?: string
          last_reviewed_at?: string | null
          marketed_location?: string | null
          notes?: string | null
          organization_id?: string | null
          priority?: string
          reality_status: string
          system_id?: string | null
          updated_at?: string
        }
        Update: {
          action_needed?: string
          actual_status?: string | null
          claim_key?: string
          created_at?: string
          feature_claim?: string
          id?: string
          last_reviewed_at?: string | null
          marketed_location?: string | null
          notes?: string | null
          organization_id?: string | null
          priority?: string
          reality_status?: string
          system_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "control_center_tracker_marketing_claims_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "control_center_tracker_marketing_claims_system_id_fkey"
            columns: ["system_id"]
            isOneToOne: false
            referencedRelation: "control_center_tracker_systems"
            referencedColumns: ["id"]
          },
        ]
      }
      control_center_tracker_references: {
        Row: {
          created_at: string
          id: string
          item_id: string | null
          kind: string
          label: string
          notes: string | null
          ref_key: string
          system_id: string | null
          url_or_path: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          item_id?: string | null
          kind: string
          label: string
          notes?: string | null
          ref_key: string
          system_id?: string | null
          url_or_path?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          item_id?: string | null
          kind?: string
          label?: string
          notes?: string | null
          ref_key?: string
          system_id?: string | null
          url_or_path?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "control_center_tracker_references_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "control_center_tracker_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "control_center_tracker_references_system_id_fkey"
            columns: ["system_id"]
            isOneToOne: false
            referencedRelation: "control_center_tracker_systems"
            referencedColumns: ["id"]
          },
        ]
      }
      control_center_tracker_systems: {
        Row: {
          category: string
          created_at: string
          id: string
          last_reviewed_at: string | null
          marketable_status: string
          name: string
          notes: string | null
          organization_id: string | null
          owner: string | null
          plain_english_summary: string | null
          priority: string
          sort_order: number
          status: string
          system_key: string
          updated_at: string
        }
        Insert: {
          category: string
          created_at?: string
          id?: string
          last_reviewed_at?: string | null
          marketable_status?: string
          name: string
          notes?: string | null
          organization_id?: string | null
          owner?: string | null
          plain_english_summary?: string | null
          priority?: string
          sort_order?: number
          status: string
          system_key: string
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          id?: string
          last_reviewed_at?: string | null
          marketable_status?: string
          name?: string
          notes?: string | null
          organization_id?: string | null
          owner?: string | null
          plain_english_summary?: string | null
          priority?: string
          sort_order?: number
          status?: string
          system_key?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "control_center_tracker_systems_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      custom_fields: {
        Row: {
          active: boolean
          applies_to: Json
          created_at: string | null
          created_by: string | null
          default_value: string | null
          dropdown_options: Json | null
          id: string
          name: string
          organization_id: string | null
          required: boolean
          type: string
          updated_at: string | null
          usage_count: number | null
        }
        Insert: {
          active?: boolean
          applies_to?: Json
          created_at?: string | null
          created_by?: string | null
          default_value?: string | null
          dropdown_options?: Json | null
          id?: string
          name: string
          organization_id?: string | null
          required?: boolean
          type: string
          updated_at?: string | null
          usage_count?: number | null
        }
        Update: {
          active?: boolean
          applies_to?: Json
          created_at?: string | null
          created_by?: string | null
          default_value?: string | null
          dropdown_options?: Json | null
          id?: string
          name?: string
          organization_id?: string | null
          required?: boolean
          type?: string
          updated_at?: string | null
          usage_count?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "custom_fields_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "custom_fields_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      custom_menu_links: {
        Row: {
          created_at: string
          icon: string | null
          id: string
          label: string
          open_mode: string
          organization_id: string | null
          sort_order: number | null
          updated_at: string
          url: string
        }
        Insert: {
          created_at?: string
          icon?: string | null
          id?: string
          label: string
          open_mode?: string
          organization_id?: string | null
          sort_order?: number | null
          updated_at?: string
          url: string
        }
        Update: {
          created_at?: string
          icon?: string | null
          id?: string
          label?: string
          open_mode?: string
          organization_id?: string | null
          sort_order?: number | null
          updated_at?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "custom_menu_links_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      dashboard_attention_clearances: {
        Row: {
          cleared_at: string
          id: string
          occurrence_at: string
          organization_id: string
          source_id: string
          source_type: string
          user_id: string
        }
        Insert: {
          cleared_at?: string
          id?: string
          occurrence_at: string
          organization_id: string
          source_id: string
          source_type: string
          user_id: string
        }
        Update: {
          cleared_at?: string
          id?: string
          occurrence_at?: string
          organization_id?: string
          source_id?: string
          source_type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dashboard_attention_clearances_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      dashboard_milestone_reviews: {
        Row: {
          client_id: string
          created_at: string
          event_key: string
          id: string
          milestone_kind: string
          occurrence_date: string
          occurrence_year: number
          organization_id: string
          remind_at: string | null
          state: string
          updated_at: string
          user_id: string
        }
        Insert: {
          client_id: string
          created_at?: string
          event_key: string
          id?: string
          milestone_kind: string
          occurrence_date: string
          occurrence_year: number
          organization_id: string
          remind_at?: string | null
          state: string
          updated_at?: string
          user_id: string
        }
        Update: {
          client_id?: string
          created_at?: string
          event_key?: string
          id?: string
          milestone_kind?: string
          occurrence_date?: string
          occurrence_year?: number
          organization_id?: string
          remind_at?: string | null
          state?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dashboard_milestone_reviews_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dashboard_milestone_reviews_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      dialer_daily_stats: {
        Row: {
          agent_id: string
          amd_skipped: number
          calls_connected: number
          calls_made: number
          id: string
          last_updated_at: string
          organization_id: string
          policies_sold: number
          session_duration_seconds: number
          session_started_at: string | null
          stat_date: string
          total_talk_seconds: number
        }
        Insert: {
          agent_id: string
          amd_skipped?: number
          calls_connected?: number
          calls_made?: number
          id?: string
          last_updated_at?: string
          organization_id: string
          policies_sold?: number
          session_duration_seconds?: number
          session_started_at?: string | null
          stat_date?: string
          total_talk_seconds?: number
        }
        Update: {
          agent_id?: string
          amd_skipped?: number
          calls_connected?: number
          calls_made?: number
          id?: string
          last_updated_at?: string
          organization_id?: string
          policies_sold?: number
          session_duration_seconds?: number
          session_started_at?: string | null
          stat_date?: string
          total_talk_seconds?: number
        }
        Relationships: [
          {
            foreignKeyName: "dialer_daily_stats_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      dialer_lead_locks: {
        Row: {
          campaign_id: string
          campaign_lead_id: string
          expires_at: string
          id: string
          locked_at: string
          locked_by: string
          organization_id: string
        }
        Insert: {
          campaign_id: string
          campaign_lead_id: string
          expires_at: string
          id?: string
          locked_at?: string
          locked_by: string
          organization_id: string
        }
        Update: {
          campaign_id?: string
          campaign_lead_id?: string
          expires_at?: string
          id?: string
          locked_at?: string
          locked_by?: string
          organization_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dialer_lead_locks_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dialer_lead_locks_campaign_lead_id_fkey"
            columns: ["campaign_lead_id"]
            isOneToOne: true
            referencedRelation: "campaign_leads"
            referencedColumns: ["id"]
          },
        ]
      }
      dialer_queue_state: {
        Row: {
          campaign_id: string
          current_lead_id: string | null
          id: string
          queue_index: number
          updated_at: string
          user_id: string
        }
        Insert: {
          campaign_id: string
          current_lead_id?: string | null
          id?: string
          queue_index?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          campaign_id?: string
          current_lead_id?: string | null
          id?: string
          queue_index?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      dialer_sessions: {
        Row: {
          agent_id: string
          auto_dial_enabled: boolean | null
          calls_connected: number | null
          calls_made: number | null
          campaign_id: string | null
          campaign_name: string | null
          created_at: string | null
          ended_at: string | null
          id: string
          last_heartbeat_at: string
          mode: string | null
          organization_id: string
          policies_sold: number | null
          started_at: string
          status: string
          total_talk_time: number | null
          updated_at: string
        }
        Insert: {
          agent_id: string
          auto_dial_enabled?: boolean | null
          calls_connected?: number | null
          calls_made?: number | null
          campaign_id?: string | null
          campaign_name?: string | null
          created_at?: string | null
          ended_at?: string | null
          id?: string
          last_heartbeat_at?: string
          mode?: string | null
          organization_id: string
          policies_sold?: number | null
          started_at?: string
          status?: string
          total_talk_time?: number | null
          updated_at?: string
        }
        Update: {
          agent_id?: string
          auto_dial_enabled?: boolean | null
          calls_connected?: number | null
          calls_made?: number | null
          campaign_id?: string | null
          campaign_name?: string | null
          created_at?: string | null
          ended_at?: string | null
          id?: string
          last_heartbeat_at?: string
          mode?: string | null
          organization_id?: string
          policies_sold?: number | null
          started_at?: string
          status?: string
          total_talk_time?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "dialer_sessions_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dialer_sessions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      dispositions: {
        Row: {
          appointment_scheduler: boolean
          auto_add_to_dnc: boolean
          automation_id: string | null
          automation_name: string | null
          automation_trigger: boolean
          callback_scheduler: boolean
          campaign_action: string
          color: string
          affinity_class: string
          counts_as_contacted: boolean
          created_at: string
          dnc_auto_add: boolean
          id: string
          is_locked: boolean
          min_note_chars: number
          name: string
          organization_id: string
          pipeline_stage_id: string | null
          remove_from_queue: boolean
          require_notes: boolean
          sort_order: number
          updated_at: string
          usage_count: number
        }
        Insert: {
          appointment_scheduler?: boolean
          auto_add_to_dnc?: boolean
          automation_id?: string | null
          automation_name?: string | null
          automation_trigger?: boolean
          callback_scheduler?: boolean
          campaign_action?: string
          color?: string
          affinity_class?: string
          counts_as_contacted?: boolean
          created_at?: string
          dnc_auto_add?: boolean
          id?: string
          is_locked?: boolean
          min_note_chars?: number
          name: string
          organization_id: string
          pipeline_stage_id?: string | null
          remove_from_queue?: boolean
          require_notes?: boolean
          sort_order?: number
          updated_at?: string
          usage_count?: number
        }
        Update: {
          appointment_scheduler?: boolean
          auto_add_to_dnc?: boolean
          automation_id?: string | null
          automation_name?: string | null
          automation_trigger?: boolean
          callback_scheduler?: boolean
          campaign_action?: string
          color?: string
          affinity_class?: string
          counts_as_contacted?: boolean
          created_at?: string
          dnc_auto_add?: boolean
          id?: string
          is_locked?: boolean
          min_note_chars?: number
          name?: string
          organization_id?: string
          pipeline_stage_id?: string | null
          remove_from_queue?: boolean
          require_notes?: boolean
          sort_order?: number
          updated_at?: string
          usage_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "dispositions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dispositions_pipeline_stage_id_fkey"
            columns: ["pipeline_stage_id"]
            isOneToOne: false
            referencedRelation: "pipeline_stages"
            referencedColumns: ["id"]
          },
        ]
      }
      dnc_list: {
        Row: {
          added_by: string | null
          created_at: string | null
          id: string
          organization_id: string
          phone_number: string
          reason: string | null
        }
        Insert: {
          added_by?: string | null
          created_at?: string | null
          id?: string
          organization_id: string
          phone_number: string
          reason?: string | null
        }
        Update: {
          added_by?: string | null
          created_at?: string | null
          id?: string
          organization_id?: string
          phone_number?: string
          reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dnc_list_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      email_oauth_states: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          organization_id: string
          provider: string
          redirect_to: string | null
          state: string
          used_at: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          expires_at: string
          id?: string
          organization_id: string
          provider: string
          redirect_to?: string | null
          state: string
          used_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: string
          organization_id?: string
          provider?: string
          redirect_to?: string | null
          state?: string
          used_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_oauth_states_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_oauth_states_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      email_sync_cursors: {
        Row: {
          connection_id: string
          created_at: string
          cursor_updated_at: string
          cursor_value: string
          id: string
          organization_id: string
          provider: string
        }
        Insert: {
          connection_id: string
          created_at?: string
          cursor_updated_at?: string
          cursor_value: string
          id?: string
          organization_id: string
          provider: string
        }
        Update: {
          connection_id?: string
          created_at?: string
          cursor_updated_at?: string
          cursor_value?: string
          id?: string
          organization_id?: string
          provider?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_sync_cursors_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: true
            referencedRelation: "user_email_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_sync_cursors_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      goals: {
        Row: {
          created_at: string
          id: string
          metric: string
          organization_id: string | null
          period: string
          target_value: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          metric: string
          organization_id?: string | null
          period: string
          target_value: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          metric?: string
          organization_id?: string | null
          period?: string
          target_value?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "goals_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      import_history: {
        Row: {
          agent_id: string | null
          campaign_id: string | null
          created_at: string | null
          duplicates: number
          errors: number
          file_name: string
          id: string
          import_completion_metadata: Json | null
          import_completion_status: string | null
          imported: number
          imported_lead_ids: Json | null
          organization_id: string | null
          total_records: number
          undo_deleted_count: number | null
          undo_metadata: Json | null
          undo_status: string | null
          undone_at: string | null
          undone_by: string | null
        }
        Insert: {
          agent_id?: string | null
          campaign_id?: string | null
          created_at?: string | null
          duplicates?: number
          errors?: number
          file_name?: string
          id?: string
          import_completion_metadata?: Json | null
          import_completion_status?: string | null
          imported?: number
          imported_lead_ids?: Json | null
          organization_id?: string | null
          total_records?: number
          undo_deleted_count?: number | null
          undo_metadata?: Json | null
          undo_status?: string | null
          undone_at?: string | null
          undone_by?: string | null
        }
        Update: {
          agent_id?: string | null
          campaign_id?: string | null
          created_at?: string | null
          duplicates?: number
          errors?: number
          file_name?: string
          id?: string
          import_completion_metadata?: Json | null
          import_completion_status?: string | null
          imported?: number
          imported_lead_ids?: Json | null
          organization_id?: string | null
          total_records?: number
          undo_deleted_count?: number | null
          undo_metadata?: Json | null
          undo_status?: string | null
          undone_at?: string | null
          undone_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "import_history_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "import_history_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      inbound_routing_settings: {
        Row: {
          after_hours_sms: string | null
          after_hours_sms_enabled: boolean
          auto_create_lead: boolean
          created_at: string | null
          fallback_action: string | null
          forwarding_number: string | null
          id: string
          inbound_fallback_chain: Json
          organization_id: string
          routing_mode: string
          updated_at: string | null
          voicemail_enabled: boolean | null
          voicemail_greeting_text: string | null
          voicemail_greeting_url: string | null
          browser_ring_seconds: number
          inbound_group_agent_ids: string[]
          mobile_ring_seconds: number
          routing_engine: string
          voicemail_retention_days: number
        }
        Insert: {
          after_hours_sms?: string | null
          after_hours_sms_enabled?: boolean
          auto_create_lead?: boolean
          created_at?: string | null
          fallback_action?: string | null
          forwarding_number?: string | null
          id?: string
          inbound_fallback_chain?: Json
          organization_id: string
          routing_mode?: string
          updated_at?: string | null
          voicemail_enabled?: boolean | null
          voicemail_greeting_text?: string | null
          voicemail_greeting_url?: string | null
          browser_ring_seconds?: number
          inbound_group_agent_ids?: string[]
          mobile_ring_seconds?: number
          routing_engine?: string
          voicemail_retention_days?: number
        }
        Update: {
          after_hours_sms?: string | null
          after_hours_sms_enabled?: boolean
          auto_create_lead?: boolean
          created_at?: string | null
          fallback_action?: string | null
          forwarding_number?: string | null
          id?: string
          inbound_fallback_chain?: Json
          organization_id?: string
          routing_mode?: string
          updated_at?: string | null
          voicemail_enabled?: boolean | null
          voicemail_greeting_text?: string | null
          voicemail_greeting_url?: string | null
          browser_ring_seconds?: number
          inbound_group_agent_ids?: string[]
          mobile_ring_seconds?: number
          routing_engine?: string
          voicemail_retention_days?: number
        }
        Relationships: [
          {
            foreignKeyName: "inbound_routing_settings_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      invitations: {
        Row: {
          accepted_at: string | null
          commission_level: string | null
          created_at: string
          email: string
          expires_at: string
          first_name: string | null
          id: string
          invited_by: string | null
          last_name: string | null
          licensed_states: Json
          organization_id: string
          role: string
          status: string
          team_id: string | null
          token: string
          upline_id: string | null
        }
        Insert: {
          accepted_at?: string | null
          commission_level?: string | null
          created_at?: string
          email: string
          expires_at?: string
          first_name?: string | null
          id?: string
          invited_by?: string | null
          last_name?: string | null
          licensed_states?: Json
          organization_id: string
          role?: string
          status?: string
          team_id?: string | null
          token?: string
          upline_id?: string | null
        }
        Update: {
          accepted_at?: string | null
          commission_level?: string | null
          created_at?: string
          email?: string
          expires_at?: string
          first_name?: string | null
          id?: string
          invited_by?: string | null
          last_name?: string | null
          licensed_states?: Json
          organization_id?: string
          role?: string
          status?: string
          team_id?: string | null
          token?: string
          upline_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invitations_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invitations_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invitations_upline_id_fkey"
            columns: ["upline_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_source_costs: {
        Row: {
          cost: number | null
          created_at: string | null
          id: string
          lead_source: string
          notes: string | null
          organization_id: string | null
          period: string | null
          updated_at: string | null
          updated_by: string | null
        }
        Insert: {
          cost?: number | null
          created_at?: string | null
          id?: string
          lead_source: string
          notes?: string | null
          organization_id?: string | null
          period?: string | null
          updated_at?: string | null
          updated_by?: string | null
        }
        Update: {
          cost?: number | null
          created_at?: string | null
          id?: string
          lead_source?: string
          notes?: string | null
          organization_id?: string | null
          period?: string | null
          updated_at?: string | null
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lead_source_costs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_sources: {
        Row: {
          active: boolean
          color: string
          created_at: string | null
          id: string
          name: string
          organization_id: string
          sort_order: number
          updated_at: string | null
          usage_count: number | null
        }
        Insert: {
          active?: boolean
          color?: string
          created_at?: string | null
          id?: string
          name: string
          organization_id: string
          sort_order?: number
          updated_at?: string | null
          usage_count?: number | null
        }
        Update: {
          active?: boolean
          color?: string
          created_at?: string | null
          id?: string
          name?: string
          organization_id?: string
          sort_order?: number
          updated_at?: string | null
          usage_count?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "lead_sources_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      leads: {
        Row: {
          age: number | null
          assigned_agent_id: string | null
          best_time_to_call: string | null
          created_at: string
          custom_fields: Json | null
          date_of_birth: string | null
          email: string
          first_name: string
          id: string
          imported_by_user_id: string | null
          last_contacted_at: string | null
          last_name: string
          lead_score: number
          lead_source: string
          notes: string | null
          organization_id: string | null
          phone: string
          spouse_info: Json | null
          state: string
          status: string
          updated_at: string
          user_id: string | null
        }
        Insert: {
          age?: number | null
          assigned_agent_id?: string | null
          best_time_to_call?: string | null
          created_at?: string
          custom_fields?: Json | null
          date_of_birth?: string | null
          email?: string
          first_name?: string
          id?: string
          imported_by_user_id?: string | null
          last_contacted_at?: string | null
          last_name?: string
          lead_score?: number
          lead_source?: string
          notes?: string | null
          organization_id?: string | null
          phone?: string
          spouse_info?: Json | null
          state?: string
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          age?: number | null
          assigned_agent_id?: string | null
          best_time_to_call?: string | null
          created_at?: string
          custom_fields?: Json | null
          date_of_birth?: string | null
          email?: string
          first_name?: string
          id?: string
          imported_by_user_id?: string | null
          last_contacted_at?: string | null
          last_name?: string
          lead_score?: number
          lead_source?: string
          notes?: string | null
          organization_id?: string | null
          phone?: string
          spouse_info?: Json | null
          state?: string
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "leads_imported_by_user_id_fkey"
            columns: ["imported_by_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      message_templates: {
        Row: {
          attachments: Json | null
          category: string | null
          content: string
          created_at: string
          created_by: string | null
          id: string
          name: string
          organization_id: string
          scope: string
          sms_purpose: string | null
          subject: string | null
          type: string | null
          updated_at: string
        }
        Insert: {
          attachments?: Json | null
          category?: string | null
          content: string
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          organization_id: string
          scope?: string
          sms_purpose?: string | null
          subject?: string | null
          type?: string | null
          updated_at?: string
        }
        Update: {
          attachments?: Json | null
          category?: string | null
          content?: string
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          organization_id?: string
          scope?: string
          sms_purpose?: string | null
          subject?: string | null
          type?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_templates_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          body: string
          contact_id: string | null
          contact_type: string | null
          created_at: string | null
          created_by: string | null
          direction: string
          from_number: string
          id: string
          lead_id: string | null
          organization_id: string | null
          provider_message_id: string | null
          sent_at: string | null
          status: string
          to_number: string
        }
        Insert: {
          body: string
          contact_id?: string | null
          contact_type?: string | null
          created_at?: string | null
          created_by?: string | null
          direction: string
          from_number: string
          id?: string
          lead_id?: string | null
          organization_id?: string | null
          provider_message_id?: string | null
          sent_at?: string | null
          status?: string
          to_number: string
        }
        Update: {
          body?: string
          contact_id?: string | null
          contact_type?: string | null
          created_at?: string | null
          created_by?: string | null
          direction?: string
          from_number?: string
          id?: string
          lead_id?: string | null
          organization_id?: string | null
          provider_message_id?: string | null
          sent_at?: string | null
          status?: string
          to_number?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          action_label: string | null
          action_url: string | null
          body: string
          created_at: string
          dismissed_at: string | null
          event_key: string
          id: string
          metadata: Json | null
          organization_id: string | null
          read: boolean
          title: string
          type: string
          user_id: string
        }
        Insert: {
          action_label?: string | null
          action_url?: string | null
          body: string
          created_at?: string
          dismissed_at?: string | null
          event_key?: string
          id?: string
          metadata?: Json | null
          organization_id?: string | null
          read?: boolean
          title: string
          type?: string
          user_id: string
        }
        Update: {
          action_label?: string | null
          action_url?: string | null
          body?: string
          created_at?: string
          dismissed_at?: string | null
          event_key?: string
          id?: string
          metadata?: Json | null
          organization_id?: string | null
          read?: boolean
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      number_group_members: {
        Row: {
          created_at: string
          id: string
          number_group_id: string
          phone_number_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          number_group_id: string
          phone_number_id: string
        }
        Update: {
          created_at?: string
          id?: string
          number_group_id?: string
          phone_number_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "number_group_members_number_group_id_fkey"
            columns: ["number_group_id"]
            isOneToOne: false
            referencedRelation: "number_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "number_group_members_phone_number_id_fkey"
            columns: ["phone_number_id"]
            isOneToOne: false
            referencedRelation: "phone_numbers"
            referencedColumns: ["id"]
          },
        ]
      }
      number_groups: {
        Row: {
          created_at: string
          description: string | null
          id: string
          name: string
          organization_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          name: string
          organization_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          organization_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "number_groups_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          created_at: string | null
          id: string
          logo_url: string | null
          name: string
          slug: string | null
          status: string | null
          twilio_provisioned_at: string | null
          twilio_subaccount_auth_token_vault_key: string | null
          twilio_subaccount_sid: string | null
          twilio_subaccount_status: string
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          logo_url?: string | null
          name: string
          slug?: string | null
          status?: string | null
          twilio_provisioned_at?: string | null
          twilio_subaccount_auth_token_vault_key?: string | null
          twilio_subaccount_sid?: string | null
          twilio_subaccount_status?: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          logo_url?: string | null
          name?: string
          slug?: string | null
          status?: string | null
          twilio_provisioned_at?: string | null
          twilio_subaccount_auth_token_vault_key?: string | null
          twilio_subaccount_sid?: string | null
          twilio_subaccount_status?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      phone_number_reputation_checks: {
        Row: {
          checked_by: string | null
          created_at: string
          id: string
          organization_id: string
          phone_number_id: string
        }
        Insert: {
          checked_by?: string | null
          created_at?: string
          id?: string
          organization_id: string
          phone_number_id: string
        }
        Update: {
          checked_by?: string | null
          created_at?: string
          id?: string
          organization_id?: string
          phone_number_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "phone_number_reputation_checks_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "phone_number_reputation_checks_phone_number_id_fkey"
            columns: ["phone_number_id"]
            isOneToOne: false
            referencedRelation: "phone_numbers"
            referencedColumns: ["id"]
          },
        ]
      }
      phone_numbers: {
        Row: {
          area_code: string | null
          assigned_to: string | null
          assignment_type: string
          attestation_level: string | null
          avg_mos: number | null
          avg_quality_percentage: number | null
          carrier_reputation_data: Json | null
          created_at: string | null
          d51_count: number
          daily_call_count: number | null
          daily_call_limit: number | null
          fallback_action: string | null
          forwarding_number: string | null
          friendly_name: string | null
          id: string
          inbounds_only: boolean
          inbound_routing_mode: string | null
          is_default: boolean | null
          is_direct_line: boolean
          last_rejection_at: string | null
          limit_reset_at: string | null
          organization_id: string
          phone_number: string
          rejected_calls_30d: number
          rejected_calls_7d: number
          rejection_rate_30d: number
          rejection_rate_7d: number
          shaken_stir_a_count: number
          shaken_stir_attestation: string | null
          shaken_stir_rate: number
          shaken_stir_unavailable_count: number
          spam_checked_at: string | null
          spam_score: number | null
          spam_status: string | null
          status: string | null
          total_calls_30d: number
          total_calls_7d: number
          trust_hub_status: string | null
          twilio_sid: string | null
          updated_at: string | null
          voicemail_enabled: boolean | null
          voicemail_greeting_text: string | null
          voicemail_greeting_url: string | null
        }
        Insert: {
          area_code?: string | null
          assigned_to?: string | null
          assignment_type?: string
          attestation_level?: string | null
          avg_mos?: number | null
          avg_quality_percentage?: number | null
          carrier_reputation_data?: Json | null
          created_at?: string | null
          d51_count?: number
          daily_call_count?: number | null
          daily_call_limit?: number | null
          fallback_action?: string | null
          forwarding_number?: string | null
          friendly_name?: string | null
          id?: string
          inbounds_only?: boolean
          inbound_routing_mode?: string | null
          is_default?: boolean | null
          is_direct_line?: boolean
          last_rejection_at?: string | null
          limit_reset_at?: string | null
          organization_id: string
          phone_number: string
          rejected_calls_30d?: number
          rejected_calls_7d?: number
          rejection_rate_30d?: number
          rejection_rate_7d?: number
          shaken_stir_a_count?: number
          shaken_stir_attestation?: string | null
          shaken_stir_rate?: number
          shaken_stir_unavailable_count?: number
          spam_checked_at?: string | null
          spam_score?: number | null
          spam_status?: string | null
          status?: string | null
          total_calls_30d?: number
          total_calls_7d?: number
          trust_hub_status?: string | null
          twilio_sid?: string | null
          updated_at?: string | null
          voicemail_enabled?: boolean | null
          voicemail_greeting_text?: string | null
          voicemail_greeting_url?: string | null
        }
        Update: {
          area_code?: string | null
          assigned_to?: string | null
          assignment_type?: string
          attestation_level?: string | null
          avg_mos?: number | null
          avg_quality_percentage?: number | null
          carrier_reputation_data?: Json | null
          created_at?: string | null
          d51_count?: number
          daily_call_count?: number | null
          daily_call_limit?: number | null
          fallback_action?: string | null
          forwarding_number?: string | null
          friendly_name?: string | null
          id?: string
          inbounds_only?: boolean
          inbound_routing_mode?: string | null
          is_default?: boolean | null
          is_direct_line?: boolean
          last_rejection_at?: string | null
          limit_reset_at?: string | null
          organization_id?: string
          phone_number?: string
          rejected_calls_30d?: number
          rejected_calls_7d?: number
          rejection_rate_30d?: number
          rejection_rate_7d?: number
          shaken_stir_a_count?: number
          shaken_stir_attestation?: string | null
          shaken_stir_rate?: number
          shaken_stir_unavailable_count?: number
          spam_checked_at?: string | null
          spam_score?: number | null
          spam_status?: string | null
          status?: string | null
          total_calls_30d?: number
          total_calls_7d?: number
          trust_hub_status?: string | null
          twilio_sid?: string | null
          updated_at?: string | null
          voicemail_enabled?: boolean | null
          voicemail_greeting_text?: string | null
          voicemail_greeting_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "phone_numbers_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      phone_settings: {
        Row: {
          account_sid: string | null
          amd_enabled: boolean | null
          api_key: string | null
          api_secret: string | null
          application_sid: string | null
          auth_token: string | null
          created_at: string | null
          id: string
          organization_id: string
          provider: string
          recording_enabled: boolean | null
          recording_retention_days: number | null
          ring_timeout: number | null
          shaken_stir_enabled: boolean | null
          transcription_enabled: boolean | null
          trust_hub_profile_sid: string | null
          updated_at: string | null
        }
        Insert: {
          account_sid?: string | null
          amd_enabled?: boolean | null
          api_key?: string | null
          api_secret?: string | null
          application_sid?: string | null
          auth_token?: string | null
          created_at?: string | null
          id?: string
          organization_id: string
          provider?: string
          recording_enabled?: boolean | null
          recording_retention_days?: number | null
          ring_timeout?: number | null
          shaken_stir_enabled?: boolean | null
          transcription_enabled?: boolean | null
          trust_hub_profile_sid?: string | null
          updated_at?: string | null
        }
        Update: {
          account_sid?: string | null
          amd_enabled?: boolean | null
          api_key?: string | null
          api_secret?: string | null
          application_sid?: string | null
          auth_token?: string | null
          created_at?: string | null
          id?: string
          organization_id?: string
          provider?: string
          recording_enabled?: boolean | null
          recording_retention_days?: number | null
          ring_timeout?: number | null
          shaken_stir_enabled?: boolean | null
          transcription_enabled?: boolean | null
          trust_hub_profile_sid?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "phone_settings_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      pipeline_stages: {
        Row: {
          color: string
          convert_to_client: boolean
          created_at: string
          id: string
          is_default: boolean
          is_positive: boolean
          name: string
          organization_id: string
          pipeline_type: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          color?: string
          convert_to_client?: boolean
          created_at?: string
          id?: string
          is_default?: boolean
          is_positive?: boolean
          name: string
          organization_id: string
          pipeline_type?: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          color?: string
          convert_to_client?: boolean
          created_at?: string
          id?: string
          is_default?: boolean
          is_positive?: boolean
          name?: string
          organization_id?: string
          pipeline_type?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pipeline_stages_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          auto_dial_preference: boolean | null
          availability_status: string
          avatar_url: string | null
          billing_type: string | null
          carriers: Json | null
          commission_level: string | null
          created_at: string
          email: string
          email_notifications_enabled: boolean | null
          first_name: string
          hierarchy_path: unknown
          id: string
          is_super_admin: boolean | null
          last_login_at: string | null
          last_name: string
          licensed_states: Json | null
          local_presence_enabled: boolean | null
          monthly_appointment_goal: number | null
          monthly_call_goal: number | null
          monthly_policies_goal: number | null
          monthly_premium_goal: number | null
          monthly_talk_time_goal: number | null
          npn: string | null
          onboarding_complete: boolean
          organization_id: string | null
          phone: string | null
          platform_role: string | null
          push_notifications_enabled: boolean | null
          resident_state: string | null
          role: string
          sms_notifications_enabled: boolean | null
          status: string
          team_id: string | null
          theme_preference: string
          timezone: string | null
          twilio_client_identity: string | null
          updated_at: string
          upline_id: string | null
          weekly_appointment_goal: number | null
          weekly_appointments_goal: number | null
          welcome_email_sent_at: string | null
          win_sound_enabled: boolean | null
        }
        Insert: {
          auto_dial_preference?: boolean | null
          availability_status?: string
          avatar_url?: string | null
          billing_type?: string | null
          carriers?: Json | null
          commission_level?: string | null
          created_at?: string
          email?: string
          email_notifications_enabled?: boolean | null
          first_name?: string
          hierarchy_path?: unknown
          id: string
          is_super_admin?: boolean | null
          last_login_at?: string | null
          last_name?: string
          licensed_states?: Json | null
          local_presence_enabled?: boolean | null
          monthly_appointment_goal?: number | null
          monthly_call_goal?: number | null
          monthly_policies_goal?: number | null
          monthly_premium_goal?: number | null
          monthly_talk_time_goal?: number | null
          npn?: string | null
          onboarding_complete?: boolean
          organization_id?: string | null
          phone?: string | null
          platform_role?: string | null
          push_notifications_enabled?: boolean | null
          resident_state?: string | null
          role?: string
          sms_notifications_enabled?: boolean | null
          status?: string
          team_id?: string | null
          theme_preference?: string
          timezone?: string | null
          twilio_client_identity?: string | null
          updated_at?: string
          upline_id?: string | null
          weekly_appointment_goal?: number | null
          weekly_appointments_goal?: number | null
          welcome_email_sent_at?: string | null
          win_sound_enabled?: boolean | null
        }
        Update: {
          auto_dial_preference?: boolean | null
          availability_status?: string
          avatar_url?: string | null
          billing_type?: string | null
          carriers?: Json | null
          commission_level?: string | null
          created_at?: string
          email?: string
          email_notifications_enabled?: boolean | null
          first_name?: string
          hierarchy_path?: unknown
          id?: string
          is_super_admin?: boolean | null
          last_login_at?: string | null
          last_name?: string
          licensed_states?: Json | null
          local_presence_enabled?: boolean | null
          monthly_appointment_goal?: number | null
          monthly_call_goal?: number | null
          monthly_policies_goal?: number | null
          monthly_premium_goal?: number | null
          monthly_talk_time_goal?: number | null
          npn?: string | null
          onboarding_complete?: boolean
          organization_id?: string | null
          phone?: string | null
          platform_role?: string | null
          push_notifications_enabled?: boolean | null
          resident_state?: string | null
          role?: string
          sms_notifications_enabled?: boolean | null
          status?: string
          team_id?: string | null
          theme_preference?: string
          timezone?: string | null
          twilio_client_identity?: string | null
          updated_at?: string
          upline_id?: string | null
          weekly_appointment_goal?: number | null
          weekly_appointments_goal?: number | null
          welcome_email_sent_at?: string | null
          win_sound_enabled?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_upline_id_fkey"
            columns: ["upline_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      provisioning_errors: {
        Row: {
          attempt_number: number
          created_at: string
          error_code: string | null
          error_message: string
          id: string
          organization_id: string
          twilio_response: Json | null
        }
        Insert: {
          attempt_number: number
          created_at?: string
          error_code?: string | null
          error_message: string
          id?: string
          organization_id: string
          twilio_response?: Json | null
        }
        Update: {
          attempt_number?: number
          created_at?: string
          error_code?: string | null
          error_message?: string
          id?: string
          organization_id?: string
          twilio_response?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "provisioning_errors_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      recruits: {
        Row: {
          assigned_agent_id: string | null
          created_at: string
          custom_fields: Json | null
          email: string
          first_name: string
          id: string
          last_name: string
          notes: string | null
          organization_id: string | null
          phone: string
          state: string | null
          status: string
          updated_at: string
        }
        Insert: {
          assigned_agent_id?: string | null
          created_at?: string
          custom_fields?: Json | null
          email?: string
          first_name?: string
          id?: string
          last_name?: string
          notes?: string | null
          organization_id?: string | null
          phone?: string
          state?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          assigned_agent_id?: string | null
          created_at?: string
          custom_fields?: Json | null
          email?: string
          first_name?: string
          id?: string
          last_name?: string
          notes?: string | null
          organization_id?: string | null
          phone?: string
          state?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "recruits_assigned_agent_id_fkey"
            columns: ["assigned_agent_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recruits_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      report_layouts: {
        Row: {
          created_at: string | null
          id: string
          layout: Json
          organization_id: string
          updated_at: string | null
          user_id: string | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          layout: Json
          organization_id: string
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          layout?: Json
          organization_id?: string
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "report_layouts_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      role_permissions: {
        Row: {
          created_at: string
          id: string
          organization_id: string
          permissions: Json
          role: string
          updated_at: string | null
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          organization_id: string
          permissions?: Json
          role: string
          updated_at?: string | null
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          organization_id?: string
          permissions?: Json
          role?: string
          updated_at?: string | null
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "role_permissions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "role_permissions_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_reports: {
        Row: {
          config: Json
          created_at: string | null
          created_by: string | null
          id: string
          name: string
          organization_id: string | null
          updated_at: string | null
        }
        Insert: {
          config?: Json
          created_at?: string | null
          created_by?: string | null
          id?: string
          name: string
          organization_id?: string | null
          updated_at?: string | null
        }
        Update: {
          config?: Json
          created_at?: string | null
          created_by?: string | null
          id?: string
          name?: string
          organization_id?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "saved_reports_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      scheduled_reports: {
        Row: {
          agent_filter: string | null
          created_at: string | null
          created_by: string | null
          day_of_month: number | null
          day_of_week: number | null
          enabled: boolean | null
          frequency: string
          id: string
          last_sent_at: string | null
          name: string
          organization_id: string | null
          recipients: Json | null
          report_sections: Json | null
          time_of_day: string | null
          updated_at: string | null
        }
        Insert: {
          agent_filter?: string | null
          created_at?: string | null
          created_by?: string | null
          day_of_month?: number | null
          day_of_week?: number | null
          enabled?: boolean | null
          frequency: string
          id?: string
          last_sent_at?: string | null
          name: string
          organization_id?: string | null
          recipients?: Json | null
          report_sections?: Json | null
          time_of_day?: string | null
          updated_at?: string | null
        }
        Update: {
          agent_filter?: string | null
          created_at?: string | null
          created_by?: string | null
          day_of_month?: number | null
          day_of_week?: number | null
          enabled?: boolean | null
          frequency?: string
          id?: string
          last_sent_at?: string | null
          name?: string
          organization_id?: string | null
          recipients?: Json | null
          report_sections?: Json | null
          time_of_day?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "scheduled_reports_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      system_status: {
        Row: {
          component_name: string
          description: string | null
          id: string
          notes: string | null
          status: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          component_name: string
          description?: string | null
          id?: string
          notes?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          component_name?: string
          description?: string | null
          id?: string
          notes?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "system_status_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      tasks: {
        Row: {
          all_day: boolean
          assigned_to: string
          automation_run_id: string | null
          completed_at: string | null
          contact_id: string
          contact_type: string
          created_at: string
          created_by: string | null
          due_date: string
          id: string
          notes: string | null
          organization_id: string
          task_type: string
          title: string
        }
        Insert: {
          all_day?: boolean
          assigned_to: string
          automation_run_id?: string | null
          completed_at?: string | null
          contact_id: string
          contact_type: string
          created_at?: string
          created_by?: string | null
          due_date: string
          id?: string
          notes?: string | null
          organization_id: string
          task_type: string
          title: string
        }
        Update: {
          all_day?: boolean
          assigned_to?: string
          automation_run_id?: string | null
          completed_at?: string | null
          contact_id?: string
          contact_type?: string
          created_at?: string
          created_by?: string | null
          due_date?: string
          id?: string
          notes?: string | null
          organization_id?: string
          task_type?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "tasks_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      teams: {
        Row: {
          created_at: string | null
          id: string
          name: string
          organization_id: string
          parent_team_id: string | null
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          name: string
          organization_id: string
          parent_team_id?: string | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          name?: string
          organization_id?: string
          parent_team_id?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "teams_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teams_parent_team_id_fkey"
            columns: ["parent_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      training_categories: {
        Row: {
          created_at: string | null
          id: string
          name: string
          organization_id: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          name: string
          organization_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          name?: string
          organization_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "training_categories_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      training_progress: {
        Row: {
          completed: boolean | null
          completed_at: string | null
          id: string
          organization_id: string
          resource_id: string
          user_id: string
        }
        Insert: {
          completed?: boolean | null
          completed_at?: string | null
          id?: string
          organization_id: string
          resource_id: string
          user_id: string
        }
        Update: {
          completed?: boolean | null
          completed_at?: string | null
          id?: string
          organization_id?: string
          resource_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "training_progress_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "training_progress_resource_id_fkey"
            columns: ["resource_id"]
            isOneToOne: false
            referencedRelation: "training_resources"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "training_progress_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      training_resources: {
        Row: {
          category_id: string | null
          content: string | null
          content_url: string | null
          created_at: string | null
          description: string | null
          duration: string | null
          file_size: string | null
          id: string
          organization_id: string
          thumbnail_url: string | null
          title: string
          type: string
        }
        Insert: {
          category_id?: string | null
          content?: string | null
          content_url?: string | null
          created_at?: string | null
          description?: string | null
          duration?: string | null
          file_size?: string | null
          id?: string
          organization_id: string
          thumbnail_url?: string | null
          title: string
          type: string
        }
        Update: {
          category_id?: string | null
          content?: string | null
          content_url?: string | null
          created_at?: string | null
          description?: string | null
          duration?: string | null
          file_size?: string | null
          id?: string
          organization_id?: string
          thumbnail_url?: string | null
          title?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "training_resources_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "training_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "training_resources_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      user_email_connections: {
        Row: {
          access_token_encrypted: string
          access_token_expires_at: string | null
          created_at: string
          id: string
          last_error: string | null
          last_sync_at: string | null
          organization_id: string
          provider: string
          provider_account_email: string
          provider_account_name: string | null
          refresh_token_encrypted: string | null
          scope: string | null
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          access_token_encrypted: string
          access_token_expires_at?: string | null
          created_at?: string
          id?: string
          last_error?: string | null
          last_sync_at?: string | null
          organization_id: string
          provider: string
          provider_account_email: string
          provider_account_name?: string | null
          refresh_token_encrypted?: string | null
          scope?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          access_token_encrypted?: string
          access_token_expires_at?: string | null
          created_at?: string
          id?: string
          last_error?: string | null
          last_sync_at?: string | null
          organization_id?: string
          provider?: string
          provider_account_email?: string
          provider_account_name?: string | null
          refresh_token_encrypted?: string | null
          scope?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_email_connections_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_email_connections_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_preferences: {
        Row: {
          created_at: string | null
          id: string
          settings: Json
          updated_at: string | null
          user_id: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          settings?: Json
          updated_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          settings?: Json
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      webhook_debug_log: {
        Row: {
          call_control_id: string | null
          created_at: string | null
          event_type: string | null
          id: string
          payload_direction: string | null
          payload_from: string | null
          payload_to: string | null
          raw_body_preview: string | null
        }
        Insert: {
          call_control_id?: string | null
          created_at?: string | null
          event_type?: string | null
          id?: string
          payload_direction?: string | null
          payload_from?: string | null
          payload_to?: string | null
          raw_body_preview?: string | null
        }
        Update: {
          call_control_id?: string | null
          created_at?: string | null
          event_type?: string | null
          id?: string
          payload_direction?: string | null
          payload_from?: string | null
          payload_to?: string | null
          raw_body_preview?: string | null
        }
        Relationships: []
      }
      wins: {
        Row: {
          agent_id: string | null
          agent_name: string | null
          call_id: string | null
          campaign_id: string | null
          campaign_name: string | null
          celebrated: boolean | null
          contact_id: string | null
          contact_name: string | null
          created_at: string | null
          id: string
          idempotency_key: string | null
          notes: string | null
          organization_id: string | null
          policy_type: string | null
          premium_snapshot: boolean
          premium_amount: number | null
          sold_date: string | null
        }
        Insert: {
          agent_id?: string | null
          agent_name?: string | null
          call_id?: string | null
          campaign_id?: string | null
          campaign_name?: string | null
          celebrated?: boolean | null
          contact_id?: string | null
          contact_name?: string | null
          created_at?: string | null
          id?: string
          idempotency_key?: string | null
          notes?: string | null
          organization_id?: string | null
          policy_type?: string | null
          premium_snapshot?: boolean
          premium_amount?: number | null
          sold_date?: string | null
        }
        Update: {
          agent_id?: string | null
          agent_name?: string | null
          call_id?: string | null
          campaign_id?: string | null
          campaign_name?: string | null
          celebrated?: boolean | null
          contact_id?: string | null
          contact_name?: string | null
          created_at?: string | null
          id?: string
          idempotency_key?: string | null
          notes?: string | null
          organization_id?: string | null
          policy_type?: string | null
          premium_snapshot?: boolean
          premium_amount?: number | null
          sold_date?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "wins_call_id_fkey"
            columns: ["call_id"]
            isOneToOne: false
            referencedRelation: "calls"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wins_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wins_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      workflow_edges: {
        Row: {
          condition_branch: string | null
          created_at: string
          id: string
          organization_id: string
          source_node_id: string
          target_node_id: string
          workflow_id: string
        }
        Insert: {
          condition_branch?: string | null
          created_at?: string
          id?: string
          organization_id: string
          source_node_id: string
          target_node_id: string
          workflow_id: string
        }
        Update: {
          condition_branch?: string | null
          created_at?: string
          id?: string
          organization_id?: string
          source_node_id?: string
          target_node_id?: string
          workflow_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workflow_edges_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workflow_edges_source_node_id_fkey"
            columns: ["source_node_id"]
            isOneToOne: false
            referencedRelation: "workflow_nodes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workflow_edges_target_node_id_fkey"
            columns: ["target_node_id"]
            isOneToOne: false
            referencedRelation: "workflow_nodes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workflow_edges_workflow_id_fkey"
            columns: ["workflow_id"]
            isOneToOne: false
            referencedRelation: "workflows"
            referencedColumns: ["id"]
          },
        ]
      }
      workflow_execution_steps: {
        Row: {
          completed_at: string | null
          created_at: string
          execution_id: string
          id: string
          input_data: Json | null
          node_id: string
          organization_id: string
          output_data: Json | null
          started_at: string | null
          status: string
        }
        Insert: {
          completed_at?: string | null
          created_at?: string
          execution_id: string
          id?: string
          input_data?: Json | null
          node_id: string
          organization_id: string
          output_data?: Json | null
          started_at?: string | null
          status?: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          execution_id?: string
          id?: string
          input_data?: Json | null
          node_id?: string
          organization_id?: string
          output_data?: Json | null
          started_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "workflow_execution_steps_execution_id_fkey"
            columns: ["execution_id"]
            isOneToOne: false
            referencedRelation: "workflow_executions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workflow_execution_steps_node_id_fkey"
            columns: ["node_id"]
            isOneToOne: false
            referencedRelation: "workflow_nodes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workflow_execution_steps_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      workflow_executions: {
        Row: {
          completed_at: string | null
          contact_id: string
          contact_type: string
          created_at: string
          current_node_id: string | null
          error_message: string | null
          id: string
          organization_id: string
          started_at: string
          status: string
          trigger_event: Json | null
          workflow_id: string
        }
        Insert: {
          completed_at?: string | null
          contact_id: string
          contact_type?: string
          created_at?: string
          current_node_id?: string | null
          error_message?: string | null
          id?: string
          organization_id: string
          started_at?: string
          status?: string
          trigger_event?: Json | null
          workflow_id: string
        }
        Update: {
          completed_at?: string | null
          contact_id?: string
          contact_type?: string
          created_at?: string
          current_node_id?: string | null
          error_message?: string | null
          id?: string
          organization_id?: string
          started_at?: string
          status?: string
          trigger_event?: Json | null
          workflow_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workflow_executions_current_node_id_fkey"
            columns: ["current_node_id"]
            isOneToOne: false
            referencedRelation: "workflow_nodes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workflow_executions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workflow_executions_workflow_id_fkey"
            columns: ["workflow_id"]
            isOneToOne: false
            referencedRelation: "workflows"
            referencedColumns: ["id"]
          },
        ]
      }
      workflow_folders: {
        Row: {
          color: string | null
          created_at: string
          id: string
          name: string
          organization_id: string
          sort_order: number
        }
        Insert: {
          color?: string | null
          created_at?: string
          id?: string
          name: string
          organization_id: string
          sort_order?: number
        }
        Update: {
          color?: string | null
          created_at?: string
          id?: string
          name?: string
          organization_id?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "workflow_folders_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      workflow_nodes: {
        Row: {
          action_type: string | null
          config: Json
          created_at: string
          id: string
          label: string | null
          organization_id: string
          position_x: number
          position_y: number
          type: string
          workflow_id: string
        }
        Insert: {
          action_type?: string | null
          config?: Json
          created_at?: string
          id?: string
          label?: string | null
          organization_id: string
          position_x?: number
          position_y?: number
          type: string
          workflow_id: string
        }
        Update: {
          action_type?: string | null
          config?: Json
          created_at?: string
          id?: string
          label?: string | null
          organization_id?: string
          position_x?: number
          position_y?: number
          type?: string
          workflow_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workflow_nodes_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workflow_nodes_workflow_id_fkey"
            columns: ["workflow_id"]
            isOneToOne: false
            referencedRelation: "workflows"
            referencedColumns: ["id"]
          },
        ]
      }
      workflows: {
        Row: {
          automation_graph: Json | null
          automation_draft_name: string | null
          automation_version_id: string | null
          automation_revision: number
          created_at: string
          created_by: string | null
          description: string | null
          folder_id: string | null
          id: string
          name: string
          organization_id: string
          status: string
          trigger_config: Json
          trigger_type: string
          updated_at: string
        }
        Insert: {
          automation_graph?: Json | null
          automation_draft_name?: string | null
          automation_version_id?: string | null
          automation_revision?: number
          created_at?: string
          created_by?: string | null
          description?: string | null
          folder_id?: string | null
          id?: string
          name: string
          organization_id: string
          status?: string
          trigger_config?: Json
          trigger_type: string
          updated_at?: string
        }
        Update: {
          automation_graph?: Json | null
          automation_draft_name?: string | null
          automation_version_id?: string | null
          automation_revision?: number
          created_at?: string
          created_by?: string | null
          description?: string | null
          folder_id?: string | null
          id?: string
          name?: string
          organization_id?: string
          status?: string
          trigger_config?: Json
          trigger_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "workflows_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workflows_folder_id_fkey"
            columns: ["folder_id"]
            isOneToOne: false
            referencedRelation: "workflow_folders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workflows_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      automation_access: { Args: { p_workflow_id?: string }; Returns: Json }
      automation_channel_options: { Args: { p_search?: string; p_offset?: number; p_sender_id?: string; p_template_id?: string; p_type?: string }; Returns: Json }
      automation_campaign_options: { Args: { p_after?: string; p_selected?: string }; Returns: Json }
      automation_sources: { Args: { p_after?: string }; Returns: Json }
      automation_list: { Args: { p_offset?: number; p_campaign_id?: string | null }; Returns: Json }
      save_automation_draft: { Args: { p_workflow_id: string; p_name: string; p_graph: Json; p_expected_revision: number; p_session_revision: number }; Returns: Json }
      validate_automation_draft: { Args: { p_workflow_id: string }; Returns: Json }
      automation_overlap: { Args: { p_workflow_id: string }; Returns: Json }
      publish_automation: { Args: { p_expected_controls: Json; p_workflow_id: string; p_expected_revision: number; p_session_revision: number }; Returns: Json }
      automation_lifecycle: { Args: { p_workflow_id: string; p_operation: string; p_session_revision: number }; Returns: undefined }
      automation_folder: { Args: { p_operation: string; p_folder_id: string | null; p_values: Json; p_session_revision: number }; Returns: Json }
      automation_stop_run: { Args: { p_run: string; p_session_revision: number }; Returns: undefined }
      automation_activity: { Args: { p_session_revision: number; p_viewer_id: string; p_workflow?: string | null; p_contact?: string | null; p_type?: string | null; p_before_at?: string | null; p_before_run?: string | null }; Returns: Json }
      automation_disposition_options: { Args: Record<PropertyKey, never>; Returns: Json }
      automation_saved_messages: { Args: { p_type: string; p_search?: string; p_offset?: number }; Returns: Json }
      automation_sms_sender_options: { Args: { p_offset?: number; p_selected_id?: string | null }; Returns: Json }
      automation_sms_requirements: { Args: { p_workflow_id: string }; Returns: Json }
      inbound_callback_queue: { Args: Record<PropertyKey, never>; Returns: Json }
      claim_inbound_callback: { Args: { p_callback: string }; Returns: Json }
      release_inbound_callback: { Args: { p_callback: string }; Returns: Json }
      complete_inbound_callback: { Args: { p_callback: string }; Returns: Json }
      confirm_policy_issuance: { Args: { p_request_id: string; p_policy_id: string; p_issued_on: string }; Returns: Json }
      get_policy_issuance: { Args: { p_client_id: string }; Returns: Json }
      policy_issuance_available: { Args: Record<PropertyKey, never>; Returns: boolean }
      get_my_account_verification: { Args: Record<PropertyKey, never>; Returns: Json }
      get_my_communications_agreement: { Args: Record<PropertyKey, never>; Returns: Json }
      accept_communications_agreement: {
        Args: { p_version: string; p_expected_actor: string; p_expected_organization: string }
        Returns: Json
      }
      provision_first_agency_admin: {
        Args: { p_request_id: string; p_revision: number; p_name: string; p_slug: string; p_first_name: string; p_last_name: string; p_email: string }
        Returns: Json
      }
      resolve_first_agency_admin: { Args: { p_request_id: string; p_revision: number }; Returns: Json }
      claim_first_agency_mail: {
        Args: { p_invitation: string; p_actor: string; p_session: string | null; p_revision: number | null; p_home: string | null; p_exp: number | null; p_request: string | null; p_expected_attempt: number | null; p_retry: boolean }
        Returns: Json
      }
      finish_first_agency_mail: { Args: { p_invitation: string; p_lease: string; p_delivery: string }; Returns: boolean }
      automation_session_context: { Args: Record<PropertyKey, never>; Returns: Json }
      automation_session_transition: { Args: { p_expected_revision: number; p_target_id: string | null }; Returns: Json }
      contact_number_modes: { Args: Record<PropertyKey, never>; Returns: Json }
      get_contact_communication_channels: { Args: { p_org: string; p_contact: string; p_type: string }; Returns: Json }
      record_contact_communication_opt_out: { Args: { p_org: string; p_contact: string; p_type: string; p_channel: string }; Returns: undefined }
      quick_call_visible_phone_matches: {
        Args: { p_phone: string | null; p_organization_id: string; p_search?: string | null }
        Returns: Json
      }
      manual_sms_contact_access: { Args: { p_org: string; p_id: string; p_type: string }; Returns: boolean }
      preview_contact_numbers: { Args: { p_contact: string; p_type: string; p_campaign?: string | null }; Returns: Json }
      contact_number_options: { Args: { p_contact: string; p_type: string }; Returns: Json }
      change_contact_number: { Args: { p_contact: string; p_type: string; p_channel: string; p_number: string | null; p_generation: number; p_reason: string }; Returns: Json }
      recover_contact_numbers: { Args: { p_contact: string; p_type: string }; Returns: boolean }
      authorize_contact_call: { Args: { p_call: string; p_contact: string | null; p_type: string | null; p_phone: string; p_candidate: string; p_campaign?: string | null; p_member?: string | null; p_override?: string | null; p_unsaved?: boolean }; Returns: Json }

      clear_dashboard_attention_item: {
        Args: {
          p_expected_occurrence_at: string
          p_source_id: string
          p_source_type: string
        }
        Returns: {
          cleared_at: string
          id: string
          occurrence_at: string
          organization_id: string
          source_id: string
          source_type: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "dashboard_attention_clearances"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      undo_dashboard_attention_clear: {
        Args: { p_expected_cleared_at: string; p_id: string }
        Returns: boolean
      }
      clear_dashboard_milestone_review: {
        Args: { p_expected_updated_at: string; p_id: string }
        Returns: boolean
      }
      set_dashboard_milestone_review: {
        Args: {
          p_client_id: string
          p_event_key: string
          p_kind: string
          p_occurrence_date: string
          p_remind_at?: string
          p_state: string
        }
        Returns: {
          client_id: string
          created_at: string
          event_key: string
          id: string
          milestone_kind: string
          occurrence_date: string
          occurrence_year: number
          organization_id: string
          remind_at: string | null
          state: string
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "dashboard_milestone_reviews"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      get_commission_calculator_status: { Args: never; Returns: Json }
      get_commission_calculator_context: { Args: never; Returns: Json }
      comp_list_shared_grid_catalog: {
        Args: never
        Returns: {
          id: string
          name: string
          effective_date: string
          contract_levels: number[]
          is_enabled: boolean
        }[]
      }
      comp_get_admin_overview: { Args: never; Returns: Json }
      comp_get_grid_snapshot: { Args: { p_grid_id: string }; Returns: Json }
      comp_enable_shared_grid: { Args: { p_grid_id: string }; Returns: Json }
      comp_disable_shared_grid: { Args: { p_grid_id: string }; Returns: Json }
      comp_select_calculator_grid: {
        Args: { p_grid_id: string | null; p_expected_current: string | null }
        Returns: Json
      }
      comp_create_private_grid: {
        Args: {
          p_mode: string
          p_name: string
          p_effective_date: string
          p_source_grid_id?: string
        }
        Returns: Json
      }
      comp_save_grid_changes: {
        Args: { p_grid_id: string; p_expected_revision: number; p_changes: Json }
        Returns: Json
      }
      comp_delete_private_grid: {
        Args: { p_grid_id: string; p_expected_revision: number }
        Returns: Json
      }
      get_contact_conversation_page: {
        Args: { p_contact_id: string; p_contact_type: string; p_filter?: string; p_cursor?: Json; p_page_size?: number }
        Returns: Json
      }
      get_contact_activity_page: {
        Args: { p_contact_id: string; p_contact_type: string; p_cursor?: Json; p_page_size?: number }
        Returns: Json
      }

      abandon_inbound_routing: {
        Args: {
          p_call_row_id: string
          p_for_agent_id?: string
          p_org_id: string
          p_reason: string
          p_recipient_ids?: string[]
        }
        Returns: Json
      }
      advance_inbound_route_stage: {
        Args: {
          p_attempt_id: string
          p_from_stage: string
          p_org_id: string
          p_patch?: Json
          p_to_stage: string
        }
        Returns: Json
      }
      advance_to_owner_mobile: {
        Args: { p_attempt_id: string; p_call_row_id: string; p_org_id: string }
        Returns: Json
      }
      append_inbound_provider_outcome: {
        Args: { p_attempt_id: string; p_entry: Json; p_org_id: string }
        Returns: Json
      }
      can_access_voicemail: {
        Args: { p_voicemail_id: string }
        Returns: boolean
      }
      converge_inbound_notifications: {
        Args: { p_call_row_id: string }
        Returns: Json
      }
      heartbeat_phone_registration: {
        Args: {
          p_detail?: string
          p_registered: boolean
          p_registration_id: string
          p_seq: number
          p_state: string
        }
        Returns: Json
      }
      is_agent_busy: {
        Args: {
          p_agent_id: string
          p_exclude_call_id?: string
          p_org_id: string
        }
        Returns: boolean
      }
      is_phone_connected: { Args: { p_agent_id: string }; Returns: boolean }
      mark_inbound_missed: {
        Args: {
          p_call_row_id: string
          p_for_agent_id: string
          p_org_id: string
          p_reason: string
          p_recipient_ids: string[]
        }
        Returns: Json
      }
      mark_voicemail_source_deleted: {
        Args: { p_recording_sid: string }
        Returns: Json
      }
      mark_voicemails_purged: { Args: { p_ids: string[] }; Returns: number }
      plan_inbound_route: {
        Args: {
          p_browser_ring_seconds?: number
          p_call_row_id: string
          p_candidate_group_ids: string[]
          p_org_id: string
          p_owner_agent_id: string
          p_owner_source: string
        }
        Returns: Json
      }
      record_inbound_engine_decision: {
        Args: { p_call_row_id: string; p_engine: string; p_org_id: string }
        Returns: Json
      }
      record_inbound_mobile_accept: {
        Args: {
          p_agent_id: string
          p_attempt_id: string
          p_call_row_id: string
          p_child_call_sid: string
          p_digits: string
          p_org_id: string
          p_parent_call_sid?: string
          p_to_number?: string
        }
        Returns: Json
      }
      record_inbound_mobile_bridge: {
        Args: {
          p_agent_id: string
          p_attempt_id: string
          p_call_row_id: string
          p_dial_bridged: boolean
          p_dial_call_duration: number
          p_dial_call_sid: string
          p_dial_call_status: string
          p_org_id: string
          p_parent_call_sid?: string
        }
        Returns: Json
      }
      record_inbound_mobile_leg_end: {
        Args: {
          p_attempt_id: string
          p_call_duration: number
          p_call_status: string
          p_child_call_sid: string
          p_org_id: string
          p_parent_call_sid?: string
        }
        Returns: Json
      }
      record_voicemail_cleanup_failure: {
        Args: { p_error: string; p_recording_sid: string }
        Returns: Json
      }
      set_inbound_group: { Args: { p_ids: string[] }; Returns: Json }
      set_inbound_routing_engine: { Args: { p_engine: string }; Returns: Json }
      sweep_inbound_notifications: { Args: { p_limit?: number }; Returns: Json }
      sweep_inbound_route_attempts: {
        Args: { p_grace?: string; p_limit?: number; p_stale_ringing?: string }
        Returns: Json
      }
      upsert_voicemail_from_recording: {
        Args: {
          p_account_sid?: string
          p_attempt_id: string
          p_call_row_id: string
          p_duration: number
          p_mailbox: string
          p_org_id: string
          p_recording_sid: string
          p_status: string
          p_storage_path: string
        }
        Returns: Json
      }
      voicemails_cleanup_actionable_batch: {
        Args: { p_limit?: number }
        Returns: {
          id: string
          organization_id: string
          provider_account_sid: string
          recording_sid: string
          source_cleanup_attempts: number
        }[]
      }
      voicemails_cleanup_batch: {
        Args: { p_limit?: number }
        Returns: {
          id: string
          organization_id: string
          provider_account_sid: string
          recording_sid: string
          source_cleanup_attempts: number
        }[]
      }
      voicemails_cleanup_blocked_summary: {
        Args: { p_scan_limit?: number }
        Returns: {
          blocked_due: number
          blocked_orgs: number
          blocked_total: number
          oldest_blocked_at: string
          scan_capped: boolean
        }[]
      }
      voicemails_expired_batch: {
        Args: {
          p_limit?: number
          p_listened_cutoff: string
          p_org_id: string
          p_unheard_cutoff: string
        }
        Returns: {
          id: string
          storage_path: string
        }[]
      }
      _contacts_filtered_clients: {
        Args: { p_filters: Json }
        Returns: {
          id: string
          ord: number
        }[]
      }
      _contacts_filtered_leads: {
        Args: { p_filters: Json }
        Returns: {
          id: string
          ord: number
        }[]
      }
      _contacts_filtered_recruits: {
        Args: { p_filters: Json }
        Returns: {
          id: string
          ord: number
        }[]
      }
      _contacts_permission_default: {
        Args: { p_key: string; p_role: string }
        Returns: boolean
      }
      _import_undo_blockers: {
        Args: { p_ids: string[]; p_import_id: string; p_org: string }
        Returns: string[]
      }
      _import_undo_context: {
        Args: { p_import_id: string }
        Returns: Record<string, unknown>
      }
      add_leads_to_campaign: {
        Args: {
          p_campaign_id: string
          p_import_history_id?: string
          p_lead_ids: string[]
        }
        Returns: Json
      }
      advance_campaign_lead: {
        Args: {
          p_campaign_lead_id: string | null
          p_call_id?: string | null
          p_disposition_id?: string | null
          p_callback_due_at?: string | null
          p_callback_note?: string | null
          p_release_lock?: boolean
          p_operation_id?: string
          p_notes?: string
          p_converted_client_id?: string | null
          p_expected_version?: number | null
          p_action?: string
        }
        Returns: Json
      }
      check_dialer_dnc: {
        Args: { p_phone: string; p_campaign_lead_id?: string | null }
        Returns: Json
      }
      get_personal_queue_leads: {
        Args: { p_campaign_id: string; p_limit?: number; p_offset?: number }
        Returns: Json[]
      }
      get_outbound_admission: {
        Args: { p_call_id: string }
        Returns: Json
      }
      admit_twilio_outbound: {
        Args: { p_call_id: string; p_identity: string; p_to: string; p_caller_id: string; p_parent_sid: string }
        Returns: Json
      }
      force_release_campaign_lead_lock: {
        Args: { p_campaign_lead_id: string }
        Returns: undefined
      }
      analyze_system_db: { Args: never; Returns: Json }
      calls_expired_recording_batch: {
        Args: { p_cutoff: string; p_limit?: number; p_organization_id: string }
        Returns: {
          id: string
          recording_storage_path: string
        }[]
      }
      can_edit_campaign_settings: {
        Args: { p_campaign_id: string }
        Returns: boolean
      }
      claim_inbound_call: {
        Args: {
          p_call_row_id: string
          p_child_call_sid: string
          p_parent_call_sid: string
          p_user_id: string
        }
        Returns: Json
      }
      claim_lead: {
        Args: {
          p_campaign_id: string
          p_campaign_lead_id: string
          p_lead_id: string
        }
        Returns: undefined
      }
      compute_hierarchy_path: {
        Args: { target_user_id: string }
        Returns: unknown
      }
      contacts_client_ids_matching: {
        Args: { p_filters: Json }
        Returns: {
          id: string
          ord: number
        }[]
      }
      contacts_lead_ids_matching: {
        Args: { p_filters: Json }
        Returns: {
          id: string
          ord: number
        }[]
      }
      contacts_recruit_ids_matching: {
        Args: { p_filters: Json }
        Returns: {
          id: string
          ord: number
        }[]
      }
      create_client_with_sale: {
        Args: { p_request_id: string; p_expected_org: string; p_client: Json; p_record_sale: boolean }
        Returns: Json
      }
      notify_win: {
        Args: { p_win_id: string }
        Returns: number
      }
      convert_lead_to_client_with_sales: {
        Args: { p_lead_id: string; p_expected_org: string; p_client: Json; p_campaign_id?: string | null }
        Returns: Json
      }
      // Phase 2A policy commission tracking (unapplied; local build only).
      record_client_policy_handoff: {
        Args: {
          p_client_id: string
          p_commission?: Json
          p_policy: Json
          p_primary?: boolean
          p_request_id: string
        }
        Returns: Json
      }
      create_client_with_sale_handoff: {
        Args: {
          p_client: Json
          p_commission?: Json
          p_expected_org: string
          p_record_sale: boolean
          p_request_id: string
        }
        Returns: Json
      }
      convert_lead_to_client_with_sales_handoff: {
        Args: {
          p_campaign_id?: string
          p_client: Json
          p_commission?: Json
          p_expected_org: string
          p_lead_id: string
          p_request_id: string
        }
        Returns: Json
      }
      update_client_with_policy_sale_handoff: {
        Args: {
          p_client_id: string
          p_commission?: Json
          p_patch: Json
          p_request_id: string
        }
        Returns: Json
      }
      get_policy_sale_operation_status: {
        Args: {
          p_kind: string
          p_lead_id?: string
          p_request_id: string
          p_sale_args?: Json
        }
        Returns: Json
      }
      get_client_policy_commissions: {
        Args: { p_client_id: string }
        Returns: Json
      }
      confirm_policy_commission_capture: {
        Args: { p_capture_id: string; p_request_id: string }
        Returns: Json
      }
      dismiss_policy_commission_capture: {
        Args: { p_capture_id: string; p_reason: string; p_request_id: string }
        Returns: Json
      }
      record_policy_commission_estimate_later: {
        Args: {
          p_expected_revision?: number
          p_inputs: Json
          p_policy_id: string
          p_reason?: string
          p_replace_estimate_id?: string
          p_request_id: string
        }
        Returns: Json
      }
      set_policy_commission_schedule_basis: {
        Args: {
          p_estimate_id: string
          p_expected_revision: number
          p_request_id: string
          p_source: string
          p_start_on: string
        }
        Returns: Json
      }
      set_policy_commission_installment_timing: {
        Args: {
          p_expected_on: string
          p_expected_revision: number
          p_installment_id: string
          p_precision: string
          p_request_id: string
        }
        Returns: Json
      }
      set_policy_commission_hold: {
        Args: {
          p_estimate_id: string
          p_expected_revision: number
          p_on_hold: boolean
          p_reason: string
          p_request_id: string
        }
        Returns: Json
      }
      record_policy_commission_receipt: {
        Args: {
          p_amount_cents: number
          p_installment_id: string
          p_received_on: string
          p_reference?: string
          p_request_id: string
        }
        Returns: Json
      }
      void_policy_commission_receipt: {
        Args: {
          p_expected_revision: number
          p_reason: string
          p_receipt_id: string
          p_replacement?: Json
          p_request_id: string
        }
        Returns: Json
      }
      get_my_commission_overview: {
        Args: { p_from?: string; p_period?: string; p_to?: string }
        Returns: Json
      }
      get_my_commission_installments: {
        Args: {
          p_carrier?: string
          p_from?: string
          p_kind?: string
          p_limit?: number
          p_offset?: number
          p_period?: string
          p_scope?: string
          p_status?: string
          p_to?: string
        }
        Returns: Json
      }
      get_my_commission_receipts: {
        Args: {
          p_from?: string
          p_include_voided?: boolean
          p_limit?: number
          p_offset?: number
          p_period?: string
          p_to?: string
        }
        Returns: Json
      }
      get_my_commission_policies: {
        Args: {
          p_carrier?: string
          p_limit?: number
          p_offset?: number
          p_setup?: string
        }
        Returns: Json
      }
      get_my_policy_commission: {
        Args: { p_policy_id: string }
        Returns: Json
      }
      get_my_commission_breakdown: {
        Args: { p_from?: string; p_period?: string; p_to?: string }
        Returns: Json
      }
      get_my_commission_policy_list: {
        Args: {
          p_carrier?: string
          p_carrier_unknown?: boolean
          p_category?: string
          p_from?: string
          p_limit?: number
          p_offset?: number
          p_period?: string
          p_setup?: string
          p_to?: string
        }
        Returns: Json
      }
      get_my_commission_receipt_list: {
        Args: {
          p_carrier?: string
          p_carrier_unknown?: boolean
          p_from?: string
          p_include_voided?: boolean
          p_limit?: number
          p_offset?: number
          p_period?: string
          p_to?: string
        }
        Returns: Json
      }
      get_my_commission_goal: {
        Args: { p_month: string }
        Returns: Json
      }
      set_my_commission_goal: {
        Args: { p_month: string; p_target_cents: number }
        Returns: Json
      }
      clear_my_commission_goal: {
        Args: { p_month: string }
        Returns: Json
      }
      convert_lead_to_client_atomic: {
        Args: { p_client: Json; p_lead_id: string }
        Returns: Json
      }
      create_agency_group: {
        Args: { p_name: string }
        Returns: {
          id: string
          name: string
        }[]
      }
      custom_access_token_hook: { Args: { event: Json }; Returns: Json }
      delete_contact: {
        Args: { p_contact_id: string; p_contact_type: string }
        Returns: Json
      }
      end_dialer_session: { Args: { p_session_id: string }; Returns: Json }
      fetch_and_lock_next_lead: {
        Args: { p_campaign_id: string; p_filters?: Json }
        Returns: {
          age: number | null
          call_attempts: number | null
          callback_agent_id: string | null
          callback_due_at: string | null
          callback_note: string | null
          campaign_id: string
          claimed_at: string | null
          claimed_by: string | null
          created_at: string | null
          disposition: string | null
          email: string | null
          first_name: string | null
          id: string
          import_history_id: string | null
          last_advance_call_id: string | null
          last_called_at: string | null
          last_name: string | null
          lead_id: string | null
          locked_at: string | null
          locked_by: string | null
          organization_id: string | null
          phone: string | null
          retry_eligible_at: string | null
          scheduled_callback_at: string | null
          sort_order: number | null
          source: string | null
          state: string | null
          status: string | null
          updated_at: string | null
          user_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "campaign_leads"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      finalize_contact_import: { Args: { p_import_id: string }; Returns: Json }
      finalize_inbound_call_terminal: {
        Args: {
          p_call_row_id: string
          p_external_answer?: boolean
          p_mark_missed: boolean
          p_org_id: string
          p_status: string
        }
        Returns: Json
      }
      find_last_agent_for_inbound: {
        Args: { p_contact_id: string; p_last10: string; p_org_id: string }
        Returns: string
      }
      get_active_workflows_for_trigger: {
        Args: {
          p_org_id: string
          p_trigger_key?: string
          p_trigger_type: string
        }
        Returns: {
          created_at: string
          created_by: string | null
          description: string | null
          folder_id: string | null
          id: string
          name: string
          organization_id: string
          status: string
          trigger_config: Json
          trigger_type: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "workflows"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_agency_group_leaderboard: {
        Args: { p_group_id: string; p_period?: string }
        Returns: {
          agent_avatar_url: string
          agent_first_name: string
          agent_id: string
          agent_last_name: string
          appointments_set: number
          calls_made: number
          organization_id: string
          organization_name: string
          policies_sold: number
          talk_time_seconds: number
        }[]
      }
      get_campaign_card_stats: {
        Args: { p_campaign_ids?: string[] }
        Returns: {
          called_leads: number
          campaign_id: string
          contacted_leads: number
          converted_leads: number
          policies_sold: number
          total_leads: number
        }[]
      }
      get_campaign_last_dialed: {
        Args: never
        Returns: {
          campaign_id: string
          last_dialed_at: string
        }[]
      }
      get_contact_scope_agents: {
        Args: never
        Returns: {
          first_name: string
          id: string
          last_name: string
        }[]
      }
      get_contacts_lead_kanban: {
        Args: { p_filters: Json; p_per_column?: number }
        Returns: Json
      }
      get_contacts_recruit_kanban: {
        Args: { p_filters: Json; p_per_column?: number }
        Returns: Json
      }
      get_enterprise_queue_leads: {
        Args: {
          p_campaign_id: string
          p_limit: number
          p_offset: number
          p_org_id: string
        }
        Returns: {
          age: number | null
          call_attempts: number | null
          callback_agent_id: string | null
          callback_due_at: string | null
          callback_note: string | null
          campaign_id: string
          claimed_at: string | null
          claimed_by: string | null
          created_at: string | null
          disposition: string | null
          email: string | null
          first_name: string | null
          id: string
          import_history_id: string | null
          last_advance_call_id: string | null
          last_called_at: string | null
          last_name: string | null
          lead_id: string | null
          locked_at: string | null
          locked_by: string | null
          organization_id: string | null
          phone: string | null
          retry_eligible_at: string | null
          scheduled_callback_at: string | null
          sort_order: number | null
          source: string | null
          state: string | null
          status: string | null
          updated_at: string | null
          user_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "campaign_leads"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_answered_call_contact: {
        Args: { p_call_row_id: string; p_organization_id: string; p_expected_agent: string }
        Returns: Json
      }
      get_inbound_call_identity: {
        Args: { p_call_row_id: string }
        Returns: Json
      }
      get_invitation_by_token_rpc: {
        Args: { invite_token: string }
        Returns: {
          email: string | null
          first_name: string | null
          last_name: string | null
          role: string | null
          org_name: string | null
          status: string
          expires_at: string | null
        }[]
      }
      manage_team_invitations: {
        Args: { p_context: Json; p_revision: number; p_action: string; p_id: string | null; p_request: string | null; p_details: Json }
        Returns: Json
      }
      finish_team_invitation_mail: {
        Args: { p_id: string; p_lease: string; p_delivery: string; p_provider_id: string | null }
        Returns: boolean
      }
      get_lead_sources_with_usage: {
        Args: never
        Returns: {
          active: boolean
          color: string
          created_at: string
          id: string
          name: string
          organization_id: string
          real_usage_count: number
          sort_order: number
          updated_at: string
          usage_count: number
        }[]
      }
      get_next_queue_lead: {
        Args: { p_campaign_id: string; p_filters?: Json }
        Returns: {
          age: number | null
          call_attempts: number | null
          callback_agent_id: string | null
          callback_due_at: string | null
          callback_note: string | null
          campaign_id: string
          claimed_at: string | null
          claimed_by: string | null
          created_at: string | null
          disposition: string | null
          email: string | null
          first_name: string | null
          id: string
          import_history_id: string | null
          last_advance_call_id: string | null
          last_called_at: string | null
          last_name: string | null
          lead_id: string | null
          locked_at: string | null
          locked_by: string | null
          organization_id: string | null
          phone: string | null
          retry_eligible_at: string | null
          scheduled_callback_at: string | null
          sort_order: number | null
          source: string | null
          state: string | null
          status: string | null
          updated_at: string | null
          user_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "campaign_leads"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_org_id: { Args: never; Returns: string }
      get_org_leaderboard_stats: {
        Args: { p_end: string; p_start: string }
        Returns: {
          agent_id: string
          annualized_premium: number
          appointments_set: number
          avatar_url: string
          calls_made: number
          first_name: string
          last_name: string
          policies_sold: number
          recent_wins_7d: number
          talk_time_seconds: number
        }[]
      }
      get_queue_metrics: {
        Args: { p_campaign_id: string }
        Returns: {
          active_agents: number
          available_leads: number
          callback_waiting_leads: number
          eligible_leads: number
          locked_leads: number
          next_eligible_at: string
          retry_blocked_leads: number
          suppressed_for_current_agent: number
          total_leads: number
        }[]
      }
      get_trusted_today_dialer_stats: {
        Args: { p_campaign_id: string; p_end: string; p_start: string }
        Returns: {
          active_session_id: string
          active_session_started_at: string
          calls_made: number
          closed_session_duration_seconds: number
          contacted_calls: number
          policies_sold: number
          session_duration_seconds: number
          total_talk_seconds: number
        }[]
      }
      get_twilio_subaccount_token: {
        Args: { p_org_id: string }
        Returns: string
      }
      get_user_org: { Args: never; Returns: string }
      get_user_org_id: { Args: never; Returns: string }
      get_user_role: { Args: never; Returns: string }
      get_user_team_id: { Args: never; Returns: string }
      conversation_inbox_revision: {
        Args: { p_actor: string; p_viewer: string; p_org: string; p_role: string }
        Returns: string | null
      }
      conversation_access_revision: {
        Args: { p_actor: string; p_viewer: string; p_org: string; p_role: string }
        Returns: string | null
      }
      global_search: {
        Args: { search_query: string }
        Returns: {
          id: string
          match_field: string
          relevance: number
          result_type: string
          subtitle: string
          title: string
        }[]
      }
      has_contacts_permission: { Args: { p_key: string }; Returns: boolean }
      heartbeat_dialer_session: {
        Args: { p_session_id: string }
        Returns: Json
      }
      increment_dialer_stats: {
        Args: {
          p_agent_id: string
          p_amd_skipped?: number
          p_calls_connected?: number
          p_calls_made?: number
          p_policies_sold?: number
          p_session_duration_seconds?: number
          p_session_started_at?: string
          p_total_talk_seconds?: number
        }
        Returns: undefined
      }
      increment_phone_number_daily_usage: {
        Args: { p_phone_e164: string }
        Returns: undefined
      }
      ingest_inbound_call: {
        Args: {
          p_auto_create: boolean
          p_from_number: string
          p_org_id: string
          p_to_number: string
          p_twilio_call_sid: string
        }
        Returns: Json
      }
      is_admin: { Args: never; Returns: boolean }
      is_agency_group_peer_organization: {
        Args: { p_org_id: string }
        Returns: boolean
      }
      is_ancestor_of: {
        Args: { ancestor_id: string; descendant_id: string }
        Returns: boolean
      }
      is_org_member_of_agency_group: {
        Args: { p_agency_group_id: string; p_statuses?: string[] }
        Returns: boolean
      }
      is_platform_admin: { Args: never; Returns: boolean }
      is_super_admin: { Args: never; Returns: boolean }
      is_team_leader: { Args: never; Returns: boolean }
      list_unrestricted_users: {
        Args: never
        Returns: {
          auto_dial_preference: boolean | null
          availability_status: string
          avatar_url: string | null
          billing_type: string | null
          carriers: Json | null
          commission_level: string | null
          created_at: string
          email: string
          email_notifications_enabled: boolean | null
          first_name: string
          hierarchy_path: unknown
          id: string
          is_super_admin: boolean | null
          last_login_at: string | null
          last_name: string
          licensed_states: Json | null
          local_presence_enabled: boolean | null
          monthly_appointment_goal: number | null
          monthly_call_goal: number | null
          monthly_policies_goal: number | null
          monthly_premium_goal: number | null
          monthly_talk_time_goal: number | null
          npn: string | null
          onboarding_complete: boolean
          organization_id: string | null
          phone: string | null
          platform_role: string | null
          push_notifications_enabled: boolean | null
          resident_state: string | null
          role: string
          sms_notifications_enabled: boolean | null
          status: string
          team_id: string | null
          theme_preference: string
          timezone: string | null
          twilio_client_identity: string | null
          updated_at: string
          upline_id: string | null
          weekly_appointment_goal: number | null
          weekly_appointments_goal: number | null
          win_sound_enabled: boolean | null
        }[]
        SetofOptions: {
          from: "*"
          to: "profiles"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      log_control_center_runtime_event: {
        Args: {
          p_component_name: string
          p_event_key: string
          p_event_type: string
          p_message: string
          p_metadata: Json
          p_route: string
          p_severity: string
          p_source: string
          p_stack: string
          p_title: string
        }
        Returns: string
      }
      normalize_us_state: { Args: { p_raw: string }; Returns: string }
      peek_inbound_call_identity: {
        Args: { p_provider_session_id?: string; p_twilio_call_sid?: string }
        Returns: Json
      }
      phone_last10: { Args: { p: string }; Returns: string }
      preview_contact_import_undo: {
        Args: { p_import_id: string }
        Returns: Json
      }
      reassign_and_delete_lead_source: {
        Args: { p_new_source_id: string; p_source_id: string }
        Returns: number
      }
      release_all_agent_locks: {
        Args: { p_campaign_id: string }
        Returns: undefined
      }
      release_lead_lock: {
        Args: { p_campaign_lead_id: string }
        Returns: undefined
      }
      rename_lead_source: {
        Args: { p_color?: string; p_new_name: string; p_source_id: string }
        Returns: {
          color: string
          new_name: string
          reassigned_count: number
          source_id: string
        }[]
      }
      renew_lead_lock: {
        Args: { p_campaign_lead_id: string }
        Returns: boolean
      }
      resolve_inbound_caller_display_name: {
        Args: { p_caller_phone: string }
        Returns: string
      }
      rpc_report_call_summary: {
        Args: {
          p_agent_id?: string
          p_end_date: string
          p_org_id: string
          p_start_date: string
        }
        Returns: Json
      }
      rpc_report_call_volume_timeseries: {
        Args: {
          p_agent_id?: string
          p_end_date: string
          p_org_id: string
          p_start_date: string
        }
        Returns: Json
      }
      rpc_report_campaign_performance: {
        Args: {
          p_agent_id?: string
          p_end_date: string
          p_org_id: string
          p_start_date: string
        }
        Returns: Json
      }
      rpc_report_disposition_breakdown: {
        Args: {
          p_agent_id?: string
          p_end_date: string
          p_org_id: string
          p_start_date: string
        }
        Returns: Json
      }
      search_contacts_clients: { Args: { p_filters: Json }; Returns: Json }
      search_contacts_leads: { Args: { p_filters: Json }; Returns: Json }
      search_contacts_recruits: { Args: { p_filters: Json }; Returns: Json }
      seed_default_appointment_types: {
        Args: { p_organization_id: string }
        Returns: undefined
      }
      seed_default_lead_sources: {
        Args: { p_organization_id: string }
        Returns: undefined
      }
      seed_default_pipeline_stages: {
        Args: { p_organization_id: string }
        Returns: undefined
      }
      set_claim: {
        Args: { claim: string; uid: string; value: Json }
        Returns: string
      }
      set_twilio_subaccount_token: {
        Args: { p_org_id: string; p_token: string }
        Returns: string
      }
      show_limit: { Args: never; Returns: number }
      show_trgm: { Args: { "": string }; Returns: string[] }
      start_dialer_session: { Args: { p_campaign_id?: string }; Returns: Json }
      storage_agency_group_resource_member_ok: {
        Args: { p_object_name: string }
        Returns: boolean
      }
      super_admin_all_users: { Args: never; Returns: Json }
      super_admin_dashboard_snapshot: { Args: never; Returns: Json }
      super_admin_organization_detail: {
        Args: { p_organization_id: string }
        Returns: Json
      }
      super_admin_own_org: { Args: { row_org: string }; Returns: boolean }
      super_admin_update_organization_status: {
        Args: { p_organization_id: string; p_status: string }
        Returns: undefined
      }
      super_admin_update_user: {
        Args: { p_role?: string; p_status?: string; p_user_id: string }
        Returns: undefined
      }
      text2ltree: { Args: { "": string }; Returns: unknown }
      undo_contact_import: { Args: { p_import_id: string }; Returns: Json }
      update_campaign_settings: {
        Args: {
          p_auto_dial_enabled: boolean
          p_calling_hours_end: string
          p_calling_hours_start: string
          p_campaign_id: string
          p_local_presence_enabled: boolean
          p_max_attempts: number
          p_require_licensed_state_access: boolean
          p_retry_interval_hours: number
          p_retry_interval_minutes: number
          p_ring_timeout_seconds: number
          p_settings_edit_policy: string
        }
        Returns: {
          assigned_agent_ids: Json | null
          auto_dial_enabled: boolean | null
          calling_hours_end: string | null
          calling_hours_start: string | null
          created_at: string | null
          created_by: string | null
          description: string | null
          id: string
          leads_called: number
          leads_contacted: number | null
          leads_converted: number | null
          local_presence_enabled: boolean | null
          max_attempts: number | null
          name: string
          number_group_id: string | null
          organization_id: string | null
          queue_filters: Json
          require_licensed_state_access: boolean
          retry_interval_hours: number | null
          retry_interval_minutes: number
          ring_timeout_seconds: number | null
          settings_edit_policy: string
          status: string
          tags: Json | null
          total_leads: number | null
          type: string
          updated_at: string | null
          user_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "campaigns"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      wipe_organization_operational_data: {
        Args: { p_org_id: string }
        Returns: Json
      }
      workflow_dispatch_event: {
        Args: {
          p_contact_id: string
          p_contact_type: string
          p_metadata: Json
          p_org_id: string
          p_trigger_key: string
          p_trigger_type: string
        }
        Returns: undefined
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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
