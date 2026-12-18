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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      addresses: {
        Row: {
          city: string | null
          created_at: string
          delivery_instructions: string | null
          full_address: string
          id: string
          is_default: boolean
          label: string | null
          landmark: string | null
          lat: number | null
          lng: number | null
          recipient_name: string | null
          recipient_phone: string | null
          state: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          city?: string | null
          created_at?: string
          delivery_instructions?: string | null
          full_address: string
          id?: string
          is_default?: boolean
          label?: string | null
          landmark?: string | null
          lat?: number | null
          lng?: number | null
          recipient_name?: string | null
          recipient_phone?: string | null
          state?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          city?: string | null
          created_at?: string
          delivery_instructions?: string | null
          full_address?: string
          id?: string
          is_default?: boolean
          label?: string | null
          landmark?: string | null
          lat?: number | null
          lng?: number | null
          recipient_name?: string | null
          recipient_phone?: string | null
          state?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "addresses_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      appointments: {
        Row: {
          booking_reference: string
          cancellation_reason: string | null
          checkout_reference: string | null
          completed_at: string | null
          consultation_fee: number
          consultation_type: Database["public"]["Enums"]["consultation_type"]
          created_at: string
          dietitian_name: string | null
          dietitian_profile_id: string
          dietitian_user_id: string
          dispute_state: Database["public"]["Enums"]["dispute_state"]
          duration_minutes: number
          follow_up_note: string | null
          goal: string | null
          id: string
          is_test: boolean
          legacy_id: string | null
          patient_id: string
          patient_name: string | null
          patient_note: string | null
          payment_currency: string
          payment_reference: string | null
          payment_status: Database["public"]["Enums"]["payment_status"]
          reconciliation_note: string | null
          refund_status: Database["public"]["Enums"]["refund_status"]
          requested_time_note: string | null
          scheduled_at: string
          service_fee: number
          status: Database["public"]["Enums"]["appointment_status"]
          total: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          booking_reference: string
          cancellation_reason?: string | null
          checkout_reference?: string | null
          completed_at?: string | null
          consultation_fee: number
          consultation_type: Database["public"]["Enums"]["consultation_type"]
          created_at?: string
          dietitian_name?: string | null
          dietitian_profile_id: string
          dietitian_user_id: string
          dispute_state?: Database["public"]["Enums"]["dispute_state"]
          duration_minutes?: number
          follow_up_note?: string | null
          goal?: string | null
          id?: string
          is_test?: boolean
          legacy_id?: string | null
          patient_id: string
          patient_name?: string | null
          patient_note?: string | null
          payment_currency?: string
          payment_reference?: string | null
          payment_status?: Database["public"]["Enums"]["payment_status"]
          reconciliation_note?: string | null
          refund_status?: Database["public"]["Enums"]["refund_status"]
          requested_time_note?: string | null
          scheduled_at: string
          service_fee?: number
          status?: Database["public"]["Enums"]["appointment_status"]
          total: number
          updated_at?: string
        }
        Update: {
          booking_reference?: string
          cancellation_reason?: string | null
          checkout_reference?: string | null
          completed_at?: string | null
          consultation_fee?: number
          consultation_type?: Database["public"]["Enums"]["consultation_type"]
          created_at?: string
          dietitian_name?: string | null
          dietitian_profile_id?: string
          dietitian_user_id?: string
          dispute_state?: Database["public"]["Enums"]["dispute_state"]
          duration_minutes?: number
          follow_up_note?: string | null
          goal?: string | null
          id?: string
          is_test?: boolean
          legacy_id?: string | null
          patient_id?: string
          patient_name?: string | null
          patient_note?: string | null
          payment_currency?: string
          payment_reference?: string | null
          payment_status?: Database["public"]["Enums"]["payment_status"]
          reconciliation_note?: string | null
          refund_status?: Database["public"]["Enums"]["refund_status"]
          requested_time_note?: string | null
          scheduled_at?: string
          service_fee?: number
          status?: Database["public"]["Enums"]["appointment_status"]
          total?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "appointments_dietitian_profile_id_fkey"
            columns: ["dietitian_profile_id"]
            isOneToOne: false
            referencedRelation: "dietitian_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_dietitian_user_id_fkey"
            columns: ["dietitian_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      assistant_messages: {
        Row: {
          content: string
          created_at: string
          data: NonNullable<Json>
          id: string
          kind: string
          referred_to_dietitian: boolean
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          data?: NonNullable<Json>
          id?: string
          kind?: string
          referred_to_dietitian?: boolean
          role: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          data?: NonNullable<Json>
          id?: string
          kind?: string
          referred_to_dietitian?: boolean
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assistant_messages_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          actor_email: string | null
          actor_id: string | null
          created_at: string
          details: NonNullable<Json>
          id: number
          target_id: string | null
          target_type: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_email?: string | null
          actor_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          id?: never
          target_id?: string | null
          target_type?: string | null
        }
        Update: {
          action?: string
          actor_email?: string | null
          actor_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          id?: never
          target_id?: string | null
          target_type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_log_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      carts: {
        Row: {
          items: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          items?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Update: {
          items?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "carts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_messages: {
        Row: {
          body: string
          created_at: string
          flag_reason: string | null
          id: string
          meal_plan_id: string | null
          review_note: string | null
          reviewed: boolean
          sender_id: string
          sender_name: string | null
          sender_role: string
          status: string
          thread_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          flag_reason?: string | null
          id?: string
          meal_plan_id?: string | null
          review_note?: string | null
          reviewed?: boolean
          sender_id: string
          sender_name?: string | null
          sender_role: string
          status?: string
          thread_id: string
        }
        Update: {
          body?: string
          created_at?: string
          flag_reason?: string | null
          id?: string
          meal_plan_id?: string | null
          review_note?: string | null
          reviewed?: boolean
          sender_id?: string
          sender_name?: string | null
          sender_role?: string
          status?: string
          thread_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_meal_plan_id_fkey"
            columns: ["meal_plan_id"]
            isOneToOne: false
            referencedRelation: "meal_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_messages_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "chat_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_threads: {
        Row: {
          appointment_id: string | null
          blocked_count: number
          created_at: string
          customer_id: string
          customer_name: string | null
          id: string
          last_message_at: string | null
          last_message_text: string | null
          order_id: string | null
          partner_name: string | null
          partner_profile_id: string
          partner_type: string
          partner_user_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          appointment_id?: string | null
          blocked_count?: number
          created_at?: string
          customer_id: string
          customer_name?: string | null
          id?: string
          last_message_at?: string | null
          last_message_text?: string | null
          order_id?: string | null
          partner_name?: string | null
          partner_profile_id: string
          partner_type: string
          partner_user_id: string
          status?: string
        }
        Update: {
          appointment_id?: string | null
          blocked_count?: number
          created_at?: string
          customer_id?: string
          customer_name?: string | null
          id?: string
          last_message_at?: string | null
          last_message_text?: string | null
          order_id?: string | null
          partner_name?: string | null
          partner_profile_id?: string
          partner_type?: string
          partner_user_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_threads_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_threads_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_threads_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_threads_partner_user_id_fkey"
            columns: ["partner_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chef_profiles: {
        Row: {
          awarded_rating: number | null
          bio: string | null
          city: string
          closes_at: string | null
          cover_url: string | null
          created_at: string
          cuisine: string | null
          full_name: string
          id: string
          image_url: string | null
          is_online: boolean
          kitchen_gallery: string[]
          kitchen_name: string | null
          legacy_id: string | null
          opening_days: string[]
          opens_at: string | null
          pickup_address: string | null
          pickup_lat: number | null
          pickup_lng: number | null
          prep_time_mins: number | null
          rating: number | null
          review_count: number
          service_areas: string[]
          specialties: string[]
          updated_at: string
          user_id: string
          verification_status: Database["public"]["Enums"]["verification_status"]
          years_experience: number | null
        }
        ComputedFields: never
        Insert: {
          awarded_rating?: number | null
          bio?: string | null
          city: string
          closes_at?: string | null
          cover_url?: string | null
          created_at?: string
          cuisine?: string | null
          full_name: string
          id?: string
          image_url?: string | null
          is_online?: boolean
          kitchen_gallery?: string[]
          kitchen_name?: string | null
          legacy_id?: string | null
          opening_days?: string[]
          opens_at?: string | null
          pickup_address?: string | null
          pickup_lat?: number | null
          pickup_lng?: number | null
          prep_time_mins?: number | null
          rating?: number | null
          review_count?: number
          service_areas?: string[]
          specialties?: string[]
          updated_at?: string
          user_id: string
          verification_status?: Database["public"]["Enums"]["verification_status"]
          years_experience?: number | null
        }
        Update: {
          awarded_rating?: number | null
          bio?: string | null
          city?: string
          closes_at?: string | null
          cover_url?: string | null
          created_at?: string
          cuisine?: string | null
          full_name?: string
          id?: string
          image_url?: string | null
          is_online?: boolean
          kitchen_gallery?: string[]
          kitchen_name?: string | null
          legacy_id?: string | null
          opening_days?: string[]
          opens_at?: string | null
          pickup_address?: string | null
          pickup_lat?: number | null
          pickup_lng?: number | null
          prep_time_mins?: number | null
          rating?: number | null
          review_count?: number
          service_areas?: string[]
          specialties?: string[]
          updated_at?: string
          user_id?: string
          verification_status?: Database["public"]["Enums"]["verification_status"]
          years_experience?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "chef_profiles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chef_reviews: {
        Row: {
          chef_profile_id: string
          comment: string | null
          created_at: string
          customer_id: string
          id: string
          order_id: string
          rating: number
        }
        ComputedFields: never
        Insert: {
          chef_profile_id: string
          comment?: string | null
          created_at?: string
          customer_id?: string
          id?: string
          order_id: string
          rating: number
        }
        Update: {
          chef_profile_id?: string
          comment?: string | null
          created_at?: string
          customer_id?: string
          id?: string
          order_id?: string
          rating?: number
        }
        Relationships: [
          {
            foreignKeyName: "chef_reviews_chef_profile_id_fkey"
            columns: ["chef_profile_id"]
            isOneToOne: false
            referencedRelation: "chef_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chef_reviews_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chef_reviews_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      commission_rates: {
        Row: {
          confirmed: boolean
          rate_percent: number
          subject_type: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          confirmed?: boolean
          rate_percent: number
          subject_type: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          confirmed?: boolean
          rate_percent?: number
          subject_type?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "commission_rates_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      delivery_problems: {
        Row: {
          created_at: string
          delivery_request_id: string
          handed_back: boolean
          id: string
          kind: string
          note: string | null
          order_id: string
          resolved_at: string | null
          resolved_by: string | null
          rider_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          delivery_request_id: string
          handed_back?: boolean
          id?: string
          kind: string
          note?: string | null
          order_id: string
          resolved_at?: string | null
          resolved_by?: string | null
          rider_id: string
        }
        Update: {
          created_at?: string
          delivery_request_id?: string
          handed_back?: boolean
          id?: string
          kind?: string
          note?: string | null
          order_id?: string
          resolved_at?: string | null
          resolved_by?: string | null
          rider_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "delivery_problems_delivery_request_id_fkey"
            columns: ["delivery_request_id"]
            isOneToOne: false
            referencedRelation: "delivery_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_problems_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_problems_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_problems_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      delivery_requests: {
        Row: {
          accepted_at: string | null
          assigned_rider_id: string | null
          assigned_rider_name: string | null
          attempt_number: number
          city: string | null
          created_at: string
          customer_id: string
          delivered_at: string | null
          delivery_address: string | null
          delivery_fee: number | null
          delivery_lat: number | null
          delivery_lng: number | null
          dispatched_at: string | null
          distance_km: number | null
          drop_area: string | null
          id: string
          no_rider_notified_at: string | null
          offer_expires_at: string | null
          offered_at: string | null
          offered_rider_id: string | null
          offers_sent: number
          on_the_way_at: string | null
          order_id: string
          order_number: string
          picked_up_at: string | null
          pickup_address: string | null
          pickup_lat: number | null
          pickup_lng: number | null
          provider_name: string
          provider_user_id: string
          rejected_rider_ids: string[]
          rider_fee: number | null
          rider_lat: number | null
          rider_lng: number | null
          rider_location_at: string | null
          rider_phone: string | null
          rider_vehicle: Database["public"]["Enums"]["vehicle_type"] | null
          search_radius_km: number | null
          status: Database["public"]["Enums"]["delivery_status"]
          updated_at: string
          vendor_type: Database["public"]["Enums"]["vendor_type"]
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          assigned_rider_id?: string | null
          assigned_rider_name?: string | null
          attempt_number?: number
          city?: string | null
          created_at?: string
          customer_id: string
          delivered_at?: string | null
          delivery_address?: string | null
          delivery_fee?: number | null
          delivery_lat?: number | null
          delivery_lng?: number | null
          dispatched_at?: string | null
          distance_km?: number | null
          drop_area?: never
          id?: string
          no_rider_notified_at?: string | null
          offer_expires_at?: string | null
          offered_at?: string | null
          offered_rider_id?: string | null
          offers_sent?: number
          on_the_way_at?: string | null
          order_id: string
          order_number: string
          picked_up_at?: string | null
          pickup_address?: string | null
          pickup_lat?: number | null
          pickup_lng?: number | null
          provider_name: string
          provider_user_id: string
          rejected_rider_ids?: string[]
          rider_fee?: number | null
          rider_lat?: number | null
          rider_lng?: number | null
          rider_location_at?: string | null
          rider_phone?: string | null
          rider_vehicle?: Database["public"]["Enums"]["vehicle_type"] | null
          search_radius_km?: number | null
          status?: Database["public"]["Enums"]["delivery_status"]
          updated_at?: string
          vendor_type?: Database["public"]["Enums"]["vendor_type"]
        }
        Update: {
          accepted_at?: string | null
          assigned_rider_id?: string | null
          assigned_rider_name?: string | null
          attempt_number?: number
          city?: string | null
          created_at?: string
          customer_id?: string
          delivered_at?: string | null
          delivery_address?: string | null
          delivery_fee?: number | null
          delivery_lat?: number | null
          delivery_lng?: number | null
          dispatched_at?: string | null
          distance_km?: number | null
          drop_area?: never
          id?: string
          no_rider_notified_at?: string | null
          offer_expires_at?: string | null
          offered_at?: string | null
          offered_rider_id?: string | null
          offers_sent?: number
          on_the_way_at?: string | null
          order_id?: string
          order_number?: string
          picked_up_at?: string | null
          pickup_address?: string | null
          pickup_lat?: number | null
          pickup_lng?: number | null
          provider_name?: string
          provider_user_id?: string
          rejected_rider_ids?: string[]
          rider_fee?: number | null
          rider_lat?: number | null
          rider_lng?: number | null
          rider_location_at?: string | null
          rider_phone?: string | null
          rider_vehicle?: Database["public"]["Enums"]["vehicle_type"] | null
          search_radius_km?: number | null
          status?: Database["public"]["Enums"]["delivery_status"]
          updated_at?: string
          vendor_type?: Database["public"]["Enums"]["vendor_type"]
        }
        Relationships: [
          {
            foreignKeyName: "delivery_requests_assigned_rider_id_fkey"
            columns: ["assigned_rider_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_requests_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_requests_offered_rider_id_fkey"
            columns: ["offered_rider_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_requests_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_requests_provider_user_id_fkey"
            columns: ["provider_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      dietitian_credentials: {
        Row: {
          dietitian_profile_id: string
          health_document_path: string | null
          health_expires_at: string | null
          health_verification_status: string
          health_verified_at: string | null
          licence_document_path: string | null
          licence_expiry: string | null
          licence_number: string | null
          licensing_authority: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          dietitian_profile_id: string
          health_document_path?: string | null
          health_expires_at?: string | null
          health_verification_status?: string
          health_verified_at?: string | null
          licence_document_path?: string | null
          licence_expiry?: string | null
          licence_number?: string | null
          licensing_authority?: string | null
          updated_at?: string
        }
        Update: {
          dietitian_profile_id?: string
          health_document_path?: string | null
          health_expires_at?: string | null
          health_verification_status?: string
          health_verified_at?: string | null
          licence_document_path?: string | null
          licence_expiry?: string | null
          licence_number?: string | null
          licensing_authority?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "dietitian_credentials_dietitian_profile_id_fkey"
            columns: ["dietitian_profile_id"]
            isOneToOne: true
            referencedRelation: "dietitian_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      dietitian_profiles: {
        Row: {
          accepting_bookings: boolean
          available_days: string[]
          bio: string | null
          booking_notice_hours: number
          city: string
          consultation_duration: number
          created_at: string
          credentials: string | null
          experience_years: number | null
          fee_chat: number | null
          fee_followup: number | null
          fee_initial: number | null
          fee_video: number | null
          fee_voice: number | null
          full_name: string
          goals: string[]
          health_verification_expiry: string | null
          id: string
          is_online: boolean
          languages: string[]
          legacy_id: string | null
          licence_expiry: string | null
          photo_url: string | null
          rating: number | null
          review_count: number
          service_areas: string[]
          service_types: string[]
          specializations: string[]
          specialty: string | null
          updated_at: string
          user_id: string
          verification_status: Database["public"]["Enums"]["verification_status"]
          working_hours_end: string | null
          working_hours_start: string | null
        }
        ComputedFields: never
        Insert: {
          accepting_bookings?: boolean
          available_days?: string[]
          bio?: string | null
          booking_notice_hours?: number
          city: string
          consultation_duration?: number
          created_at?: string
          credentials?: string | null
          experience_years?: number | null
          fee_chat?: number | null
          fee_followup?: number | null
          fee_initial?: number | null
          fee_video?: number | null
          fee_voice?: number | null
          full_name: string
          goals?: string[]
          health_verification_expiry?: string | null
          id?: string
          is_online?: boolean
          languages?: string[]
          legacy_id?: string | null
          licence_expiry?: string | null
          photo_url?: string | null
          rating?: number | null
          review_count?: number
          service_areas?: string[]
          service_types?: string[]
          specializations?: string[]
          specialty?: string | null
          updated_at?: string
          user_id: string
          verification_status?: Database["public"]["Enums"]["verification_status"]
          working_hours_end?: string | null
          working_hours_start?: string | null
        }
        Update: {
          accepting_bookings?: boolean
          available_days?: string[]
          bio?: string | null
          booking_notice_hours?: number
          city?: string
          consultation_duration?: number
          created_at?: string
          credentials?: string | null
          experience_years?: number | null
          fee_chat?: number | null
          fee_followup?: number | null
          fee_initial?: number | null
          fee_video?: number | null
          fee_voice?: number | null
          full_name?: string
          goals?: string[]
          health_verification_expiry?: string | null
          id?: string
          is_online?: boolean
          languages?: string[]
          legacy_id?: string | null
          licence_expiry?: string | null
          photo_url?: string | null
          rating?: number | null
          review_count?: number
          service_areas?: string[]
          service_types?: string[]
          specializations?: string[]
          specialty?: string | null
          updated_at?: string
          user_id?: string
          verification_status?: Database["public"]["Enums"]["verification_status"]
          working_hours_end?: string | null
          working_hours_start?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dietitian_profiles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      discount_codes: {
        Row: {
          active: boolean
          chef_profile_id: string | null
          code: string
          created_at: string
          description: string | null
          discount_type: string
          expires_at: string | null
          first_order_only: boolean
          id: string
          max_discount: number | null
          min_order_value: number | null
          per_customer_limit: number
          usage_limit: number | null
          used_count: number
          value: number
          vendor_profile_id: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          chef_profile_id?: string | null
          code: string
          created_at?: string
          description?: string | null
          discount_type: string
          expires_at?: string | null
          first_order_only?: boolean
          id?: string
          max_discount?: number | null
          min_order_value?: number | null
          per_customer_limit?: number
          usage_limit?: number | null
          used_count?: number
          value: number
          vendor_profile_id?: string | null
        }
        Update: {
          active?: boolean
          chef_profile_id?: string | null
          code?: string
          created_at?: string
          description?: string | null
          discount_type?: string
          expires_at?: string | null
          first_order_only?: boolean
          id?: string
          max_discount?: number | null
          min_order_value?: number | null
          per_customer_limit?: number
          usage_limit?: number | null
          used_count?: number
          value?: number
          vendor_profile_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "discount_codes_chef_profile_id_fkey"
            columns: ["chef_profile_id"]
            isOneToOne: false
            referencedRelation: "chef_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "discount_codes_vendor_profile_id_fkey"
            columns: ["vendor_profile_id"]
            isOneToOne: false
            referencedRelation: "vendor_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      dispatch_config: {
        Row: {
          acceptance_window_mins: number
          alert_after_offers: number
          auto_expand_radius: boolean
          chef_response_mins: number
          delivery_base_fee: number
          id: boolean
          included_km: number
          initial_radius_km: number
          max_attempts: number
          max_delivery_distance_km: number
          max_radius_km: number
          min_delivery_fee: number
          per_km_fee: number
          rider_offer_secs: number
          road_distance_multiplier: number
          stale_location_mins: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          acceptance_window_mins?: number
          alert_after_offers?: number
          auto_expand_radius?: boolean
          chef_response_mins?: number
          delivery_base_fee?: number
          id?: boolean
          included_km?: number
          initial_radius_km?: number
          max_attempts?: number
          max_delivery_distance_km?: number
          max_radius_km?: number
          min_delivery_fee?: number
          per_km_fee?: number
          rider_offer_secs?: number
          road_distance_multiplier?: number
          stale_location_mins?: number
          updated_at?: string
        }
        Update: {
          acceptance_window_mins?: number
          alert_after_offers?: number
          auto_expand_radius?: boolean
          chef_response_mins?: number
          delivery_base_fee?: number
          id?: boolean
          included_km?: number
          initial_radius_km?: number
          max_attempts?: number
          max_delivery_distance_km?: number
          max_radius_km?: number
          min_delivery_fee?: number
          per_km_fee?: number
          rider_offer_secs?: number
          road_distance_multiplier?: number
          stale_location_mins?: number
          updated_at?: string
        }
        Relationships: []
      }
      fee_configuration: {
        Row: {
          active: boolean
          fee_type: string
          fee_value: number
          id: string
          service_type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          fee_type: string
          fee_value: number
          id?: string
          service_type: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          fee_type?: string
          fee_value?: number
          id?: string
          service_type?: string
          updated_at?: string
        }
        Relationships: []
      }
      food_scans: {
        Row: {
          confidence: string | null
          created_at: string
          description: string | null
          id: string
          image_path: string | null
          items: NonNullable<Json>
          logged_at: string | null
          note: string | null
          shared_at: string | null
          shared_with_dietitian_profile_id: string | null
          status: string
          tip: string | null
          total_calories: number | null
          total_carbs: number | null
          total_fat: number | null
          total_protein: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          confidence?: string | null
          created_at?: string
          description?: string | null
          id?: string
          image_path?: string | null
          items?: NonNullable<Json>
          logged_at?: string | null
          note?: string | null
          shared_at?: string | null
          shared_with_dietitian_profile_id?: string | null
          status?: string
          tip?: string | null
          total_calories?: number | null
          total_carbs?: number | null
          total_fat?: number | null
          total_protein?: number | null
          user_id?: string
        }
        Update: {
          confidence?: string | null
          created_at?: string
          description?: string | null
          id?: string
          image_path?: string | null
          items?: NonNullable<Json>
          logged_at?: string | null
          note?: string | null
          shared_at?: string | null
          shared_with_dietitian_profile_id?: string | null
          status?: string
          tip?: string | null
          total_calories?: number | null
          total_carbs?: number | null
          total_fat?: number | null
          total_protein?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "food_scans_shared_with_dietitian_profile_id_fkey"
            columns: ["shared_with_dietitian_profile_id"]
            isOneToOne: false
            referencedRelation: "dietitian_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "food_scans_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      health_profiles: {
        Row: {
          activity_level: string | null
          age: number | null
          avoided_foods: string[]
          goals: string[]
          height_cm: number | null
          onboarded_at: string | null
          sex: string | null
          updated_at: string
          user_id: string
          weight_kg: number | null
        }
        ComputedFields: never
        Insert: {
          activity_level?: string | null
          age?: number | null
          avoided_foods?: string[]
          goals?: string[]
          height_cm?: number | null
          onboarded_at?: string | null
          sex?: string | null
          updated_at?: string
          user_id?: string
          weight_kg?: number | null
        }
        Update: {
          activity_level?: string | null
          age?: number | null
          avoided_foods?: string[]
          goals?: string[]
          height_cm?: number | null
          onboarded_at?: string | null
          sex?: string | null
          updated_at?: string
          user_id?: string
          weight_kg?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "health_profiles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      health_shares: {
        Row: {
          created_at: string
          dietitian_user_id: string
          patient_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dietitian_user_id: string
          patient_id?: string
        }
        Update: {
          created_at?: string
          dietitian_user_id?: string
          patient_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "health_shares_dietitian_user_id_fkey"
            columns: ["dietitian_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "health_shares_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ledger_entries: {
        Row: {
          created_at: string
          delivery_fee: number
          eligible_amount: number
          fee_rate: number | null
          gross_amount: number
          held_amount: number
          id: string
          is_test: boolean
          note: string | null
          paid_amount: number
          payout_reference: string | null
          platform_fee: number
          refunded_amount: number
          reversed_amount: number
          source_id: string
          source_type: string
          status: Database["public"]["Enums"]["ledger_status"]
          subject_name: string | null
          subject_type: string
          subject_user_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          delivery_fee?: number
          eligible_amount?: number
          fee_rate?: number | null
          gross_amount: number
          held_amount?: number
          id?: string
          is_test?: boolean
          note?: string | null
          paid_amount?: number
          payout_reference?: string | null
          platform_fee?: number
          refunded_amount?: number
          reversed_amount?: number
          source_id: string
          source_type: string
          status?: Database["public"]["Enums"]["ledger_status"]
          subject_name?: string | null
          subject_type: string
          subject_user_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          delivery_fee?: number
          eligible_amount?: number
          fee_rate?: number | null
          gross_amount?: number
          held_amount?: number
          id?: string
          is_test?: boolean
          note?: string | null
          paid_amount?: number
          payout_reference?: string | null
          platform_fee?: number
          refunded_amount?: number
          reversed_amount?: number
          source_id?: string
          source_type?: string
          status?: Database["public"]["Enums"]["ledger_status"]
          subject_name?: string | null
          subject_type?: string
          subject_user_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ledger_entries_subject_user_id_fkey"
            columns: ["subject_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      meal_plans: {
        Row: {
          active: boolean
          allergies: string[]
          assigned_by_dietitian_id: string | null
          budget_per_day: number | null
          calories_per_day: number | null
          created_at: string
          days: NonNullable<Json>
          dietary_instructions: string | null
          dietitian_name: string | null
          dislikes: string[]
          end_date: string | null
          goals: string[]
          id: string
          notes: string | null
          preferences: string | null
          schedule_note: string | null
          source: string
          start_date: string | null
          status: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          allergies?: string[]
          assigned_by_dietitian_id?: string | null
          budget_per_day?: number | null
          calories_per_day?: number | null
          created_at?: string
          days?: NonNullable<Json>
          dietary_instructions?: string | null
          dietitian_name?: string | null
          dislikes?: string[]
          end_date?: string | null
          goals?: string[]
          id?: string
          notes?: string | null
          preferences?: string | null
          schedule_note?: string | null
          source?: string
          start_date?: string | null
          status?: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          active?: boolean
          allergies?: string[]
          assigned_by_dietitian_id?: string | null
          budget_per_day?: number | null
          calories_per_day?: number | null
          created_at?: string
          days?: NonNullable<Json>
          dietary_instructions?: string | null
          dietitian_name?: string | null
          dislikes?: string[]
          end_date?: string | null
          goals?: string[]
          id?: string
          notes?: string | null
          preferences?: string | null
          schedule_note?: string | null
          source?: string
          start_date?: string | null
          status?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "meal_plans_assigned_by_dietitian_id_fkey"
            columns: ["assigned_by_dietitian_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meal_plans_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      menu_item_ingredients: {
        Row: {
          amount: number
          ingredient_id: string
          menu_item_id: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          ingredient_id: string
          menu_item_id: string
        }
        Update: {
          amount?: number
          ingredient_id?: string
          menu_item_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "menu_item_ingredients_ingredient_id_fkey"
            columns: ["ingredient_id"]
            isOneToOne: false
            referencedRelation: "vendor_ingredients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "menu_item_ingredients_menu_item_id_fkey"
            columns: ["menu_item_id"]
            isOneToOne: false
            referencedRelation: "menu_items"
            referencedColumns: ["id"]
          },
        ]
      }
      menu_items: {
        Row: {
          additional_images: string[]
          calories: number | null
          carbs: number | null
          category: string | null
          chef_profile_id: string | null
          created_at: string
          description: string | null
          dietary_info: string | null
          fat: number | null
          fiber: number | null
          id: string
          image_url: string | null
          ingredients: string[]
          ingredients_short: boolean
          is_available: boolean
          legacy_id: string | null
          name: string
          portion_info: string | null
          prep_minutes: number | null
          price: number
          protein: number | null
          size: string | null
          size_options: NonNullable<Json>
          stock_quantity: number | null
          sugar: number | null
          updated_at: string
          vendor_profile_id: string | null
        }
        ComputedFields: never
        Insert: {
          additional_images?: string[]
          calories?: number | null
          carbs?: number | null
          category?: string | null
          chef_profile_id?: string | null
          created_at?: string
          description?: string | null
          dietary_info?: string | null
          fat?: number | null
          fiber?: number | null
          id?: string
          image_url?: string | null
          ingredients?: string[]
          ingredients_short?: boolean
          is_available?: boolean
          legacy_id?: string | null
          name: string
          portion_info?: string | null
          prep_minutes?: number | null
          price: number
          protein?: number | null
          size?: string | null
          size_options?: NonNullable<Json>
          stock_quantity?: number | null
          sugar?: number | null
          updated_at?: string
          vendor_profile_id?: string | null
        }
        Update: {
          additional_images?: string[]
          calories?: number | null
          carbs?: number | null
          category?: string | null
          chef_profile_id?: string | null
          created_at?: string
          description?: string | null
          dietary_info?: string | null
          fat?: number | null
          fiber?: number | null
          id?: string
          image_url?: string | null
          ingredients?: string[]
          ingredients_short?: boolean
          is_available?: boolean
          legacy_id?: string | null
          name?: string
          portion_info?: string | null
          prep_minutes?: number | null
          price?: number
          protein?: number | null
          size?: string | null
          size_options?: NonNullable<Json>
          stock_quantity?: number | null
          sugar?: number | null
          updated_at?: string
          vendor_profile_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "menu_items_chef_profile_id_fkey"
            columns: ["chef_profile_id"]
            isOneToOne: false
            referencedRelation: "chef_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "menu_items_vendor_profile_id_fkey"
            columns: ["vendor_profile_id"]
            isOneToOne: false
            referencedRelation: "vendor_profiles"
            referencedColumns: ["id"]
          },
        ]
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
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          link?: string | null
          read?: boolean
          title: string
          type?: string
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
        Relationships: [
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      nutri_config: {
        Row: {
          daily_limit: number
          enabled: boolean
          id: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          daily_limit?: number
          enabled?: boolean
          id?: boolean
          updated_at?: string
        }
        Update: {
          daily_limit?: number
          enabled?: boolean
          id?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      nutri_usage: {
        Row: {
          day: string
          used: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          day: string
          used?: number
          user_id: string
        }
        Update: {
          day?: string
          used?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nutri_usage_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      order_delivery_codes: {
        Row: {
          attempts: number
          code: string
          issued_at: string
          order_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          code: string
          issued_at?: string
          order_id: string
        }
        Update: {
          attempts?: number
          code?: string
          issued_at?: string
          order_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_delivery_codes_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_ingredient_use: {
        Row: {
          amount: number
          ingredient_id: string
          order_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          ingredient_id: string
          order_id: string
        }
        Update: {
          amount?: number
          ingredient_id?: string
          order_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_ingredient_use_ingredient_id_fkey"
            columns: ["ingredient_id"]
            isOneToOne: false
            referencedRelation: "vendor_ingredients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_ingredient_use_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_items: {
        Row: {
          blend_ingredient_ids: string[] | null
          customizations: string | null
          id: string
          instructions: string | null
          menu_item_id: string | null
          name: string
          order_id: string
          quantity: number
          size: string | null
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          blend_ingredient_ids?: string[] | null
          customizations?: string | null
          id?: string
          instructions?: string | null
          menu_item_id?: string | null
          name: string
          order_id: string
          quantity: number
          size?: string | null
          unit_price: number
        }
        Update: {
          blend_ingredient_ids?: string[] | null
          customizations?: string | null
          id?: string
          instructions?: string | null
          menu_item_id?: string | null
          name?: string
          order_id?: string
          quantity?: number
          size?: string | null
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "order_items_menu_item_id_fkey"
            columns: ["menu_item_id"]
            isOneToOne: false
            referencedRelation: "menu_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          accepted_at: string | null
          cancel_reason: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          checkout_reference: string
          chef_profile_id: string | null
          city: string | null
          created_at: string
          customer_id: string
          customer_note: string | null
          decline_reason: string | null
          delivery_address: string | null
          delivery_area: string | null
          delivery_fee: number
          delivery_instructions: string | null
          delivery_lat: number | null
          delivery_lng: number | null
          discount_amount: number
          discount_code: string | null
          dispute_state: Database["public"]["Enums"]["dispute_state"]
          distance_km: number | null
          id: string
          is_test: boolean
          kitchen_notified_at: string | null
          landmark: string | null
          legacy_id: string | null
          order_number: string
          order_type: string
          payment_currency: string
          payment_method: string
          payment_reference: string | null
          payment_status: Database["public"]["Enums"]["payment_status"]
          pickup_address: string | null
          provider_name: string | null
          provider_user_id: string
          ready_at: string | null
          ready_by: string | null
          recipient_name: string | null
          recipient_phone: string | null
          reconciliation_note: string | null
          refund_status: Database["public"]["Enums"]["refund_status"]
          rider_id: string | null
          rider_name: string | null
          scheduled_for: string | null
          service_fee: number
          state: string | null
          status: Database["public"]["Enums"]["order_status"]
          subtotal: number
          total: number
          updated_at: string
          vendor_profile_id: string | null
          vendor_type: Database["public"]["Enums"]["vendor_type"]
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          checkout_reference: string
          chef_profile_id?: string | null
          city?: string | null
          created_at?: string
          customer_id: string
          customer_note?: string | null
          decline_reason?: string | null
          delivery_address?: string | null
          delivery_area?: never
          delivery_fee?: number
          delivery_instructions?: string | null
          delivery_lat?: number | null
          delivery_lng?: number | null
          discount_amount?: number
          discount_code?: string | null
          dispute_state?: Database["public"]["Enums"]["dispute_state"]
          distance_km?: number | null
          id?: string
          is_test?: boolean
          kitchen_notified_at?: string | null
          landmark?: string | null
          legacy_id?: string | null
          order_number: string
          order_type?: string
          payment_currency?: string
          payment_method?: string
          payment_reference?: string | null
          payment_status?: Database["public"]["Enums"]["payment_status"]
          pickup_address?: string | null
          provider_name?: string | null
          provider_user_id: string
          ready_at?: string | null
          ready_by?: string | null
          recipient_name?: string | null
          recipient_phone?: string | null
          reconciliation_note?: string | null
          refund_status?: Database["public"]["Enums"]["refund_status"]
          rider_id?: string | null
          rider_name?: string | null
          scheduled_for?: string | null
          service_fee?: number
          state?: string | null
          status?: Database["public"]["Enums"]["order_status"]
          subtotal: number
          total: number
          updated_at?: string
          vendor_profile_id?: string | null
          vendor_type?: Database["public"]["Enums"]["vendor_type"]
        }
        Update: {
          accepted_at?: string | null
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          checkout_reference?: string
          chef_profile_id?: string | null
          city?: string | null
          created_at?: string
          customer_id?: string
          customer_note?: string | null
          decline_reason?: string | null
          delivery_address?: string | null
          delivery_area?: never
          delivery_fee?: number
          delivery_instructions?: string | null
          delivery_lat?: number | null
          delivery_lng?: number | null
          discount_amount?: number
          discount_code?: string | null
          dispute_state?: Database["public"]["Enums"]["dispute_state"]
          distance_km?: number | null
          id?: string
          is_test?: boolean
          kitchen_notified_at?: string | null
          landmark?: string | null
          legacy_id?: string | null
          order_number?: string
          order_type?: string
          payment_currency?: string
          payment_method?: string
          payment_reference?: string | null
          payment_status?: Database["public"]["Enums"]["payment_status"]
          pickup_address?: string | null
          provider_name?: string | null
          provider_user_id?: string
          ready_at?: string | null
          ready_by?: string | null
          recipient_name?: string | null
          recipient_phone?: string | null
          reconciliation_note?: string | null
          refund_status?: Database["public"]["Enums"]["refund_status"]
          rider_id?: string | null
          rider_name?: string | null
          scheduled_for?: string | null
          service_fee?: number
          state?: string | null
          status?: Database["public"]["Enums"]["order_status"]
          subtotal?: number
          total?: number
          updated_at?: string
          vendor_profile_id?: string | null
          vendor_type?: Database["public"]["Enums"]["vendor_type"]
        }
        Relationships: [
          {
            foreignKeyName: "orders_cancelled_by_fkey"
            columns: ["cancelled_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_chef_profile_id_fkey"
            columns: ["chef_profile_id"]
            isOneToOne: false
            referencedRelation: "chef_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_provider_user_id_fkey"
            columns: ["provider_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_vendor_profile_id_fkey"
            columns: ["vendor_profile_id"]
            isOneToOne: false
            referencedRelation: "vendor_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      patient_notes: {
        Row: {
          appointment_id: string | null
          created_at: string
          dietitian_user_id: string
          follow_up: string | null
          goals: string[]
          id: string
          note: string
          patient_id: string
          recommendations: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          appointment_id?: string | null
          created_at?: string
          dietitian_user_id?: string
          follow_up?: string | null
          goals?: string[]
          id?: string
          note: string
          patient_id: string
          recommendations?: string | null
          updated_at?: string
        }
        Update: {
          appointment_id?: string | null
          created_at?: string
          dietitian_user_id?: string
          follow_up?: string | null
          goals?: string[]
          id?: string
          note?: string
          patient_id?: string
          recommendations?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "patient_notes_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patient_notes_dietitian_user_id_fkey"
            columns: ["dietitian_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patient_notes_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      payout_settings: {
        Row: {
          account_name: string | null
          account_number: string | null
          account_verified: boolean
          bank_name: string | null
          pin_hash: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_name?: string | null
          account_number?: string | null
          account_verified?: boolean
          bank_name?: string | null
          pin_hash?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          account_name?: string | null
          account_number?: string | null
          account_verified?: boolean
          bank_name?: string | null
          pin_hash?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payout_settings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          active_role: Database["public"]["Enums"]["app_role"]
          avatar_path: string | null
          created_at: string
          deleted_at: string | null
          delivery_area: string | null
          delivery_lat: number | null
          delivery_lng: number | null
          full_name: string | null
          id: string
          legacy_id: string | null
          onboarding_completed_at: string | null
          onboarding_step: string | null
          phone: string | null
          suspended_at: string | null
          suspended_reason: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active_role?: Database["public"]["Enums"]["app_role"]
          avatar_path?: string | null
          created_at?: string
          deleted_at?: string | null
          delivery_area?: string | null
          delivery_lat?: number | null
          delivery_lng?: number | null
          full_name?: string | null
          id: string
          legacy_id?: string | null
          onboarding_completed_at?: string | null
          onboarding_step?: string | null
          phone?: string | null
          suspended_at?: string | null
          suspended_reason?: string | null
          updated_at?: string
        }
        Update: {
          active_role?: Database["public"]["Enums"]["app_role"]
          avatar_path?: string | null
          created_at?: string
          deleted_at?: string | null
          delivery_area?: string | null
          delivery_lat?: number | null
          delivery_lng?: number | null
          full_name?: string | null
          id?: string
          legacy_id?: string | null
          onboarding_completed_at?: string | null
          onboarding_step?: string | null
          phone?: string | null
          suspended_at?: string | null
          suspended_reason?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      rider_shifts: {
        Row: {
          ended_at: string | null
          id: string
          started_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ended_at?: string | null
          id?: string
          started_at?: string
          user_id: string
        }
        Update: {
          ended_at?: string | null
          id?: string
          started_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rider_shifts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      rider_status: {
        Row: {
          active_delivery_id: string | null
          availability: Database["public"]["Enums"]["rider_availability"]
          last_seen_at: string | null
          lat: number | null
          lng: number | null
          location_updated_at: string | null
          online_since: string | null
          updated_at: string
          user_id: string
          vehicle_type: Database["public"]["Enums"]["vehicle_type"]
        }
        ComputedFields: never
        Insert: {
          active_delivery_id?: string | null
          availability?: Database["public"]["Enums"]["rider_availability"]
          last_seen_at?: string | null
          lat?: number | null
          lng?: number | null
          location_updated_at?: string | null
          online_since?: string | null
          updated_at?: string
          user_id?: string
          vehicle_type?: Database["public"]["Enums"]["vehicle_type"]
        }
        Update: {
          active_delivery_id?: string | null
          availability?: Database["public"]["Enums"]["rider_availability"]
          last_seen_at?: string | null
          lat?: number | null
          lng?: number | null
          location_updated_at?: string | null
          online_since?: string | null
          updated_at?: string
          user_id?: string
          vehicle_type?: Database["public"]["Enums"]["vehicle_type"]
        }
        Relationships: [
          {
            foreignKeyName: "rider_status_active_delivery_id_fkey"
            columns: ["active_delivery_id"]
            isOneToOne: false
            referencedRelation: "delivery_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rider_status_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      role_applications: {
        Row: {
          activated_at: string | null
          activated_by: string | null
          address: string | null
          agreements: NonNullable<Json>
          created_at: string
          date_of_birth: string | null
          details: NonNullable<Json>
          documents: NonNullable<Json>
          email: string | null
          full_name: string
          history: NonNullable<Json>
          id: string
          legacy_id: string | null
          operating_location: string | null
          phone: string
          reference: string
          review_note: string | null
          role: Database["public"]["Enums"]["app_role"]
          state: string | null
          status: Database["public"]["Enums"]["application_status"]
          submitted_at: string | null
          updated_at: string
          user_id: string
          vehicle_type: Database["public"]["Enums"]["vehicle_type"] | null
        }
        ComputedFields: never
        Insert: {
          activated_at?: string | null
          activated_by?: string | null
          address?: string | null
          agreements?: NonNullable<Json>
          created_at?: string
          date_of_birth?: string | null
          details?: NonNullable<Json>
          documents?: NonNullable<Json>
          email?: string | null
          full_name: string
          history?: NonNullable<Json>
          id?: string
          legacy_id?: string | null
          operating_location?: string | null
          phone: string
          reference?: string
          review_note?: string | null
          role: Database["public"]["Enums"]["app_role"]
          state?: string | null
          status?: Database["public"]["Enums"]["application_status"]
          submitted_at?: string | null
          updated_at?: string
          user_id?: string
          vehicle_type?: Database["public"]["Enums"]["vehicle_type"] | null
        }
        Update: {
          activated_at?: string | null
          activated_by?: string | null
          address?: string | null
          agreements?: NonNullable<Json>
          created_at?: string
          date_of_birth?: string | null
          details?: NonNullable<Json>
          documents?: NonNullable<Json>
          email?: string | null
          full_name?: string
          history?: NonNullable<Json>
          id?: string
          legacy_id?: string | null
          operating_location?: string | null
          phone?: string
          reference?: string
          review_note?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          state?: string | null
          status?: Database["public"]["Enums"]["application_status"]
          submitted_at?: string | null
          updated_at?: string
          user_id?: string
          vehicle_type?: Database["public"]["Enums"]["vehicle_type"] | null
        }
        Relationships: [
          {
            foreignKeyName: "role_applications_activated_by_fkey"
            columns: ["activated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "role_applications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      system_control: {
        Row: {
          allow_test_payments: boolean
          id: boolean
          incident_note: string | null
          pause_new_orders: boolean
          pause_payouts: boolean
          payments_disabled: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allow_test_payments?: boolean
          id?: boolean
          incident_note?: string | null
          pause_new_orders?: boolean
          pause_payouts?: boolean
          payments_disabled?: boolean
          updated_at?: string
        }
        Update: {
          allow_test_payments?: boolean
          id?: boolean
          incident_note?: string | null
          pause_new_orders?: boolean
          pause_payouts?: boolean
          payments_disabled?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          admin_role: Database["public"]["Enums"]["admin_role"] | null
          granted_at: string
          granted_by: string | null
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          admin_role?: Database["public"]["Enums"]["admin_role"] | null
          granted_at?: string
          granted_by?: string | null
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          admin_role?: Database["public"]["Enums"]["admin_role"] | null
          granted_at?: string
          granted_by?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_granted_by_fkey"
            columns: ["granted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_roles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      vendor_ingredients: {
        Row: {
          calories: number | null
          created_at: string
          extra_price: number
          full_at: number
          id: string
          in_build_your_own: boolean
          kind: string
          low_at: number
          name: string
          portion: number
          stock: number
          unit: string
          updated_at: string
          vendor_profile_id: string
        }
        ComputedFields: never
        Insert: {
          calories?: number | null
          created_at?: string
          extra_price?: number
          full_at?: number
          id?: string
          in_build_your_own?: boolean
          kind?: string
          low_at?: number
          name: string
          portion?: number
          stock?: number
          unit?: string
          updated_at?: string
          vendor_profile_id: string
        }
        Update: {
          calories?: number | null
          created_at?: string
          extra_price?: number
          full_at?: number
          id?: string
          in_build_your_own?: boolean
          kind?: string
          low_at?: number
          name?: string
          portion?: number
          stock?: number
          unit?: string
          updated_at?: string
          vendor_profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vendor_ingredients_vendor_profile_id_fkey"
            columns: ["vendor_profile_id"]
            isOneToOne: false
            referencedRelation: "vendor_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      vendor_profiles: {
        Row: {
          business_address: string | null
          business_name: string
          business_types: string[]
          city: string
          closing_time: string | null
          cover_url: string | null
          created_at: string
          custom_blend_price: number | null
          delivery_available: boolean
          description: string | null
          email: string | null
          id: string
          is_online: boolean
          legacy_id: string | null
          logo_url: string | null
          opening_time: string | null
          owner_name: string | null
          phone: string | null
          pickup_available: boolean
          pickup_lat: number | null
          pickup_lng: number | null
          prep_time_mins: number | null
          rating: number | null
          review_count: number
          store_photos: string[]
          updated_at: string
          user_id: string
          verification_status: Database["public"]["Enums"]["verification_status"]
        }
        ComputedFields: never
        Insert: {
          business_address?: string | null
          business_name: string
          business_types?: string[]
          city: string
          closing_time?: string | null
          cover_url?: string | null
          created_at?: string
          custom_blend_price?: number | null
          delivery_available?: boolean
          description?: string | null
          email?: string | null
          id?: string
          is_online?: boolean
          legacy_id?: string | null
          logo_url?: string | null
          opening_time?: string | null
          owner_name?: string | null
          phone?: string | null
          pickup_available?: boolean
          pickup_lat?: number | null
          pickup_lng?: number | null
          prep_time_mins?: number | null
          rating?: number | null
          review_count?: number
          store_photos?: string[]
          updated_at?: string
          user_id: string
          verification_status?: Database["public"]["Enums"]["verification_status"]
        }
        Update: {
          business_address?: string | null
          business_name?: string
          business_types?: string[]
          city?: string
          closing_time?: string | null
          cover_url?: string | null
          created_at?: string
          custom_blend_price?: number | null
          delivery_available?: boolean
          description?: string | null
          email?: string | null
          id?: string
          is_online?: boolean
          legacy_id?: string | null
          logo_url?: string | null
          opening_time?: string | null
          owner_name?: string | null
          phone?: string | null
          pickup_available?: boolean
          pickup_lat?: number | null
          pickup_lng?: number | null
          prep_time_mins?: number | null
          rating?: number | null
          review_count?: number
          store_photos?: string[]
          updated_at?: string
          user_id?: string
          verification_status?: Database["public"]["Enums"]["verification_status"]
        }
        Relationships: [
          {
            foreignKeyName: "vendor_profiles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      verification_config: {
        Row: {
          hide_on_expiry: boolean
          id: boolean
          reminder_days: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          hide_on_expiry?: boolean
          id?: boolean
          reminder_days?: number
          updated_at?: string
        }
        Update: {
          hide_on_expiry?: boolean
          id?: boolean
          reminder_days?: number
          updated_at?: string
        }
        Relationships: []
      }
      verification_documents: {
        Row: {
          created_at: string
          expires_at: string | null
          file_name: string | null
          id: string
          kind: string
          label: string
          path: string
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          role: Database["public"]["Enums"]["app_role"]
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at?: string | null
          file_name?: string | null
          id?: string
          kind: string
          label: string
          path: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          role: Database["public"]["Enums"]["app_role"]
          status?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          expires_at?: string | null
          file_name?: string | null
          id?: string
          kind?: string
          label?: string
          path?: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "verification_documents_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "verification_documents_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      withdrawals: {
        Row: {
          account_name: string | null
          account_number: string | null
          amount: number
          bank_name: string | null
          covered_entries: NonNullable<Json>
          created_at: string
          failure_reason: string | null
          id: string
          is_test: boolean
          note: string | null
          paid_at: string | null
          reference: string | null
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["withdrawal_status"]
          subject_name: string | null
          subject_type: string
          subject_user_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_name?: string | null
          account_number?: string | null
          amount: number
          bank_name?: string | null
          covered_entries?: NonNullable<Json>
          created_at?: string
          failure_reason?: string | null
          id?: string
          is_test?: boolean
          note?: string | null
          paid_at?: string | null
          reference?: string | null
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["withdrawal_status"]
          subject_name?: string | null
          subject_type: string
          subject_user_id: string
          updated_at?: string
        }
        Update: {
          account_name?: string | null
          account_number?: string | null
          amount?: number
          bank_name?: string | null
          covered_entries?: NonNullable<Json>
          created_at?: string
          failure_reason?: string | null
          id?: string
          is_test?: boolean
          note?: string | null
          paid_at?: string | null
          reference?: string | null
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["withdrawal_status"]
          subject_name?: string | null
          subject_type?: string
          subject_user_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "withdrawals_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "withdrawals_subject_user_id_fkey"
            columns: ["subject_user_id"]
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
      admin_assign_rider: {
        Args: { p_request_id: string; p_rider_id: string }
        Returns: string
      }
      admin_attention_orders: {
        Args: { p_limit?: number }
        Returns: {
          detail: string
          issue: string
          kitchen: string
          order_id: string
          order_number: string
          problem_id: string
          since: string
        }[]
      }
      admin_audit_entries: {
        Args: {
          p_action?: string
          p_days?: number
          p_limit?: number
          p_offset?: number
          p_search?: string
          p_who?: string
        }
        Returns: {
          action: string
          actor_email: string
          actor_id: string
          actor_name: string
          created_at: string
          details: Json
          id: number
          target_id: string
          target_type: string
          total_count: number
        }[]
      }
      admin_cancel_order: {
        Args: { p_order_id: string; p_reason: string }
        Returns: string
      }
      admin_customer_detail: { Args: { p_id: string }; Returns: Json }
      admin_customer_stats: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_customers: {
        Args: { p_limit?: number; p_offset?: number; p_search?: string }
        Returns: {
          area: string
          email: string
          full_name: string
          id: string
          joined_at: string
          last_order_at: string
          open_complaints: number
          orders_count: number
          phone: string
          suspended: boolean
          total_count: number
        }[]
      }
      admin_document_path: {
        Args: {
          p_application_id?: string
          p_document_id?: string
          p_path?: string
        }
        Returns: string
      }
      admin_grant_admin: {
        Args: {
          p_email: string
          p_role: Database["public"]["Enums"]["admin_role"]
        }
        Returns: string
      }
      admin_log_audit_export: {
        Args: { p_filters: Json; p_rows: number }
        Returns: undefined
      }
      admin_nav_counts: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_overview: { Args: { p_from: string; p_to: string }; Returns: Json }
      admin_payout_stats: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_payouts: {
        Args: { p_tab: string }
        Returns: {
          account_last4: string
          amount: number
          bank_name: string
          failure_reason: string
          id: string
          is_test: boolean
          ledger_ok: boolean
          note: string
          own: boolean
          paid_at: string
          payee_id: string
          payee_name: string
          reference: string
          requested_at: string
          reviewed_at: string
          reviewer_name: string
          role: string
          status: string
        }[]
      }
      admin_remove_admin: { Args: { p_user_id: string }; Returns: undefined }
      admin_resolve_problem: {
        Args: { p_problem_id: string }
        Returns: undefined
      }
      admin_review_application: {
        Args: {
          p_application_id: string
          p_checked?: string[]
          p_decision: string
          p_note?: string
        }
        Returns: string
      }
      admin_review_document: {
        Args: { p_approve: boolean; p_document_id: string; p_note?: string }
        Returns: string
      }
      admin_review_withdrawal: {
        Args: { p_action: string; p_id: string; p_note?: string }
        Returns: string
      }
      admin_set_customer_suspended: {
        Args: { p_id: string; p_reason?: string; p_suspend: boolean }
        Returns: undefined
      }
      admin_settings: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_team: {
        Args: Record<PropertyKey, never>
        Returns: {
          admin_role: string
          email: string
          full_name: string
          granted_at: string
          is_me: boolean
          user_id: string
        }[]
      }
      admin_update_settings: { Args: { p: Json }; Returns: Json }
      book_consultation: {
        Args: {
          p_checkout_reference: string
          p_consultation_type?: Database["public"]["Enums"]["consultation_type"]
          p_dietitian_profile_id: string
          p_expected_total?: number
          p_scheduled_at: string
        }
        Returns: {
          appointment_id: string
          booking_reference: string
          is_new: boolean
          total: number
        }[]
      }
      cancel_my_appointment: {
        Args: { p_appointment_id: string; p_reason?: string }
        Returns: undefined
      }
      chef_mark_ready: { Args: { p_order_id: string }; Returns: string }
      chef_respond_to_order: {
        Args: { p_accept: boolean; p_order_id: string; p_reason?: string }
        Returns: string
      }
      complete_withdrawal: {
        Args: {
          p_id: string
          p_is_test: boolean
          p_ok: boolean
          p_reason: string
          p_reference: string
        }
        Returns: string
      }
      confirm_appointment_payment: {
        Args: {
          p_amount: number
          p_appointment_id: string
          p_is_test: boolean
          p_reference: string
        }
        Returns: undefined
      }
      confirm_order_payment: {
        Args: {
          p_amount: number
          p_is_test: boolean
          p_order_id: string
          p_reference: string
        }
        Returns: undefined
      }
      delete_my_account: {
        Args: Record<PropertyKey, never>
        Returns: {
          kept_profile: boolean
        }[]
      }
      dietitian_open_slots: {
        Args: { p_days?: number; p_dietitian_profile_id: string }
        Returns: {
          duration_minutes: number
          starts_at: string
        }[]
      }
      dietitian_update_session: {
        Args: { p_action: string; p_appointment_id: string }
        Returns: Database["public"]["Enums"]["appointment_status"]
      }
      my_dietitian_recommendations: {
        Args: Record<PropertyKey, never>
        Returns: {
          appointment_id: string
          created_at: string
          dietitian_name: string
          follow_up: string
          goals: string[]
          id: string
          recommendations: string
        }[]
      }
      nutri_give_back: { Args: { p_user: string }; Returns: undefined }
      nutri_status: {
        Args: Record<PropertyKey, never>
        Returns: {
          daily_limit: number
          enabled: boolean
          used: number
        }[]
      }
      nutri_take_turn: { Args: Record<PropertyKey, never>; Returns: number }
      order_delivery_details: {
        Args: { p_order_id: string }
        Returns: {
          city: string
          delivery_address: string
          delivery_instructions: string
          delivery_lat: number
          delivery_lng: number
          landmark: string
          recipient_name: string
          recipient_phone: string
        }[]
      }
      patient_health_for_dietitian: {
        Args: { p_patient: string }
        Returns: {
          activity_level: string
          age: number
          avoided_foods: string[]
          goals: string[]
          height_cm: number
          sex: string
          shared: boolean
          updated_at: string
          weight_kg: number
        }[]
      }
      place_order: {
        Args: {
          p_address_id: string
          p_checkout_reference: string
          p_expected_total?: number
          p_note?: string
          p_payment_method?: string
          p_scheduled_for?: string
        }
        Returns: {
          is_new: boolean
          order_id: string
          order_number: string
          total: number
        }[]
      }
      quote_delivery: {
        Args: {
          p_address_id: string
          p_kitchen_id: string
          p_kitchen_type: Database["public"]["Enums"]["vendor_type"]
        }
        Returns: {
          distance_km: number
          fee: number
          too_far: boolean
        }[]
      }
      reissue_delivery_code: {
        Args: { p_order_id: string }
        Returns: undefined
      }
      report_payment_problem: {
        Args: {
          p_amount?: number
          p_kind: string
          p_reason: string
          p_reference: string
          p_target_id: string
        }
        Returns: boolean
      }
      request_withdrawal: { Args: { p_subject_type: string }; Returns: string }
      rider_busy_area: {
        Args: Record<PropertyKey, never>
        Returns: {
          area: string
          requests: number
        }[]
      }
      rider_confirm_pickup: { Args: { p_request_id: string }; Returns: string }
      rider_ping: {
        Args: { p_lat?: number; p_lng?: number }
        Returns: undefined
      }
      rider_report_problem: {
        Args: {
          p_hand_back?: boolean
          p_kind: string
          p_note?: string
          p_request_id: string
        }
        Returns: string
      }
      rider_respond_to_offer: {
        Args: { p_accept: boolean; p_request_id: string }
        Returns: string
      }
      rider_set_online: {
        Args: { p_lat?: number; p_lng?: number; p_online: boolean }
        Returns: string
      }
      send_chat_message: {
        Args: { p_body: string; p_meal_plan_id?: string; p_thread_id: string }
        Returns: {
          message_id: string
          status: string
        }[]
      }
      support_blocked_messages: {
        Args: { p_thread_id?: string }
        Returns: {
          created_at: string
          flag_reason: string
          id: string
          reviewed: boolean
          sender_role: string
          thread_id: string
        }[]
      }
      vendor_adjust_stock: {
        Args: { p_delta: number; p_ingredient_id: string }
        Returns: number
      }
      vendor_mark_ready: { Args: { p_order_id: string }; Returns: string }
      vendor_respond_to_order: {
        Args: { p_accept: boolean; p_order_id: string; p_reason?: string }
        Returns: string
      }
      verify_delivery_code: {
        Args: { p_code: string; p_order_id: string }
        Returns: {
          attempts_left: number
          result: string
        }[]
      }
    }
    Enums: {
      admin_role:
        | "super_admin"
        | "operations"
        | "verification"
        | "finance"
        | "support"
      app_role:
        | "customer"
        | "chef"
        | "fruit_and_blend"
        | "rider"
        | "dietitian"
        | "admin"
      application_status:
        | "draft"
        | "submitted"
        | "under_review"
        | "more_information_required"
        | "professional_verification_pending"
        | "health_verification_pending"
        | "approved"
        | "rejected"
        | "activated"
        | "suspended"
        | "expired"
      appointment_status:
        | "pending_payment"
        | "booked"
        | "confirmed"
        | "in_progress"
        | "completed"
        | "cancelled"
        | "no_show"
        | "disputed"
        | "refunded"
      consultation_type: "chat" | "voice" | "video"
      delivery_status:
        | "finding_rider"
        | "rider_assigned"
        | "picked_up"
        | "on_the_way"
        | "delivered"
        | "cancelled"
        | "no_rider_available"
      dispute_state: "none" | "open" | "under_review" | "resolved"
      ledger_status: "holding" | "eligible" | "paid" | "reversed"
      order_status:
        | "pending_payment"
        | "paid"
        | "awaiting_chef"
        | "accepted"
        | "preparing"
        | "ready_for_pickup"
        | "rider_assigned"
        | "picked_up"
        | "arriving"
        | "delivered"
        | "cancelled"
        | "disputed"
        | "refunded"
      payment_status: "unpaid" | "paid" | "refunded"
      refund_status: "none" | "pending" | "partial" | "full"
      rider_availability: "available" | "busy" | "offline"
      vehicle_type: "bike" | "bicycle" | "car"
      vendor_type: "chef" | "fruit_and_blend"
      verification_status:
        | "pending"
        | "verified"
        | "rejected"
        | "expired"
        | "suspended"
      withdrawal_status:
        | "requested"
        | "on_hold"
        | "processing"
        | "completed"
        | "failed"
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
      admin_role: [
        "super_admin",
        "operations",
        "verification",
        "finance",
        "support",
      ],
      app_role: [
        "customer",
        "chef",
        "fruit_and_blend",
        "rider",
        "dietitian",
        "admin",
      ],
      application_status: [
        "draft",
        "submitted",
        "under_review",
        "more_information_required",
        "professional_verification_pending",
        "health_verification_pending",
        "approved",
        "rejected",
        "activated",
        "suspended",
        "expired",
      ],
      appointment_status: [
        "pending_payment",
        "booked",
        "confirmed",
        "in_progress",
        "completed",
        "cancelled",
        "no_show",
        "disputed",
        "refunded",
      ],
      consultation_type: ["chat", "voice", "video"],
      delivery_status: [
        "finding_rider",
        "rider_assigned",
        "picked_up",
        "on_the_way",
        "delivered",
        "cancelled",
        "no_rider_available",
      ],
      dispute_state: ["none", "open", "under_review", "resolved"],
      ledger_status: ["holding", "eligible", "paid", "reversed"],
      order_status: [
        "pending_payment",
        "paid",
        "awaiting_chef",
        "accepted",
        "preparing",
        "ready_for_pickup",
        "rider_assigned",
        "picked_up",
        "arriving",
        "delivered",
        "cancelled",
        "disputed",
        "refunded",
      ],
      payment_status: ["unpaid", "paid", "refunded"],
      refund_status: ["none", "pending", "partial", "full"],
      rider_availability: ["available", "busy", "offline"],
      vehicle_type: ["bike", "bicycle", "car"],
      vendor_type: ["chef", "fruit_and_blend"],
      verification_status: [
        "pending",
        "verified",
        "rejected",
        "expired",
        "suspended",
      ],
      withdrawal_status: [
        "requested",
        "on_hold",
        "processing",
        "completed",
        "failed",
      ],
    },
  },
} as const
