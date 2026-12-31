export type UserRole =
  | 'super_admin'
  | 'representative'
  | 'logistics_officer'
  | 'finance'
  | 'warehouse_manager';

export type ChannelType =
  | 'whatsapp'
  | 'instagram'
  | 'facebook'
  | 'tiktok'
  | 'phone'
  | 'walk_in'
  | 'website_form'
  | 'referral'
  | 'other';

export type OrderStatus =
  | 'in_conversation'
  | 'confirmed'
  | 'awaiting_dispatch'
  | 'out_for_delivery'
  | 'delivered_paid'
  | 'transferred_to_bank'
  | 'failed_unreachable'
  | 'failed_cancelled'
  | 'rescheduled';

export type PaymentMethod =
  | 'cod_cash'
  | 'cod_transfer'
  | 'prepaid_bank_transfer'
  | 'prepaid_paystack'
  | 'prepaid_flutterwave'
  | 'pos';

export type PaymentStatus =
  | 'pending'
  | 'partial'
  | 'holding_by_dispatcher'
  | 'transferred_to_bank'
  | 'verified_by_finance'
  | 'refunded';

export type LocationType = 'own_warehouse' | 'delivery_agent';

export type PermissionKey =
  | 'sales.totals'
  | 'analytics.view'
  | 'financials.view'
  | 'products.cost'
  | 'expenses.approve'
  | 'orders.delete'
  | 'staff.manage'
  | 'audit.view';

export const DEFAULT_ROLE_PERMISSIONS: Record<UserRole, Record<PermissionKey, boolean>> = {
  super_admin: {
    'sales.totals': true,
    'analytics.view': true,
    'financials.view': true,
    'products.cost': true,
    'expenses.approve': true,
    'orders.delete': true,
    'staff.manage': true,
    'audit.view': true,
  },
  finance: {
    'sales.totals': true,
    'analytics.view': true,
    'financials.view': true,
    'products.cost': true,
    'expenses.approve': true,
    'orders.delete': false,
    'staff.manage': false,
    'audit.view': true,
  },
  warehouse_manager: {
    'sales.totals': false,
    'analytics.view': false,
    'financials.view': false,
    'products.cost': false,
    'expenses.approve': false,
    'orders.delete': false,
    'staff.manage': false,
    'audit.view': false,
  },
  logistics_officer: {
    'sales.totals': false,
    'analytics.view': false,
    'financials.view': false,
    'products.cost': false,
    'expenses.approve': false,
    'orders.delete': false,
    'staff.manage': false,
    'audit.view': false,
  },
  representative: {
    'sales.totals': false,
    'analytics.view': false,
    'financials.view': false,
    'products.cost': false,
    'expenses.approve': false,
    'orders.delete': false,
    'staff.manage': false,
    'audit.view': false,
  },
};

export interface Profile {
  id: string;
  full_name: string;
  user_number?: string;
  email?: string;
  role: UserRole;
  permissions?: Partial<Record<PermissionKey, boolean>>;
  avatar_code: string;
  avatar_color: string;
  phone_number?: string;
  is_online: boolean;
  last_seen_at?: string;
  created_at: string;
}

