
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "ai_usage": {
                  Row: {
                    "cost_usd": number,"created_at": string,"feature": string,"id": string,"input_tokens": number,"model": string,"output_tokens": number,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "cost_usd"?: number,"created_at"?: string,"feature": string,"id"?: string,"input_tokens"?: number,"model": string,"output_tokens"?: number,"user_id"?: string | null
                  }
                  Update: {
                    "cost_usd"?: number,"created_at"?: string,"feature"?: string,"id"?: string,"input_tokens"?: number,"model"?: string,"output_tokens"?: number,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_usage_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"completions": {
                  Row: {
                    "completed_at": string,"completed_by": string,"created_at": string,"id": string,"item_id": string,"note": string | null,"occurrence_date": string | null,"prep_step_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "completed_at"?: string,"completed_by"?: string,"created_at"?: string,"id"?: string,"item_id": string,"note"?: string | null,"occurrence_date"?: string | null,"prep_step_id"?: string | null
                  }
                  Update: {
                    "completed_at"?: string,"completed_by"?: string,"created_at"?: string,"id"?: string,"item_id"?: string,"note"?: string | null,"occurrence_date"?: string | null,"prep_step_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "completions_completed_by_fkey"
      columns: ["completed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "completions_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "completions_prep_step_id_item_id_fkey"
      columns: ["prep_step_id","item_id"]
isOneToOne: false
      referencedRelation: "prep_steps"
      referencedColumns: ["id","item_id"]
    }
                  ]
                },"goal_checkins": {
                  Row: {
                    "created_at": string,"created_by": string,"id": string,"item_id": string,"note": string | null,"period_start": string,"value": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string,"id"?: string,"item_id": string,"note"?: string | null,"period_start": string,"value": number
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string,"id"?: string,"item_id"?: string,"note"?: string | null,"period_start"?: string,"value"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "goal_checkins_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "goal_checkins_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "goals"
      referencedColumns: ["item_id"]
    }
                  ]
                },"goals": {
                  Row: {
                    "baseline_value": number | null,"created_at": string,"direction": string,"item_id": string,"period": string,"target_value": number,"unit": string,"year": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "baseline_value"?: number | null,"created_at"?: string,"direction": string,"item_id": string,"period"?: string,"target_value": number,"unit": string,"year"?: number | null
                  }
                  Update: {
                    "baseline_value"?: number | null,"created_at"?: string,"direction"?: string,"item_id"?: string,"period"?: string,"target_value"?: number,"unit"?: string,"year"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "goals_item_id_fkey"
      columns: ["item_id"]
isOneToOne: true
      referencedRelation: "items"
      referencedColumns: ["id"]
    }
                  ]
                },"hats": {
                  Row: {
                    "color": string,"created_at": string,"default_visibility": string,"household_id": string,"icon": string | null,"id": string,"info_only": boolean,"name": string,"show_color": boolean,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "color"?: string,"created_at"?: string,"default_visibility"?: string,"household_id": string,"icon"?: string | null,"id"?: string,"info_only"?: boolean,"name": string,"show_color"?: boolean,"sort_order"?: number
                  }
                  Update: {
                    "color"?: string,"created_at"?: string,"default_visibility"?: string,"household_id"?: string,"icon"?: string | null,"id"?: string,"info_only"?: boolean,"name"?: string,"show_color"?: boolean,"sort_order"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "hats_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"household_invites": {
                  Row: {
                    "accepted_at": string | null,"created_at": string,"email": string,"expires_at": string,"household_id": string,"id": string,"invited_by": string | null,"token": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"created_at"?: string,"email": string,"expires_at"?: string,"household_id": string,"id"?: string,"invited_by"?: string | null,"token"?: string
                  }
                  Update: {
                    "accepted_at"?: string | null,"created_at"?: string,"email"?: string,"expires_at"?: string,"household_id"?: string,"id"?: string,"invited_by"?: string | null,"token"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "household_invites_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "household_invites_invited_by_fkey"
      columns: ["invited_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"households": {
                  Row: {
                    "created_at": string,"id": string,"name": string,"timezone": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string,"timezone"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string,"timezone"?: string
                  }
                  Relationships: [
                    
                  ]
                },"items": {
                  Row: {
                    "assigned_to": string | null,"created_at": string,"end_date": string | null,"end_time": string | null,"hat_id": string,"household_id": string,"id": string,"info_only": boolean | null,"notes": string | null,"owner_id": string,"priority": number | null,"rrule": string | null,"rrule_until": string | null,"source": string,"start_date": string | null,"start_time": string | null,"status": string,"template_key": string | null,"title": string,"type": string,"updated_at": string,"visibility": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_to"?: string | null,"created_at"?: string,"end_date"?: string | null,"end_time"?: string | null,"hat_id": string,"household_id"?: string,"id"?: string,"info_only"?: boolean | null,"notes"?: string | null,"owner_id"?: string,"priority"?: number | null,"rrule"?: string | null,"rrule_until"?: string | null,"source"?: string,"start_date"?: string | null,"start_time"?: string | null,"status"?: string,"template_key"?: string | null,"title": string,"type": string,"updated_at"?: string,"visibility": string
                  }
                  Update: {
                    "assigned_to"?: string | null,"created_at"?: string,"end_date"?: string | null,"end_time"?: string | null,"hat_id"?: string,"household_id"?: string,"id"?: string,"info_only"?: boolean | null,"notes"?: string | null,"owner_id"?: string,"priority"?: number | null,"rrule"?: string | null,"rrule_until"?: string | null,"source"?: string,"start_date"?: string | null,"start_time"?: string | null,"status"?: string,"template_key"?: string | null,"title"?: string,"type"?: string,"updated_at"?: string,"visibility"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "items_assigned_to_household_id_fkey"
      columns: ["assigned_to","household_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id","household_id"]
    },{
      foreignKeyName: "items_hat_id_household_id_fkey"
      columns: ["hat_id","household_id"]
isOneToOne: false
      referencedRelation: "hats"
      referencedColumns: ["id","household_id"]
    },{
      foreignKeyName: "items_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "items_owner_id_household_id_fkey"
      columns: ["owner_id","household_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id","household_id"]
    }
                  ]
                },"newsletter_prefs": {
                  Row: {
                    "ai_summary_daily": boolean,"ai_summary_other": boolean,"created_at": string,"daily_email": boolean,"daily_in_app": boolean,"monthly_email": boolean,"monthly_in_app": boolean,"user_id": string,"weekly_email": boolean,"weekly_in_app": boolean,"yearly_email": boolean,"yearly_in_app": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "ai_summary_daily"?: boolean,"ai_summary_other"?: boolean,"created_at"?: string,"daily_email"?: boolean,"daily_in_app"?: boolean,"monthly_email"?: boolean,"monthly_in_app"?: boolean,"user_id": string,"weekly_email"?: boolean,"weekly_in_app"?: boolean,"yearly_email"?: boolean,"yearly_in_app"?: boolean
                  }
                  Update: {
                    "ai_summary_daily"?: boolean,"ai_summary_other"?: boolean,"created_at"?: string,"daily_email"?: boolean,"daily_in_app"?: boolean,"monthly_email"?: boolean,"monthly_in_app"?: boolean,"user_id"?: string,"weekly_email"?: boolean,"weekly_in_app"?: boolean,"yearly_email"?: boolean,"yearly_in_app"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "newsletter_prefs_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"newsletters": {
                  Row: {
                    "created_at": string,"data": NonNullable<Json>,"id": string,"kind": string,"period_end": string,"period_start": string,"read_at": string | null,"rendered_html": string | null,"sent_email_at": string | null,"summary": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"data": NonNullable<Json>,"id"?: string,"kind": string,"period_end": string,"period_start": string,"read_at"?: string | null,"rendered_html"?: string | null,"sent_email_at"?: string | null,"summary"?: string | null,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"data"?: NonNullable<Json>,"id"?: string,"kind"?: string,"period_end"?: string,"period_start"?: string,"read_at"?: string | null,"rendered_html"?: string | null,"sent_email_at"?: string | null,"summary"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "newsletters_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"occurrence_overrides": {
                  Row: {
                    "action": string,"created_at": string,"id": string,"item_id": string,"new_date": string | null,"new_time": string | null,"occurrence_date": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"created_at"?: string,"id"?: string,"item_id": string,"new_date"?: string | null,"new_time"?: string | null,"occurrence_date": string
                  }
                  Update: {
                    "action"?: string,"created_at"?: string,"id"?: string,"item_id"?: string,"new_date"?: string | null,"new_time"?: string | null,"occurrence_date"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "occurrence_overrides_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "items"
      referencedColumns: ["id"]
    }
                  ]
                },"prep_steps": {
                  Row: {
                    "created_at": string,"id": string,"item_id": string,"offset_days": number,"sort_order": number,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"item_id": string,"offset_days": number,"sort_order"?: number,"title": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"item_id"?: string,"offset_days"?: number,"sort_order"?: number,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "prep_steps_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "items"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"default_hat_id": string | null,"default_item_type": string | null,"display_name": string,"email": string,"household_id": string,"id": string,"theme": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"default_hat_id"?: string | null,"default_item_type"?: string | null,"display_name": string,"email": string,"household_id": string,"id": string,"theme"?: string
                  }
                  Update: {
                    "created_at"?: string,"default_hat_id"?: string | null,"default_item_type"?: string | null,"display_name"?: string,"email"?: string,"household_id"?: string,"id"?: string,"theme"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profiles_default_hat_id_fkey"
      columns: ["default_hat_id"]
isOneToOne: false
      referencedRelation: "hats"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "profiles_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"push_subscriptions": {
                  Row: {
                    "auth": string,"created_at": string,"endpoint": string,"id": string,"last_daily_on": string | null,"p256dh": string,"user_agent": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "auth": string,"created_at"?: string,"endpoint": string,"id"?: string,"last_daily_on"?: string | null,"p256dh": string,"user_agent"?: string | null,"user_id"?: string
                  }
                  Update: {
                    "auth"?: string,"created_at"?: string,"endpoint"?: string,"id"?: string,"last_daily_on"?: string | null,"p256dh"?: string,"user_agent"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "push_subscriptions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            [_ in never]: never
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
