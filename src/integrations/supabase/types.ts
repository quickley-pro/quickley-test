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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      admin_logs: {
        Row: {
          action: string
          admin_id: string
          created_at: string
          details: Json | null
          id: string
          target_job_id: string | null
          target_user_id: string | null
        }
        Insert: {
          action: string
          admin_id: string
          created_at?: string
          details?: Json | null
          id?: string
          target_job_id?: string | null
          target_user_id?: string | null
        }
        Update: {
          action?: string
          admin_id?: string
          created_at?: string
          details?: Json | null
          id?: string
          target_job_id?: string | null
          target_user_id?: string | null
        }
        Relationships: []
      }
      announcements: {
        Row: {
          active: boolean
          created_at: string
          created_by: string | null
          id: string
          message: string
        }
        Insert: {
          active?: boolean
          created_at?: string
          created_by?: string | null
          id?: string
          message: string
        }
        Update: {
          active?: boolean
          created_at?: string
          created_by?: string | null
          id?: string
          message?: string
        }
        Relationships: []
      }
      complaints: {
        Row: {
          created_at: string
          id: string
          message: string
          name: string | null
          phone: string
          status: string
          user_id: string
          user_role: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          message: string
          name?: string | null
          phone: string
          status?: string
          user_id: string
          user_role?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          message?: string
          name?: string | null
          phone?: string
          status?: string
          user_id?: string
          user_role?: string | null
        }
        Relationships: []
      }
      customer_ratings: {
        Row: {
          comment: string | null
          created_at: string
          customer_id: string
          id: string
          job_id: string
          stars: number
          technician_id: string
        }
        Insert: {
          comment?: string | null
          created_at?: string
          customer_id: string
          id?: string
          job_id: string
          stars: number
          technician_id: string
        }
        Update: {
          comment?: string | null
          created_at?: string
          customer_id?: string
          id?: string
          job_id?: string
          stars?: number
          technician_id?: string
        }
        Relationships: []
      }
      jobs: {
        Row: {
          address: string | null
          budget: number | null
          city: string | null
          commission_paid: boolean
          created_at: string
          customer_id: string
          description: string
          dispute_reason: string | null
          estimated_arrival_at: string | null
          id: string
          photo_url: string | null
          price: number | null
          schedule_pref: string | null
          specialty: string
          status: string
          technician_id: string | null
          title: string
          updated_at: string
        }
        Insert: {
          address?: string | null
          budget?: number | null
          city?: string | null
          commission_paid?: boolean
          created_at?: string
          customer_id: string
          description: string
          dispute_reason?: string | null
          estimated_arrival_at?: string | null
          id?: string
          photo_url?: string | null
          price?: number | null
          schedule_pref?: string | null
          specialty: string
          status?: string
          technician_id?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          budget?: number | null
          city?: string | null
          commission_paid?: boolean
          created_at?: string
          customer_id?: string
          description?: string
          dispute_reason?: string | null
          estimated_arrival_at?: string | null
          id?: string
          photo_url?: string | null
          price?: number | null
          schedule_pref?: string | null
          specialty?: string
          status?: string
          technician_id?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      job_status_history: {
        Row: {
          changed_at: string
          changed_by: string | null
          id: string
          job_id: string
          previous_status: string | null
          status: string
        }
        Insert: {
          changed_at?: string
          changed_by?: string | null
          id?: string
          job_id: string
          previous_status?: string | null
          status: string
        }
        Update: {
          changed_at?: string
          changed_by?: string | null
          id?: string
          job_id?: string
          previous_status?: string | null
          status?: string
        }
        Relationships: []
      }
      messages: {
        Row: {
          body: string
          created_at: string
          id: string
          job_id: string
          receiver_id: string
          sender_id: string
        }
        Insert: {
          body: string
          created_at?: string
          id?: string
          job_id: string
          receiver_id: string
          sender_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          job_id?: string
          receiver_id?: string
          sender_id?: string
        }
        Relationships: []
      }
      missing_searches: {
        Row: {
          created_at: string
          id: string
          normalized: string
          query: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          normalized: string
          query: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          normalized?: string
          query?: string
          user_id?: string | null
        }
        Relationships: []
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          id: string
          link: string | null
          read: boolean
          title: string
          type: string
          user_id: string
        }
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          link?: string | null
          read?: boolean
          title: string
          type: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          link?: string | null
          read?: boolean
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      offers: {
        Row: {
          created_at: string
          customer_id: string
          id: string
          job_id: string
          message: string | null
          price: number
          status: string
          technician_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          customer_id: string
          id?: string
          job_id: string
          message?: string | null
          price: number
          status?: string
          technician_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          customer_id?: string
          id?: string
          job_id?: string
          message?: string | null
          price?: number
          status?: string
          technician_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      otp_codes: {
        Row: {
          code: string | null
          consumed: boolean
          created_at: string
          email: string
          expires_at: string
          id: string
          otp_hash: string | null
        }
        Insert: {
          code?: string | null
          consumed?: boolean
          created_at?: string
          email: string
          expires_at: string
          id?: string
          otp_hash?: string | null
        }
        Update: {
          code?: string | null
          consumed?: boolean
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          otp_hash?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          age: number | null
          avg_customer_rating: number
          avg_rating: number
          city: string | null
          created_at: string
          customer_ratings_count: number
          email: string | null
          email_verified: boolean
          experience_years: number | null
          full_name: string | null
          id: string
          id_card_back_path: string | null
          id_card_front_path: string | null
          id_photo_path: string | null
          location_enabled: boolean
          notifications_enabled: boolean
          phone: string | null
          profession: string | null
          ratings_count: number
          specialties: string[]
          specialty: string | null
          status: Database["public"]["Enums"]["tech_status"]
          updated_at: string
        }
        Insert: {
          age?: number | null
          avg_customer_rating?: number
          avg_rating?: number
          city?: string | null
          created_at?: string
          customer_ratings_count?: number
          email?: string | null
          email_verified?: boolean
          experience_years?: number | null
          full_name?: string | null
          id: string
          id_card_back_path?: string | null
          id_card_front_path?: string | null
          id_photo_path?: string | null
          location_enabled?: boolean
          notifications_enabled?: boolean
          phone?: string | null
          profession?: string | null
          ratings_count?: number
          specialties?: string[]
          specialty?: string | null
          status?: Database["public"]["Enums"]["tech_status"]
          updated_at?: string
        }
        Update: {
          age?: number | null
          avg_customer_rating?: number
          avg_rating?: number
          city?: string | null
          created_at?: string
          customer_ratings_count?: number
          email?: string | null
          email_verified?: boolean
          experience_years?: number | null
          full_name?: string | null
          id?: string
          id_card_back_path?: string | null
          id_card_front_path?: string | null
          id_photo_path?: string | null
          location_enabled?: boolean
          notifications_enabled?: boolean
          phone?: string | null
          profession?: string | null
          ratings_count?: number
          specialties?: string[]
          specialty?: string | null
          status?: Database["public"]["Enums"]["tech_status"]
          updated_at?: string
        }
        Relationships: []
      }
      ratings: {
        Row: {
          comment: string | null
          created_at: string
          customer_id: string
          id: string
          job_id: string
          stars: number
          technician_id: string
        }
        Insert: {
          comment?: string | null
          created_at?: string
          customer_id: string
          id?: string
          job_id: string
          stars: number
          technician_id: string
        }
        Update: {
          comment?: string | null
          created_at?: string
          customer_id?: string
          id?: string
          job_id?: string
          stars?: number
          technician_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ratings_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      service_categories: {
        Row: {
          active: boolean
          commission_rate: number
          created_at: string
          icon: string | null
          id: string
          name: string
          updated_at: string
        }
        Insert: {
          active?: boolean
          commission_rate?: number
          created_at?: string
          icon?: string | null
          id: string
          name: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          commission_rate?: number
          created_at?: string
          icon?: string | null
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      technicians_public: {
        Row: {
          avg_rating: number
          city: string | null
          created_at: string
          full_name: string | null
          id: string
          profession: string | null
          ratings_count: number
          specialties: string[]
          specialty: string | null
          status: Database["public"]["Enums"]["tech_status"]
        }
        Relationships: []
      }
    }
    Functions: {
      admin_list_profiles: {
        Args: never
        Returns: Database["public"]["Tables"]["profiles"]["Row"][]
      }
      admin_set_profile_status: {
        Args: {
          _profile_id: string
          _status: Database["public"]["Enums"]["tech_status"]
        }
        Returns: undefined
      }
      get_job_contacts: {
        Args: { _job_ids: string[] }
        Returns: {
          full_name: string | null
          id: string
          job_id: string
          phone: string | null
        }[]
      }
      get_related_profile_names: {
        Args: { _profile_ids: string[] }
        Returns: { full_name: string | null; id: string }[]
      }
      get_job_contact_phone: { Args: { _job_id: string }; Returns: string }
      get_my_profile: {
        Args: never
        Returns: {
          age: number | null
          avg_customer_rating: number
          avg_rating: number
          city: string | null
          created_at: string
          customer_ratings_count: number
          email: string | null
          email_verified: boolean
          experience_years: number | null
          full_name: string | null
          id: string
          id_card_back_path: string | null
          id_card_front_path: string | null
          id_photo_path: string | null
          location_enabled: boolean
          notifications_enabled: boolean
          phone: string | null
          profession: string | null
          ratings_count: number
          specialties: string[]
          specialty: string | null
          status: Database["public"]["Enums"]["tech_status"]
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "profiles"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      get_tech_completed_count: { Args: { _tech: string }; Returns: number }
      get_user_role: {
        Args: { _user_id: string }
        Returns: Database["public"]["Enums"]["app_role"]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_admin: { Args: { _uid: string }; Returns: boolean }
      is_technician: { Args: { _id: string }; Returns: boolean }
      set_job_eta: {
        Args: { _estimated_arrival_at: string; _job_id: string }
        Returns: string
      }
      list_public_technicians: {
        Args: never
        Returns: {
          avg_rating: number
          city: string
          created_at: string
          full_name: string
          id: string
          ratings_count: number
          specialties: string[]
          specialty: string
          status: Database["public"]["Enums"]["tech_status"]
        }[]
      }
      phone_exists: { Args: { _phone: string }; Returns: boolean }
    }
    Enums: {
      app_role: "admin" | "customer" | "technician"
      tech_status: "pending" | "active" | "blocked"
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
    Enums: {
      app_role: ["admin", "customer", "technician"],
      tech_status: ["pending", "active", "blocked"],
    },
  },
} as const
