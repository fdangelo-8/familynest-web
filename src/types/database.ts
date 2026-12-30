export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      app_release_highlights: {
        Row: {
          created_at: string;
          credit_topic: string | null;
          icon: string;
          id: string;
          line: string;
          position: number;
          proposal_id: string | null;
          release_id: string;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          credit_topic?: string | null;
          icon: string;
          id?: string;
          line: string;
          position: number;
          proposal_id?: string | null;
          release_id: string;
          title: string;
        };
        Update: {
          created_at?: string;
          credit_topic?: string | null;
          icon?: string;
          id?: string;
          line?: string;
          position?: number;
          proposal_id?: string | null;
          release_id?: string;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: "app_release_highlights_proposal_id_fkey";
            columns: ["proposal_id"];
            isOneToOne: false;
            referencedRelation: "feature_proposals";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "app_release_highlights_release_id_fkey";
            columns: ["release_id"];
            isOneToOne: false;
            referencedRelation: "app_releases";
            referencedColumns: ["id"];
          },
        ];
      };
      app_releases: {
        Row: {
          body: string;
          created_at: string;
          headline: string;
          id: string;
          kind: Database["public"]["Enums"]["release_kind"];
          proposal_id: string | null;
          published_at: string;
          title: string;
          try_path: string | null;
        };
        ComputedFields: never;
        Insert: {
          body: string;
          created_at?: string;
          headline: string;
          id?: string;
          kind: Database["public"]["Enums"]["release_kind"];
          proposal_id?: string | null;
          published_at: string;
          title: string;
          try_path?: string | null;
        };
        Update: {
          body?: string;
          created_at?: string;
          headline?: string;
          id?: string;
          kind?: Database["public"]["Enums"]["release_kind"];
          proposal_id?: string | null;
          published_at?: string;
          title?: string;
          try_path?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "app_releases_proposal_id_fkey";
            columns: ["proposal_id"];
            isOneToOne: false;
            referencedRelation: "feature_proposals";
            referencedColumns: ["id"];
          },
        ];
      };
      balance_area_owners: {
        Row: {
          area: Database["public"]["Enums"]["balance_area"];
          created_at: string;
          household_id: string;
          id: string;
          member_id: string;
        };
        ComputedFields: never;
        Insert: {
          area: Database["public"]["Enums"]["balance_area"];
          created_at?: string;
          household_id: string;
          id?: string;
          member_id: string;
        };
        Update: {
          area?: Database["public"]["Enums"]["balance_area"];
          created_at?: string;
          household_id?: string;
          id?: string;
          member_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "balance_area_owners_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "balance_area_owners_member_fkey";
            columns: ["member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
        ];
      };
      balance_consents: {
        Row: {
          created_at: string;
          household_id: string;
          id: string;
          member_id: string;
          not_now_at: string | null;
          not_now_count: number;
          said_yes_at: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          household_id: string;
          id?: string;
          member_id: string;
          not_now_at?: string | null;
          not_now_count?: number;
          said_yes_at?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          household_id?: string;
          id?: string;
          member_id?: string;
          not_now_at?: string | null;
          not_now_count?: number;
          said_yes_at?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "balance_consents_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "balance_consents_member_fkey";
            columns: ["member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
        ];
      };
      calendar_accounts: {
        Row: {
          connected_at: string;
          created_at: string;
          credentials_ciphertext: string;
          email: string;
          failing_since: string | null;
          household_id: string;
          id: string;
          is_fake: boolean;
          last_synced_at: string | null;
          member_id: string;
          member_kind: Database["public"]["Enums"]["member_kind"];
          provider: Database["public"]["Enums"]["calendar_provider"];
          provider_account_id: string;
          status: Database["public"]["Enums"]["calendar_account_status"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          connected_at?: string;
          created_at?: string;
          credentials_ciphertext: string;
          email: string;
          failing_since?: string | null;
          household_id: string;
          id?: string;
          is_fake?: boolean;
          last_synced_at?: string | null;
          member_id: string;
          member_kind?: Database["public"]["Enums"]["member_kind"];
          provider: Database["public"]["Enums"]["calendar_provider"];
          provider_account_id: string;
          status?: Database["public"]["Enums"]["calendar_account_status"];
          updated_at?: string;
        };
        Update: {
          connected_at?: string;
          created_at?: string;
          credentials_ciphertext?: string;
          email?: string;
          failing_since?: string | null;
          household_id?: string;
          id?: string;
          is_fake?: boolean;
          last_synced_at?: string | null;
          member_id?: string;
          member_kind?: Database["public"]["Enums"]["member_kind"];
          provider?: Database["public"]["Enums"]["calendar_provider"];
          provider_account_id?: string;
          status?: Database["public"]["Enums"]["calendar_account_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "calendar_accounts_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "calendar_accounts_member_fkey";
            columns: ["member_id", "household_id", "member_kind"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id", "kind"];
          },
        ];
      };
      calendar_credential_revocations: {
        Row: {
          created_at: string;
          credentials_ciphertext: string;
          id: string;
          is_fake: boolean;
          provider: Database["public"]["Enums"]["calendar_provider"];
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          credentials_ciphertext: string;
          id?: string;
          is_fake: boolean;
          provider: Database["public"]["Enums"]["calendar_provider"];
        };
        Update: {
          created_at?: string;
          credentials_ciphertext?: string;
          id?: string;
          is_fake?: boolean;
          provider?: Database["public"]["Enums"]["calendar_provider"];
        };
        Relationships: [];
      };
      calendar_link_attempts: {
        Row: {
          created_at: string;
          household_id: string;
          id: string;
          member_id: string;
          member_kind: Database["public"]["Enums"]["member_kind"];
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          household_id: string;
          id?: string;
          member_id: string;
          member_kind?: Database["public"]["Enums"]["member_kind"];
        };
        Update: {
          created_at?: string;
          household_id?: string;
          id?: string;
          member_id?: string;
          member_kind?: Database["public"]["Enums"]["member_kind"];
        };
        Relationships: [
          {
            foreignKeyName: "calendar_link_attempts_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "calendar_link_attempts_member_fkey";
            columns: ["member_id", "household_id", "member_kind"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id", "kind"];
          },
        ];
      };
      calendar_outbox: {
        Row: {
          action: Database["public"]["Enums"]["calendar_outbox_action"];
          attempts: number;
          calendar_id: string;
          changed_while_claimed: boolean;
          claim_token: string | null;
          claimed_until: string | null;
          created_at: string;
          event_id: string | null;
          household_id: string;
          id: string;
          next_attempt_at: string;
          provider_event_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          action: Database["public"]["Enums"]["calendar_outbox_action"];
          attempts?: number;
          calendar_id: string;
          changed_while_claimed?: boolean;
          claim_token?: string | null;
          claimed_until?: string | null;
          created_at?: string;
          event_id?: string | null;
          household_id: string;
          id?: string;
          next_attempt_at?: string;
          provider_event_id?: string | null;
        };
        Update: {
          action?: Database["public"]["Enums"]["calendar_outbox_action"];
          attempts?: number;
          calendar_id?: string;
          changed_while_claimed?: boolean;
          claim_token?: string | null;
          claimed_until?: string | null;
          created_at?: string;
          event_id?: string | null;
          household_id?: string;
          id?: string;
          next_attempt_at?: string;
          provider_event_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "calendar_outbox_calendar_fkey";
            columns: ["calendar_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "external_calendars";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "calendar_outbox_event_fkey";
            columns: ["event_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "calendar_outbox_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
        ];
      };
      challenge_participants: {
        Row: {
          challenge_id: string;
          created_at: string;
          household_id: string;
          member_id: string;
          response: Database["public"]["Enums"]["challenge_response"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          challenge_id: string;
          created_at?: string;
          household_id: string;
          member_id: string;
          response?: Database["public"]["Enums"]["challenge_response"];
          updated_at?: string;
        };
        Update: {
          challenge_id?: string;
          created_at?: string;
          household_id?: string;
          member_id?: string;
          response?: Database["public"]["Enums"]["challenge_response"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "challenge_participants_challenge_fkey";
            columns: ["challenge_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "challenges";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "challenge_participants_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "challenge_participants_member_fkey";
            columns: ["member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
        ];
      };
      challenge_step_requests: {
        Row: {
          challenge_id: string;
          client_request_id: string;
          created_at: string;
          household_id: string;
        };
        ComputedFields: never;
        Insert: {
          challenge_id: string;
          client_request_id: string;
          created_at?: string;
          household_id: string;
        };
        Update: {
          challenge_id?: string;
          client_request_id?: string;
          created_at?: string;
          household_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "challenge_step_requests_challenge_fkey";
            columns: ["challenge_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "challenges";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "challenge_step_requests_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
        ];
      };
      challenges: {
        Row: {
          created_at: string;
          ended_at: string | null;
          ends_on: string;
          household_id: string;
          icon: string;
          id: string;
          last_step_at: string | null;
          progress_count: number;
          proposed_by_member_id: string | null;
          status: Database["public"]["Enums"]["challenge_status"];
          target_count: number | null;
          template_key: string | null;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          ended_at?: string | null;
          ends_on: string;
          household_id: string;
          icon: string;
          id?: string;
          last_step_at?: string | null;
          progress_count?: number;
          proposed_by_member_id?: string | null;
          status?: Database["public"]["Enums"]["challenge_status"];
          target_count?: number | null;
          template_key?: string | null;
          title: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          ended_at?: string | null;
          ends_on?: string;
          household_id?: string;
          icon?: string;
          id?: string;
          last_step_at?: string | null;
          progress_count?: number;
          proposed_by_member_id?: string | null;
          status?: Database["public"]["Enums"]["challenge_status"];
          target_count?: number | null;
          template_key?: string | null;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "challenges_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "challenges_proposed_by_fkey";
            columns: ["proposed_by_member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
        ];
      };
      child_profiles: {
        Row: {
          clothing_size: string | null;
          created_at: string;
          household_id: string;
          id: string;
          member_id: string;
          member_kind: Database["public"]["Enums"]["member_kind"];
          notes: string | null;
          pajama_size: string | null;
          school_class: string | null;
          school_days: number[];
          school_ends_at: string | null;
          school_name: string | null;
          school_note: string | null;
          school_region: Database["public"]["Enums"]["school_region"] | null;
          school_starts_at: string | null;
          shoe_size: string | null;
          sizes_updated_at: string | null;
          sizes_updated_by_member_id: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          clothing_size?: string | null;
          created_at?: string;
          household_id?: string;
          id?: string;
          member_id: string;
          member_kind?: Database["public"]["Enums"]["member_kind"];
          notes?: string | null;
          pajama_size?: string | null;
          school_class?: string | null;
          school_days?: number[];
          school_ends_at?: string | null;
          school_name?: string | null;
          school_note?: string | null;
          school_region?: Database["public"]["Enums"]["school_region"] | null;
          school_starts_at?: string | null;
          shoe_size?: string | null;
          sizes_updated_at?: string | null;
          sizes_updated_by_member_id?: string | null;
          updated_at?: string;
        };
        Update: {
          clothing_size?: string | null;
          created_at?: string;
          household_id?: string;
          id?: string;
          member_id?: string;
          member_kind?: Database["public"]["Enums"]["member_kind"];
          notes?: string | null;
          pajama_size?: string | null;
          school_class?: string | null;
          school_days?: number[];
          school_ends_at?: string | null;
          school_name?: string | null;
          school_note?: string | null;
          school_region?: Database["public"]["Enums"]["school_region"] | null;
          school_starts_at?: string | null;
          shoe_size?: string | null;
          sizes_updated_at?: string | null;
          sizes_updated_by_member_id?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "child_profiles_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "child_profiles_member_fkey";
            columns: ["member_id", "household_id", "member_kind"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id", "kind"];
          },
          {
            foreignKeyName: "child_profiles_sizes_updated_by_fkey";
            columns: ["sizes_updated_by_member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
        ];
      };
      child_school_day_times: {
        Row: {
          created_at: string;
          ends_at: string;
          household_id: string;
          id: string;
          member_id: string;
          member_kind: Database["public"]["Enums"]["member_kind"];
          starts_at: string;
          weekday: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          ends_at: string;
          household_id?: string;
          id?: string;
          member_id: string;
          member_kind?: Database["public"]["Enums"]["member_kind"];
          starts_at: string;
          weekday: number;
        };
        Update: {
          created_at?: string;
          ends_at?: string;
          household_id?: string;
          id?: string;
          member_id?: string;
          member_kind?: Database["public"]["Enums"]["member_kind"];
          starts_at?: string;
          weekday?: number;
        };
        Relationships: [
          {
            foreignKeyName: "child_school_day_times_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "child_school_day_times_member_fkey";
            columns: ["member_id", "household_id", "member_kind"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id", "kind"];
          },
        ];
      };
      consent_records: {
        Row: {
          created_at: string;
          granted: boolean;
          id: string;
          kind: Database["public"]["Enums"]["consent_kind"];
          privacy_version_id: string | null;
          source: Database["public"]["Enums"]["consent_source"];
          terms_version_id: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          granted: boolean;
          id?: string;
          kind: Database["public"]["Enums"]["consent_kind"];
          privacy_version_id?: string | null;
          source: Database["public"]["Enums"]["consent_source"];
          terms_version_id?: string | null;
          user_id: string;
        };
        Update: {
          created_at?: string;
          granted?: boolean;
          id?: string;
          kind?: Database["public"]["Enums"]["consent_kind"];
          privacy_version_id?: string | null;
          source?: Database["public"]["Enums"]["consent_source"];
          terms_version_id?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "consent_records_privacy_version_id_fkey";
            columns: ["privacy_version_id"];
            isOneToOne: false;
            referencedRelation: "legal_document_versions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "consent_records_terms_version_id_fkey";
            columns: ["terms_version_id"];
            isOneToOne: false;
            referencedRelation: "legal_document_versions";
            referencedColumns: ["id"];
          },
        ];
      };
      contacts: {
        Row: {
          category: Database["public"]["Enums"]["contact_category"];
          created_at: string;
          created_by_member_id: string | null;
          email: string | null;
          for_member_id: string | null;
          for_member_kind: Database["public"]["Enums"]["member_kind"];
          household_id: string;
          id: string;
          name: string;
          note: string | null;
          phone: string | null;
          role: string | null;
          teacher_order: number | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          category: Database["public"]["Enums"]["contact_category"];
          created_at?: string;
          created_by_member_id?: string | null;
          email?: string | null;
          for_member_id?: string | null;
          for_member_kind?: Database["public"]["Enums"]["member_kind"];
          household_id?: string;
          id?: string;
          name: string;
          note?: string | null;
          phone?: string | null;
          role?: string | null;
          teacher_order?: number | null;
          updated_at?: string;
        };
        Update: {
          category?: Database["public"]["Enums"]["contact_category"];
          created_at?: string;
          created_by_member_id?: string | null;
          email?: string | null;
          for_member_id?: string | null;
          for_member_kind?: Database["public"]["Enums"]["member_kind"];
          household_id?: string;
          id?: string;
          name?: string;
          note?: string | null;
          phone?: string | null;
          role?: string | null;
          teacher_order?: number | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "contacts_created_by_fkey";
            columns: ["created_by_member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "contacts_for_member_fkey";
            columns: ["for_member_id", "household_id", "for_member_kind"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id", "kind"];
          },
          {
            foreignKeyName: "contacts_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
        ];
      };
      data_exports: {
        Row: {
          created_at: string;
          expires_at: string | null;
          id: string;
          ready_at: string | null;
          requested_at: string;
          size_bytes: number | null;
          status: Database["public"]["Enums"]["data_export_status"];
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          expires_at?: string | null;
          id?: string;
          ready_at?: string | null;
          requested_at?: string;
          size_bytes?: number | null;
          status?: Database["public"]["Enums"]["data_export_status"];
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          expires_at?: string | null;
          id?: string;
          ready_at?: string | null;
          requested_at?: string;
          size_bytes?: number | null;
          status?: Database["public"]["Enums"]["data_export_status"];
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      deadline_assignees: {
        Row: {
          created_at: string;
          deadline_id: string;
          household_id: string;
          member_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          deadline_id: string;
          household_id?: string;
          member_id: string;
        };
        Update: {
          created_at?: string;
          deadline_id?: string;
          household_id?: string;
          member_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "deadline_assignees_deadline_fkey";
            columns: ["deadline_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "deadlines";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "deadline_assignees_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "deadline_assignees_member_fkey";
            columns: ["member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
        ];
      };
      deadlines: {
        Row: {
          assignee_member_id: string | null;
          created_at: string;
          created_by_member_id: string | null;
          due_date: string;
          for_member_id: string | null;
          household_id: string;
          id: string;
          is_private: boolean;
          note: string | null;
          recurrence: Database["public"]["Enums"]["deadline_recurrence"];
          recurrence_interval_days: number | null;
          reminder_days: number[];
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          assignee_member_id?: string | null;
          created_at?: string;
          created_by_member_id?: string | null;
          due_date: string;
          for_member_id?: string | null;
          household_id?: string;
          id?: string;
          is_private?: boolean;
          note?: string | null;
          recurrence?: Database["public"]["Enums"]["deadline_recurrence"];
          recurrence_interval_days?: number | null;
          reminder_days?: number[];
          title: string;
          updated_at?: string;
        };
        Update: {
          assignee_member_id?: string | null;
          created_at?: string;
          created_by_member_id?: string | null;
          due_date?: string;
          for_member_id?: string | null;
          household_id?: string;
          id?: string;
          is_private?: boolean;
          note?: string | null;
          recurrence?: Database["public"]["Enums"]["deadline_recurrence"];
          recurrence_interval_days?: number | null;
          reminder_days?: number[];
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "deadlines_assignee_fkey";
            columns: ["assignee_member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "deadlines_created_by_fkey";
            columns: ["created_by_member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "deadlines_for_member_fkey";
            columns: ["for_member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "deadlines_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
        ];
      };
      documents: {
        Row: {
          created_at: string;
          created_by_member_id: string | null;
          deadline_id: string | null;
          household_id: string;
          id: string;
          is_private: boolean;
          mime_type: string;
          object_path: string;
          page_count: number | null;
          size_bytes: number;
          status: Database["public"]["Enums"]["document_status"];
          title: string;
          topic: Database["public"]["Enums"]["document_topic"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by_member_id?: string | null;
          deadline_id?: string | null;
          household_id: string;
          id?: string;
          is_private?: boolean;
          mime_type: string;
          object_path?: never;
          page_count?: number | null;
          size_bytes: number;
          status?: Database["public"]["Enums"]["document_status"];
          title: string;
          topic: Database["public"]["Enums"]["document_topic"];
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by_member_id?: string | null;
          deadline_id?: string | null;
          household_id?: string;
          id?: string;
          is_private?: boolean;
          mime_type?: string;
          object_path?: never;
          page_count?: number | null;
          size_bytes?: number;
          status?: Database["public"]["Enums"]["document_status"];
          title?: string;
          topic?: Database["public"]["Enums"]["document_topic"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "documents_created_by_fkey";
            columns: ["created_by_member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "documents_deadline_fkey";
            columns: ["deadline_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "deadlines";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "documents_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
        ];
      };
      event_exceptions: {
        Row: {
          created_at: string;
          ends_at: string | null;
          escort_from_series: boolean;
          escort_member_id: string | null;
          escort_undecided: boolean;
          event_id: string;
          household_id: string;
          is_cancelled: boolean;
          location: string | null;
          notes: string | null;
          occurrence_date: string;
          pickup_from_series: boolean;
          pickup_member_id: string | null;
          pickup_undecided: boolean;
          starts_at: string | null;
          title: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          ends_at?: string | null;
          escort_from_series?: boolean;
          escort_member_id?: string | null;
          escort_undecided?: boolean;
          event_id: string;
          household_id?: string;
          is_cancelled?: boolean;
          location?: string | null;
          notes?: string | null;
          occurrence_date: string;
          pickup_from_series?: boolean;
          pickup_member_id?: string | null;
          pickup_undecided?: boolean;
          starts_at?: string | null;
          title?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          ends_at?: string | null;
          escort_from_series?: boolean;
          escort_member_id?: string | null;
          escort_undecided?: boolean;
          event_id?: string;
          household_id?: string;
          is_cancelled?: boolean;
          location?: string | null;
          notes?: string | null;
          occurrence_date?: string;
          pickup_from_series?: boolean;
          pickup_member_id?: string | null;
          pickup_undecided?: boolean;
          starts_at?: string | null;
          title?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "event_exceptions_escort_fkey";
            columns: ["escort_member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "event_exceptions_event_fkey";
            columns: ["event_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "event_exceptions_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "event_exceptions_pickup_fkey";
            columns: ["pickup_member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
        ];
      };
      event_external_links: {
        Row: {
          calendar_id: string;
          created_at: string;
          event_id: string;
          household_id: string;
          id: string;
          is_busy_on_provider: boolean;
          is_private_on_provider: boolean;
          occurrence_key: string;
          origin: Database["public"]["Enums"]["external_event_origin"];
          provider_event_id: string;
          provider_version: string | null;
          updated_at: string;
          visibility_overridden: boolean;
        };
        ComputedFields: never;
        Insert: {
          calendar_id: string;
          created_at?: string;
          event_id: string;
          household_id: string;
          id?: string;
          is_busy_on_provider?: boolean;
          is_private_on_provider?: boolean;
          occurrence_key?: string;
          origin: Database["public"]["Enums"]["external_event_origin"];
          provider_event_id: string;
          provider_version?: string | null;
          updated_at?: string;
          visibility_overridden?: boolean;
        };
        Update: {
          calendar_id?: string;
          created_at?: string;
          event_id?: string;
          household_id?: string;
          id?: string;
          is_busy_on_provider?: boolean;
          is_private_on_provider?: boolean;
          occurrence_key?: string;
          origin?: Database["public"]["Enums"]["external_event_origin"];
          provider_event_id?: string;
          provider_version?: string | null;
          updated_at?: string;
          visibility_overridden?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "event_external_links_calendar_fkey";
            columns: ["calendar_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "external_calendars";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "event_external_links_event_fkey";
            columns: ["event_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "event_external_links_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
        ];
      };
      event_helpers: {
        Row: {
          created_at: string;
          event_id: string;
          helper_id: string;
          household_id: string;
          id: string;
          ride_leg: Database["public"]["Enums"]["ride_leg"];
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          event_id: string;
          helper_id: string;
          household_id: string;
          id?: string;
          ride_leg: Database["public"]["Enums"]["ride_leg"];
        };
        Update: {
          created_at?: string;
          event_id?: string;
          helper_id?: string;
          household_id?: string;
          id?: string;
          ride_leg?: Database["public"]["Enums"]["ride_leg"];
        };
        Relationships: [
          {
            foreignKeyName: "event_helpers_event_fkey";
            columns: ["event_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "event_helpers_helper_fkey";
            columns: ["helper_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_helpers";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "event_helpers_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
        ];
      };
      event_members: {
        Row: {
          created_at: string;
          event_id: string;
          household_id: string;
          member_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          event_id: string;
          household_id?: string;
          member_id: string;
        };
        Update: {
          created_at?: string;
          event_id?: string;
          household_id?: string;
          member_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "event_members_event_fkey";
            columns: ["event_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "event_members_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "event_members_member_fkey";
            columns: ["member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
        ];
      };
      event_reusable_lists: {
        Row: {
          created_at: string;
          event_id: string;
          household_id: string;
          list_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          event_id: string;
          household_id: string;
          list_id: string;
        };
        Update: {
          created_at?: string;
          event_id?: string;
          household_id?: string;
          list_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "event_reusable_lists_event_fkey";
            columns: ["event_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "event_reusable_lists_list_fkey";
            columns: ["list_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "reusable_lists";
            referencedColumns: ["id", "household_id"];
          },
        ];
      };
      event_ride_rotation_members: {
        Row: {
          created_at: string;
          event_id: string;
          household_id: string;
          id: string;
          leg: Database["public"]["Enums"]["ride_leg"];
          member_id: string;
          position: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          event_id: string;
          household_id?: string;
          id?: string;
          leg: Database["public"]["Enums"]["ride_leg"];
          member_id: string;
          position: number;
        };
        Update: {
          created_at?: string;
          event_id?: string;
          household_id?: string;
          id?: string;
          leg?: Database["public"]["Enums"]["ride_leg"];
          member_id?: string;
          position?: number;
        };
        Relationships: [
          {
            foreignKeyName: "event_ride_rotation_members_event_fkey";
            columns: ["event_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "event_ride_rotation_members_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "event_ride_rotation_members_member_fkey";
            columns: ["member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "event_ride_rotation_members_rotation_fkey";
            columns: ["event_id", "leg"];
            isOneToOne: false;
            referencedRelation: "event_ride_rotations";
            referencedColumns: ["event_id", "leg"];
          },
        ];
      };
      event_ride_rotations: {
        Row: {
          created_at: string;
          event_id: string;
          household_id: string;
          id: string;
          leg: Database["public"]["Enums"]["ride_leg"];
          starts_on: string;
          updated_at: string;
          updated_by_member_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          event_id: string;
          household_id?: string;
          id?: string;
          leg: Database["public"]["Enums"]["ride_leg"];
          starts_on: string;
          updated_at?: string;
          updated_by_member_id?: string | null;
        };
        Update: {
          created_at?: string;
          event_id?: string;
          household_id?: string;
          id?: string;
          leg?: Database["public"]["Enums"]["ride_leg"];
          starts_on?: string;
          updated_at?: string;
          updated_by_member_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "event_ride_rotations_event_fkey";
            columns: ["event_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "event_ride_rotations_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "event_ride_rotations_updated_by_fkey";
            columns: ["updated_by_member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
        ];
      };
      event_viewers: {
        Row: {
          created_at: string;
          event_id: string;
          household_id: string;
          member_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          event_id: string;
          household_id?: string;
          member_id: string;
        };
        Update: {
          created_at?: string;
          event_id?: string;
          household_id?: string;
          member_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "event_viewers_event_fkey";
            columns: ["event_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "event_viewers_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "event_viewers_member_fkey";
            columns: ["member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
        ];
      };
      events: {
        Row: {
          all_day: boolean;
          author_member_id: string | null;
          client_request_id: string | null;
          copied_from_event_id: string | null;
          created_at: string;
          ends_at: string;
          escort_after_rotation: boolean;
          escort_member_id: string | null;
          escort_undecided: boolean;
          household_id: string;
          id: string;
          location: string | null;
          notes: string | null;
          pickup_after_rotation: boolean;
          pickup_member_id: string | null;
          pickup_undecided: boolean;
          place_id: string | null;
          recurrence: Database["public"]["Enums"]["event_recurrence"];
          recurrence_until: string | null;
          recurrence_until_school_end: boolean;
          recurrence_weekdays: number[] | null;
          remind_rides: boolean;
          reminder_minutes_before: number | null;
          skip_school_days_off: boolean;
          starts_at: string;
          title: string;
          typical_week_year: number | null;
          unverified_fields: Database["public"]["Enums"]["event_field"][];
          updated_at: string;
          visibility: Database["public"]["Enums"]["event_visibility"];
        };
        ComputedFields: never;
        Insert: {
          all_day?: boolean;
          author_member_id?: string | null;
          client_request_id?: string | null;
          copied_from_event_id?: string | null;
          created_at?: string;
          ends_at: string;
          escort_after_rotation?: boolean;
          escort_member_id?: string | null;
          escort_undecided?: boolean;
          household_id?: string;
          id?: string;
          location?: string | null;
          notes?: string | null;
          pickup_after_rotation?: boolean;
          pickup_member_id?: string | null;
          pickup_undecided?: boolean;
          place_id?: string | null;
          recurrence?: Database["public"]["Enums"]["event_recurrence"];
          recurrence_until?: string | null;
          recurrence_until_school_end?: boolean;
          recurrence_weekdays?: number[] | null;
          remind_rides?: boolean;
          reminder_minutes_before?: number | null;
          skip_school_days_off?: boolean;
          starts_at: string;
          title: string;
          typical_week_year?: number | null;
          unverified_fields?: Database["public"]["Enums"]["event_field"][];
          updated_at?: string;
          visibility: Database["public"]["Enums"]["event_visibility"];
        };
        Update: {
          all_day?: boolean;
          author_member_id?: string | null;
          client_request_id?: string | null;
          copied_from_event_id?: string | null;
          created_at?: string;
          ends_at?: string;
          escort_after_rotation?: boolean;
          escort_member_id?: string | null;
          escort_undecided?: boolean;
          household_id?: string;
          id?: string;
          location?: string | null;
          notes?: string | null;
          pickup_after_rotation?: boolean;
          pickup_member_id?: string | null;
          pickup_undecided?: boolean;
          place_id?: string | null;
          recurrence?: Database["public"]["Enums"]["event_recurrence"];
          recurrence_until?: string | null;
          recurrence_until_school_end?: boolean;
          recurrence_weekdays?: number[] | null;
          remind_rides?: boolean;
          reminder_minutes_before?: number | null;
          skip_school_days_off?: boolean;
          starts_at?: string;
          title?: string;
          typical_week_year?: number | null;
          unverified_fields?: Database["public"]["Enums"]["event_field"][];
          updated_at?: string;
          visibility?: Database["public"]["Enums"]["event_visibility"];
        };
        Relationships: [
          {
            foreignKeyName: "events_author_fkey";
            columns: ["author_member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "events_copied_from_fkey";
            columns: ["copied_from_event_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "events_escort_fkey";
            columns: ["escort_member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "events_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "events_pickup_fkey";
            columns: ["pickup_member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "events_place_fkey";
            columns: ["place_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "places";
            referencedColumns: ["id", "household_id"];
          },
        ];
      };
      expense_settlement_transfers: {
        Row: {
          amount_cents: number;
          created_at: string;
          from_member_id: string | null;
          household_id: string;
          id: string;
          settlement_id: string;
          to_member_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          amount_cents: number;
          created_at?: string;
          from_member_id?: string | null;
          household_id: string;
          id?: string;
          settlement_id: string;
          to_member_id?: string | null;
        };
        Update: {
          amount_cents?: number;
          created_at?: string;
          from_member_id?: string | null;
          household_id?: string;
          id?: string;
          settlement_id?: string;
          to_member_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "expense_settlement_transfers_from_fkey";
            columns: ["from_member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "expense_settlement_transfers_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "expense_settlement_transfers_settlement_fkey";
            columns: ["settlement_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "expense_settlements";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "expense_settlement_transfers_to_fkey";
            columns: ["to_member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
        ];
      };
      expense_settlements: {
        Row: {
          created_at: string;
          created_by_member_id: string | null;
          expense_count: number;
          first_spent_on: string;
          household_id: string;
          id: string;
          last_spent_on: string;
          total_cents: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by_member_id?: string | null;
          expense_count: number;
          first_spent_on: string;
          household_id: string;
          id?: string;
          last_spent_on: string;
          total_cents: number;
        };
        Update: {
          created_at?: string;
          created_by_member_id?: string | null;
          expense_count?: number;
          first_spent_on?: string;
          household_id?: string;
          id?: string;
          last_spent_on?: string;
          total_cents?: number;
        };
        Relationships: [
          {
            foreignKeyName: "expense_settlements_created_by_fkey";
            columns: ["created_by_member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "expense_settlements_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
        ];
      };
      expenses: {
        Row: {
          amount_cents: number;
          category: Database["public"]["Enums"]["expense_category"];
          created_at: string;
          created_by_member_id: string | null;
          description: string | null;
          household_id: string;
          id: string;
          is_private: boolean;
          paid_by_member_id: string | null;
          settlement_id: string | null;
          spent_on: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          amount_cents: number;
          category: Database["public"]["Enums"]["expense_category"];
          created_at?: string;
          created_by_member_id?: string | null;
          description?: string | null;
          household_id: string;
          id?: string;
          is_private?: boolean;
          paid_by_member_id?: string | null;
          settlement_id?: string | null;
          spent_on: string;
          updated_at?: string;
        };
        Update: {
          amount_cents?: number;
          category?: Database["public"]["Enums"]["expense_category"];
          created_at?: string;
          created_by_member_id?: string | null;
          description?: string | null;
          household_id?: string;
          id?: string;
          is_private?: boolean;
          paid_by_member_id?: string | null;
          settlement_id?: string | null;
          spent_on?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "expenses_created_by_fkey";
            columns: ["created_by_member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "expenses_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "expenses_paid_by_fkey";
            columns: ["paid_by_member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "expenses_settlement_fkey";
            columns: ["settlement_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "expense_settlements";
            referencedColumns: ["id", "household_id"];
          },
        ];
      };
      external_calendars: {
        Row: {
          account_id: string;
          counts_for_free_time: boolean;
          created_at: string;
          direction: Database["public"]["Enums"]["calendar_direction"];
          failing_since: string | null;
          household_id: string;
          id: string;
          is_enabled: boolean;
          is_new_events_target: boolean;
          is_primary: boolean;
          is_read_only: boolean;
          last_synced_at: string | null;
          member_id: string;
          name: string;
          provider_calendar_id: string;
          sync_cursor: string | null;
          updated_at: string;
          visibility: Database["public"]["Enums"]["event_visibility"];
          weekdays_only: boolean;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          counts_for_free_time?: boolean;
          created_at?: string;
          direction?: Database["public"]["Enums"]["calendar_direction"];
          failing_since?: string | null;
          household_id: string;
          id?: string;
          is_enabled?: boolean;
          is_new_events_target?: boolean;
          is_primary?: boolean;
          is_read_only?: boolean;
          last_synced_at?: string | null;
          member_id: string;
          name: string;
          provider_calendar_id: string;
          sync_cursor?: string | null;
          updated_at?: string;
          visibility?: Database["public"]["Enums"]["event_visibility"];
          weekdays_only?: boolean;
        };
        Update: {
          account_id?: string;
          counts_for_free_time?: boolean;
          created_at?: string;
          direction?: Database["public"]["Enums"]["calendar_direction"];
          failing_since?: string | null;
          household_id?: string;
          id?: string;
          is_enabled?: boolean;
          is_new_events_target?: boolean;
          is_primary?: boolean;
          is_read_only?: boolean;
          last_synced_at?: string | null;
          member_id?: string;
          name?: string;
          provider_calendar_id?: string;
          sync_cursor?: string | null;
          updated_at?: string;
          visibility?: Database["public"]["Enums"]["event_visibility"];
          weekdays_only?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "external_calendars_account_fkey";
            columns: ["account_id", "household_id", "member_id"];
            isOneToOne: false;
            referencedRelation: "calendar_accounts";
            referencedColumns: ["id", "household_id", "member_id"];
          },
          {
            foreignKeyName: "external_calendars_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
        ];
      };
      feature_proposal_steps: {
        Row: {
          created_at: string;
          happened_on: string;
          id: string;
          proposal_id: string;
          status: Database["public"]["Enums"]["proposal_status"];
          team_note: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          happened_on: string;
          id?: string;
          proposal_id: string;
          status: Database["public"]["Enums"]["proposal_status"];
          team_note?: string | null;
        };
        Update: {
          created_at?: string;
          happened_on?: string;
          id?: string;
          proposal_id?: string;
          status?: Database["public"]["Enums"]["proposal_status"];
          team_note?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "feature_proposal_steps_proposal_id_fkey";
            columns: ["proposal_id"];
            isOneToOne: false;
            referencedRelation: "feature_proposals";
            referencedColumns: ["id"];
          },
        ];
      };
      feature_proposal_votes: {
        Row: {
          created_at: string;
          id: string;
          proposal_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          proposal_id: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          proposal_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "feature_proposal_votes_proposal_id_fkey";
            columns: ["proposal_id"];
            isOneToOne: false;
            referencedRelation: "feature_proposals";
            referencedColumns: ["id"];
          },
        ];
      };
      feature_proposals: {
        Row: {
          area: Database["public"]["Enums"]["proposal_area"] | null;
          author_user_id: string | null;
          body: string;
          client_request_id: string | null;
          created_at: string;
          id: string;
          planned_month: string | null;
          published_at: string | null;
          released_at: string | null;
          status: Database["public"]["Enums"]["proposal_status"];
          thank_by_name: boolean;
          thank_by_name_changed_at: string | null;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          area?: Database["public"]["Enums"]["proposal_area"] | null;
          author_user_id?: string | null;
          body?: string;
          client_request_id?: string | null;
          created_at?: string;
          id?: string;
          planned_month?: string | null;
          published_at?: string | null;
          released_at?: string | null;
          status?: Database["public"]["Enums"]["proposal_status"];
          thank_by_name?: boolean;
          thank_by_name_changed_at?: string | null;
          title: string;
          updated_at?: string;
        };
        Update: {
          area?: Database["public"]["Enums"]["proposal_area"] | null;
          author_user_id?: string | null;
          body?: string;
          client_request_id?: string | null;
          created_at?: string;
          id?: string;
          planned_month?: string | null;
          published_at?: string | null;
          released_at?: string | null;
          status?: Database["public"]["Enums"]["proposal_status"];
          thank_by_name?: boolean;
          thank_by_name_changed_at?: string | null;
          title?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      helper_responses: {
        Row: {
          change_count: number;
          created_at: string;
          event_id: string;
          helper_id: string;
          household_id: string;
          id: string;
          occurrence_date: string;
          responded_at: string;
          response: Database["public"]["Enums"]["helper_response"];
          ride_leg: Database["public"]["Enums"]["ride_leg"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          change_count?: number;
          created_at?: string;
          event_id: string;
          helper_id: string;
          household_id: string;
          id?: string;
          occurrence_date: string;
          responded_at?: string;
          response: Database["public"]["Enums"]["helper_response"];
          ride_leg: Database["public"]["Enums"]["ride_leg"];
          updated_at?: string;
        };
        Update: {
          change_count?: number;
          created_at?: string;
          event_id?: string;
          helper_id?: string;
          household_id?: string;
          id?: string;
          occurrence_date?: string;
          responded_at?: string;
          response?: Database["public"]["Enums"]["helper_response"];
          ride_leg?: Database["public"]["Enums"]["ride_leg"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "helper_responses_event_fkey";
            columns: ["event_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "helper_responses_event_helper_fkey";
            columns: ["event_id", "ride_leg", "helper_id"];
            isOneToOne: false;
            referencedRelation: "event_helpers";
            referencedColumns: ["event_id", "ride_leg", "helper_id"];
          },
          {
            foreignKeyName: "helper_responses_helper_fkey";
            columns: ["helper_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_helpers";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "helper_responses_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
        ];
      };
      household_helpers: {
        Row: {
          client_request_id: string | null;
          created_at: string;
          created_by_member_id: string | null;
          expires_at: string;
          household_id: string;
          id: string;
          last_seen_at: string | null;
          name: string;
          relation: Database["public"]["Enums"]["helper_relation"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          client_request_id?: string | null;
          created_at?: string;
          created_by_member_id?: string | null;
          expires_at: string;
          household_id: string;
          id?: string;
          last_seen_at?: string | null;
          name: string;
          relation: Database["public"]["Enums"]["helper_relation"];
          updated_at?: string;
        };
        Update: {
          client_request_id?: string | null;
          created_at?: string;
          created_by_member_id?: string | null;
          expires_at?: string;
          household_id?: string;
          id?: string;
          last_seen_at?: string | null;
          name?: string;
          relation?: Database["public"]["Enums"]["helper_relation"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "household_helpers_created_by_fkey";
            columns: ["created_by_member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "household_helpers_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
        ];
      };
      household_members: {
        Row: {
          birth_date: string | null;
          color: Database["public"]["Enums"]["member_color"];
          created_at: string;
          emergency_phone: string | null;
          household_id: string;
          id: string;
          is_admin: boolean;
          joined_at: string | null;
          kind: Database["public"]["Enums"]["member_kind"];
          name: string;
          updated_at: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          birth_date?: string | null;
          color: Database["public"]["Enums"]["member_color"];
          created_at?: string;
          emergency_phone?: string | null;
          household_id: string;
          id?: string;
          is_admin?: boolean;
          joined_at?: string | null;
          kind: Database["public"]["Enums"]["member_kind"];
          name: string;
          updated_at?: string;
          user_id?: string | null;
        };
        Update: {
          birth_date?: string | null;
          color?: Database["public"]["Enums"]["member_color"];
          created_at?: string;
          emergency_phone?: string | null;
          household_id?: string;
          id?: string;
          is_admin?: boolean;
          joined_at?: string | null;
          kind?: Database["public"]["Enums"]["member_kind"];
          name?: string;
          updated_at?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "household_members_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
        ];
      };
      household_milestones: {
        Row: {
          count_value: number | null;
          created_at: string;
          household_id: string;
          id: string;
          kind: Database["public"]["Enums"]["household_milestone_kind"];
          reached_at: string;
          source_id: string | null;
          template_key: string | null;
          title_snapshot: string | null;
          year: number | null;
        };
        ComputedFields: never;
        Insert: {
          count_value?: number | null;
          created_at?: string;
          household_id: string;
          id?: string;
          kind: Database["public"]["Enums"]["household_milestone_kind"];
          reached_at?: string;
          source_id?: string | null;
          template_key?: string | null;
          title_snapshot?: string | null;
          year?: number | null;
        };
        Update: {
          count_value?: number | null;
          created_at?: string;
          household_id?: string;
          id?: string;
          kind?: Database["public"]["Enums"]["household_milestone_kind"];
          reached_at?: string;
          source_id?: string | null;
          template_key?: string | null;
          title_snapshot?: string | null;
          year?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "household_milestones_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
        ];
      };
      household_preview_groups: {
        Row: {
          created_at: string;
          enabled_at: string;
          enabled_by_member_id: string | null;
          household_id: string;
          id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          enabled_at: string;
          enabled_by_member_id?: string | null;
          household_id: string;
          id?: string;
        };
        Update: {
          created_at?: string;
          enabled_at?: string;
          enabled_by_member_id?: string | null;
          household_id?: string;
          id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "household_preview_groups_enabled_by_fkey";
            columns: ["enabled_by_member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "household_preview_groups_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: true;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
        ];
      };
      household_resolutions: {
        Row: {
          created_at: string;
          created_by_member_id: string | null;
          household_id: string;
          id: string;
          position: number;
          template_key: string | null;
          title: string;
          year: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by_member_id?: string | null;
          household_id: string;
          id?: string;
          position: number;
          template_key?: string | null;
          title: string;
          year: number;
        };
        Update: {
          created_at?: string;
          created_by_member_id?: string | null;
          household_id?: string;
          id?: string;
          position?: number;
          template_key?: string | null;
          title?: string;
          year?: number;
        };
        Relationships: [
          {
            foreignKeyName: "household_resolutions_created_by_fkey";
            columns: ["created_by_member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "household_resolutions_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
        ];
      };
      household_tallies: {
        Row: {
          created_at: string;
          household_id: string;
          things_done: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          household_id: string;
          things_done?: number;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          household_id?: string;
          things_done?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "household_tallies_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: true;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
        ];
      };
      households: {
        Row: {
          created_at: string;
          first_shopping_item_at: string | null;
          household_type: Database["public"]["Enums"]["household_type"];
          id: string;
          name: string;
          starter_list_completed_at: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          first_shopping_item_at?: string | null;
          household_type: Database["public"]["Enums"]["household_type"];
          id?: string;
          name: string;
          starter_list_completed_at?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          first_shopping_item_at?: string | null;
          household_type?: Database["public"]["Enums"]["household_type"];
          id?: string;
          name?: string;
          starter_list_completed_at?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      invitations: {
        Row: {
          accepted_at: string | null;
          created_at: string;
          expires_at: string;
          household_id: string;
          id: string;
          invited_by_member_id: string | null;
          member_id: string;
          message: string | null;
          revoked_at: string | null;
          status: Database["public"]["Enums"]["invitation_status"];
          token: string;
          token_replaced: boolean;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string | null;
          created_at?: string;
          expires_at?: string;
          household_id: string;
          id?: string;
          invited_by_member_id?: string | null;
          member_id: string;
          message?: string | null;
          revoked_at?: string | null;
          status?: Database["public"]["Enums"]["invitation_status"];
          token?: string;
          token_replaced?: boolean;
          updated_at?: string;
        };
        Update: {
          accepted_at?: string | null;
          created_at?: string;
          expires_at?: string;
          household_id?: string;
          id?: string;
          invited_by_member_id?: string | null;
          member_id?: string;
          message?: string | null;
          revoked_at?: string | null;
          status?: Database["public"]["Enums"]["invitation_status"];
          token?: string;
          token_replaced?: boolean;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "invitations_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "invitations_invited_by_member_id_fkey";
            columns: ["invited_by_member_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "invitations_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id"];
          },
        ];
      };
      legal_document_versions: {
        Row: {
          created_at: string;
          document: Database["public"]["Enums"]["legal_document"];
          effective_from: string;
          id: string;
          notify_users: boolean;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          document: Database["public"]["Enums"]["legal_document"];
          effective_from: string;
          id?: string;
          notify_users?: boolean;
        };
        Update: {
          created_at?: string;
          document?: Database["public"]["Enums"]["legal_document"];
          effective_from?: string;
          id?: string;
          notify_users?: boolean;
        };
        Relationships: [];
      };
      member_join_steps: {
        Row: {
          calendar_at: string | null;
          completed_at: string | null;
          created_at: string;
          household_id: string;
          id: string;
          member_id: string;
          notifications_at: string | null;
          updated_at: string;
          week_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          calendar_at?: string | null;
          completed_at?: string | null;
          created_at?: string;
          household_id: string;
          id?: string;
          member_id: string;
          notifications_at?: string | null;
          updated_at?: string;
          week_at?: string | null;
        };
        Update: {
          calendar_at?: string | null;
          completed_at?: string | null;
          created_at?: string;
          household_id?: string;
          id?: string;
          member_id?: string;
          notifications_at?: string | null;
          updated_at?: string;
          week_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "member_join_steps_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "member_join_steps_member_fkey";
            columns: ["member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
        ];
      };
      notification_preferences: {
        Row: {
          assigned_todos: boolean;
          birthdays: boolean;
          created_at: string;
          deadlines: boolean;
          delivery_mode: Database["public"]["Enums"]["notification_delivery_mode"];
          digest_deadlines: boolean;
          digest_events: boolean;
          digest_rides: boolean;
          digest_shopping: boolean;
          digest_thanks: boolean;
          evening_digest_time: string;
          event_reminders: boolean;
          events: boolean;
          free_together: boolean;
          gifts: boolean;
          hide_content: boolean;
          household_id: string;
          id: string;
          member_id: string;
          morning_digest: boolean;
          quiet_hours: boolean;
          rides: boolean;
          school_calendar: boolean;
          shopping: boolean;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          assigned_todos?: boolean;
          birthdays?: boolean;
          created_at?: string;
          deadlines?: boolean;
          delivery_mode?: Database["public"]["Enums"]["notification_delivery_mode"];
          digest_deadlines?: boolean;
          digest_events?: boolean;
          digest_rides?: boolean;
          digest_shopping?: boolean;
          digest_thanks?: boolean;
          evening_digest_time?: string;
          event_reminders?: boolean;
          events?: boolean;
          free_together?: boolean;
          gifts?: boolean;
          hide_content?: boolean;
          household_id?: string;
          id?: string;
          member_id: string;
          morning_digest?: boolean;
          quiet_hours?: boolean;
          rides?: boolean;
          school_calendar?: boolean;
          shopping?: boolean;
          updated_at?: string;
        };
        Update: {
          assigned_todos?: boolean;
          birthdays?: boolean;
          created_at?: string;
          deadlines?: boolean;
          delivery_mode?: Database["public"]["Enums"]["notification_delivery_mode"];
          digest_deadlines?: boolean;
          digest_events?: boolean;
          digest_rides?: boolean;
          digest_shopping?: boolean;
          digest_thanks?: boolean;
          evening_digest_time?: string;
          event_reminders?: boolean;
          events?: boolean;
          free_together?: boolean;
          gifts?: boolean;
          hide_content?: boolean;
          household_id?: string;
          id?: string;
          member_id?: string;
          morning_digest?: boolean;
          quiet_hours?: boolean;
          rides?: boolean;
          school_calendar?: boolean;
          shopping?: boolean;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notification_preferences_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notification_preferences_member_fkey";
            columns: ["member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
        ];
      };
      notifications: {
        Row: {
          actor_member_id: string | null;
          birthday_member_id: string | null;
          created_at: string;
          created_on: string | null;
          days_before: number | null;
          deadline_id: string | null;
          evening_date: string | null;
          event_id: string | null;
          free_from: string | null;
          helper_expires_at: string | null;
          helper_id: string | null;
          household_id: string;
          id: string;
          item_count: number | null;
          kind: Database["public"]["Enums"]["notification_kind"];
          occasion_date: string | null;
          occasion_id: string | null;
          occurrence_date: string | null;
          other_event_id: string | null;
          other_occurrence_date: string | null;
          read_at: string | null;
          recipient_member_id: string;
          recurring_todo_id: string | null;
          reusable_list_id: string | null;
          ride_leg: Database["public"]["Enums"]["ride_leg"] | null;
          school_region: Database["public"]["Enums"]["school_region"] | null;
          school_year: number | null;
          snoozed_at: string | null;
          subject_member_id: string | null;
          todo_id: string | null;
          updated_at: string;
          wishlist_reservation_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          actor_member_id?: string | null;
          birthday_member_id?: string | null;
          created_at?: string;
          created_on?: never;
          days_before?: number | null;
          deadline_id?: string | null;
          evening_date?: string | null;
          event_id?: string | null;
          free_from?: string | null;
          helper_expires_at?: string | null;
          helper_id?: string | null;
          household_id: string;
          id?: string;
          item_count?: number | null;
          kind: Database["public"]["Enums"]["notification_kind"];
          occasion_date?: string | null;
          occasion_id?: string | null;
          occurrence_date?: string | null;
          other_event_id?: string | null;
          other_occurrence_date?: string | null;
          read_at?: string | null;
          recipient_member_id: string;
          recurring_todo_id?: string | null;
          reusable_list_id?: string | null;
          ride_leg?: Database["public"]["Enums"]["ride_leg"] | null;
          school_region?: Database["public"]["Enums"]["school_region"] | null;
          school_year?: number | null;
          snoozed_at?: string | null;
          subject_member_id?: string | null;
          todo_id?: string | null;
          updated_at?: string;
          wishlist_reservation_id?: string | null;
        };
        Update: {
          actor_member_id?: string | null;
          birthday_member_id?: string | null;
          created_at?: string;
          created_on?: never;
          days_before?: number | null;
          deadline_id?: string | null;
          evening_date?: string | null;
          event_id?: string | null;
          free_from?: string | null;
          helper_expires_at?: string | null;
          helper_id?: string | null;
          household_id?: string;
          id?: string;
          item_count?: number | null;
          kind?: Database["public"]["Enums"]["notification_kind"];
          occasion_date?: string | null;
          occasion_id?: string | null;
          occurrence_date?: string | null;
          other_event_id?: string | null;
          other_occurrence_date?: string | null;
          read_at?: string | null;
          recipient_member_id?: string;
          recurring_todo_id?: string | null;
          reusable_list_id?: string | null;
          ride_leg?: Database["public"]["Enums"]["ride_leg"] | null;
          school_region?: Database["public"]["Enums"]["school_region"] | null;
          school_year?: number | null;
          snoozed_at?: string | null;
          subject_member_id?: string | null;
          todo_id?: string | null;
          updated_at?: string;
          wishlist_reservation_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "notifications_actor_fkey";
            columns: ["actor_member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "notifications_birthday_member_fkey";
            columns: ["birthday_member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "notifications_deadline_fkey";
            columns: ["deadline_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "deadlines";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "notifications_event_fkey";
            columns: ["event_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "notifications_helper_fkey";
            columns: ["helper_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_helpers";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "notifications_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notifications_occasion_fkey";
            columns: ["occasion_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "occasions";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "notifications_other_event_fkey";
            columns: ["other_event_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "notifications_recipient_fkey";
            columns: ["recipient_member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "notifications_recurring_todo_fkey";
            columns: ["recurring_todo_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "recurring_todos";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "notifications_reusable_list_fkey";
            columns: ["reusable_list_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "reusable_lists";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "notifications_subject_fkey";
            columns: ["subject_member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "notifications_todo_fkey";
            columns: ["todo_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "todos";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "notifications_wishlist_reservation_fkey";
            columns: ["wishlist_reservation_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "wishlist_reservations";
            referencedColumns: ["id", "household_id"];
          },
        ];
      };
      occasion_members: {
        Row: {
          created_at: string;
          household_id: string;
          member_id: string;
          member_kind: Database["public"]["Enums"]["member_kind"];
          occasion_id: string;
          occasion_kind: Database["public"]["Enums"]["occasion_kind"];
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          household_id: string;
          member_id: string;
          member_kind: Database["public"]["Enums"]["member_kind"];
          occasion_id: string;
          occasion_kind: Database["public"]["Enums"]["occasion_kind"];
        };
        Update: {
          created_at?: string;
          household_id?: string;
          member_id?: string;
          member_kind?: Database["public"]["Enums"]["member_kind"];
          occasion_id?: string;
          occasion_kind?: Database["public"]["Enums"]["occasion_kind"];
        };
        Relationships: [
          {
            foreignKeyName: "occasion_members_member_fkey";
            columns: ["member_id", "household_id", "member_kind"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id", "kind"];
          },
          {
            foreignKeyName: "occasion_members_occasion_fkey";
            columns: ["occasion_id", "household_id", "occasion_kind"];
            isOneToOne: false;
            referencedRelation: "occasions";
            referencedColumns: ["id", "household_id", "kind"];
          },
        ];
      };
      occasions: {
        Row: {
          created_at: string;
          created_by_member_id: string | null;
          day: number;
          household_id: string;
          id: string;
          kind: Database["public"]["Enums"]["occasion_kind"];
          month: number;
          remind_same_day: boolean;
          remind_week_before: boolean;
          title: string | null;
          updated_at: string;
          year: number | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by_member_id?: string | null;
          day: number;
          household_id?: string;
          id?: string;
          kind: Database["public"]["Enums"]["occasion_kind"];
          month: number;
          remind_same_day?: boolean;
          remind_week_before?: boolean;
          title?: string | null;
          updated_at?: string;
          year?: number | null;
        };
        Update: {
          created_at?: string;
          created_by_member_id?: string | null;
          day?: number;
          household_id?: string;
          id?: string;
          kind?: Database["public"]["Enums"]["occasion_kind"];
          month?: number;
          remind_same_day?: boolean;
          remind_week_before?: boolean;
          title?: string | null;
          updated_at?: string;
          year?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "occasions_created_by_fkey";
            columns: ["created_by_member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "occasions_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
        ];
      };
      pet_photos: {
        Row: {
          content_type: string;
          created_at: string;
          data: string;
          household_id: string;
          member_id: string;
          member_kind: Database["public"]["Enums"]["member_kind"];
        };
        ComputedFields: never;
        Insert: {
          content_type: string;
          created_at?: string;
          data: string;
          household_id: string;
          member_id: string;
          member_kind?: Database["public"]["Enums"]["member_kind"];
        };
        Update: {
          content_type?: string;
          created_at?: string;
          data?: string;
          household_id?: string;
          member_id?: string;
          member_kind?: Database["public"]["Enums"]["member_kind"];
        };
        Relationships: [
          {
            foreignKeyName: "pet_photos_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pet_photos_member_fkey";
            columns: ["member_id", "household_id", "member_kind"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id", "kind"];
          },
        ];
      };
      pet_profiles: {
        Row: {
          adoption_date: string | null;
          created_at: string;
          date_kind: Database["public"]["Enums"]["pet_date_kind"] | null;
          date_precision:
            Database["public"]["Enums"]["pet_date_precision"] | null;
          date_year: number | null;
          food: string | null;
          household_id: string;
          id: string;
          member_id: string;
          member_kind: Database["public"]["Enums"]["member_kind"];
          note: string | null;
          species: Database["public"]["Enums"]["pet_species"] | null;
          updated_at: string;
          vet_clinic: string | null;
          vet_name: string | null;
          vet_phone: string | null;
        };
        ComputedFields: never;
        Insert: {
          adoption_date?: string | null;
          created_at?: string;
          date_kind?: Database["public"]["Enums"]["pet_date_kind"] | null;
          date_precision?:
            Database["public"]["Enums"]["pet_date_precision"] | null;
          date_year?: number | null;
          food?: string | null;
          household_id: string;
          id?: string;
          member_id: string;
          member_kind?: Database["public"]["Enums"]["member_kind"];
          note?: string | null;
          species?: Database["public"]["Enums"]["pet_species"] | null;
          updated_at?: string;
          vet_clinic?: string | null;
          vet_name?: string | null;
          vet_phone?: string | null;
        };
        Update: {
          adoption_date?: string | null;
          created_at?: string;
          date_kind?: Database["public"]["Enums"]["pet_date_kind"] | null;
          date_precision?:
            Database["public"]["Enums"]["pet_date_precision"] | null;
          date_year?: number | null;
          food?: string | null;
          household_id?: string;
          id?: string;
          member_id?: string;
          member_kind?: Database["public"]["Enums"]["member_kind"];
          note?: string | null;
          species?: Database["public"]["Enums"]["pet_species"] | null;
          updated_at?: string;
          vet_clinic?: string | null;
          vet_name?: string | null;
          vet_phone?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "pet_profiles_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pet_profiles_member_fkey";
            columns: ["member_id", "household_id", "member_kind"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id", "kind"];
          },
        ];
      };
      pinned_spaces: {
        Row: {
          household_id: string;
          id: string;
          member_id: string;
          pinned_at: string;
          space: Database["public"]["Enums"]["space_key"];
        };
        ComputedFields: never;
        Insert: {
          household_id?: string;
          id?: string;
          member_id: string;
          pinned_at?: string;
          space: Database["public"]["Enums"]["space_key"];
        };
        Update: {
          household_id?: string;
          id?: string;
          member_id?: string;
          pinned_at?: string;
          space?: Database["public"]["Enums"]["space_key"];
        };
        Relationships: [
          {
            foreignKeyName: "pinned_spaces_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pinned_spaces_member_fkey";
            columns: ["member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
        ];
      };
      places: {
        Row: {
          address: string | null;
          category: Database["public"]["Enums"]["place_category"];
          created_at: string;
          household_id: string;
          id: string;
          name: string;
          travel_minutes: number | null;
          travel_mode: Database["public"]["Enums"]["travel_mode"] | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          address?: string | null;
          category: Database["public"]["Enums"]["place_category"];
          created_at?: string;
          household_id?: string;
          id?: string;
          name: string;
          travel_minutes?: number | null;
          travel_mode?: Database["public"]["Enums"]["travel_mode"] | null;
          updated_at?: string;
        };
        Update: {
          address?: string | null;
          category?: Database["public"]["Enums"]["place_category"];
          created_at?: string;
          household_id?: string;
          id?: string;
          name?: string;
          travel_minutes?: number | null;
          travel_mode?: Database["public"]["Enums"]["travel_mode"] | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "places_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
        ];
      };
      preview_features: {
        Row: {
          created_at: string;
          ends_on: string;
          id: string;
          key: string;
          name: string;
          spaces_href: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          ends_on: string;
          id?: string;
          key: string;
          name: string;
          spaces_href?: string | null;
        };
        Update: {
          created_at?: string;
          ends_on?: string;
          id?: string;
          key?: string;
          name?: string;
          spaces_href?: string | null;
        };
        Relationships: [];
      };
      preview_feedback: {
        Row: {
          answer: Database["public"]["Enums"]["preview_answer"];
          answered_at: string;
          created_at: string;
          feature_id: string;
          household_id: string;
          id: string;
          member_id: string;
        };
        ComputedFields: never;
        Insert: {
          answer: Database["public"]["Enums"]["preview_answer"];
          answered_at?: string;
          created_at?: string;
          feature_id: string;
          household_id: string;
          id?: string;
          member_id: string;
        };
        Update: {
          answer?: Database["public"]["Enums"]["preview_answer"];
          answered_at?: string;
          created_at?: string;
          feature_id?: string;
          household_id?: string;
          id?: string;
          member_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "preview_feedback_feature_id_fkey";
            columns: ["feature_id"];
            isOneToOne: false;
            referencedRelation: "preview_features";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "preview_feedback_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "preview_feedback_member_fkey";
            columns: ["member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
        ];
      };
      profiles: {
        Row: {
          appearance: Database["public"]["Enums"]["appearance_mode"];
          created_at: string;
          default_event_visibility: Database["public"]["Enums"]["event_visibility"];
          display_name: string | null;
          id: string;
          morning_digest_intro_seen_at: string | null;
          morning_digest_time: string;
          morning_digest_weekdays: number[];
          password_changed_at: string | null;
          start_lens: Database["public"]["Enums"]["lens"];
          today_background: Database["public"]["Enums"]["today_background"];
          today_background_tint: Database["public"]["Enums"]["today_background_tint"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          appearance?: Database["public"]["Enums"]["appearance_mode"];
          created_at?: string;
          default_event_visibility?: Database["public"]["Enums"]["event_visibility"];
          display_name?: string | null;
          id: string;
          morning_digest_intro_seen_at?: string | null;
          morning_digest_time?: string;
          morning_digest_weekdays?: number[];
          password_changed_at?: string | null;
          start_lens?: Database["public"]["Enums"]["lens"];
          today_background?: Database["public"]["Enums"]["today_background"];
          today_background_tint?: Database["public"]["Enums"]["today_background_tint"];
          updated_at?: string;
        };
        Update: {
          appearance?: Database["public"]["Enums"]["appearance_mode"];
          created_at?: string;
          default_event_visibility?: Database["public"]["Enums"]["event_visibility"];
          display_name?: string | null;
          id?: string;
          morning_digest_intro_seen_at?: string | null;
          morning_digest_time?: string;
          morning_digest_weekdays?: number[];
          password_changed_at?: string | null;
          start_lens?: Database["public"]["Enums"]["lens"];
          today_background?: Database["public"]["Enums"]["today_background"];
          today_background_tint?: Database["public"]["Enums"]["today_background_tint"];
          updated_at?: string;
        };
        Relationships: [];
      };
      push_subscriptions: {
        Row: {
          auth: string | null;
          created_at: string;
          endpoint: string | null;
          household_id: string;
          id: string;
          last_seen_at: string;
          member_id: string;
          p256dh: string | null;
          platform: Database["public"]["Enums"]["push_platform"];
          session_id: string | null;
          token: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          auth?: string | null;
          created_at?: string;
          endpoint?: string | null;
          household_id: string;
          id?: string;
          last_seen_at?: string;
          member_id: string;
          p256dh?: string | null;
          platform: Database["public"]["Enums"]["push_platform"];
          session_id?: string | null;
          token?: string | null;
          updated_at?: string;
        };
        Update: {
          auth?: string | null;
          created_at?: string;
          endpoint?: string | null;
          household_id?: string;
          id?: string;
          last_seen_at?: string;
          member_id?: string;
          p256dh?: string | null;
          platform?: Database["public"]["Enums"]["push_platform"];
          session_id?: string | null;
          token?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "push_subscriptions_member_fkey";
            columns: ["member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
        ];
      };
      recurring_todo_checks: {
        Row: {
          created_at: string;
          done_at: string;
          done_by_member_id: string | null;
          done_on: string;
          household_id: string;
          id: string;
          todo_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          done_at?: string;
          done_by_member_id?: string | null;
          done_on: string;
          household_id: string;
          id?: string;
          todo_id: string;
        };
        Update: {
          created_at?: string;
          done_at?: string;
          done_by_member_id?: string | null;
          done_on?: string;
          household_id?: string;
          id?: string;
          todo_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "recurring_todo_checks_done_by_fkey";
            columns: ["done_by_member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "recurring_todo_checks_todo_fkey";
            columns: ["todo_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "recurring_todos";
            referencedColumns: ["id", "household_id"];
          },
        ];
      };
      recurring_todo_members: {
        Row: {
          created_at: string;
          household_id: string;
          id: string;
          member_id: string;
          position: number | null;
          todo_id: string;
          weekday: number | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          household_id: string;
          id?: string;
          member_id: string;
          position?: number | null;
          todo_id: string;
          weekday?: number | null;
        };
        Update: {
          created_at?: string;
          household_id?: string;
          id?: string;
          member_id?: string;
          position?: number | null;
          todo_id?: string;
          weekday?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "recurring_todo_members_member_fkey";
            columns: ["member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "recurring_todo_members_todo_fkey";
            columns: ["todo_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "recurring_todos";
            referencedColumns: ["id", "household_id"];
          },
        ];
      };
      recurring_todos: {
        Row: {
          at_time: string | null;
          created_at: string;
          for_member_id: string | null;
          household_id: string;
          id: string;
          notify: boolean;
          repeat: Database["public"]["Enums"]["recurring_todo_repeat"];
          rotation: Database["public"]["Enums"]["recurring_todo_rotation"];
          starts_on: string;
          time_slot: Database["public"]["Enums"]["recurring_todo_time"];
          title: string;
          updated_at: string;
          weekdays: number[];
        };
        ComputedFields: never;
        Insert: {
          at_time?: string | null;
          created_at?: string;
          for_member_id?: string | null;
          household_id?: string;
          id?: string;
          notify?: boolean;
          repeat: Database["public"]["Enums"]["recurring_todo_repeat"];
          rotation: Database["public"]["Enums"]["recurring_todo_rotation"];
          starts_on: string;
          time_slot?: Database["public"]["Enums"]["recurring_todo_time"];
          title: string;
          updated_at?: string;
          weekdays: number[];
        };
        Update: {
          at_time?: string | null;
          created_at?: string;
          for_member_id?: string | null;
          household_id?: string;
          id?: string;
          notify?: boolean;
          repeat?: Database["public"]["Enums"]["recurring_todo_repeat"];
          rotation?: Database["public"]["Enums"]["recurring_todo_rotation"];
          starts_on?: string;
          time_slot?: Database["public"]["Enums"]["recurring_todo_time"];
          title?: string;
          updated_at?: string;
          weekdays?: number[];
        };
        Relationships: [
          {
            foreignKeyName: "recurring_todos_for_member_fkey";
            columns: ["for_member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "recurring_todos_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
        ];
      };
      reusable_list_checks: {
        Row: {
          household_id: string;
          item_id: string;
          list_id: string;
          use_id: string;
        };
        ComputedFields: never;
        Insert: {
          household_id: string;
          item_id: string;
          list_id: string;
          use_id: string;
        };
        Update: {
          household_id?: string;
          item_id?: string;
          list_id?: string;
          use_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "reusable_list_checks_item_fkey";
            columns: ["item_id", "list_id"];
            isOneToOne: false;
            referencedRelation: "reusable_list_items";
            referencedColumns: ["id", "list_id"];
          },
          {
            foreignKeyName: "reusable_list_checks_list_fkey";
            columns: ["list_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "reusable_lists";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "reusable_list_checks_use_fkey";
            columns: ["use_id", "list_id"];
            isOneToOne: false;
            referencedRelation: "reusable_list_uses";
            referencedColumns: ["id", "list_id"];
          },
        ];
      };
      reusable_list_items: {
        Row: {
          created_at: string;
          household_id: string;
          id: string;
          list_id: string;
          name: string;
          note: string | null;
          position: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          household_id: string;
          id?: string;
          list_id: string;
          name: string;
          note?: string | null;
          position: number;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          household_id?: string;
          id?: string;
          list_id?: string;
          name?: string;
          note?: string | null;
          position?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "reusable_list_items_list_fkey";
            columns: ["list_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "reusable_lists";
            referencedColumns: ["id", "household_id"];
          },
        ];
      };
      reusable_list_template_items: {
        Row: {
          created_at: string;
          id: string;
          name: string;
          note: string | null;
          position: number;
          template_key: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          name: string;
          note?: string | null;
          position: number;
          template_key: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          name?: string;
          note?: string | null;
          position?: number;
          template_key?: string;
        };
        Relationships: [
          {
            foreignKeyName: "reusable_list_template_items_template_key_fkey";
            columns: ["template_key"];
            isOneToOne: false;
            referencedRelation: "reusable_list_templates";
            referencedColumns: ["key"];
          },
        ];
      };
      reusable_list_templates: {
        Row: {
          created_at: string;
          icon: Database["public"]["Enums"]["reusable_list_icon"];
          key: string;
          name: string;
          position: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          icon: Database["public"]["Enums"]["reusable_list_icon"];
          key: string;
          name: string;
          position: number;
        };
        Update: {
          created_at?: string;
          icon?: Database["public"]["Enums"]["reusable_list_icon"];
          key?: string;
          name?: string;
          position?: number;
        };
        Relationships: [];
      };
      reusable_list_uses: {
        Row: {
          changed_at: string;
          created_at: string;
          event_id: string | null;
          finished_on: string | null;
          household_id: string;
          id: string;
          list_id: string;
          occurrence_date: string | null;
        };
        ComputedFields: never;
        Insert: {
          changed_at?: string;
          created_at?: string;
          event_id?: string | null;
          finished_on?: string | null;
          household_id: string;
          id?: string;
          list_id: string;
          occurrence_date?: string | null;
        };
        Update: {
          changed_at?: string;
          created_at?: string;
          event_id?: string | null;
          finished_on?: string | null;
          household_id?: string;
          id?: string;
          list_id?: string;
          occurrence_date?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "reusable_list_uses_event_fkey";
            columns: ["event_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "reusable_list_uses_list_fkey";
            columns: ["list_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "reusable_lists";
            referencedColumns: ["id", "household_id"];
          },
        ];
      };
      reusable_lists: {
        Row: {
          created_at: string;
          household_id: string;
          icon: Database["public"]["Enums"]["reusable_list_icon"];
          id: string;
          last_used_on: string | null;
          name: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          household_id?: string;
          icon?: Database["public"]["Enums"]["reusable_list_icon"];
          id?: string;
          last_used_on?: string | null;
          name: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          household_id?: string;
          icon?: Database["public"]["Enums"]["reusable_list_icon"];
          id?: string;
          last_used_on?: string | null;
          name?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "reusable_lists_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
        ];
      };
      school_calendar_periods: {
        Row: {
          created_at: string;
          ends_on: string;
          household_id: string | null;
          id: string;
          name: string;
          starts_on: string;
          year_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          ends_on: string;
          household_id?: string | null;
          id?: string;
          name: string;
          starts_on: string;
          year_id: string;
        };
        Update: {
          created_at?: string;
          ends_on?: string;
          household_id?: string | null;
          id?: string;
          name?: string;
          starts_on?: string;
          year_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "school_calendar_periods_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "school_calendar_periods_year_id_fkey";
            columns: ["year_id"];
            isOneToOne: false;
            referencedRelation: "school_calendar_years";
            referencedColumns: ["id"];
          },
        ];
      };
      school_calendar_years: {
        Row: {
          created_at: string;
          ends_on: string;
          household_id: string | null;
          id: string;
          region: Database["public"]["Enums"]["school_region"];
          school_year: number;
          source_url: string | null;
          starts_on: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          ends_on: string;
          household_id?: string | null;
          id?: string;
          region: Database["public"]["Enums"]["school_region"];
          school_year: number;
          source_url?: string | null;
          starts_on: string;
        };
        Update: {
          created_at?: string;
          ends_on?: string;
          household_id?: string | null;
          id?: string;
          region?: Database["public"]["Enums"]["school_region"];
          school_year?: number;
          source_url?: string | null;
          starts_on?: string;
        };
        Relationships: [
          {
            foreignKeyName: "school_calendar_years_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
        ];
      };
      school_closure_members: {
        Row: {
          closure_id: string;
          created_at: string;
          household_id: string;
          id: string;
          member_id: string;
          member_kind: Database["public"]["Enums"]["member_kind"];
        };
        ComputedFields: never;
        Insert: {
          closure_id: string;
          created_at?: string;
          household_id: string;
          id?: string;
          member_id: string;
          member_kind?: Database["public"]["Enums"]["member_kind"];
        };
        Update: {
          closure_id?: string;
          created_at?: string;
          household_id?: string;
          id?: string;
          member_id?: string;
          member_kind?: Database["public"]["Enums"]["member_kind"];
        };
        Relationships: [
          {
            foreignKeyName: "school_closure_members_closure_fkey";
            columns: ["closure_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "school_closures";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "school_closure_members_member_fkey";
            columns: ["member_id", "household_id", "member_kind"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id", "kind"];
          },
        ];
      };
      school_closures: {
        Row: {
          at_time: string | null;
          created_at: string;
          created_by_member_id: string | null;
          ends_on: string;
          household_id: string;
          id: string;
          kind: Database["public"]["Enums"]["school_closure_kind"];
          reason: string | null;
          starts_on: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          at_time?: string | null;
          created_at?: string;
          created_by_member_id?: string | null;
          ends_on: string;
          household_id?: string;
          id?: string;
          kind: Database["public"]["Enums"]["school_closure_kind"];
          reason?: string | null;
          starts_on: string;
          updated_at?: string;
        };
        Update: {
          at_time?: string | null;
          created_at?: string;
          created_by_member_id?: string | null;
          ends_on?: string;
          household_id?: string;
          id?: string;
          kind?: Database["public"]["Enums"]["school_closure_kind"];
          reason?: string | null;
          starts_on?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "school_closures_created_by_fkey";
            columns: ["created_by_member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "school_closures_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
        ];
      };
      school_rides: {
        Row: {
          alternate_member_id: string | null;
          created_at: string;
          household_id: string;
          id: string;
          leg: Database["public"]["Enums"]["ride_leg"];
          member_id: string | null;
          undecided: boolean;
          weekday: number;
        };
        ComputedFields: never;
        Insert: {
          alternate_member_id?: string | null;
          created_at?: string;
          household_id?: string;
          id?: string;
          leg: Database["public"]["Enums"]["ride_leg"];
          member_id?: string | null;
          undecided?: boolean;
          weekday: number;
        };
        Update: {
          alternate_member_id?: string | null;
          created_at?: string;
          household_id?: string;
          id?: string;
          leg?: Database["public"]["Enums"]["ride_leg"];
          member_id?: string | null;
          undecided?: boolean;
          weekday?: number;
        };
        Relationships: [
          {
            foreignKeyName: "school_rides_alternate_member_fkey";
            columns: ["alternate_member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "school_rides_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "school_rides_member_fkey";
            columns: ["member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
        ];
      };
      shopping_item_assignees: {
        Row: {
          created_at: string;
          household_id: string;
          member_id: string;
          shopping_item_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          household_id?: string;
          member_id: string;
          shopping_item_id: string;
        };
        Update: {
          created_at?: string;
          household_id?: string;
          member_id?: string;
          shopping_item_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "shopping_item_assignees_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "shopping_item_assignees_item_fkey";
            columns: ["shopping_item_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "shopping_items";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "shopping_item_assignees_member_fkey";
            columns: ["member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
        ];
      };
      shopping_items: {
        Row: {
          added_by_member_id: string | null;
          checked_at: string | null;
          created_at: string;
          household_id: string;
          id: string;
          name: string;
          quantity: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          added_by_member_id?: string | null;
          checked_at?: string | null;
          created_at?: string;
          household_id?: string;
          id?: string;
          name: string;
          quantity?: string | null;
          updated_at?: string;
        };
        Update: {
          added_by_member_id?: string | null;
          checked_at?: string | null;
          created_at?: string;
          household_id?: string;
          id?: string;
          name?: string;
          quantity?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "shopping_items_added_by_member_id_fkey";
            columns: ["added_by_member_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "shopping_items_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
        ];
      };
      space_interests: {
        Row: {
          created_at: string;
          household_id: string;
          id: string;
          member_id: string;
          space: Database["public"]["Enums"]["space_key"];
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          household_id?: string;
          id?: string;
          member_id: string;
          space: Database["public"]["Enums"]["space_key"];
        };
        Update: {
          created_at?: string;
          household_id?: string;
          id?: string;
          member_id?: string;
          space?: Database["public"]["Enums"]["space_key"];
        };
        Relationships: [
          {
            foreignKeyName: "space_interests_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "space_interests_member_fkey";
            columns: ["member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
        ];
      };
      today_card_dismissals: {
        Row: {
          card: Database["public"]["Enums"]["today_card"];
          challenge_id: string | null;
          created_at: string;
          day: string | null;
          event_id: string | null;
          household_id: string;
          id: string;
          member_id: string;
          milestone_id: string | null;
          other_event_id: string | null;
          subject_member_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          card: Database["public"]["Enums"]["today_card"];
          challenge_id?: string | null;
          created_at?: string;
          day?: string | null;
          event_id?: string | null;
          household_id: string;
          id?: string;
          member_id: string;
          milestone_id?: string | null;
          other_event_id?: string | null;
          subject_member_id?: string | null;
        };
        Update: {
          card?: Database["public"]["Enums"]["today_card"];
          challenge_id?: string | null;
          created_at?: string;
          day?: string | null;
          event_id?: string | null;
          household_id?: string;
          id?: string;
          member_id?: string;
          milestone_id?: string | null;
          other_event_id?: string | null;
          subject_member_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "today_card_dismissals_challenge_fkey";
            columns: ["challenge_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "challenges";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "today_card_dismissals_event_fkey";
            columns: ["event_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "today_card_dismissals_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "today_card_dismissals_member_fkey";
            columns: ["member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "today_card_dismissals_milestone_fkey";
            columns: ["milestone_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_milestones";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "today_card_dismissals_other_event_fkey";
            columns: ["other_event_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "today_card_dismissals_subject_fkey";
            columns: ["subject_member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
        ];
      };
      today_tiles: {
        Row: {
          created_at: string;
          household_id: string;
          id: string;
          member_id: string;
          position: number;
          size: Database["public"]["Enums"]["today_tile_size"];
          tile: Database["public"]["Enums"]["today_tile"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          household_id: string;
          id?: string;
          member_id: string;
          position: number;
          size?: Database["public"]["Enums"]["today_tile_size"];
          tile: Database["public"]["Enums"]["today_tile"];
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          household_id?: string;
          id?: string;
          member_id?: string;
          position?: number;
          size?: Database["public"]["Enums"]["today_tile_size"];
          tile?: Database["public"]["Enums"]["today_tile"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "today_tiles_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "today_tiles_member_fkey";
            columns: ["member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
        ];
      };
      todo_assignees: {
        Row: {
          created_at: string;
          household_id: string;
          member_id: string;
          todo_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          household_id?: string;
          member_id: string;
          todo_id: string;
        };
        Update: {
          created_at?: string;
          household_id?: string;
          member_id?: string;
          todo_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "todo_assignees_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "todo_assignees_member_fkey";
            columns: ["member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "todo_assignees_todo_fkey";
            columns: ["todo_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "todos";
            referencedColumns: ["id", "household_id"];
          },
        ];
      };
      todo_thanks: {
        Row: {
          created_at: string;
          giver_member_id: string;
          household_id: string;
          id: string;
          recipient_dismissed_at: string | null;
          recipient_member_id: string;
          todo_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          giver_member_id: string;
          household_id: string;
          id?: string;
          recipient_dismissed_at?: string | null;
          recipient_member_id: string;
          todo_id: string;
        };
        Update: {
          created_at?: string;
          giver_member_id?: string;
          household_id?: string;
          id?: string;
          recipient_dismissed_at?: string | null;
          recipient_member_id?: string;
          todo_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "todo_thanks_giver_fkey";
            columns: ["giver_member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "todo_thanks_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "todo_thanks_recipient_fkey";
            columns: ["recipient_member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "todo_thanks_todo_fkey";
            columns: ["todo_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "todos";
            referencedColumns: ["id", "household_id"];
          },
        ];
      };
      todos: {
        Row: {
          assignee_member_id: string | null;
          created_at: string;
          created_by_member_id: string | null;
          done_at: string | null;
          done_by_member_id: string | null;
          due_date: string | null;
          for_member_id: string | null;
          household_id: string;
          id: string;
          is_private: boolean;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          assignee_member_id?: string | null;
          created_at?: string;
          created_by_member_id?: string | null;
          done_at?: string | null;
          done_by_member_id?: string | null;
          due_date?: string | null;
          for_member_id?: string | null;
          household_id?: string;
          id?: string;
          is_private?: boolean;
          title: string;
          updated_at?: string;
        };
        Update: {
          assignee_member_id?: string | null;
          created_at?: string;
          created_by_member_id?: string | null;
          done_at?: string | null;
          done_by_member_id?: string | null;
          due_date?: string | null;
          for_member_id?: string | null;
          household_id?: string;
          id?: string;
          is_private?: boolean;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "todos_assignee_fkey";
            columns: ["assignee_member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "todos_created_by_fkey";
            columns: ["created_by_member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "todos_done_by_fkey";
            columns: ["done_by_member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "todos_for_member_fkey";
            columns: ["for_member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "todos_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
        ];
      };
      typical_week_runs: {
        Row: {
          applied_at: string;
          applied_by_member_id: string | null;
          created_at: string;
          household_id: string;
          id: string;
          school_year: number;
        };
        ComputedFields: never;
        Insert: {
          applied_at?: string;
          applied_by_member_id?: string | null;
          created_at?: string;
          household_id: string;
          id?: string;
          school_year: number;
        };
        Update: {
          applied_at?: string;
          applied_by_member_id?: string | null;
          created_at?: string;
          household_id?: string;
          id?: string;
          school_year?: number;
        };
        Relationships: [
          {
            foreignKeyName: "typical_week_runs_applied_by_fkey";
            columns: ["applied_by_member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "typical_week_runs_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
        ];
      };
      user_news_states: {
        Row: {
          created_at: string;
          id: string;
          last_opened_at: string | null;
          last_sheet_release_id: string | null;
          sheet_shown_at: string | null;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          last_opened_at?: string | null;
          last_sheet_release_id?: string | null;
          sheet_shown_at?: string | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          last_opened_at?: string | null;
          last_sheet_release_id?: string | null;
          sheet_shown_at?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "user_news_states_last_sheet_release_id_fkey";
            columns: ["last_sheet_release_id"];
            isOneToOne: false;
            referencedRelation: "app_releases";
            referencedColumns: ["id"];
          },
        ];
      };
      wellbeing_habits: {
        Row: {
          created_at: string;
          created_by_member_id: string | null;
          event_id: string;
          household_id: string;
          icon: string;
          id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by_member_id?: string | null;
          event_id: string;
          household_id?: string;
          icon: string;
          id?: string;
        };
        Update: {
          created_at?: string;
          created_by_member_id?: string | null;
          event_id?: string;
          household_id?: string;
          icon?: string;
          id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "wellbeing_habits_created_by_fkey";
            columns: ["created_by_member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "wellbeing_habits_event_fkey";
            columns: ["event_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "wellbeing_habits_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
        ];
      };
      wishlist_item_photos: {
        Row: {
          content_type: string;
          created_at: string;
          data: string;
          household_id: string;
          item_id: string;
        };
        ComputedFields: never;
        Insert: {
          content_type: string;
          created_at?: string;
          data: string;
          household_id: string;
          item_id: string;
        };
        Update: {
          content_type?: string;
          created_at?: string;
          data?: string;
          household_id?: string;
          item_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "wishlist_item_photos_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "wishlist_item_photos_item_fkey";
            columns: ["item_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "wishlist_items";
            referencedColumns: ["id", "household_id"];
          },
        ];
      };
      wishlist_items: {
        Row: {
          added_by_member_id: string | null;
          created_at: string;
          household_id: string;
          id: string;
          note: string | null;
          occasion: Database["public"]["Enums"]["wishlist_occasion"];
          price_cents: number | null;
          private_note: string | null;
          shop_name: string | null;
          title: string;
          updated_at: string;
          url: string | null;
          wishlist_id: string;
        };
        ComputedFields: never;
        Insert: {
          added_by_member_id?: string | null;
          created_at?: string;
          household_id: string;
          id?: string;
          note?: string | null;
          occasion?: Database["public"]["Enums"]["wishlist_occasion"];
          price_cents?: number | null;
          private_note?: string | null;
          shop_name?: string | null;
          title: string;
          updated_at?: string;
          url?: string | null;
          wishlist_id: string;
        };
        Update: {
          added_by_member_id?: string | null;
          created_at?: string;
          household_id?: string;
          id?: string;
          note?: string | null;
          occasion?: Database["public"]["Enums"]["wishlist_occasion"];
          price_cents?: number | null;
          private_note?: string | null;
          shop_name?: string | null;
          title?: string;
          updated_at?: string;
          url?: string | null;
          wishlist_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "wishlist_items_added_by_fkey";
            columns: ["added_by_member_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "wishlist_items_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "wishlist_items_wishlist_fkey";
            columns: ["wishlist_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "wishlists";
            referencedColumns: ["id", "household_id"];
          },
        ];
      };
      wishlist_reservations: {
        Row: {
          created_at: string;
          giver_key_hash: string | null;
          giver_name: string;
          household_id: string;
          id: string;
          item_id: string;
          share_link_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          giver_key_hash?: string | null;
          giver_name: string;
          household_id: string;
          id?: string;
          item_id: string;
          share_link_id: string;
        };
        Update: {
          created_at?: string;
          giver_key_hash?: string | null;
          giver_name?: string;
          household_id?: string;
          id?: string;
          item_id?: string;
          share_link_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "wishlist_reservations_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "wishlist_reservations_item_fkey";
            columns: ["item_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "wishlist_items";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "wishlist_reservations_share_link_fkey";
            columns: ["share_link_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "wishlist_share_links";
            referencedColumns: ["id", "household_id"];
          },
        ];
      };
      wishlist_share_links: {
        Row: {
          code: string;
          created_at: string;
          disabled_at: string | null;
          expires_at: string;
          household_id: string;
          id: string;
          occasion: Database["public"]["Enums"]["wishlist_occasion"];
          occasion_date: string;
          updated_at: string;
          wishlist_id: string;
        };
        ComputedFields: never;
        Insert: {
          code?: string;
          created_at?: string;
          disabled_at?: string | null;
          expires_at: string;
          household_id: string;
          id?: string;
          occasion?: Database["public"]["Enums"]["wishlist_occasion"];
          occasion_date: string;
          updated_at?: string;
          wishlist_id: string;
        };
        Update: {
          code?: string;
          created_at?: string;
          disabled_at?: string | null;
          expires_at?: string;
          household_id?: string;
          id?: string;
          occasion?: Database["public"]["Enums"]["wishlist_occasion"];
          occasion_date?: string;
          updated_at?: string;
          wishlist_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "wishlist_share_links_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "wishlist_share_links_wishlist_fkey";
            columns: ["wishlist_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "wishlists";
            referencedColumns: ["id", "household_id"];
          },
        ];
      };
      wishlists: {
        Row: {
          created_at: string;
          household_id: string;
          id: string;
          member_id: string;
          member_kind: Database["public"]["Enums"]["member_kind"];
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          household_id?: string;
          id?: string;
          member_id: string;
          member_kind?: Database["public"]["Enums"]["member_kind"];
        };
        Update: {
          created_at?: string;
          household_id?: string;
          id?: string;
          member_id?: string;
          member_kind?: Database["public"]["Enums"]["member_kind"];
        };
        Relationships: [
          {
            foreignKeyName: "wishlists_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "wishlists_member_fkey";
            columns: ["member_id", "household_id", "member_kind"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id", "kind"];
          },
        ];
      };
    };
    Views: {
      child_teachers: {
        Row: {
          created_at: string | null;
          household_id: string | null;
          id: string | null;
          member_id: string | null;
          member_kind: Database["public"]["Enums"]["member_kind"] | null;
          name: string | null;
          phone: string | null;
          sort_order: number | null;
          subject: string | null;
          updated_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string | null;
          household_id?: string | null;
          id?: string | null;
          member_id?: string | null;
          member_kind?: Database["public"]["Enums"]["member_kind"] | null;
          name?: string | null;
          phone?: string | null;
          sort_order?: number | null;
          subject?: string | null;
          updated_at?: string | null;
        };
        Update: {
          created_at?: string | null;
          household_id?: string | null;
          id?: string | null;
          member_id?: string | null;
          member_kind?: Database["public"]["Enums"]["member_kind"] | null;
          name?: string | null;
          phone?: string | null;
          sort_order?: number | null;
          subject?: string | null;
          updated_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "contacts_for_member_fkey";
            columns: ["member_id", "household_id", "member_kind"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["id", "household_id", "kind"];
          },
          {
            foreignKeyName: "contacts_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Functions: {
      accept_invitation_with_color: {
        Args: {
          p_color: Database["public"]["Enums"]["member_color"];
          p_token: string;
        };
        Returns: string;
      };
      accept_required_consents: {
        Args: {
          p_adult: boolean;
          p_privacy_version_id: string;
          p_terms_version_id: string;
        };
        Returns: undefined;
      };
      add_household_member: {
        Args: {
          p_birth_date?: string;
          p_color: Database["public"]["Enums"]["member_color"];
          p_kind: Database["public"]["Enums"]["member_kind"];
          p_name: string;
          p_species?: Database["public"]["Enums"]["pet_species"];
        };
        Returns: string;
      };
      add_shopping_items: {
        Args: { p_assignee_member_ids?: string[]; p_items: Json };
        Returns: string[];
      };
      add_space_interest: {
        Args: { p_space: Database["public"]["Enums"]["space_key"] };
        Returns: undefined;
      };
      add_wishlist_item: {
        Args: {
          p_member_id: string;
          p_note?: string;
          p_occasion?: Database["public"]["Enums"]["wishlist_occasion"];
          p_photo_base64?: string;
          p_photo_content_type?: string;
          p_price_cents?: number;
          p_private_note?: string;
          p_shop_name?: string;
          p_title: string;
          p_url?: string;
        };
        Returns: string;
      };
      advance_after_confirm_step: {
        Args: Record<PropertyKey, never>;
        Returns: Database["public"]["Enums"]["after_confirm_step"];
      };
      allow_identity_change: {
        Args: { p_action: string; p_identity_id?: string; p_provider?: string };
        Returns: boolean;
      };
      answer_balance: { Args: { p_yes: boolean }; Returns: undefined };
      answer_preview: {
        Args: {
          p_answer: Database["public"]["Enums"]["preview_answer"];
          p_feature_key: string;
        };
        Returns: Database["public"]["Enums"]["preview_answer"];
      };
      apply_typical_week: {
        Args: { p_continue_event_ids?: string[]; p_school_year: number };
        Returns: number;
      };
      begin_icloud_link_attempt: {
        Args: { p_user_id: string };
        Returns: {
          allowed: boolean;
          attempt_id: string;
          retry_after: string;
        }[];
      };
      cancel_account_deletion: {
        Args: Record<PropertyKey, never>;
        Returns: undefined;
      };
      claim_calendar_outbox_items: {
        Args: {
          p_at?: string;
          p_is_fake: boolean;
          p_limit: number;
          p_user_id?: string;
        };
        Returns: {
          action: Database["public"]["Enums"]["calendar_outbox_action"];
          attempts: number;
          calendar_id: string;
          claim_token: string;
          event_id: string;
          id: string;
          provider_event_id: string;
        }[];
      };
      claim_push_deliveries: {
        Args: { p_at?: string; p_limit: number };
        Returns: {
          attempts: number;
          claim_token: string;
          id: string;
          kind: Database["public"]["Enums"]["push_delivery_kind"];
        }[];
      };
      claim_shop_link_read: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      clear_checked_shopping_items: {
        Args: { item_ids: string[] };
        Returns: {
          added_by_member_id: string | null;
          checked_at: string | null;
          created_at: string;
          household_id: string;
          id: string;
          name: string;
          quantity: string | null;
          updated_at: string;
        }[];
        SetofOptions: {
          from: "*";
          to: "shopping_items";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      clear_shopping_list: {
        Args: Record<PropertyKey, never>;
        Returns: {
          added_by_member_id: string | null;
          checked_at: string | null;
          created_at: string;
          household_id: string;
          id: string;
          name: string;
          quantity: string | null;
          updated_at: string;
        }[];
        SetofOptions: {
          from: "*";
          to: "shopping_items";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      complete_calendar_outbox_item: {
        Args: {
          p_claim_token?: string;
          p_id: string;
          p_provider_event_id?: string;
          p_provider_version?: string;
        };
        Returns: boolean;
      };
      complete_deadline: {
        Args: { p_deadline_id: string; p_due_date?: string };
        Returns: string;
      };
      complete_join_step: {
        Args: { p_step: Database["public"]["Enums"]["join_step"] };
        Returns: undefined;
      };
      complete_push_delivery: {
        Args: { p_claim_token: string; p_delivery_id: string };
        Returns: boolean;
      };
      complete_starter_list: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      confirm_event_fields: {
        Args: {
          p_event_id: string;
          p_fields?: Database["public"]["Enums"]["event_field"][];
        };
        Returns: undefined;
      };
      consume_link_request_slot: {
        Args: { p_client_ip: string };
        Returns: boolean;
      };
      count_imported_events: {
        Args: { p_from: string; p_to?: string };
        Returns: {
          event_count: number;
          provider: Database["public"]["Enums"]["calendar_provider"];
        }[];
      };
      count_unread_notifications: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      create_deadline: {
        Args: {
          p_assignee_member_ids?: string[];
          p_due_date: string;
          p_for_member_id?: string;
          p_is_private?: boolean;
          p_note?: string;
          p_recurrence?: Database["public"]["Enums"]["deadline_recurrence"];
          p_recurrence_interval_days?: number;
          p_reminder_days?: number[];
          p_title: string;
        };
        Returns: string;
      };
      create_event: {
        Args: {
          p_all_day?: boolean;
          p_client_request_id?: string;
          p_ends_at: string;
          p_escort_member_id?: string;
          p_escort_undecided?: boolean;
          p_location?: string;
          p_member_ids: string[];
          p_notes?: string;
          p_pickup_member_id?: string;
          p_pickup_undecided?: boolean;
          p_place_id?: string;
          p_recurrence?: Database["public"]["Enums"]["event_recurrence"];
          p_recurrence_until?: string;
          p_recurrence_weekdays?: number[];
          p_remind_rides?: boolean;
          p_reminder_minutes_before?: number;
          p_skip_school_days_off?: boolean;
          p_starts_at: string;
          p_title: string;
          p_until_school_end?: boolean;
          p_unverified_fields?: Database["public"]["Enums"]["event_field"][];
          p_viewer_ids?: string[];
          p_visibility: Database["public"]["Enums"]["event_visibility"];
        };
        Returns: string;
      };
      create_expense: {
        Args: {
          p_amount_cents: number;
          p_category: Database["public"]["Enums"]["expense_category"];
          p_client_request_id: string;
          p_description: string;
          p_is_private: boolean;
          p_paid_by_member_id: string;
          p_spent_on: string;
        };
        Returns: string;
      };
      create_helper: {
        Args: {
          p_client_request_id?: string;
          p_duration: Database["public"]["Enums"]["helper_access_duration"];
          p_name: string;
          p_relation: Database["public"]["Enums"]["helper_relation"];
        };
        Returns: {
          helper_id: string;
          token: string;
        }[];
      };
      create_household: {
        Args: {
          color: Database["public"]["Enums"]["member_color"];
          household_type: Database["public"]["Enums"]["household_type"];
          member_name: string;
          name: string;
        };
        Returns: string;
      };
      create_reusable_list: {
        Args: { p_name: string; p_template_key?: string };
        Returns: string;
      };
      create_todo: {
        Args: {
          p_assignee_member_ids?: string[];
          p_due_date?: string;
          p_for_member_id?: string;
          p_is_private?: boolean;
          p_title: string;
        };
        Returns: string;
      };
      current_household_id: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      current_member_welcome: {
        Args: Record<PropertyKey, never>;
        Returns: {
          inviter_name: string;
        }[];
      };
      delete_event_occurrence: {
        Args: {
          p_day: string;
          p_event_id: string;
          p_scope: Database["public"]["Enums"]["event_change_scope"];
        };
        Returns: undefined;
      };
      delete_manual_school_year: {
        Args: {
          p_region: Database["public"]["Enums"]["school_region"];
          p_school_year: number;
        };
        Returns: undefined;
      };
      delete_own_account: {
        Args: { p_expect_household_deletion: boolean };
        Returns: undefined;
      };
      delete_wishlist_item: { Args: { p_item_id: string }; Returns: undefined };
      disable_wishlist_share_link: {
        Args: { p_member_id: string };
        Returns: undefined;
      };
      dismiss_thanks: { Args: { p_thanks_id: string }; Returns: undefined };
      dismiss_today_card: {
        Args: {
          p_card: Database["public"]["Enums"]["today_card"];
          p_challenge_id?: string;
          p_day?: string;
          p_event_id?: string;
          p_milestone_id?: string;
          p_other_event_id?: string;
          p_subject_member_id?: string;
        };
        Returns: undefined;
      };
      end_icloud_link_attempt: {
        Args: { p_attempt_id: string; p_outcome: string; p_user_id: string };
        Returns: undefined;
      };
      end_my_other_sessions: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      end_my_session: { Args: { p_session_id: string }; Returns: undefined };
      fail_calendar_outbox_item: {
        Args: { p_claim_token?: string; p_id: string; p_retry_at: string };
        Returns: undefined;
      };
      fail_data_export: { Args: { p_id: string }; Returns: undefined };
      fail_push_delivery: {
        Args: {
          p_claim_token: string;
          p_delivery_id: string;
          p_retry_at: string;
        };
        Returns: boolean;
      };
      find_event_conflicts: {
        Args: {
          p_ends_at: string;
          p_escort_member_id?: string;
          p_exclude_event_id?: string;
          p_member_ids: string[];
          p_pickup_member_id?: string;
          p_starts_at: string;
        };
        Returns: {
          author_member_id: string;
          ends_at: string;
          escort_member_id: string;
          event_id: string;
          is_masked: boolean;
          member_id: string;
          member_ids: string[];
          occurrence_date: string;
          pickup_member_id: string;
          starts_at: string;
          title: string;
        }[];
      };
      finish_after_confirm_step: {
        Args: Record<PropertyKey, never>;
        Returns: Database["public"]["Enums"]["after_confirm_step"];
      };
      finish_data_export: {
        Args: { p_id: string; p_size_bytes: number };
        Returns: undefined;
      };
      finish_document_upload: {
        Args: { p_document_id: string };
        Returns: undefined;
      };
      finish_reusable_list: { Args: { p_list_id: string }; Returns: undefined };
      forget_data_export: { Args: { p_id: string }; Returns: undefined };
      get_account_deletion_outcome: {
        Args: Record<PropertyKey, never>;
        Returns: {
          deletes_household: boolean;
          next_admin_member_id: string;
        }[];
      };
      get_account_jobs_health: {
        Args: Record<PropertyKey, never>;
        Returns: {
          key_present: boolean;
          not_running: boolean;
          repeated_errors: boolean;
        }[];
      };
      get_after_confirm_step: {
        Args: Record<PropertyKey, never>;
        Returns: Database["public"]["Enums"]["after_confirm_step"];
      };
      get_balance_state: {
        Args: Record<PropertyKey, never>;
        Returns: {
          is_active: boolean;
          my_answer: Database["public"]["Enums"]["balance_answer"];
          offer_sheet: boolean;
          yes_member_ids: string[];
        }[];
      };
      get_document_space: {
        Args: Record<PropertyKey, never>;
        Returns: {
          max_file_bytes: number;
          quota_bytes: number;
          used_bytes: number;
        }[];
      };
      get_event_calendar_link: {
        Args: { p_event_id: string };
        Returns: {
          calendar_id: string;
          calendar_name: string;
          is_imported: boolean;
          is_sent: boolean;
          provider: Database["public"]["Enums"]["calendar_provider"];
          visibility_overridden: boolean;
        }[];
      };
      get_event_occurrence: {
        Args: { p_day?: string; p_event_id: string };
        Returns: {
          all_day: boolean;
          author_member_id: string;
          ends_at: string;
          escort_member_id: string;
          escort_mode: Database["public"]["Enums"]["ride_mode"];
          escort_undecided: boolean;
          id: string;
          is_modified: boolean;
          location: string;
          member_ids: string[];
          notes: string;
          occurrence_date: string;
          pickup_member_id: string;
          pickup_mode: Database["public"]["Enums"]["ride_mode"];
          pickup_undecided: boolean;
          recurrence: Database["public"]["Enums"]["event_recurrence"];
          recurrence_until: string;
          recurrence_until_school_end: boolean;
          recurrence_weekdays: number[];
          remind_rides: boolean;
          reminder_minutes_before: number;
          series_ends_at: string;
          series_starts_at: string;
          skip_school_days_off: boolean;
          starts_at: string;
          title: string;
          unverified_fields: Database["public"]["Enums"]["event_field"][];
          viewer_ids: string[];
          visibility: Database["public"]["Enums"]["event_visibility"];
        }[];
      };
      get_expense_balance: {
        Args: Record<PropertyKey, never>;
        Returns: {
          balance_cents: number;
          member_id: string;
          paid_cents: number;
          share_cents: number;
        }[];
      };
      get_expense_transfers: {
        Args: Record<PropertyKey, never>;
        Returns: {
          amount_cents: number;
          from_member_id: string;
          to_member_id: string;
        }[];
      };
      get_helper_link: { Args: { p_helper_id: string }; Returns: string };
      get_helper_page: { Args: { p_token: string }; Returns: Json };
      get_legal_versions: {
        Args: Record<PropertyKey, never>;
        Returns: {
          document: Database["public"]["Enums"]["legal_document"];
          effective_from: string;
          version_id: string;
        }[];
      };
      get_masked_event_occurrence: {
        Args: { p_day?: string; p_id: string };
        Returns: {
          author_name: string;
          ends_at: string;
          is_masked: boolean;
          starts_at: string;
        }[];
      };
      get_morning_digest: {
        Args: { p_day: string };
        Returns: {
          at: string;
          count: number;
          driver_member_id: string;
          event_id: string;
          leg: Database["public"]["Enums"]["ride_leg"];
          line: Database["public"]["Enums"]["morning_digest_line"];
          member_ids: string[];
          title: string;
        }[];
      };
      get_my_account_deletion: {
        Args: Record<PropertyKey, never>;
        Returns: {
          delete_on: string;
          deletes_household: boolean;
        }[];
      };
      get_my_consents: {
        Args: Record<PropertyKey, never>;
        Returns: {
          decided_at: string;
          granted: boolean;
          kind: Database["public"]["Enums"]["consent_kind"];
          privacy_effective_from: string;
          required_ok: boolean;
          terms_effective_from: string;
        }[];
      };
      get_my_data_export: {
        Args: Record<PropertyKey, never>;
        Returns: {
          expires_at: string;
          id: string;
          ready_at: string;
          requested_at: string;
          size_bytes: number;
          status: Database["public"]["Enums"]["data_export_status"];
        }[];
      };
      get_my_join_steps: {
        Args: Record<PropertyKey, never>;
        Returns: {
          calendar_done: boolean;
          completed_at: string;
          notifications_done: boolean;
          week_done: boolean;
        }[];
      };
      get_my_proposals_export: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      get_news: {
        Args: Record<PropertyKey, never>;
        Returns: {
          body: string;
          credit: string;
          credit_name: string;
          headline: string;
          highlights: Json;
          id: string;
          is_new: boolean;
          kind: Database["public"]["Enums"]["release_kind"];
          published_at: string;
          title: string;
          try_path: string;
        }[];
      };
      get_news_status: {
        Args: Record<PropertyKey, never>;
        Returns: {
          headline: string;
          new_count: number;
          sheet: Json;
        }[];
      };
      get_notification_preferences: {
        Args: Record<PropertyKey, never>;
        Returns: {
          assigned_todos: boolean;
          birthdays: boolean;
          deadlines: boolean;
          delivery_mode: Database["public"]["Enums"]["notification_delivery_mode"];
          digest_deadlines: boolean;
          digest_events: boolean;
          digest_rides: boolean;
          digest_shopping: boolean;
          digest_thanks: boolean;
          evening_digest_time: string;
          event_reminders: boolean;
          events: boolean;
          free_together: boolean;
          gifts: boolean;
          hide_content: boolean;
          morning_digest: boolean;
          quiet_hours: boolean;
          rides: boolean;
          school_calendar: boolean;
          shopping: boolean;
        }[];
      };
      get_preview_group: {
        Args: Record<PropertyKey, never>;
        Returns: {
          enabled: boolean;
          enabled_at: string;
          enabled_by_name: string;
        }[];
      };
      get_privacy_update: {
        Args: Record<PropertyKey, never>;
        Returns: {
          effective_from: string;
          privacy_version_id: string;
        }[];
      };
      get_proposal: {
        Args: { p_id: string };
        Returns: {
          area: Database["public"]["Enums"]["proposal_area"];
          body: string;
          created_at: string;
          id: string;
          is_mine: boolean;
          is_published: boolean;
          planned_month: string;
          released_at: string;
          status: Database["public"]["Enums"]["proposal_status"];
          steps: Json;
          thank_by_name: boolean;
          title: string;
          vote_count: number;
          voted_by_me: boolean;
        }[];
      };
      get_public_wishlist: {
        Args: { p_code: string; p_giver_key?: string };
        Returns: {
          child_color: Database["public"]["Enums"]["member_color"];
          child_name: string;
          items: Database["public"]["CompositeTypes"]["public_wishlist_item"][];
          occasion: Database["public"]["Enums"]["wishlist_occasion"];
          occasion_day: number;
          occasion_month: number;
          status: Database["public"]["Enums"]["wishlist_link_status"];
        }[];
      };
      get_public_wishlist_photo: {
        Args: { p_code: string; p_item_id: string };
        Returns: {
          content_type: string;
          data_base64: string;
        }[];
      };
      get_push_content: {
        Args: { p_claim_token: string; p_delivery_id: string };
        Returns: {
          age: number;
          at: string;
          is_hidden: boolean;
          item_count: number;
          kind: Database["public"]["Enums"]["notification_kind"];
          line: Database["public"]["Enums"]["morning_digest_line"];
          list_name: string;
          notification_id: string;
          person_name: string;
          place: string;
          school_region: Database["public"]["Enums"]["school_region"];
          school_year: number;
          title: string;
          years: number;
        }[];
      };
      get_today_layout: {
        Args: Record<PropertyKey, never>;
        Returns: {
          enabled: boolean;
          position: number;
          size: Database["public"]["Enums"]["today_tile_size"];
          tile: Database["public"]["Enums"]["today_tile"];
          updated_at: string;
        }[];
      };
      give_thanks: { Args: { p_todo_id: string }; Returns: undefined };
      has_consent_evidence_key: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      household_member_calendars: {
        Args: Record<PropertyKey, never>;
        Returns: {
          calendar_name: string;
          member_id: string;
          provider: Database["public"]["Enums"]["calendar_provider"];
          visibility: Database["public"]["Enums"]["event_visibility"];
        }[];
      };
      household_stale_calendar_accounts: {
        Args: Record<PropertyKey, never>;
        Returns: {
          account_id: string;
          last_synced_at: string;
          member_id: string;
          provider: Database["public"]["Enums"]["calendar_provider"];
          status: Database["public"]["Enums"]["calendar_account_status"];
        }[];
      };
      invitation_preview: {
        Args: { p_token: string };
        Returns: {
          caller_is_member: boolean;
          expires_at: string;
          household_name: string;
          invitee_color: Database["public"]["Enums"]["member_color"];
          invitee_name: string;
          inviter_color: Database["public"]["Enums"]["member_color"];
          inviter_name: string;
          members: Database["public"]["CompositeTypes"]["invitation_preview_member"][];
          message: string;
          status: Database["public"]["Enums"]["invitation_preview_status"];
        }[];
      };
      invite_adult: {
        Args: {
          p_color: Database["public"]["Enums"]["member_color"];
          p_name: string;
        };
        Returns: string;
      };
      list_active_preview_features: {
        Args: Record<PropertyKey, never>;
        Returns: {
          ends_on: string;
          key: string;
          my_answer: Database["public"]["Enums"]["preview_answer"];
          name: string;
          spaces_href: string;
        }[];
      };
      list_calendar_accounts_to_sync: {
        Args: {
          p_account_id?: string;
          p_is_fake?: boolean;
          p_limit?: number;
          p_synced_before?: string;
          p_user_id?: string;
        };
        Returns: {
          credentials_ciphertext: string;
          id: string;
          is_fake: boolean;
          last_synced_at: string;
          provider: Database["public"]["Enums"]["calendar_provider"];
          status: Database["public"]["Enums"]["calendar_account_status"];
        }[];
      };
      list_calendar_events: {
        Args: { p_from: string; p_to: string };
        Returns: {
          all_day: boolean;
          author_member_id: string;
          counts_for_free_time: boolean;
          ends_at: string;
          escort_member_id: string;
          escort_undecided: boolean;
          id: string;
          is_imported: boolean;
          is_masked: boolean;
          location: string;
          masked_id: string;
          member_ids: string[];
          pickup_member_id: string;
          pickup_undecided: boolean;
          recurrence_until_school_end: boolean;
          remind_rides: boolean;
          reminder_minutes_before: number;
          skip_school_days_off: boolean;
          source_provider: Database["public"]["Enums"]["calendar_provider"];
          starts_at: string;
          title: string;
          unverified_fields: Database["public"]["Enums"]["event_field"][];
          viewer_ids: string[];
          visibility: Database["public"]["Enums"]["event_visibility"];
        }[];
      };
      list_document_files_to_remove: {
        Args: { p_after?: string; p_limit: number };
        Returns: {
          object_path: string;
        }[];
      };
      list_event_overlaps: {
        Args: { p_from: string; p_to: string };
        Returns: {
          day: string;
          ends_at: string;
          event_id: string;
          is_masked: boolean;
          member_id: string;
          starts_at: string;
        }[];
      };
      list_event_rides: {
        Args: { p_count: number; p_event_id: string; p_from: string };
        Returns: {
          is_once: boolean;
          leg: Database["public"]["Enums"]["ride_leg"];
          member_id: string;
          mode: Database["public"]["Enums"]["ride_mode"];
          occurrence_date: string;
          turn_member_id: string;
          undecided: boolean;
        }[];
      };
      list_expired_data_exports: {
        Args: { p_limit: number };
        Returns: {
          export_id: string;
          object_path: string;
        }[];
      };
      list_household_events: {
        Args: { p_from: string; p_to: string };
        Returns: {
          author_member_id: string;
          ends_at: string;
          escort_member_id: string;
          id: string;
          is_masked: boolean;
          location: string;
          member_ids: string[];
          starts_at: string;
          title: string;
          visibility: Database["public"]["Enums"]["event_visibility"];
        }[];
      };
      list_household_events_with_source: {
        Args: { p_from: string; p_to: string };
        Returns: {
          author_member_id: string;
          counts_for_free_time: boolean;
          ends_at: string;
          escort_member_id: string;
          id: string;
          is_imported: boolean;
          is_masked: boolean;
          location: string;
          member_ids: string[];
          source_provider: Database["public"]["Enums"]["calendar_provider"];
          starts_at: string;
          title: string;
          visibility: Database["public"]["Enums"]["event_visibility"];
        }[];
      };
      list_my_proposals: {
        Args: Record<PropertyKey, never>;
        Returns: {
          area: Database["public"]["Enums"]["proposal_area"];
          created_at: string;
          id: string;
          is_published: boolean;
          planned_month: string;
          released_at: string;
          status: Database["public"]["Enums"]["proposal_status"];
          thank_by_name: boolean;
          title: string;
          vote_count: number;
          voted_by_me: boolean;
        }[];
      };
      list_my_sessions: {
        Args: Record<PropertyKey, never>;
        Returns: {
          device_kind: Database["public"]["Enums"]["session_device"];
          is_current: boolean;
          last_active_at: string;
          session_id: string;
        }[];
      };
      list_occasions: {
        Args: { p_from: string; p_to: string };
        Returns: {
          age: number;
          child_member_id: string;
          kind: Database["public"]["Enums"]["occasion_kind"];
          member_ids: string[];
          occasion_id: string;
          occurs_on: string;
          remind_same_day: boolean;
          remind_week_before: boolean;
          source: string;
          title: string;
          years: number;
        }[];
      };
      list_place_events: {
        Args: { p_place_id: string };
        Returns: {
          all_day: boolean;
          event_id: string;
          next_ends_at: string;
          next_starts_at: string;
          recurrence: Database["public"]["Enums"]["event_recurrence"];
          recurrence_weekdays: number[];
          title: string;
        }[];
      };
      list_proposals: {
        Args: { p_filter: string };
        Returns: {
          id: string;
          planned_month: string;
          released_at: string;
          status: Database["public"]["Enums"]["proposal_status"];
          title: string;
          vote_count: number;
          voted_by_me: boolean;
        }[];
      };
      list_push_targets: {
        Args: { p_claim_token: string; p_delivery_id: string };
        Returns: {
          auth: string;
          endpoint: string;
          id: string;
          p256dh: string;
          platform: Database["public"]["Enums"]["push_platform"];
          token: string;
        }[];
      };
      list_recurring_todos: {
        Args: { p_from: string; p_to: string };
        Returns: {
          at_time: string;
          clock: string;
          day: string;
          done_at: string;
          done_by_member_id: string;
          for_member_id: string;
          member_id: string;
          rotation: Database["public"]["Enums"]["recurring_todo_rotation"];
          time_slot: Database["public"]["Enums"]["recurring_todo_time"];
          title: string;
          todo_id: string;
        }[];
      };
      list_reusable_list_uses: {
        Args: Record<PropertyKey, never>;
        Returns: {
          changed_at: string;
          event_id: string;
          finished_on: string;
          id: string;
          list_id: string;
          occurrence_date: string;
        }[];
      };
      list_rides: {
        Args: { p_from: string; p_to: string };
        Returns: {
          child_member_ids: string[];
          event_id: string;
          is_once: boolean;
          leg: Database["public"]["Enums"]["ride_leg"];
          member_id: string;
          mode: Database["public"]["Enums"]["ride_mode"];
          occurrence_date: string;
          ride_at: string;
          title: string;
          undecided: boolean;
        }[];
      };
      list_school_days_off: {
        Args: { p_from: string; p_to: string };
        Returns: {
          at_time: string;
          closure_id: string;
          closure_kind: Database["public"]["Enums"]["school_closure_kind"];
          ends_on: string;
          member_ids: string[];
          name: string;
          period_id: string;
          source: string;
          starts_on: string;
        }[];
      };
      mark_external_calendar_failing: {
        Args: { p_at?: string; p_calendar_id: string };
        Returns: undefined;
      };
      mark_morning_digest_intro_seen: {
        Args: Record<PropertyKey, never>;
        Returns: undefined;
      };
      mark_news_opened: {
        Args: Record<PropertyKey, never>;
        Returns: undefined;
      };
      mark_news_sheet_shown: {
        Args: { p_release_id: string };
        Returns: undefined;
      };
      mark_notifications_read: {
        Args: { p_ids: string[] };
        Returns: undefined;
      };
      mark_password_changed: {
        Args: Record<PropertyKey, never>;
        Returns: undefined;
      };
      mark_privacy_version_read: {
        Args: { p_privacy_version_id: string };
        Returns: undefined;
      };
      pin_space: {
        Args: { p_space: Database["public"]["Enums"]["space_key"] };
        Returns: undefined;
      };
      preview_recurring_todo: {
        Args: {
          p_member_ids: string[];
          p_repeat: Database["public"]["Enums"]["recurring_todo_repeat"];
          p_rotation: Database["public"]["Enums"]["recurring_todo_rotation"];
          p_todo_id: string;
          p_weekdays: number[];
        };
        Returns: {
          day: string;
          member_id: string;
          turn_restarts: boolean;
        }[];
      };
      preview_ride_rotation: {
        Args: {
          p_count: number;
          p_event_id: string;
          p_leg: Database["public"]["Enums"]["ride_leg"];
          p_member_ids: string[];
        };
        Returns: {
          member_id: string;
          occurrence_date: string;
        }[];
      };
      propose_challenge: {
        Args: {
          p_ends_on: string;
          p_icon: string;
          p_member_ids: string[];
          p_target_count: number;
          p_template_key: string;
          p_title: string;
        };
        Returns: string;
      };
      record_calendar_sync_result: {
        Args: {
          p_account_id: string;
          p_at?: string;
          p_outcome: Database["public"]["Enums"]["calendar_sync_outcome"];
        };
        Returns: undefined;
      };
      record_challenge_step: {
        Args: { p_challenge_id: string; p_client_request_id?: string };
        Returns: number;
      };
      record_invitation_mail: {
        Args: { p_invitation_id: string };
        Returns: undefined;
      };
      regenerate_helper_link: {
        Args: { p_client_request_id?: string; p_helper_id: string };
        Returns: string;
      };
      register_push_subscription: {
        Args: {
          p_auth?: string;
          p_endpoint?: string;
          p_p256dh?: string;
          p_platform: Database["public"]["Enums"]["push_platform"];
          p_token?: string;
        };
        Returns: string;
      };
      remove_push_subscription: {
        Args: { p_subscription_id: string };
        Returns: boolean;
      };
      remove_space_interest: {
        Args: { p_space: Database["public"]["Enums"]["space_key"] };
        Returns: undefined;
      };
      rename_reusable_list: {
        Args: { p_list_id: string; p_name: string };
        Returns: undefined;
      };
      renew_helper_access: {
        Args: {
          p_client_request_id?: string;
          p_duration: Database["public"]["Enums"]["helper_access_duration"];
          p_helper_id: string;
        };
        Returns: string;
      };
      renew_invitation: { Args: { p_member_id: string }; Returns: undefined };
      request_account_deletion: {
        Args: { p_expect_household_deletion: boolean };
        Returns: string;
      };
      request_helper_relay: { Args: { p_token: string }; Returns: undefined };
      request_invitation_link: {
        Args: { p_token: string };
        Returns: undefined;
      };
      request_ride: {
        Args: {
          p_event_id: string;
          p_leg: Database["public"]["Enums"]["ride_leg"];
          p_member_id: string;
          p_occurrence_date: string;
        };
        Returns: undefined;
      };
      reserve_public_wishlist_item: {
        Args: {
          p_code: string;
          p_giver_key: string;
          p_item_id: string;
          p_name: string;
        };
        Returns: Database["public"]["Enums"]["wishlist_reservation_outcome"];
      };
      reset_occurrence_ride: {
        Args: {
          p_day: string;
          p_event_id: string;
          p_leg: Database["public"]["Enums"]["ride_leg"];
        };
        Returns: undefined;
      };
      respond_challenge: {
        Args: { p_accept: boolean; p_challenge_id: string };
        Returns: undefined;
      };
      respond_helper_occurrence: {
        Args: {
          p_event_id: string;
          p_occurrence_date: string;
          p_response: Database["public"]["Enums"]["helper_response"];
          p_ride_leg: Database["public"]["Enums"]["ride_leg"];
          p_token: string;
        };
        Returns: Database["public"]["Enums"]["helper_response_outcome"];
      };
      restart_reusable_list: {
        Args: { p_list_id: string };
        Returns: undefined;
      };
      restore_shopping_items: {
        Args: { item_ids: string[] };
        Returns: {
          added_by_member_id: string | null;
          checked_at: string | null;
          created_at: string;
          household_id: string;
          id: string;
          name: string;
          quantity: string | null;
          updated_at: string;
        }[];
        SetofOptions: {
          from: "*";
          to: "shopping_items";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      revoke_helper: { Args: { p_helper_id: string }; Returns: undefined };
      run_account_job: {
        Args: {
          p_at?: string;
          p_job: Database["public"]["Enums"]["account_job"];
        };
        Returns: number;
      };
      run_documents_job: {
        Args: { p_at?: string; p_household_id: string };
        Returns: number;
      };
      run_gamification_job: {
        Args: { p_at?: string; p_household_id: string };
        Returns: number;
      };
      run_notification_job: {
        Args: {
          p_at?: string;
          p_household_id: string;
          p_job: Database["public"]["Enums"]["notification_job"];
        };
        Returns: number;
      };
      run_recurring_todos_job: {
        Args: { p_at?: string; p_household_id: string };
        Returns: {
          checks_deleted: number;
          notifications_created: number;
        }[];
      };
      run_reusable_lists_job: {
        Args: { p_at?: string; p_household_id: string };
        Returns: number;
      };
      run_shopping_purge: {
        Args: { p_at?: string; p_household_id: string };
        Returns: number;
      };
      run_today_job: {
        Args: { p_at?: string; p_household_id: string };
        Returns: number;
      };
      run_wishlist_cleanup: {
        Args: { p_household_id: string; p_today?: string };
        Returns: number;
      };
      save_calendar_account: {
        Args: {
          p_credentials_ciphertext: string;
          p_email: string;
          p_is_fake?: boolean;
          p_provider: Database["public"]["Enums"]["calendar_provider"];
          p_provider_account_id: string;
          p_user_id: string;
        };
        Returns: {
          account_id: string;
          is_new: boolean;
        }[];
      };
      save_child_profile: {
        Args: {
          p_birth_date?: string;
          p_clothing_size?: string;
          p_color: Database["public"]["Enums"]["member_color"];
          p_member_id: string;
          p_name: string;
          p_notes?: string;
          p_pajama_size?: string;
          p_school_class?: string;
          p_school_days?: number[];
          p_school_ends_at?: string;
          p_school_name?: string;
          p_school_note?: string;
          p_school_starts_at?: string;
          p_shoe_size?: string;
          p_teachers: Json;
        };
        Returns: undefined;
      };
      save_child_school_week: {
        Args: {
          p_day_times?: Json;
          p_days?: number[];
          p_ends_at?: string;
          p_member_id: string;
          p_starts_at?: string;
        };
        Returns: undefined;
      };
      save_external_calendars: {
        Args: { p_account_id: string; p_calendars: Json };
        Returns: number;
      };
      save_household_resolutions: {
        Args: { p_template_keys: string[]; p_titles: string[]; p_year: number };
        Returns: undefined;
      };
      save_manual_school_year: {
        Args: {
          p_ends_on: string;
          p_periods?: Json;
          p_region: Database["public"]["Enums"]["school_region"];
          p_school_year: number;
          p_starts_on: string;
        };
        Returns: string;
      };
      save_occasion: {
        Args: {
          p_day?: number;
          p_kind?: Database["public"]["Enums"]["occasion_kind"];
          p_member_ids?: string[];
          p_month?: number;
          p_occasion_id?: string;
          p_remind_same_day?: boolean;
          p_remind_week_before?: boolean;
          p_title?: string;
          p_year?: number;
        };
        Returns: string;
      };
      save_pet_profile: {
        Args: {
          p_color: Database["public"]["Enums"]["member_color"];
          p_date?: string;
          p_date_kind?: Database["public"]["Enums"]["pet_date_kind"];
          p_date_precision?: Database["public"]["Enums"]["pet_date_precision"];
          p_date_year?: number;
          p_food?: string;
          p_member_id: string;
          p_name: string;
          p_note?: string;
          p_photo_base64?: string;
          p_photo_content_type?: string;
          p_remove_photo?: boolean;
          p_species?: Database["public"]["Enums"]["pet_species"];
          p_vet_clinic?: string;
          p_vet_name?: string;
          p_vet_phone?: string;
        };
        Returns: undefined;
      };
      save_recurring_todo: {
        Args: {
          p_at_time: string;
          p_client_request_id: string;
          p_for_member_id: string;
          p_member_ids: string[];
          p_notify: boolean;
          p_repeat: Database["public"]["Enums"]["recurring_todo_repeat"];
          p_rotation: Database["public"]["Enums"]["recurring_todo_rotation"];
          p_time_slot: Database["public"]["Enums"]["recurring_todo_time"];
          p_title: string;
          p_todo_id: string;
          p_weekdays: number[];
        };
        Returns: string;
      };
      save_reusable_list_item: {
        Args: {
          p_item_id: string;
          p_list_id: string;
          p_name: string;
          p_note?: string;
        };
        Returns: string;
      };
      save_school_closure: {
        Args: {
          p_at_time?: string;
          p_closure_id?: string;
          p_ends_on?: string;
          p_kind?: Database["public"]["Enums"]["school_closure_kind"];
          p_member_ids?: string[];
          p_reason?: string;
          p_starts_on?: string;
        };
        Returns: string;
      };
      save_school_rides: { Args: { p_rides: Json }; Returns: undefined };
      search_household: {
        Args: {
          p_from?: string;
          p_kinds?: Database["public"]["Enums"]["search_result_kind"][];
          p_member_id?: string;
          p_text?: string;
          p_to?: string;
        };
        Returns: {
          assignee_member_id: string;
          assignee_member_ids: string[];
          author_member_id: string;
          due_date: string;
          ends_at: string;
          escort_member_id: string;
          for_member_id: string;
          id: string;
          is_masked: boolean;
          is_private: boolean;
          kind: Database["public"]["Enums"]["search_result_kind"];
          location: string;
          member_ids: string[];
          occurrence_day: string;
          quantity: string;
          recurrence: Database["public"]["Enums"]["event_recurrence"];
          recurrence_weekdays: number[];
          series_starts_on: string;
          sort_index: number;
          source_provider: Database["public"]["Enums"]["calendar_provider"];
          starts_at: string;
          title: string;
          visibility: Database["public"]["Enums"]["event_visibility"];
        }[];
      };
      set_balance_area_owners: {
        Args: {
          p_area: Database["public"]["Enums"]["balance_area"];
          p_member_ids: string[];
        };
        Returns: undefined;
      };
      set_child_school_region: {
        Args: {
          p_member_ids: string[];
          p_region?: Database["public"]["Enums"]["school_region"];
        };
        Returns: undefined;
      };
      set_consent: {
        Args: {
          p_granted: boolean;
          p_kind: Database["public"]["Enums"]["consent_kind"];
          p_source?: Database["public"]["Enums"]["consent_source"];
        };
        Returns: undefined;
      };
      set_event_also_on: {
        Args: { p_enabled: boolean; p_event_id: string };
        Returns: undefined;
      };
      set_event_helper: {
        Args: {
          p_event_id: string;
          p_helper_id: string;
          p_ride_leg: Database["public"]["Enums"]["ride_leg"];
        };
        Returns: undefined;
      };
      set_event_reusable_list: {
        Args: { p_event_id: string; p_list_id: string };
        Returns: undefined;
      };
      set_event_ride: {
        Args: {
          p_event_id: string;
          p_leg: Database["public"]["Enums"]["ride_leg"];
          p_member_ids: string[];
          p_mode: Database["public"]["Enums"]["ride_mode"];
        };
        Returns: undefined;
      };
      set_household_organizers: {
        Args: { p_client_request_id: string; p_member_ids: string[] };
        Returns: undefined;
      };
      set_my_emergency_phone: { Args: { p_phone: string }; Returns: undefined };
      set_new_events_calendar: {
        Args: { p_calendar_id: string };
        Returns: undefined;
      };
      set_notification_options: {
        Args: {
          p_delivery_mode?: Database["public"]["Enums"]["notification_delivery_mode"];
          p_evening_digest_time?: string;
          p_morning_digest_weekdays?: number[];
        };
        Returns: undefined;
      };
      set_notification_preference: {
        Args: {
          p_enabled: boolean;
          p_preference: Database["public"]["Enums"]["notification_preference"];
        };
        Returns: undefined;
      };
      set_occurrence_ride: {
        Args: {
          p_day: string;
          p_event_id: string;
          p_leg: Database["public"]["Enums"]["ride_leg"];
          p_member_id: string;
          p_undecided: boolean;
        };
        Returns: undefined;
      };
      set_preview_group: {
        Args: { p_on: boolean };
        Returns: {
          enabled: boolean;
          enabled_at: string;
          enabled_by_name: string;
        }[];
      };
      set_proposal_thanks: {
        Args: { p_id: string; p_on: boolean };
        Returns: boolean;
      };
      set_proposal_vote: {
        Args: { p_proposal_id: string; p_voted: boolean };
        Returns: {
          vote_count: number;
          voted_by_me: boolean;
        }[];
      };
      set_recurring_todo_done: {
        Args: { p_done: boolean; p_todo_id: string };
        Returns: undefined;
      };
      set_reusable_list_item_checked: {
        Args: {
          p_checked: boolean;
          p_event_id?: string;
          p_item_id: string;
          p_occurrence_date?: string;
        };
        Returns: undefined;
      };
      set_today_layout: {
        Args: {
          p_sizes: Database["public"]["Enums"]["today_tile_size"][];
          p_tiles: Database["public"]["Enums"]["today_tile"][];
        };
        Returns: undefined;
      };
      settle_expenses: {
        Args: { p_client_request_id: string; p_expense_ids: string[] };
        Returns: string;
      };
      share_wishlist: {
        Args: {
          p_member_id: string;
          p_occasion?: Database["public"]["Enums"]["wishlist_occasion"];
        };
        Returns: {
          code: string;
          expires_at: string;
          occasion: Database["public"]["Enums"]["wishlist_occasion"];
          occasion_date: string;
        }[];
      };
      snooze_child_birthday_alert: {
        Args: { p_notification_id: string };
        Returns: undefined;
      };
      space_interest_counts: {
        Args: Record<PropertyKey, never>;
        Returns: {
          adults: number;
          households: number;
          space: Database["public"]["Enums"]["space_key"];
        }[];
      };
      start_data_export: { Args: Record<PropertyKey, never>; Returns: string };
      start_document_upload: {
        Args: {
          p_client_request_id: string;
          p_deadline_id: string;
          p_is_private: boolean;
          p_mime_type: string;
          p_page_count: number;
          p_size_bytes: number;
          p_title: string;
          p_topic: Database["public"]["Enums"]["document_topic"];
        };
        Returns: {
          document_id: string;
          object_path: string;
        }[];
      };
      submit_proposal: {
        Args: {
          p_body: string;
          p_client_request_id: string;
          p_thank_by_name: boolean;
          p_title: string;
        };
        Returns: string;
      };
      sync_external_calendar_events: {
        Args: {
          p_at?: string;
          p_calendar_id: string;
          p_cursor?: string;
          p_events: Json;
          p_full: boolean;
        };
        Returns: {
          deleted_count: number;
          imported_count: number;
        }[];
      };
      take_account_deletion_mails: {
        Args: { p_limit: number };
        Returns: {
          deleted_on: string;
          email: string;
        }[];
      };
      take_my_account_deletion_cancelled: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      turn_off_balance: {
        Args: Record<PropertyKey, never>;
        Returns: undefined;
      };
      undo_added_shopping_items: {
        Args: { item_ids: string[] };
        Returns: string[];
      };
      undo_complete_deadline: {
        Args: { p_deadline_id: string; p_due_date: string };
        Returns: undefined;
      };
      undo_expense_settlement: {
        Args: { p_settlement_id: string };
        Returns: undefined;
      };
      unpin_space: {
        Args: { p_space: Database["public"]["Enums"]["space_key"] };
        Returns: undefined;
      };
      unregister_push_subscription: {
        Args: { p_endpoint?: string; p_token?: string };
        Returns: undefined;
      };
      update_calendar_account_credentials: {
        Args: {
          p_account_id: string;
          p_credentials_ciphertext: string;
          p_previous_ciphertext: string;
        };
        Returns: boolean;
      };
      update_deadline: {
        Args: {
          p_assignee_member_ids: string[];
          p_deadline_id: string;
          p_due_date: string;
          p_for_member_id: string;
          p_is_private: boolean;
          p_note: string;
          p_recurrence?: Database["public"]["Enums"]["deadline_recurrence"];
          p_recurrence_interval_days?: number;
          p_reminder_days: number[];
          p_title: string;
        };
        Returns: undefined;
      };
      update_document: {
        Args: {
          p_deadline_id: string;
          p_document_id: string;
          p_is_private: boolean;
          p_title: string;
          p_topic: Database["public"]["Enums"]["document_topic"];
        };
        Returns: undefined;
      };
      update_event: {
        Args: {
          p_all_day?: boolean;
          p_day: string;
          p_ends_at: string;
          p_escort_member_id: string;
          p_escort_undecided?: boolean;
          p_event_id: string;
          p_location: string;
          p_member_ids: string[];
          p_notes: string;
          p_pickup_member_id?: string;
          p_pickup_undecided?: boolean;
          p_place_id?: string;
          p_recurrence: Database["public"]["Enums"]["event_recurrence"];
          p_recurrence_until: string;
          p_recurrence_weekdays: number[];
          p_remind_rides?: boolean;
          p_reminder_minutes_before?: number;
          p_skip_school_days_off?: boolean;
          p_starts_at: string;
          p_title: string;
          p_until_school_end?: boolean;
          p_viewer_ids?: string[];
          p_visibility: Database["public"]["Enums"]["event_visibility"];
        };
        Returns: {
          day: string;
          id: string;
        }[];
      };
      update_event_occurrence: {
        Args: {
          p_day: string;
          p_ends_at: string;
          p_escort_member_id: string;
          p_escort_undecided?: boolean;
          p_event_id: string;
          p_location: string;
          p_notes: string;
          p_pickup_member_id?: string;
          p_pickup_undecided?: boolean;
          p_starts_at: string;
          p_title: string;
        };
        Returns: undefined;
      };
      update_event_visibility: {
        Args: {
          p_day: string;
          p_event_id: string;
          p_viewer_ids?: string[];
          p_visibility: Database["public"]["Enums"]["event_visibility"];
        };
        Returns: {
          day: string;
          id: string;
        }[];
      };
      update_expense: {
        Args: {
          p_amount_cents: number;
          p_category: Database["public"]["Enums"]["expense_category"];
          p_description: string;
          p_expense_id: string;
          p_is_private: boolean;
          p_paid_by_member_id: string;
          p_spent_on: string;
        };
        Returns: undefined;
      };
      update_shopping_item: {
        Args: {
          p_assignee_member_ids: string[];
          p_item_id: string;
          p_name: string;
          p_quantity: string;
        };
        Returns: undefined;
      };
      update_todo: {
        Args: {
          p_assignee_member_ids: string[];
          p_due_date: string;
          p_for_member_id: string;
          p_is_private: boolean;
          p_title: string;
          p_todo_id: string;
        };
        Returns: undefined;
      };
      update_wishlist_item: {
        Args: {
          p_item_id: string;
          p_note?: string;
          p_occasion?: Database["public"]["Enums"]["wishlist_occasion"];
          p_private_note?: string;
          p_title: string;
        };
        Returns: undefined;
      };
    };
    Enums: {
      account_job:
        | "deletions"
        | "exports"
        | "mail_purge"
        | "evidence_purge"
        | "consentless_accounts";
      after_confirm_step: "none" | "password" | "consents";
      appearance_mode: "light" | "dark" | "system";
      balance_answer: "yes" | "not_now";
      balance_area:
        | "groceries_kitchen"
        | "school"
        | "pets"
        | "home_bills"
        | "car"
        | "birthdays_gifts";
      calendar_account_status: "active" | "reconnect" | "temporary_error";
      calendar_direction: "two_way" | "incoming";
      calendar_outbox_action: "create" | "update" | "delete";
      calendar_provider: "google" | "outlook" | "icloud";
      calendar_sync_outcome: "ok" | "auth_error" | "temporary_error";
      challenge_response: "pending" | "accepted";
      challenge_status: "active" | "succeeded" | "ended";
      consent_kind:
        | "terms_and_privacy"
        | "adult"
        | "product_news_email"
        | "usage_analytics"
        | "assistant_questions";
      consent_source: "signup" | "settings" | "first_use" | "update";
      contact_category:
        "school_sports" | "home" | "family_friends" | "car_paperwork" | "other";
      data_export_status: "preparing" | "ready" | "failed";
      deadline_recurrence:
        | "none"
        | "monthly"
        | "every_3_months"
        | "every_6_months"
        | "yearly"
        | "every_n_days";
      document_status: "uploading" | "ready";
      document_topic:
        "home" | "car" | "school" | "pets" | "warranties" | "bills";
      event_change_scope: "this" | "following";
      event_field: "title" | "day" | "time" | "members" | "location";
      event_recurrence:
        "none" | "daily" | "weekly" | "biweekly" | "monthly" | "yearly";
      event_visibility: "private" | "busy" | "selected" | "household";
      expense_category:
        "groceries" | "home" | "children" | "pets" | "car" | "other";
      external_event_origin: "imported" | "sent";
      helper_access_duration: "one_month" | "three_months" | "until_june";
      helper_relation: "grandparent" | "babysitter" | "aunt_uncle" | "friend";
      helper_response: "yes" | "no";
      helper_response_outcome:
        | "saved"
        | "unavailable"
        | "already_started"
        | "too_many_changes"
        | "rate_limited";
      household_milestone_kind:
        | "things_done"
        | "first_week_together"
        | "resolution_kept"
        | "habit_occurrences";
      household_type:
        "single" | "couple" | "family_with_children" | "roommates";
      invitation_preview_status: "valid" | "invalid" | "expired";
      invitation_status: "pending" | "accepted" | "revoked";
      join_step: "calendar" | "notifications" | "week";
      legal_document: "terms" | "privacy";
      lens: "io" | "nest";
      member_color:
        | "pomodoro"
        | "glicine"
        | "salvia"
        | "cobalto"
        | "zafferano"
        | "lampone"
        | "ceruleo"
        | "peonia"
        | "basilico"
        | "cannella";
      member_kind: "adult" | "child" | "pet";
      morning_digest_line:
        | "events"
        | "ride"
        | "todos"
        | "deadlines_today"
        | "deadlines_tomorrow"
        | "shopping"
        | "free_together"
        | "thanks";
      notification_delivery_mode: "each" | "mine_now" | "digest_only";
      notification_job:
        | "free_together"
        | "deadline_reminders"
        | "shopping_digest"
        | "purge"
        | "event_reminders"
        | "ride_reminders"
        | "overlaps"
        | "push_digests"
        | "push_purge"
        | "birthdays"
        | "school_year"
        | "reusable_list_reminders";
      notification_kind:
        | "todo_assigned"
        | "deadline_reminder"
        | "free_together"
        | "event_time_changed"
        | "shopping_added"
        | "gift_taken"
        | "member_joined"
        | "event_reminder"
        | "ride_reminder"
        | "overlap_tomorrow"
        | "ride_request"
        | "household_handed_over"
        | "data_export_ready"
        | "occasion_reminder"
        | "child_birthday_soon"
        | "school_calendar_published"
        | "typical_week_review"
        | "reusable_list_reminder"
        | "ride_assigned"
        | "helper_accepted"
        | "helper_declined"
        | "helper_expiring"
        | "helper_link_requested"
        | "recurring_todo_turn"
        | "invitation_link_requested";
      notification_preference:
        | "events"
        | "assigned_todos"
        | "shopping"
        | "free_together"
        | "morning_digest"
        | "quiet_hours"
        | "hide_content"
        | "rides"
        | "event_reminders"
        | "deadlines"
        | "gifts"
        | "digest_events"
        | "digest_rides"
        | "digest_deadlines"
        | "digest_thanks"
        | "digest_shopping"
        | "birthdays"
        | "school_calendar";
      occasion_kind: "birthday" | "anniversary" | "name_day" | "other";
      pet_date_kind: "birth" | "adoption";
      pet_date_precision: "day" | "year";
      pet_species: "dog" | "cat" | "other";
      place_category:
        "home" | "school" | "sport" | "activity" | "family" | "shop" | "other";
      preview_answer: "ok" | "problem";
      proposal_area: "today" | "calendar" | "home" | "spaces" | "settings";
      proposal_status:
        | "received"
        | "new"
        | "reviewing"
        | "planned"
        | "in_progress"
        | "released"
        | "not_now";
      push_delivery_kind: "single" | "evening_digest" | "morning_digest";
      push_platform: "web" | "apns" | "fcm";
      recurring_todo_repeat: "daily" | "weekdays";
      recurring_todo_rotation: "rotation" | "weekday" | "anyone";
      recurring_todo_time: "anytime" | "morning" | "evening" | "at";
      release_kind: "small" | "major";
      reusable_list_icon:
        | "generic"
        | "swim"
        | "beach"
        | "backpack"
        | "mountain"
        | "camping"
        | "travel";
      ride_leg: "escort" | "pickup";
      ride_mode: "same_person" | "rotation" | "each_time";
      school_closure_kind: "all_day" | "leaves_early" | "enters_late";
      school_region:
        | "abruzzo"
        | "basilicata"
        | "calabria"
        | "campania"
        | "emilia_romagna"
        | "friuli_venezia_giulia"
        | "lazio"
        | "liguria"
        | "lombardia"
        | "marche"
        | "molise"
        | "piemonte"
        | "puglia"
        | "sardegna"
        | "sicilia"
        | "toscana"
        | "bolzano"
        | "trento"
        | "umbria"
        | "valle_d_aosta"
        | "veneto";
      search_result_kind: "event" | "deadline" | "todo" | "shopping_item";
      session_device: "phone" | "tablet" | "computer" | "unknown";
      space_key:
        | "meals"
        | "couple"
        | "wellbeing"
        | "together"
        | "hobbies"
        | "chores"
        | "projects"
        | "expenses"
        | "children"
        | "pets";
      today_background: "house" | "sea" | "city" | "plain" | "photo";
      today_background_tint: "sage" | "sky" | "sand" | "lavender" | "grey";
      today_card:
        | "morning_digest"
        | "welcome"
        | "household_empty"
        | "member_joined"
        | "overlap"
        | "milestone"
        | "challenge_active"
        | "challenge_end"
        | "free_together"
        | "resolutions_january";
      today_tile:
        "day" | "my_things" | "shopping" | "deadlines" | "pets" | "birthdays";
      today_tile_size: "expanded" | "count_only";
      travel_mode: "car" | "walk";
      wishlist_item_state: "free" | "mine" | "taken";
      wishlist_link_status: "active" | "inactive";
      wishlist_occasion: "christmas" | "birthday" | "none";
      wishlist_reservation_outcome:
        | "reserved"
        | "taken"
        | "not_found"
        | "inactive"
        | "rate_limited"
        | "invalid_name"
        | "invalid_key";
    };
    CompositeTypes: {
      invitation_preview_member: {
        initial: string | null;
        color: Database["public"]["Enums"]["member_color"] | null;
        name: string | null;
      };
      public_wishlist_item: {
        id: string | null;
        title: string | null;
        url: string | null;
        shop_name: string | null;
        note: string | null;
        price_cents: number | null;
        has_photo: boolean | null;
        state: Database["public"]["Enums"]["wishlist_item_state"] | null;
      };
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  "public"
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      account_job: [
        "deletions",
        "exports",
        "mail_purge",
        "evidence_purge",
        "consentless_accounts",
      ],
      after_confirm_step: ["none", "password", "consents"],
      appearance_mode: ["light", "dark", "system"],
      balance_answer: ["yes", "not_now"],
      balance_area: [
        "groceries_kitchen",
        "school",
        "pets",
        "home_bills",
        "car",
        "birthdays_gifts",
      ],
      calendar_account_status: ["active", "reconnect", "temporary_error"],
      calendar_direction: ["two_way", "incoming"],
      calendar_outbox_action: ["create", "update", "delete"],
      calendar_provider: ["google", "outlook", "icloud"],
      calendar_sync_outcome: ["ok", "auth_error", "temporary_error"],
      challenge_response: ["pending", "accepted"],
      challenge_status: ["active", "succeeded", "ended"],
      consent_kind: [
        "terms_and_privacy",
        "adult",
        "product_news_email",
        "usage_analytics",
        "assistant_questions",
      ],
      consent_source: ["signup", "settings", "first_use", "update"],
      contact_category: [
        "school_sports",
        "home",
        "family_friends",
        "car_paperwork",
        "other",
      ],
      data_export_status: ["preparing", "ready", "failed"],
      deadline_recurrence: [
        "none",
        "monthly",
        "every_3_months",
        "every_6_months",
        "yearly",
        "every_n_days",
      ],
      document_status: ["uploading", "ready"],
      document_topic: ["home", "car", "school", "pets", "warranties", "bills"],
      event_change_scope: ["this", "following"],
      event_field: ["title", "day", "time", "members", "location"],
      event_recurrence: [
        "none",
        "daily",
        "weekly",
        "biweekly",
        "monthly",
        "yearly",
      ],
      event_visibility: ["private", "busy", "selected", "household"],
      expense_category: [
        "groceries",
        "home",
        "children",
        "pets",
        "car",
        "other",
      ],
      external_event_origin: ["imported", "sent"],
      helper_access_duration: ["one_month", "three_months", "until_june"],
      helper_relation: ["grandparent", "babysitter", "aunt_uncle", "friend"],
      helper_response: ["yes", "no"],
      helper_response_outcome: [
        "saved",
        "unavailable",
        "already_started",
        "too_many_changes",
        "rate_limited",
      ],
      household_milestone_kind: [
        "things_done",
        "first_week_together",
        "resolution_kept",
        "habit_occurrences",
      ],
      household_type: ["single", "couple", "family_with_children", "roommates"],
      invitation_preview_status: ["valid", "invalid", "expired"],
      invitation_status: ["pending", "accepted", "revoked"],
      join_step: ["calendar", "notifications", "week"],
      legal_document: ["terms", "privacy"],
      lens: ["io", "nest"],
      member_color: [
        "pomodoro",
        "glicine",
        "salvia",
        "cobalto",
        "zafferano",
        "lampone",
        "ceruleo",
        "peonia",
        "basilico",
        "cannella",
      ],
      member_kind: ["adult", "child", "pet"],
      morning_digest_line: [
        "events",
        "ride",
        "todos",
        "deadlines_today",
        "deadlines_tomorrow",
        "shopping",
        "free_together",
        "thanks",
      ],
      notification_delivery_mode: ["each", "mine_now", "digest_only"],
      notification_job: [
        "free_together",
        "deadline_reminders",
        "shopping_digest",
        "purge",
        "event_reminders",
        "ride_reminders",
        "overlaps",
        "push_digests",
        "push_purge",
        "birthdays",
        "school_year",
        "reusable_list_reminders",
      ],
      notification_kind: [
        "todo_assigned",
        "deadline_reminder",
        "free_together",
        "event_time_changed",
        "shopping_added",
        "gift_taken",
        "member_joined",
        "event_reminder",
        "ride_reminder",
        "overlap_tomorrow",
        "ride_request",
        "household_handed_over",
        "data_export_ready",
        "occasion_reminder",
        "child_birthday_soon",
        "school_calendar_published",
        "typical_week_review",
        "reusable_list_reminder",
        "ride_assigned",
        "helper_accepted",
        "helper_declined",
        "helper_expiring",
        "helper_link_requested",
        "recurring_todo_turn",
        "invitation_link_requested",
      ],
      notification_preference: [
        "events",
        "assigned_todos",
        "shopping",
        "free_together",
        "morning_digest",
        "quiet_hours",
        "hide_content",
        "rides",
        "event_reminders",
        "deadlines",
        "gifts",
        "digest_events",
        "digest_rides",
        "digest_deadlines",
        "digest_thanks",
        "digest_shopping",
        "birthdays",
        "school_calendar",
      ],
      occasion_kind: ["birthday", "anniversary", "name_day", "other"],
      pet_date_kind: ["birth", "adoption"],
      pet_date_precision: ["day", "year"],
      pet_species: ["dog", "cat", "other"],
      place_category: [
        "home",
        "school",
        "sport",
        "activity",
        "family",
        "shop",
        "other",
      ],
      preview_answer: ["ok", "problem"],
      proposal_area: ["today", "calendar", "home", "spaces", "settings"],
      proposal_status: [
        "received",
        "new",
        "reviewing",
        "planned",
        "in_progress",
        "released",
        "not_now",
      ],
      push_delivery_kind: ["single", "evening_digest", "morning_digest"],
      push_platform: ["web", "apns", "fcm"],
      recurring_todo_repeat: ["daily", "weekdays"],
      recurring_todo_rotation: ["rotation", "weekday", "anyone"],
      recurring_todo_time: ["anytime", "morning", "evening", "at"],
      release_kind: ["small", "major"],
      reusable_list_icon: [
        "generic",
        "swim",
        "beach",
        "backpack",
        "mountain",
        "camping",
        "travel",
      ],
      ride_leg: ["escort", "pickup"],
      ride_mode: ["same_person", "rotation", "each_time"],
      school_closure_kind: ["all_day", "leaves_early", "enters_late"],
      school_region: [
        "abruzzo",
        "basilicata",
        "calabria",
        "campania",
        "emilia_romagna",
        "friuli_venezia_giulia",
        "lazio",
        "liguria",
        "lombardia",
        "marche",
        "molise",
        "piemonte",
        "puglia",
        "sardegna",
        "sicilia",
        "toscana",
        "bolzano",
        "trento",
        "umbria",
        "valle_d_aosta",
        "veneto",
      ],
      search_result_kind: ["event", "deadline", "todo", "shopping_item"],
      session_device: ["phone", "tablet", "computer", "unknown"],
      space_key: [
        "meals",
        "couple",
        "wellbeing",
        "together",
        "hobbies",
        "chores",
        "projects",
        "expenses",
        "children",
        "pets",
      ],
      today_background: ["house", "sea", "city", "plain", "photo"],
      today_background_tint: ["sage", "sky", "sand", "lavender", "grey"],
      today_card: [
        "morning_digest",
        "welcome",
        "household_empty",
        "member_joined",
        "overlap",
        "milestone",
        "challenge_active",
        "challenge_end",
        "free_together",
        "resolutions_january",
      ],
      today_tile: [
        "day",
        "my_things",
        "shopping",
        "deadlines",
        "pets",
        "birthdays",
      ],
      today_tile_size: ["expanded", "count_only"],
      travel_mode: ["car", "walk"],
      wishlist_item_state: ["free", "mine", "taken"],
      wishlist_link_status: ["active", "inactive"],
      wishlist_occasion: ["christmas", "birthday", "none"],
      wishlist_reservation_outcome: [
        "reserved",
        "taken",
        "not_found",
        "inactive",
        "rate_limited",
        "invalid_name",
        "invalid_key",
      ],
    },
  },
} as const;
