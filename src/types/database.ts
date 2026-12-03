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
    };
    Views: { [_ in never]: never };
    Functions: {
      create_organization: {
        Args: { org_name: string; org_industry: string };
        Returns: string;
      };
      reorder_stages: {
        Args: { p_pipeline_id: string; p_stage_ids: string[] };
        Returns: undefined;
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
