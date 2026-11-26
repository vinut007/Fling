// Shared API contract types (used by both the Worker and the React app).
// Keep this file DOM-free and Workers-free so it compiles in both projects.

export interface TransferFile {
  key: string; // R2 object key
  name: string; // display name (sanitised)
  size: number; // bytes
  type: string; // mime
  index: number;
}

/** POST /api/transfers -> response */
export interface CreateTransferResponse {
  id: string;
  expiresAt: number;
  maxBytes: number;
  /** one presigned S3 PUT URL per file, keyed by index */
  uploadUrls: { index: number; url: string }[];
  /** true when the local-dev storage proxy is being used (no R2 credentials) */
  dev?: boolean;
}

/** GET /api/d/:id -> response */
export interface PublicTransfer {
  id: string;
  locked: boolean;
  active: boolean;
  message: string | null;
  createdAt: number;
  expiresAt: number;
  downloads: number;
  totalSize: number;
  fileCount: number;
  files: TransferFile[]; // omitted while locked
  protected: boolean;
}

export interface ApiError {
  error: string;
  code?:
    | "bad_request"
    | "not_found"
    | "locked"
    | "rate_limited"
    | "too_large"
    | "storage_full"
    | "unauthorized"
    | "captcha_failed"
    | "incomplete";
}

export interface SessionUser {
  id: string;
  email: string;
  since: number;
}

export interface AccountTransfer extends PublicTransfer {
  userId: string | null;
  isMine: boolean;
}
