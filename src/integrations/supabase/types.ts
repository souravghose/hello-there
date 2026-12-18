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
      admin_roles: {
        Row: {
          created_at: string
          created_by: string | null
          is_active: boolean
          role: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          is_active?: boolean
          role: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          is_active?: boolean
          role?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      api_clients: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          key_hash: string
          key_prefix: string
          last_used_at: string | null
          name: string
          revoked_at: string | null
          scopes: string[]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          key_hash: string
          key_prefix: string
          last_used_at?: string | null
          name: string
          revoked_at?: string | null
          scopes?: string[]
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          key_hash?: string
          key_prefix?: string
          last_used_at?: string | null
          name?: string
          revoked_at?: string | null
          scopes?: string[]
        }
        Relationships: []
      }
      api_idempotency_keys: {
        Row: {
          client_id: string
          created_at: string
          endpoint: string
          idempotency_key: string
          request_hash: string
          response: Json | null
          status_code: number | null
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          endpoint: string
          idempotency_key: string
          request_hash: string
          response?: Json | null
          status_code?: number | null
        }
        Update: {
          client_id?: string
          created_at?: string
          endpoint?: string
          idempotency_key?: string
          request_hash?: string
          response?: Json | null
          status_code?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "api_idempotency_keys_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "api_clients"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          id: number
          new_data: Json | null
          old_data: Json | null
          record_id: string | null
          table_name: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          id?: never
          new_data?: Json | null
          old_data?: Json | null
          record_id?: string | null
          table_name: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          id?: never
          new_data?: Json | null
          old_data?: Json | null
          record_id?: string | null
          table_name?: string
        }
        Relationships: []
      }
      brands: {
        Row: {
          contact_email: string | null
          contact_phone: string | null
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          is_active: boolean
          is_featured: boolean
          logo_storage_path: string | null
          logo_url: string | null
          name: string
          seo_description: string | null
          seo_title: string | null
          slug: string
          sort_order: number
          updated_at: string
          website_url: string | null
        }
        ComputedFields: never
        Insert: {
          contact_email?: string | null
          contact_phone?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          is_featured?: boolean
          logo_storage_path?: string | null
          logo_url?: string | null
          name: string
          seo_description?: string | null
          seo_title?: string | null
          slug: string
          sort_order?: number
          updated_at?: string
          website_url?: string | null
        }
        Update: {
          contact_email?: string | null
          contact_phone?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          is_featured?: boolean
          logo_storage_path?: string | null
          logo_url?: string | null
          name?: string
          seo_description?: string | null
          seo_title?: string | null
          slug?: string
          sort_order?: number
          updated_at?: string
          website_url?: string | null
        }
        Relationships: []
      }
      categories: {
        Row: {
          archived_at: string | null
          created_at: string
          description: string | null
          id: string
          image_storage_path: string | null
          image_url: string | null
          is_active: boolean
          is_featured: boolean
          name: string
          parent_id: string | null
          seo_description: string | null
          seo_title: string | null
          slug: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          created_at?: string
          description?: string | null
          id?: string
          image_storage_path?: string | null
          image_url?: string | null
          is_active?: boolean
          is_featured?: boolean
          name: string
          parent_id?: string | null
          seo_description?: string | null
          seo_title?: string | null
          slug: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          description?: string | null
          id?: string
          image_storage_path?: string | null
          image_url?: string | null
          is_active?: boolean
          is_featured?: boolean
          name?: string
          parent_id?: string | null
          seo_description?: string | null
          seo_title?: string | null
          slug?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "categories_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "admin_category_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "categories_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      customers: {
        Row: {
          address_line1: string | null
          address_line2: string | null
          city: string | null
          country: string | null
          created_at: string
          district: string | null
          email: string | null
          full_name: string
          id: string
          notes: string | null
          phone: string | null
          postal_code: string | null
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          address_line1?: string | null
          address_line2?: string | null
          city?: string | null
          country?: string | null
          created_at?: string
          district?: string | null
          email?: string | null
          full_name: string
          id?: string
          notes?: string | null
          phone?: string | null
          postal_code?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          address_line1?: string | null
          address_line2?: string | null
          city?: string | null
          country?: string | null
          created_at?: string
          district?: string | null
          email?: string | null
          full_name?: string
          id?: string
          notes?: string | null
          phone?: string | null
          postal_code?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      discount_codes: {
        Row: {
          code: string
          created_at: string
          description: string | null
          discount_type: string
          expires_at: string | null
          id: string
          is_active: boolean
          min_order_value: number | null
          starts_at: string | null
          updated_at: string
          usage_limit: number | null
          used_count: number
          value: number
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          description?: string | null
          discount_type: string
          expires_at?: string | null
          id?: string
          is_active?: boolean
          min_order_value?: number | null
          starts_at?: string | null
          updated_at?: string
          usage_limit?: number | null
          used_count?: number
          value: number
        }
        Update: {
          code?: string
          created_at?: string
          description?: string | null
          discount_type?: string
          expires_at?: string | null
          id?: string
          is_active?: boolean
          min_order_value?: number | null
          starts_at?: string | null
          updated_at?: string
          usage_limit?: number | null
          used_count?: number
          value?: number
        }
        Relationships: []
      }
      homepage_sections: {
        Row: {
          created_at: string
          draft_content: NonNullable<Json>
          id: string
          is_enabled: boolean
          published_at: string | null
          published_content: Json | null
          section_type: string
          sort_order: number
          status: string
          title: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          draft_content?: NonNullable<Json>
          id?: string
          is_enabled?: boolean
          published_at?: string | null
          published_content?: Json | null
          section_type: string
          sort_order?: number
          status?: string
          title?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          draft_content?: NonNullable<Json>
          id?: string
          is_enabled?: boolean
          published_at?: string | null
          published_content?: Json | null
          section_type?: string
          sort_order?: number
          status?: string
          title?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      inventory_movements: {
        Row: {
          change: number
          created_at: string
          created_by: string | null
          id: number
          note: string | null
          order_id: string | null
          quantity_after: number
          reason: string
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          change: number
          created_at?: string
          created_by?: string | null
          id?: never
          note?: string | null
          order_id?: string | null
          quantity_after: number
          reason: string
          variant_id: string
        }
        Update: {
          change?: number
          created_at?: string
          created_by?: string | null
          id?: never
          note?: string | null
          order_id?: string | null
          quantity_after?: number
          reason?: string
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_movements_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      media_assets: {
        Row: {
          alt_text: string | null
          bucket: string
          created_at: string
          file_name: string
          height: number | null
          id: string
          mime_type: string | null
          size_bytes: number | null
          storage_path: string
          updated_at: string
          uploaded_by: string | null
          url: string
          width: number | null
        }
        ComputedFields: never
        Insert: {
          alt_text?: string | null
          bucket: string
          created_at?: string
          file_name: string
          height?: number | null
          id?: string
          mime_type?: string | null
          size_bytes?: number | null
          storage_path: string
          updated_at?: string
          uploaded_by?: string | null
          url: string
          width?: number | null
        }
        Update: {
          alt_text?: string | null
          bucket?: string
          created_at?: string
          file_name?: string
          height?: number | null
          id?: string
          mime_type?: string | null
          size_bytes?: number | null
          storage_path?: string
          updated_at?: string
          uploaded_by?: string | null
          url?: string
          width?: number | null
        }
        Relationships: []
      }
      order_items: {
        Row: {
          created_at: string
          id: string
          image_url: string | null
          line_total: number
          order_id: string
          product_id: string | null
          product_name: string
          quantity: number
          sku: string | null
          unit_price: number
          variant_id: string | null
          variant_label: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          image_url?: string | null
          line_total: number
          order_id: string
          product_id?: string | null
          product_name: string
          quantity: number
          sku?: string | null
          unit_price: number
          variant_id?: string | null
          variant_label?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          image_url?: string | null
          line_total?: number
          order_id?: string
          product_id?: string | null
          product_name?: string
          quantity?: number
          sku?: string | null
          unit_price?: number
          variant_id?: string | null
          variant_label?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "admin_product_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      order_status_history: {
        Row: {
          changed_by: string | null
          created_at: string
          from_value: string | null
          id: number
          kind: string
          note: string | null
          order_id: string
          to_value: string
        }
        ComputedFields: never
        Insert: {
          changed_by?: string | null
          created_at?: string
          from_value?: string | null
          id?: never
          kind: string
          note?: string | null
          order_id: string
          to_value: string
        }
        Update: {
          changed_by?: string | null
          created_at?: string
          from_value?: string | null
          id?: never
          kind?: string
          note?: string | null
          order_id?: string
          to_value?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_status_history_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          created_at: string
          currency: string
          customer_email: string | null
          customer_id: string | null
          customer_name: string | null
          customer_phone: string | null
          discount_code: string | null
          discount_total: number
          id: string
          notes: string | null
          order_number: string
          payment_method: string | null
          payment_status: string
          placed_at: string
          shipping_address: Json | null
          shipping_total: number
          status: string
          subtotal: number
          total: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          currency?: string
          customer_email?: string | null
          customer_id?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          discount_code?: string | null
          discount_total?: number
          id?: string
          notes?: string | null
          order_number?: string
          payment_method?: string | null
          payment_status?: string
          placed_at?: string
          shipping_address?: Json | null
          shipping_total?: number
          status?: string
          subtotal?: number
          total?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          currency?: string
          customer_email?: string | null
          customer_id?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          discount_code?: string | null
          discount_total?: number
          id?: string
          notes?: string | null
          order_number?: string
          payment_method?: string | null
          payment_status?: string
          placed_at?: string
          shipping_address?: Json | null
          shipping_total?: number
          status?: string
          subtotal?: number
          total?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      product_images: {
        Row: {
          alt_text: string | null
          created_at: string
          id: string
          is_primary: boolean
          product_id: string
          sort_order: number
          storage_path: string | null
          url: string
        }
        ComputedFields: never
        Insert: {
          alt_text?: string | null
          created_at?: string
          id?: string
          is_primary?: boolean
          product_id: string
          sort_order?: number
          storage_path?: string | null
          url: string
        }
        Update: {
          alt_text?: string | null
          created_at?: string
          id?: string
          is_primary?: boolean
          product_id?: string
          sort_order?: number
          storage_path?: string | null
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_images_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "admin_product_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_images_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_reviews: {
        Row: {
          body: string | null
          created_at: string
          customer_id: string | null
          id: string
          product_id: string
          rating: number
          reviewer_name: string | null
          status: string
          title: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          customer_id?: string | null
          id?: string
          product_id: string
          rating: number
          reviewer_name?: string | null
          status?: string
          title?: string | null
          updated_at?: string
        }
        Update: {
          body?: string | null
          created_at?: string
          customer_id?: string | null
          id?: string
          product_id?: string
          rating?: number
          reviewer_name?: string | null
          status?: string
          title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_reviews_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_reviews_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "admin_product_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_reviews_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_variants: {
        Row: {
          allow_backorders: boolean
          barcode: string | null
          color: string | null
          created_at: string
          id: string
          is_active: boolean
          low_stock_threshold: number
          price_override: number | null
          product_id: string
          size: string | null
          sku: string
          stock_quantity: number
          track_inventory: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allow_backorders?: boolean
          barcode?: string | null
          color?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          low_stock_threshold?: number
          price_override?: number | null
          product_id: string
          size?: string | null
          sku: string
          stock_quantity?: number
          track_inventory?: boolean
          updated_at?: string
        }
        Update: {
          allow_backorders?: boolean
          barcode?: string | null
          color?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          low_stock_threshold?: number
          price_override?: number | null
          product_id?: string
          size?: string | null
          sku?: string
          stock_quantity?: number
          track_inventory?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_variants_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "admin_product_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_variants_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          brand_id: string | null
          category_id: string | null
          cost_price: number | null
          created_at: string
          created_by: string | null
          currency: string
          description: string | null
          id: string
          is_featured: boolean
          name: string
          product_type: string
          published_at: string | null
          regular_price: number
          sale_price: number | null
          seo_description: string | null
          seo_title: string | null
          short_description: string | null
          slug: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          brand_id?: string | null
          category_id?: string | null
          cost_price?: number | null
          created_at?: string
          created_by?: string | null
          currency?: string
          description?: string | null
          id?: string
          is_featured?: boolean
          name: string
          product_type?: string
          published_at?: string | null
          regular_price: number
          sale_price?: number | null
          seo_description?: string | null
          seo_title?: string | null
          short_description?: string | null
          slug: string
          status?: string
          updated_at?: string
        }
        Update: {
          brand_id?: string | null
          category_id?: string | null
          cost_price?: number | null
          created_at?: string
          created_by?: string | null
          currency?: string
          description?: string | null
          id?: string
          is_featured?: boolean
          name?: string
          product_type?: string
          published_at?: string | null
          regular_price?: number
          sale_price?: number | null
          seo_description?: string | null
          seo_title?: string | null
          short_description?: string | null
          slug?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "admin_brand_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "admin_category_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id: string
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      shop_pages: {
        Row: {
          created_at: string
          draft_content: NonNullable<Json>
          id: string
          published_at: string | null
          published_content: Json | null
          seo_description: string | null
          seo_title: string | null
          slug: string
          status: string
          title: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          draft_content?: NonNullable<Json>
          id?: string
          published_at?: string | null
          published_content?: Json | null
          seo_description?: string | null
          seo_title?: string | null
          slug: string
          status?: string
          title: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          draft_content?: NonNullable<Json>
          id?: string
          published_at?: string | null
          published_content?: Json | null
          seo_description?: string | null
          seo_title?: string | null
          slug?: string
          status?: string
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      stock_balances: {
        Row: {
          in_transit: number
          incoming: number
          location_id: string
          on_hand: number
          quarantine: number
          reserved: number
          updated_at: string
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          in_transit?: number
          incoming?: number
          location_id: string
          on_hand?: number
          quarantine?: number
          reserved?: number
          updated_at?: string
          variant_id: string
        }
        Update: {
          in_transit?: number
          incoming?: number
          location_id?: string
          on_hand?: number
          quarantine?: number
          reserved?: number
          updated_at?: string
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_balances_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "stock_location_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_balances_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "stock_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_balances_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_ledger: {
        Row: {
          actor_id: string | null
          api_client_id: string | null
          balance_after: number
          bucket: string
          created_at: string
          id: number
          idempotency_key: string | null
          location_id: string
          movement_type: string
          note: string | null
          quantity: number
          reason_code: string | null
          reference_id: string | null
          reference_type: string | null
          reversal_of: number | null
          unit_cost_minor: number | null
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          api_client_id?: string | null
          balance_after: number
          bucket: string
          created_at?: string
          id?: never
          idempotency_key?: string | null
          location_id: string
          movement_type: string
          note?: string | null
          quantity: number
          reason_code?: string | null
          reference_id?: string | null
          reference_type?: string | null
          reversal_of?: number | null
          unit_cost_minor?: number | null
          variant_id: string
        }
        Update: {
          actor_id?: string | null
          api_client_id?: string | null
          balance_after?: number
          bucket?: string
          created_at?: string
          id?: never
          idempotency_key?: string | null
          location_id?: string
          movement_type?: string
          note?: string | null
          quantity?: number
          reason_code?: string | null
          reference_id?: string | null
          reference_type?: string | null
          reversal_of?: number | null
          unit_cost_minor?: number | null
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_ledger_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "stock_location_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_ledger_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "stock_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_ledger_reversal_of_fkey"
            columns: ["reversal_of"]
            isOneToOne: true
            referencedRelation: "stock_ledger"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_ledger_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_locations: {
        Row: {
          code: string
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          is_default: boolean
          name: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          is_default?: boolean
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          is_default?: boolean
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      store_settings: {
        Row: {
          contact_address: string | null
          contact_email: string | null
          contact_phone: string | null
          currency: string
          id: boolean
          logo_url: string | null
          seo_description: string | null
          seo_title: string | null
          shipping: NonNullable<Json>
          social_links: NonNullable<Json>
          store_name: string
          timezone: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          contact_address?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          currency?: string
          id?: boolean
          logo_url?: string | null
          seo_description?: string | null
          seo_title?: string | null
          shipping?: NonNullable<Json>
          social_links?: NonNullable<Json>
          store_name?: string
          timezone?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          contact_address?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          currency?: string
          id?: boolean
          logo_url?: string | null
          seo_description?: string | null
          seo_title?: string | null
          shipping?: NonNullable<Json>
          social_links?: NonNullable<Json>
          store_name?: string
          timezone?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      admin_brand_catalog: {
        Row: {
          contact_email: string | null
          contact_phone: string | null
          created_at: string | null
          description: string | null
          id: string | null
          inventory_units: number | null
          is_active: boolean | null
          is_featured: boolean | null
          logo_storage_path: string | null
          logo_url: string | null
          name: string | null
          product_count: number | null
          published_product_count: number | null
          seo_description: string | null
          seo_title: string | null
          slug: string | null
          sort_order: number | null
          updated_at: string | null
          website_url: string | null
        }
        ComputedFields: never
        Insert: {
          contact_email?: string | null
          contact_phone?: string | null
          created_at?: string | null
          description?: string | null
          id?: string | null
          inventory_units?: never
          is_active?: boolean | null
          is_featured?: boolean | null
          logo_storage_path?: string | null
          logo_url?: string | null
          name?: string | null
          product_count?: never
          published_product_count?: never
          seo_description?: string | null
          seo_title?: string | null
          slug?: string | null
          sort_order?: number | null
          updated_at?: string | null
          website_url?: string | null
        }
        Update: {
          contact_email?: string | null
          contact_phone?: string | null
          created_at?: string | null
          description?: string | null
          id?: string | null
          inventory_units?: never
          is_active?: boolean | null
          is_featured?: boolean | null
          logo_storage_path?: string | null
          logo_url?: string | null
          name?: string | null
          product_count?: never
          published_product_count?: never
          seo_description?: string | null
          seo_title?: string | null
          slug?: string | null
          sort_order?: number | null
          updated_at?: string | null
          website_url?: string | null
        }
        Relationships: []
      }
      admin_category_catalog: {
        Row: {
          archived_at: string | null
          child_count: number | null
          created_at: string | null
          description: string | null
          id: string | null
          image_storage_path: string | null
          image_url: string | null
          is_active: boolean | null
          is_featured: boolean | null
          name: string | null
          parent_id: string | null
          parent_name: string | null
          product_count: number | null
          seo_description: string | null
          seo_title: string | null
          slug: string | null
          sort_order: number | null
          updated_at: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "categories_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "admin_category_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "categories_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_product_catalog: {
        Row: {
          brand_id: string | null
          brand_name: string | null
          category_id: string | null
          category_name: string | null
          cost_price: number | null
          created_at: string | null
          currency: string | null
          description: string | null
          id: string | null
          image_alt: string | null
          image_url: string | null
          inventory_units: number | null
          is_featured: boolean | null
          low_stock: boolean | null
          name: string | null
          out_of_stock: boolean | null
          product_type: string | null
          published_at: string | null
          regular_price: number | null
          sale_price: number | null
          seo_description: string | null
          seo_title: string | null
          short_description: string | null
          skus: string | null
          slug: string | null
          status: string | null
          updated_at: string | null
          variant_count: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "products_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "admin_brand_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "admin_category_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_location_summary: {
        Row: {
          available: number | null
          code: string | null
          created_at: string | null
          id: string | null
          in_transit: number | null
          incoming: number | null
          is_active: boolean | null
          is_default: boolean | null
          name: string | null
          on_hand: number | null
          quarantine: number | null
          reserved: number | null
          sku_count: number | null
          sort_order: number | null
          updated_at: string | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      adjust_stock: {
        Args: {
          _change: number
          _note?: string
          _reason: string
          _variant_id: string
        }
        Returns: number
      }
      brand_stats: { Args: Record<PropertyKey, never>; Returns: Json }
      can_manage_catalog: { Args: Record<PropertyKey, never>; Returns: boolean }
      can_manage_orders: { Args: Record<PropertyKey, never>; Returns: boolean }
      can_manage_store: { Args: Record<PropertyKey, never>; Returns: boolean }
      category_stats: { Args: Record<PropertyKey, never>; Returns: Json }
      create_api_client: {
        Args: { _name: string; _scopes: string[] }
        Returns: Json
      }
      current_admin_role: { Args: Record<PropertyKey, never>; Returns: string }
      dashboard_summary: { Args: Record<PropertyKey, never>; Returns: Json }
      delete_brand: {
        Args: { _brand_id: string; _reassign_to?: string }
        Returns: undefined
      }
      delete_category: {
        Args: { _category_id: string; _reassign_to?: string }
        Returns: undefined
      }
      is_staff: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_super_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      post_stock_movement: {
        Args: {
          _api_client_id?: string
          _bucket: string
          _idempotency_key?: string
          _location_id: string
          _movement_type: string
          _note?: string
          _quantity: number
          _reason_code?: string
          _reference_id?: string
          _reference_type?: string
          _reversal_of?: number
          _sync_variant?: boolean
          _unit_cost_minor?: number
          _variant_id: string
        }
        Returns: number
      }
      product_catalog_stats: { Args: Record<PropertyKey, never>; Returns: Json }
      reverse_stock_movement: {
        Args: { _ledger_id: number; _note?: string }
        Returns: number
      }
      revoke_api_client: { Args: { _client_id: string }; Returns: undefined }
      save_brand: {
        Args: { _brand_id: string; _payload: Json }
        Returns: string
      }
      save_category: {
        Args: { _category_id: string; _payload: Json }
        Returns: string
      }
      save_product: {
        Args: { _payload: Json; _product_id: string }
        Returns: string
      }
      stock_integrity_issues: {
        Args: Record<PropertyKey, never>
        Returns: {
          balance: number
          bucket: string
          ledger_total: number
          location_id: string
          variant_id: string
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
    Enums: {},
  },
} as const