export interface Warehouse {
  id: string;
  name: string;
  code: string;
  location_type?: LocationType;
  country?: string;
  state_city: string;
  area_covered?: string;
  address?: string;
  agent_name?: string;
  agent_phone?: string;
  delivery_fee_per_order?: number;
  bank_name?: string;
  bank_account_number?: string;
  bank_account_name?: string;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface ProductCategory {
  id: string;
  name: string;
  description?: string;
  created_at?: string;
}

export interface Product {
  id: string;
  sku: string;
  title: string;
  private_code?: string;
  purchase_name?: string;
  category?: string;
  description?: string;
  selling_price: number;
  cost_price: number;
  reorder_level?: number;
  unit?: string;
  weight_kg?: number;
  barcode?: string;
  nafdac_reg_number?: string;
  image_url?: string;
  is_active: boolean;
  is_deleted?: boolean;
  deleted_at?: string;
  created_at?: string;
  updated_at?: string;
}

export interface InventoryItem {
  id: string;
  warehouse_id: string;
  product_id: string;
  stock_on_hand: number;
  stock_reserved: number;
  reorder_threshold: number;
  updated_at?: string;
  product?: Product;
  warehouse?: Warehouse;
}

export interface InventoryIntake {
  id: string;
  warehouse_id: string;
  product_id: string;
  quantity: number;
  unit_cost?: number;
  supplier?: string;
  batch_number?: string;
  status: 'pending' | 'approved' | 'rejected';
  requested_by?: string;
  requested_by_name?: string;
  approved_by?: string;
  notes?: string;
  received_date?: string;
  created_at: string;
  resolved_at?: string;
}

export interface StockTransfer {
  id: string;
  transfer_code: string;
  product_id: string;
  product_title?: string;
  from_warehouse_id: string;
  from_warehouse_name?: string;
  to_warehouse_id: string;
  to_warehouse_name?: string;
  quantity: number;
  notes?: string;
  performed_by?: string;
  performed_by_name?: string;
  created_at: string;
}

export interface StockAdjustment {
  id: string;
  product_id: string;
  product_title?: string;
  warehouse_id: string;
  warehouse_name?: string;
  delta: number;
  previous_stock: number;
  new_stock: number;
  reason: string;
  performed_by?: string;
  performed_by_name?: string;
  created_at: string;
}

export interface Customer {
  id: string;
  full_name: string;
  phone_number: string;
  alternate_phone?: string;
  email?: string;
  instagram_handle?: string;
  tiktok_handle?: string;
  delivery_address?: string;
  landmark?: string;
  city?: string;
  state?: string;
  health_score: number;
  tags: string[];
  source_channel: ChannelType;
  lifetime_orders: number;
  lifetime_spend: number;
  last_purchase_date?: string;
  call_attempts?: number;
  call_status?: 'new' | 'not_picking' | 'not_ready' | 'postponed' | 'confirmed' | 'delivered';
  notes?: string;
  created_at?: string;
  updated_at?: string;
}

export interface OrderItem {
  id?: string;
  order_id?: string;
  product_id: string;
  product_title?: string;
  product_sku?: string;
  quantity: number;
  unit_price: number;
  discount_amount?: number;
  total_price: number;
  created_at?: string;
}

export interface OrderPayment {
  id: string;
  amount: number;
  method: string;
  reference?: string;
  recorded_by?: string;
  recorded_at: string;
  note?: string;
}

export interface OrderHistoryEntry {
  action: string;
  details?: string;
  by?: string;
  at: string;
}

export interface Order {
  id: string;
  order_code: string;
  customer_id: string;
  assigned_rep_id?: string;
  assigned_rep_name?: string;
  warehouse_id: string;
  status: OrderStatus;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  source_channel?: ChannelType;
  subtotal: number;
  discount_amount: number;
  delivery_fee: number;
  total_amount: number;
  amount_paid?: number;
  balance_due?: number;
  payment_reference?: string;
  payments?: OrderPayment[];
  items?: OrderItem[];
  history?: OrderHistoryEntry[];
  stock_reserved?: boolean;
  stock_deducted?: boolean;
  possible_duplicate?: boolean;
  delivery_address?: string;
  delivery_landmark?: string;
  delivery_city?: string;
  delivery_state?: string;
  delivery_scheduled_for?: string;
  delivery_time_window?: string;
  follow_up_note?: string;
  notes?: string;
  created_at: string;
  updated_at?: string;
  customer?: Customer;
  warehouse?: Warehouse;
  assigned_rep?: Profile;
}

export interface CompanySettings {
  id: string;
  company_name: string;
  support_email: string;
  support_phone: string;
  company_address: string;
  currency_symbol: string;
  country_calling_code: string;
  order_prefix: string;
  default_delivery_fee: number;
  default_reorder_threshold: number;
  reorder_reminder_days?: number;
  auto_import_web_orders?: boolean;
  allow_negative_stock: boolean;
  whatsapp_verify_token: string;
  whatsapp_business_phone: string;
  // Invoice Customizer
  invoice_title: string;
  invoice_logo_url?: string;
  invoice_accent_color: string;
  invoice_bank_name: string;
  invoice_bank_account_name: string;
  invoice_bank_account_number: string;
  invoice_footer_note: string;
  invoice_terms: string;
  updated_at?: string;
}

export const DEFAULT_COMPANY_SETTINGS: CompanySettings = {
  id: 'company',
  company_name: 'Clarinda Blonde Ltd',
  support_email: 'support@clarindablonde.com',
  support_phone: '+234 800 000 0000',
  company_address: '12 Allen Avenue, Ikeja, Lagos, Nigeria',
  currency_symbol: '₦',
  country_calling_code: '+234',
  order_prefix: 'CB-',
  default_delivery_fee: 2500,
  default_reorder_threshold: 20,
  reorder_reminder_days: 30,
  auto_import_web_orders: false,
  allow_negative_stock: false,
  whatsapp_verify_token: 'ecomvaultt_cb_secret_token_live',
  whatsapp_business_phone: '+234 800 000 0000',
  invoice_title: 'SALES RECEIPT / INVOICE',
  invoice_logo_url: '',
  invoice_accent_color: '#2563EB',
  invoice_bank_name: 'Zenith Bank PLC',
  invoice_bank_account_name: 'Clarinda Blonde Ltd',
  invoice_bank_account_number: '1012345678',
  invoice_footer_note: 'Thank you for shopping with Clarinda Blonde! Inspect your sealed package upon delivery.',
  invoice_terms: 'Report any transit damage within 24 hours with photo/video proof for immediate replacement.',
};

export interface Conversation {
  id: string;
  customer_id: string;
  assigned_rep_id?: string;
  channel: ChannelType;
  last_message?: string;
  last_message_at: string;
  unread_count: number;
  priority_flag?: string;
  customer?: Customer;
}

export interface Message {
  id: string;
  conversation_id: string;
  sender_type: 'customer' | 'rep' | 'ai' | 'system';
  sender_id?: string;
  body: string;
  media_url?: string;
  is_voice_note: boolean;
  voice_transcript?: string;
  is_edited: boolean;
  edited_at?: string;
  ai_coaching_suggestion?: string;
  created_at: string;
}

export interface Expense {
  id: string;
  code?: string;
  title: string;
  category: 'logistics' | 'packaging' | 'marketing' | 'warehousing' | 'utilities' | string;
  amount: number;
  paid_via?: string;
  warehouse_id?: string;
  status: 'pending' | 'approved' | 'rejected' | string;
  recorded_by?: string;
  approved_by?: string;
  approved_at?: string;
  vendor?: string;
  receipt_photos?: string[];
  expense_date?: string;
  notes?: string;
  created_at?: string;
}

export interface WebOrderSubmission {
  id: string;
  customer_name: string;
  phone_number: string;
  delivery_address: string;
  delivery_city: string;
  delivery_state?: string;
  product_id?: string;
  product_name: string;
  quantity: number;
  unit_price?: number;
  total_amount?: number;
  notes?: string;
  source?: string;
  status: 'pending_review' | 'converted' | 'dismissed';
  needs_review?: boolean;
  converted_order_id?: string;
  converted_order_code?: string;
  created_at: string;
}

export interface SavedMessageTemplate {
  id: string;
  title: string;
  stage: string;
  body: string;
  created_at?: string;
  updated_at?: string;
}

export type FollowUpStage =
  | 'welcome'
  | 'confirm_order'
  | 'on_the_way'
  | 'delivery_day'
  | 'after_delivery'
  | 'repurchase_due'
  | 'completed';

export interface FollowUpItem {
  id: string;
  order_id?: string;
  order_code?: string;
  customer_id?: string;
  customer_name: string;
  phone_number: string;
  total_amount?: number;
  stage: FollowUpStage;
  remind_at?: string;
  note?: string;
  is_active: boolean;
  created_at: string;
  updated_at?: string;
}

export interface AdSpendEntry {
  id: string;
  spend_date: string;
  platform: 'Facebook / Instagram' | 'TikTok' | 'Google' | 'Influencer' | 'Other' | string;
  campaign_name: string;
  amount: number;
  reported_orders?: number;
  notes?: string;
  recorded_by?: string;
  created_at: string;
}

export interface MarketingCampaign {
  id: string;
  name: string;
  channel: string;
  audience_size: number;
  delivery_rate: string;
  click_rate: string;
  orders_generated: number;
  revenue: number;
  status: 'active' | 'completed' | 'scheduled' | string;
  created_at?: string;
}

export interface PromoCode {
  id: string;
  code: string;
  discount_type: 'percentage' | 'fixed';
  discount_value: number;
  description?: string;
  min_order_amount?: number;
  usage_count: number;
  is_active: boolean;
  created_at?: string;
}

export interface DiscussionChannel {
  id: string;
  name: string;
  description?: string;
  created_at?: string;
}

export interface DiscussionMessage {
  id: string;
  channel_id: string;
  author: string;
  author_role: string;
  avatar_color: string;
  content: string;
  is_pinned?: boolean;
  created_at: string;
}

export interface KnowledgeArticle {
  id: string;
  title: string;
  category: 'logistics' | 'finance' | 'sales' | 'policy' | string;
  excerpt?: string;
  content: string;
  read_time?: string;
  updated_at?: string;
  created_at?: string;
}

export interface StaffMember {
  id: string;
  profile_id?: string;
  name: string;
  role: string;
  department: 'Operations' | 'Sales' | 'Logistics' | 'Executive' | string;
  hub: string;
  phone: string;
  status: 'Active' | 'On Delivery' | 'Offline' | string;
  rating: number;
  avatar_color: string;
  created_at?: string;
}

export interface AuditLogEntry {
  id: string;
  user_id?: string;
  user_name?: string;
  action: string;
  entity_type: string;
  entity_id?: string;
  details?: string;
  created_at: string;
}

export interface AttendanceRecord {
  id: string;
  user_id: string;
  user_name: string;
  date: string; // YYYY-MM-DD
  clock_in: string; // ISO
  clock_out?: string; // ISO
  status: 'on_time' | 'late' | 'absent' | 'leave';
  notes?: string;
}

export interface LeaveRequest {
  id: string;
  user_id: string;
  user_name: string;
  leave_type: 'Annual' | 'Sick' | 'Personal' | 'Emergency' | string;
  start_date: string;
  end_date: string;
  days: number;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewed_by?: string;
  created_at: string;
}
