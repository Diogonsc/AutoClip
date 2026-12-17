export type Role = "OWNER" | "ADMIN" | "EDITOR" | "VIEWER";

export type ChannelStatus =
  | "PENDING_AUTH"
  | "CONNECTED"
  | "REAUTH_REQUIRED"
  | "PERMISSION_BLOCKED"
  | "REVOKED"
  | "ERROR";

export type PublicationStatus =
  | "DRAFT"
  | "SCHEDULED"
  | "READY"
  | "PROCESSING"
  | "PUBLISHED"
  | "SENT_TO_INBOX"
  | "FAILED"
  | "RETRY_WAIT"
  | "BLOCKED_APPROVAL"
  | "BLOCKED_PERMISSION"
  | "BLOCKED_REAUTH"
  | "UNKNOWN"
  | "CANCELLED";

export type MediaStatus = "UPLOADING" | "READY" | "FAILED" | "DELETED";

export interface Workspace {
  id: string;
  name: string;
  owner_user_id: string;
}

export interface WorkspaceWithRole extends Workspace {
  role: Role;
}

export type PublishMode = "INBOX" | "DIRECT";

export interface CreatorInfo {
  creator_username?: string;
  creator_nickname?: string;
  creator_avatar_url?: string;
  privacy_level_options: string[];
  comment_disabled: boolean;
  duet_disabled: boolean;
  stitch_disabled: boolean;
  max_video_post_duration_sec: number | null;
}

export interface PlatformFlags {
  tiktok_audited: boolean;
  test_mode: boolean;
  demo_video_url: string | null;
  updated_at: string | null;
}

export interface WorkspaceSettings {
  workspace_id: string;
  publish_mode: PublishMode;
  auto_publish_enabled: boolean;
  default_timezone: string;
  auto_delete_media_enabled: boolean;
  auto_delete_media_dry_run: boolean;
  auto_delete_media_grace_hours: number;
  auto_delete_media_batch_size: number;
}

export interface BillingPlan {
  id: string;
  display_name: string;
  max_connected_accounts: number;
  monthly_publication_limit: number;
  price_cents: number;
  currency: string;
  active: boolean;
  sort_order: number;
}

export interface SaasOverview {
  subscription_status: "TRIALING" | "ACTIVE" | "PAST_DUE" | "CANCELLED" | "EXPIRED";
  plan_id: string;
  plan_name: string;
  period_ends_at: string;
  trial_ends_at: string | null;
  connected_accounts: number;
  connected_account_limit: number;
  publication_limit: number;
  reserved_publications: number;
  consumed_publications: number;
  storage_bytes: number;
  deleted_storage_bytes: number;
}

export interface Member {
  workspace_id: string;
  user_id: string;
  role: Role;
  created_at: string;
}

export interface Profile {
  id: string;
  display_name: string;
}

export interface Channel {
  id: string;
  workspace_id: string;
  provider: string;
  provider_user_id: string | null;
  display_name: string;
  connection_status: ChannelStatus;
  authorized_at: string | null;
  last_validated_at: string | null;
  last_error_code: string | null;
  last_error_message: string | null;
  granted_scopes: string[];
  creator_info: CreatorInfo | null;
  creator_info_at: string | null;
  language: string | null;
  country: string | null;
  default_caption: string;
  default_hashtags: string;
  created_at: string;
}

