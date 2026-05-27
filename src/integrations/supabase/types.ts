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
      booking_sessions: {
        Row: {
          confirmation_id: string
          conversation_language: string | null
          conversation_transcript: string | null
          created_at: string | null
          doctor_email: string | null
          doctor_name: string | null
          doctor_specialty: string | null
          has_visual_capture: boolean | null
          id: string
          image_count: number | null
          paid: boolean | null
          paid_at: string | null
          patient_email: string | null
          patient_image_base64: string | null
          patient_name: string | null
          patient_phone: string | null
          price_eur: number | null
          scheduled_at: string | null
          service_name: string | null
          slot: string | null
          stripe_session_id: string | null
          symptoms: string | null
          visual_findings: string | null
        }
        Insert: {
          confirmation_id: string
          conversation_language?: string | null
          conversation_transcript?: string | null
          created_at?: string | null
          doctor_email?: string | null
          doctor_name?: string | null
          doctor_specialty?: string | null
          has_visual_capture?: boolean | null
          id?: string
          image_count?: number | null
          paid?: boolean | null
          paid_at?: string | null
          patient_email?: string | null
          patient_image_base64?: string | null
          patient_name?: string | null
          patient_phone?: string | null
          price_eur?: number | null
          scheduled_at?: string | null
          service_name?: string | null
          slot?: string | null
          stripe_session_id?: string | null
          symptoms?: string | null
          visual_findings?: string | null
        }
        Update: {
          confirmation_id?: string
          conversation_language?: string | null
          conversation_transcript?: string | null
          created_at?: string | null
          doctor_email?: string | null
          doctor_name?: string | null
          doctor_specialty?: string | null
          has_visual_capture?: boolean | null
          id?: string
          image_count?: number | null
          paid?: boolean | null
          paid_at?: string | null
          patient_email?: string | null
          patient_image_base64?: string | null
          patient_name?: string | null
          patient_phone?: string | null
          price_eur?: number | null
          scheduled_at?: string | null
          service_name?: string | null
          slot?: string | null
          stripe_session_id?: string | null
          symptoms?: string | null
          visual_findings?: string | null
        }
        Relationships: []
      }
      clinic_calendar_tokens: {
        Row: {
          access_token: string | null
          clinic_id: string
          created_at: string
          expires_at: string | null
          google_email: string | null
          id: string
          provider: string
          refresh_token: string
          scope: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          access_token?: string | null
          clinic_id: string
          created_at?: string
          expires_at?: string | null
          google_email?: string | null
          id?: string
          provider?: string
          refresh_token: string
          scope?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          access_token?: string | null
          clinic_id?: string
          created_at?: string
          expires_at?: string | null
          google_email?: string | null
          id?: string
          provider?: string
          refresh_token?: string
          scope?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "clinic_calendar_tokens_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
        ]
      }
      clinics: {
        Row: {
          avatar_prompt: string | null
          calendar_connected: boolean
          calendar_provider: string | null
          clinic_name: string
          contact_name: string | null
          country: string | null
          created_at: string
          doctors_list: Json
          email: string | null
          id: string
          notes: string | null
          onboarding_done: Json
          phone: string | null
          plan: string
          services_list: Json
          size: string | null
          specialties: string | null
          updated_at: string
          user_id: string
          website: string | null
        }
        Insert: {
          avatar_prompt?: string | null
          calendar_connected?: boolean
          calendar_provider?: string | null
          clinic_name: string
          contact_name?: string | null
          country?: string | null
          created_at?: string
          doctors_list?: Json
          email?: string | null
          id?: string
          notes?: string | null
          onboarding_done?: Json
          phone?: string | null
          plan?: string
          services_list?: Json
          size?: string | null
          specialties?: string | null
          updated_at?: string
          user_id: string
          website?: string | null
        }
        Update: {
          avatar_prompt?: string | null
          calendar_connected?: boolean
          calendar_provider?: string | null
          clinic_name?: string
          contact_name?: string | null
          country?: string | null
          created_at?: string
          doctors_list?: Json
          email?: string | null
          id?: string
          notes?: string | null
          onboarding_done?: Json
          phone?: string | null
          plan?: string
          services_list?: Json
          size?: string | null
          specialties?: string | null
          updated_at?: string
          user_id?: string
          website?: string | null
        }
        Relationships: []
      }
      consultations: {
        Row: {
          created_at: string
          doctor_id: string
          id: string
          notes: string | null
          scheduled_at: string
          status: string
          updated_at: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          doctor_id: string
          id?: string
          notes?: string | null
          scheduled_at: string
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          doctor_id?: string
          id?: string
          notes?: string | null
          scheduled_at?: string
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "consultations_doctor_id_fkey"
            columns: ["doctor_id"]
            isOneToOne: false
            referencedRelation: "doctors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultations_doctor_id_fkey"
            columns: ["doctor_id"]
            isOneToOne: false
            referencedRelation: "doctors_public"
            referencedColumns: ["id"]
          },
        ]
      }
      doctor_availability: {
        Row: {
          created_at: string
          day_of_week: number
          doctor_id: string
          end_time: string
          id: string
          is_active: boolean
          slot_duration_minutes: number
          start_time: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          day_of_week: number
          doctor_id: string
          end_time: string
          id?: string
          is_active?: boolean
          slot_duration_minutes?: number
          start_time: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          day_of_week?: number
          doctor_id?: string
          end_time?: string
          id?: string
          is_active?: boolean
          slot_duration_minutes?: number
          start_time?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "doctor_availability_doctor_id_fkey"
            columns: ["doctor_id"]
            isOneToOne: false
            referencedRelation: "doctors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "doctor_availability_doctor_id_fkey"
            columns: ["doctor_id"]
            isOneToOne: false
            referencedRelation: "doctors_public"
            referencedColumns: ["id"]
          },
        ]
      }
      doctor_payouts: {
        Row: {
          amount: number
          consultation_id: string | null
          created_at: string
          doctor_id: string
          id: string
          payout_date: string | null
          status: string
          updated_at: string
        }
        Insert: {
          amount: number
          consultation_id?: string | null
          created_at?: string
          doctor_id: string
          id?: string
          payout_date?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          amount?: number
          consultation_id?: string | null
          created_at?: string
          doctor_id?: string
          id?: string
          payout_date?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "doctor_payouts_consultation_id_fkey"
            columns: ["consultation_id"]
            isOneToOne: false
            referencedRelation: "consultations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "doctor_payouts_doctor_id_fkey"
            columns: ["doctor_id"]
            isOneToOne: false
            referencedRelation: "doctors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "doctor_payouts_doctor_id_fkey"
            columns: ["doctor_id"]
            isOneToOne: false
            referencedRelation: "doctors_public"
            referencedColumns: ["id"]
          },
        ]
      }
      doctors: {
        Row: {
          available: boolean | null
          clinic_id: string | null
          created_at: string
          email: string | null
          google_calendar_id: string | null
          id: string
          image_url: string | null
          name: string
          next_available: string | null
          rating: number | null
          reviews: number | null
          specialty: string
          user_id: string | null
        }
        Insert: {
          available?: boolean | null
          clinic_id?: string | null
          created_at?: string
          email?: string | null
          google_calendar_id?: string | null
          id?: string
          image_url?: string | null
          name: string
          next_available?: string | null
          rating?: number | null
          reviews?: number | null
          specialty: string
          user_id?: string | null
        }
        Update: {
          available?: boolean | null
          clinic_id?: string | null
          created_at?: string
          email?: string | null
          google_calendar_id?: string | null
          id?: string
          image_url?: string | null
          name?: string
          next_available?: string | null
          rating?: number | null
          reviews?: number | null
          specialty?: string
          user_id?: string | null
        }
        Relationships: []
      }
      pending_doctor_reports: {
        Row: {
          created_at: string | null
          id: string
          patient_email: string
          report_payload: Json
          sent: boolean | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          patient_email: string
          report_payload: Json
          sent?: boolean | null
        }
        Update: {
          created_at?: string | null
          id?: string
          patient_email?: string
          report_payload?: Json
          sent?: boolean | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          full_name: string | null
          id: string
          phone: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string | null
          id?: string
          phone?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string | null
          id?: string
          phone?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      doctors_public: {
        Row: {
          available: boolean | null
          created_at: string | null
          id: string | null
          image_url: string | null
          name: string | null
          next_available: string | null
          rating: number | null
          reviews: number | null
          specialty: string | null
        }
        Insert: {
          available?: boolean | null
          created_at?: string | null
          id?: string | null
          image_url?: string | null
          name?: string | null
          next_available?: string | null
          rating?: number | null
          reviews?: number | null
          specialty?: string | null
        }
        Update: {
          available?: boolean | null
          created_at?: string | null
          id?: string | null
          image_url?: string | null
          name?: string | null
          next_available?: string | null
          rating?: number | null
          reviews?: number | null
          specialty?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      is_doctor: { Args: never; Returns: boolean }
      link_doctor_profile: { Args: never; Returns: string }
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
