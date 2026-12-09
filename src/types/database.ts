/**
 * Supabase database types — hand-written to match supabase/migrations (same shape as
 * `supabase gen types`). Once the CLI is linked, replace this file with:
 *   pnpm dlx supabase gen types typescript --project-id <project-ref> > src/types/database.ts
 */

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      organizations: {
        Row: {
          id: string;
          name: string;
          industry: string;
          created_by: string;
          theme_preset: string;
          theme_color: string | null;
          logo_path: string | null;
          currency: string;
          whatsapp_country_code: string | null;
          labels: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          industry: string;
          created_by: string;
          theme_preset?: string;
          theme_color?: string | null;
          logo_path?: string | null;
          currency?: string;
          whatsapp_country_code?: string | null;
          labels?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          industry?: string;
          created_by?: string;
          theme_preset?: string;
          theme_color?: string | null;
          logo_path?: string | null;
          currency?: string;
          whatsapp_country_code?: string | null;
          labels?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      members: {
        Row: {
          id: string;
          organization_id: string;
          user_id: string;
          role: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          user_id: string;
          role?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          user_id?: string;
          role?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "members_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      companies: {
        Row: {
          id: string;
          organization_id: string;
          name: string;
          website: string | null;
          email: string | null;
          phone: string | null;
          phone_digits: string | null;
          address: string | null;
          tags: string[];
          owner_id: string | null;
          custom_data: Json;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          name: string;
          website?: string | null;
          email?: string | null;
          phone?: string | null;
          address?: string | null;
          tags?: string[];
          owner_id?: string | null;
          custom_data?: Json;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          name?: string;
          website?: string | null;
          email?: string | null;
          phone?: string | null;
          address?: string | null;
          tags?: string[];
          owner_id?: string | null;
          custom_data?: Json;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      contacts: {
        Row: {
          id: string;
          organization_id: string;
          company_id: string | null;
          first_name: string;
          last_name: string | null;
          full_name: string;
          email: string | null;
          phone: string | null;
          phone_digits: string | null;
          source: string | null;
          tags: string[];
          owner_id: string | null;
          custom_data: Json;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          company_id?: string | null;
          first_name: string;
          last_name?: string | null;
          email?: string | null;
          phone?: string | null;
          source?: string | null;
          tags?: string[];
          owner_id?: string | null;
          custom_data?: Json;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          company_id?: string | null;
          first_name?: string;
          last_name?: string | null;
          email?: string | null;
          phone?: string | null;
          source?: string | null;
          tags?: string[];
          owner_id?: string | null;
          custom_data?: Json;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "contacts_company_same_org_fkey";
            columns: ["company_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id", "organization_id"];
          },
        ];
      };
      pipelines: {
        Row: {
          id: string;
          organization_id: string;
          name: string;
          is_default: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          name: string;
          is_default?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          name?: string;
          is_default?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "pipelines_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      stages: {
        Row: {
          id: string;
          organization_id: string;
          pipeline_id: string;
          name: string;
          color: string;
          position: number;
          kind: string;
          follow_up_days: number | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          pipeline_id: string;
          name: string;
          color?: string;
          position: number;
          kind?: string;
          follow_up_days?: number | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          pipeline_id?: string;
          name?: string;
          color?: string;
          position?: number;
          kind?: string;
          follow_up_days?: number | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "stages_pipeline_same_org_fkey";
            columns: ["pipeline_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "pipelines";
            referencedColumns: ["id", "organization_id"];
          },
        ];
      };
      deals: {
        Row: {
          id: string;
          organization_id: string;
          pipeline_id: string;
          stage_id: string;
          contact_id: string;
          company_id: string | null;
          title: string;
          value: number | null;
          expected_close_date: string | null;
          balance_due_on: string | null;
          owner_id: string | null;
          notes: string | null;
          custom_data: Json;
          closed_at: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          /** Filled from stage_id by a trigger. */
          pipeline_id?: string;
          stage_id: string;
          contact_id: string;
          company_id?: string | null;
          title: string;
          value?: number | null;
          expected_close_date?: string | null;
          balance_due_on?: string | null;
          owner_id?: string | null;
          notes?: string | null;
          custom_data?: Json;
          closed_at?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          pipeline_id?: string;
          stage_id?: string;
          contact_id?: string;
          company_id?: string | null;
          title?: string;
          value?: number | null;
          expected_close_date?: string | null;
          balance_due_on?: string | null;
          owner_id?: string | null;
          notes?: string | null;
          custom_data?: Json;
          closed_at?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "deals_stage_same_pipeline_fkey";
            columns: ["stage_id", "pipeline_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "stages";
            referencedColumns: ["id", "pipeline_id", "organization_id"];
          },
          {
            foreignKeyName: "deals_contact_same_org_fkey";
            columns: ["contact_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "contacts";
            referencedColumns: ["id", "organization_id"];
          },
          {
            foreignKeyName: "deals_company_same_org_fkey";
            columns: ["company_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id", "organization_id"];
          },
        ];
      };
      tasks: {
        Row: {
          id: string;
          organization_id: string;
          title: string;
          notes: string | null;
          type: string;
          priority: string;
          due_date: string;
          due_time: string | null;
          assignee_id: string | null;
          deal_id: string | null;
          contact_id: string | null;
          source: string;
          completed_at: string | null;
          completed_by: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          title: string;
          notes?: string | null;
          type?: string;
          priority?: string;
          due_date: string;
          due_time?: string | null;
          assignee_id?: string | null;
          deal_id?: string | null;
          contact_id?: string | null;
          source?: string;
          completed_at?: string | null;
          completed_by?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          title?: string;
          notes?: string | null;
          type?: string;
          priority?: string;
          due_date?: string;
          due_time?: string | null;
          assignee_id?: string | null;
          deal_id?: string | null;
          contact_id?: string | null;
          source?: string;
          completed_at?: string | null;
          completed_by?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "tasks_deal_same_org_fkey";
            columns: ["deal_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "deals";
            referencedColumns: ["id", "organization_id"];
          },
          {
            foreignKeyName: "tasks_contact_same_org_fkey";
            columns: ["contact_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "contacts";
            referencedColumns: ["id", "organization_id"];
          },
        ];
      };
      activities: {
        Row: {
          id: string;
          organization_id: string;
          type: string;
          body: string | null;
          occurred_at: string;
          contact_id: string | null;
          deal_id: string | null;
          meta: Json;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          type: string;
          body?: string | null;
          occurred_at?: string;
          contact_id?: string | null;
          deal_id?: string | null;
          meta?: Json;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          type?: string;
          body?: string | null;
          occurred_at?: string;
          deal_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "activities_deal_same_org_fkey";
            columns: ["deal_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "deals";
            referencedColumns: ["id", "organization_id"];
          },
          {
            foreignKeyName: "activities_contact_same_org_fkey";
            columns: ["contact_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "contacts";
            referencedColumns: ["id", "organization_id"];
          },
        ];
      };
      bookings: {
        Row: {
          id: string;
          organization_id: string;
          title: string;
          type: string;
          status: string;
          starts_at: string;
          ends_at: string;
          location: string | null;
          notes: string | null;
          contact_id: string;
          deal_id: string | null;
          assignee_id: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          title: string;
          type?: string;
          status?: string;
          starts_at: string;
          ends_at: string;
          location?: string | null;
          notes?: string | null;
          contact_id: string;
          deal_id?: string | null;
          assignee_id?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          title?: string;
          type?: string;
          status?: string;
          starts_at?: string;
          ends_at?: string;
          location?: string | null;
          notes?: string | null;
          contact_id?: string;
          deal_id?: string | null;
          assignee_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "bookings_deal_same_org_fkey";
            columns: ["deal_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "deals";
            referencedColumns: ["id", "organization_id"];
          },
          {
            foreignKeyName: "bookings_contact_same_org_fkey";
            columns: ["contact_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "contacts";
            referencedColumns: ["id", "organization_id"];
          },
        ];
      };
      quotes: {
        Row: {
          id: string;
          organization_id: string;
          deal_id: string;
          number: number;
          title: string;
          status: string;
          valid_until: string | null;
          tax_percent: number;
          notes: string | null;
          subtotal: number;
          discount_total: number;
          tax_amount: number;
          total: number;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          deal_id: string;
          title: string;
          status?: string;
          valid_until?: string | null;
          tax_percent?: number;
          notes?: string | null;
          created_by?: string | null;
        };
        Update: {
          title?: string;
          status?: string;
          valid_until?: string | null;
          tax_percent?: number;
          notes?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "quotes_deal_same_org_fkey";
            columns: ["deal_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "deals";
            referencedColumns: ["id", "organization_id"];
          },
        ];
      };
      quote_items: {
        Row: {
          id: string;
          organization_id: string;
          quote_id: string;
          position: number;
          description: string;
          quantity: number;
          unit_price: number;
          discount_percent: number;
          amount: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          quote_id: string;
          position?: number;
          description: string;
          quantity?: number;
          unit_price?: number;
          discount_percent?: number;
        };
        Update: {
          position?: number;
          description?: string;
          quantity?: number;
          unit_price?: number;
          discount_percent?: number;
        };
        Relationships: [
          {
            foreignKeyName: "quote_items_quote_same_org_fkey";
            columns: ["quote_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "quotes";
            referencedColumns: ["id", "organization_id"];
          },
        ];
      };
      payments: {
        Row: {
          id: string;
          organization_id: string;
          deal_id: string;
          amount: number;
          paid_on: string;
          method: string;
          reference: string | null;
          note: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          deal_id: string;
          amount: number;
          paid_on?: string;
          method?: string;
          reference?: string | null;
          note?: string | null;
          created_by?: string | null;
        };
        Update: {
          amount?: number;
          paid_on?: string;
          method?: string;
          reference?: string | null;
          note?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "payments_deal_same_org_fkey";
            columns: ["deal_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "deals";
            referencedColumns: ["id", "organization_id"];
          },
        ];
      };
      documents: {
        Row: {
          id: string;
          organization_id: string;
          contact_id: string | null;
          company_id: string | null;
          deal_id: string | null;
          name: string;
          storage_path: string;
          size_bytes: number;
          mime_type: string;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          contact_id?: string | null;
          company_id?: string | null;
          deal_id?: string | null;
          name: string;
          storage_path: string;
          created_by?: string | null;
        };
        Update: {
          name?: string;
        };
        Relationships: [
          {
            foreignKeyName: "documents_contact_same_org_fkey";
            columns: ["contact_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "contacts";
            referencedColumns: ["id", "organization_id"];
          },
          {
            foreignKeyName: "documents_company_same_org_fkey";
            columns: ["company_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id", "organization_id"];
          },
          {
            foreignKeyName: "documents_deal_same_org_fkey";
            columns: ["deal_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "deals";
            referencedColumns: ["id", "organization_id"];
          },
        ];
      };
      invites: {
        Row: {
          id: string;
          organization_id: string;
          email: string;
          role: string;
          token_hash: string;
          invited_by: string | null;
          created_at: string;
          expires_at: string;
          accepted_at: string | null;
          accepted_by: string | null;
        };
        Insert: {
          id?: string;
          organization_id: string;
          email: string;
          role?: string;
          token_hash: string;
          invited_by?: string | null;
          expires_at?: string;
        };
        Update: {
          role?: string;
          token_hash?: string;
          expires_at?: string;
        };
        Relationships: [];
      };
      custom_fields: {
        Row: {
          id: string;
          organization_id: string;
          entity: string;
          key: string;
          label: string;
          type: string;
          options: string[];
          required: boolean;
          show_in_list: boolean;
          position: number;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          entity: string;
          key: string;
          label: string;
          type: string;
          options?: string[];
          required?: boolean;
          show_in_list?: boolean;
          position?: number;
          created_by?: string | null;
        };
        Update: {
          label?: string;
          options?: string[];
          required?: boolean;
          show_in_list?: boolean;
          position?: number;
        };
        Relationships: [];
      };
      message_templates: {
        Row: {
          id: string;
          organization_id: string;
          name: string;
          channel: string;
          subject: string | null;
          body: string;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          name: string;
          channel?: string;
          subject?: string | null;
          body: string;
          created_by?: string | null;
        };
        Update: {
          name?: string;
          channel?: string;
          subject?: string | null;
          body?: string;
        };
        Relationships: [];
      };
      lead_forms: {
        Row: {
          id: string;
          organization_id: string;
          public_key: string;
          enabled: boolean;
          heading: string;
          intro: string | null;
          thank_you: string;
          ask_message: boolean;
          owner_id: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          public_key: string;
          enabled?: boolean;
          heading?: string;
          intro?: string | null;
          thank_you?: string;
          ask_message?: boolean;
          owner_id?: string | null;
          created_by?: string | null;
        };
        Update: {
          public_key?: string;
          enabled?: boolean;
          heading?: string;
          intro?: string | null;
          thank_you?: string;
          ask_message?: boolean;
          owner_id?: string | null;
        };
        Relationships: [];
      };
      lead_submissions: {
        Row: {
          id: string;
          organization_id: string;
          form_id: string;
          contact_id: string | null;
          deal_id: string | null;
          existing_contact: boolean;
          email_norm: string;
          visitor_hash: string | null;
          created_at: string;
        };
        Insert: { [_ in never]: never };
        Update: { [_ in never]: never };
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      invite_preview: {
        Args: { p_token: string };
        Returns: { business_name: string; email: string; role: string; status: string }[];
      };
      accept_invite: {
        Args: { p_token: string };
        Returns: string;
      };
      my_pending_invite: {
        Args: Record<PropertyKey, never>;
        Returns: { invite_id: string; business_name: string; role: string }[];
      };
      accept_my_invite: {
        Args: { p_invite_id: string };
        Returns: string;
      };
      delete_custom_field: {
        Args: { p_field_id: string };
        Returns: undefined;
      };
      custom_field_usage: {
        Args: { p_field_id: string };
        Returns: number;
      };
      reorder_custom_fields: {
        Args: { p_organization_id: string; p_entity: string; p_field_ids: string[] };
        Returns: undefined;
      };
      create_organization: {
        Args: { org_name: string; org_industry: string };
        Returns: string;
      };
      reorder_stages: {
        Args: { p_pipeline_id: string; p_stage_ids: string[] };
        Returns: undefined;
      };
      save_quote: {
        Args: {
          p_deal_id: string;
          p_title: string;
          p_valid_until: string | null;
          p_tax_percent: number;
          p_notes: string | null;
          p_items: Json;
          p_quote_id?: string | null;
        };
        Returns: string | null;
      };
      get_lead_form: {
        Args: { p_key: string };
        Returns: {
          business_name: string;
          heading: string;
          intro: string | null;
          thank_you: string;
          ask_message: boolean;
          theme_preset: string;
          theme_color: string | null;
          logo_path: string | null;
        }[];
      };
      submit_lead: {
        Args: {
          p_key: string;
          p_first_name: string;
          p_last_name: string;
          p_email: string;
          p_phone: string;
          p_message?: string | null;
          p_visitor?: string | null;
        };
        Returns: undefined;
      };
      import_contacts: {
        Args: { p_organization_id: string; p_rows: Json };
        Returns: Json;
      };
      import_companies: {
        Args: { p_organization_id: string; p_rows: Json };
        Returns: Json;
      };
      dashboard_summary: {
        Args: {
          p_organization_id: string;
          p_from: string;
          p_to: string;
          p_today: string;
          p_time_zone?: string;
          p_only_mine?: boolean;
        };
        Returns: Json;
      };
      list_org_members: {
        Args: { org_id: string };
        Returns: { user_id: string; role: string; full_name: string; email: string }[];
      };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};

export type Tables<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Row"];