export interface AccountGroup {
  id: string;
  workspace_id: string;
  name: string;
  description: string | null;
  color: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface AccountGroupMember {
  workspace_id: string;
  group_id: string;
  channel_id: string;
  created_at: string;
}

export type BatchStrategy = "ALL_TO_ALL" | "SEQUENTIAL" | "BALANCED" | "CSV";

export interface PublicationBatch {
  id: string;
  workspace_id: string;
  created_by: string | null;
  idempotency_key: string;
  label: string | null;
  strategy: BatchStrategy;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface PublicationBatchSummary extends PublicationBatch {
  total: number;
  published: number;
  failed: number;
  cancelled: number;
  awaiting: number;
  completed: number;
  scheduled: number;
  processing: number;
  unknown: number;
  sent_to_inbox: number;
  channels: string[];
}

export interface MediaAsset {
  id: string;
  workspace_id: string;
  original_filename: string;
  storage_key: string;
  mime_type: string;
  file_size_bytes: number;
  duration_seconds: number | null;
  width: number | null;
  height: number | null;
  tags: string[];
  category: string | null;
  status: MediaStatus;
  validation_status?: "PENDING" | "VALIDATING" | "VALIDATED" | "REJECTED" | "UNVERIFIED";
  detected_mime_type?: string | null;
  validated_at?: string | null;
  validator_version?: string | null;
  validation_error_code?: string | null;
  storage_deleted_at?: string | null;
  storage_deletion_reason?: string | null;
  cleanup_locked_at?: string | null;
  cleanup_last_error?: string | null;
  created_at: string;
}

export interface PublicationJob {
  id: string;
  workspace_id: string;
  channel_id: string;
  media_asset_id: string;
  media_asset_ids?: string[];
  post_type?: "VIDEO" | "PHOTO";
  caption: string;
  privacy_level: string | null;
  allow_comment: boolean | null;
  allow_duet: boolean | null;
  allow_stitch: boolean | null;
  brand_content: boolean;
  brand_organic: boolean;
  music_rights_confirmed: boolean;
  scheduled_at: string | null;
  timezone: string;
  status: PublicationStatus;
  remote_publish_id: string | null;
  attempt_count: number;
  max_attempts: number;
  last_error_code: string | null;
  last_error_message: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  batch_id?: string | null;
  approval_required?: boolean;
  approval_status?: "NOT_REQUIRED" | "PENDING" | "APPROVED" | "REJECTED";
  approved_at?: string | null;
  approval_note?: string | null;
  shop_product_id?: string | null;
  shop_anchor_title?: string | null;
  shop_is_ai_generated?: boolean;
}

export interface PublicationEvent {
  id: string;
  workspace_id: string;
  publication_job_id: string;
  event_type: string;
  event_payload: Record<string, unknown>;
  created_at: string;
}

export interface PublicationAttempt {
  id: string;
  publication_job_id: string;
  attempt_number: number;
  started_at: string;
  finished_at: string | null;
  result: string | null;
  error_code: string | null;
  error_message: string | null;
  remote_status: string | null;
}

export interface AppNotification {
  id: string;
  workspace_id: string;
  type: string;
  title: string;
  body: string | null;
  read_at: string | null;
  created_at: string;
}

export interface AuditLog {
  id: string;
  workspace_id: string;
  actor_user_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export type ShopConnectionStatus = "PENDING_AUTH" | "CONNECTED" | "REAUTH_REQUIRED" | "ERROR" | "REVOKED";
export type ShopOrderStatus = "PENDING" | "PAID" | "COMPLETED" | "CANCELLED" | "RETURNED" | "REFUNDED" | "UNKNOWN";

export interface TikTokShopConnection {
  id: string;
  workspace_id: string;
  channel_id: string;
  creator_id: string | null;
  shop_cipher: string | null;
  shop_name: string | null;
  connection_status: ShopConnectionStatus;
  granted_scopes: string[];
  last_synced_at: string | null;
  last_error_code: string | null;
  last_error_message: string | null;
  created_at: string;
}

export interface TikTokShopProduct {
  id: string;
  workspace_id: string;
  connection_id: string;
  external_product_id: string;
  title: string;
  description: string | null;
  image_url: string | null;
  detail_url: string | null;
  promotion_url: string | null;
  currency: string | null;
  price: number | null;
  commission_rate: number | null;
  commission_amount: number | null;
  availability: string | null;
  synced_at: string;
  origin: "AFFILIATE" | "SELLER";
  seller_shop_id: string | null;
}

export interface TikTokShopOrder {
  id: string;
  workspace_id: string;
  connection_id: string;
  product_id: string | null;
  external_order_id: string;
  status: ShopOrderStatus;
  currency: string | null;
  order_amount: number | null;
  commission_amount: number | null;
  ordered_at: string | null;
  settled_at: string | null;
}
