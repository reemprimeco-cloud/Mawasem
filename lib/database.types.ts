// Generated from Supabase project oekcybebniskewlujbfv (public schema). Regenerate after migrations.
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      campaign_items: {
        Row: {
          campaign_id: string
          category: string
          created_at: string
          id: string
          name: string
          org_id: string
          position: number
          qty: number | null
          spec: string | null
          unit: string | null
        }
        Insert: {
          campaign_id: string
          category?: string
          created_at?: string
          id?: string
          name: string
          org_id: string
          position?: number
          qty?: number | null
          spec?: string | null
          unit?: string | null
        }
        Update: {
          campaign_id?: string
          category?: string
          created_at?: string
          id?: string
          name?: string
          org_id?: string
          position?: number
          qty?: number | null
          spec?: string | null
          unit?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "campaign_items_campaign_id_org_id_fkey"
            columns: ["campaign_id", "org_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id", "org_id"]
          },
        ]
      }
      campaigns: {
        Row: {
          buffer_days: number
          campaign_type: string | null
          created_at: string
          created_by: string
          done: NonNullable<Json>
          id: string
          lead_days: number
          occasion_id: string
          org_id: string
          sale_date: string
          supplier_name: string | null
          supplier_phone: string | null
          updated_at: string
        }
        Insert: {
          buffer_days?: number
          campaign_type?: string | null
          created_at?: string
          created_by?: string
          done?: NonNullable<Json>
          id?: string
          lead_days?: number
          occasion_id: string
          org_id: string
          sale_date: string
          supplier_name?: string | null
          supplier_phone?: string | null
          updated_at?: string
        }
        Update: {
          buffer_days?: number
          campaign_type?: string | null
          created_at?: string
          created_by?: string
          done?: NonNullable<Json>
          id?: string
          lead_days?: number
          occasion_id?: string
          org_id?: string
          sale_date?: string
          supplier_name?: string | null
          supplier_phone?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaigns_occasion_id_fkey"
            columns: ["occasion_id"]
            isOneToOne: false
            referencedRelation: "occasions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaigns_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      dismissed_hints: {
        Row: {
          campaign_id: string
          created_at: string
          org_id: string
          rule_id: string
        }
        Insert: {
          campaign_id: string
          created_at?: string
          org_id: string
          rule_id: string
        }
        Update: {
          campaign_id?: string
          created_at?: string
          org_id?: string
          rule_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dismissed_hints_campaign_id_org_id_fkey"
            columns: ["campaign_id", "org_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id", "org_id"]
          },
          {
            foreignKeyName: "dismissed_hints_rule_id_fkey"
            columns: ["rule_id"]
            isOneToOne: false
            referencedRelation: "hint_rules"
            referencedColumns: ["id"]
          },
        ]
      }
      hint_rules: {
        Row: {
          campaign_type: string | null
          condition: NonNullable<Json>
          id: string
          missing_category: string
          question_ar: string
          suggested_item: NonNullable<Json>
        }
        Insert: {
          campaign_type?: string | null
          condition?: NonNullable<Json>
          id: string
          missing_category: string
          question_ar: string
          suggested_item?: NonNullable<Json>
        }
        Update: {
          campaign_type?: string | null
          condition?: NonNullable<Json>
          id?: string
          missing_category?: string
          question_ar?: string
          suggested_item?: NonNullable<Json>
        }
        Relationships: []
      }
      invites: {
        Row: {
          code: string
          created_at: string
          created_by: string
          expires_at: string
          id: string
          org_id: string
          role: string
          used_at: string | null
          used_by: string | null
        }
        Insert: {
          code?: string
          created_at?: string
          created_by?: string
          expires_at?: string
          id?: string
          org_id: string
          role: string
          used_at?: string | null
          used_by?: string | null
        }
        Update: {
          code?: string
          created_at?: string
          created_by?: string
          expires_at?: string
          id?: string
          org_id?: string
          role?: string
          used_at?: string | null
          used_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invites_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      memberships: {
        Row: {
          created_at: string
          org_id: string
          role: string
          user_id: string
        }
        Insert: {
          created_at?: string
          org_id: string
          role: string
          user_id: string
        }
        Update: {
          created_at?: string
          org_id?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "memberships_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      occasions: {
        Row: {
          approx: boolean
          date: string
          group_tag: string | null
          id: string
          kind: string
          name_ar: string
          prep_days: number
        }
        Insert: {
          approx?: boolean
          date: string
          group_tag?: string | null
          id: string
          kind: string
          name_ar: string
          prep_days?: number
        }
        Update: {
          approx?: boolean
          date?: string
          group_tag?: string | null
          id?: string
          kind?: string
          name_ar?: string
          prep_days?: number
        }
        Relationships: []
      }
      organizations: {
        Row: {
          created_at: string
          created_by: string
          id: string
          name: string
        }
        Insert: {
          created_at?: string
          created_by?: string
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          user_agent: string | null
          user_id: string
        }
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          user_agent?: string | null
          user_id?: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      reminder_mutes: {
        Row: {
          campaign_id: string
          created_at: string
          user_id: string
        }
        Insert: {
          campaign_id: string
          created_at?: string
          user_id?: string
        }
        Update: {
          campaign_id?: string
          created_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reminder_mutes_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      reminders_sent: {
        Row: {
          campaign_id: string
          kind: string
          sent_at: string
        }
        Insert: {
          campaign_id: string
          kind: string
          sent_at?: string
        }
        Update: {
          campaign_id?: string
          kind?: string
          sent_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reminders_sent_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      // accept_invite returns NULL for an invalid / used / expired code.
      accept_invite: { Args: { p_code: string }; Returns: string | null }
      create_organization: { Args: { p_name: string }; Returns: string }
      list_org_members: {
        Args: { p_org: string }
        Returns: {
          email: string
          joined_at: string
          role: string
          user_id: string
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
