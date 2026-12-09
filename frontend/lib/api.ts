export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || (typeof window !== "undefined" ? "/api" : "http://127.0.0.1:8080/api");

export interface User {
  id: string;
  email: string;
  name: string;
  created_at: string;
}

export interface AuthResponse {
  user: User;
  token?: string;
  expires_at?: string;
}

export interface HealthCheckResponse {
  status: string;
  service: string;
  version: string;
  timestamp: string;
}

export interface FileRecord {
  id: string;
  user_id: string;
  filename: string;
  size: number;
  mime_type: string;
  chunk_size: number;
  total_chunks: number;
  status: "UPLOADING" | "COMPLETED" | "FAILED" | "DEGRADED" | "DELETING" | "DELETION_FAILED" | "DELETED" | string;
  error_message?: string;
  replica_count?: number;
  replication_status?: "NONE" | "PARTIAL" | "REPLICATED" | string;
  deletion_progress?: {
    deleted_chunks: number;
    total_chunks: number;
    percent: number;
  };
  created_at: string;
  updated_at: string;
}

export interface ChunkReplicaRecord {
  storage_node_id: string;
  provider_object_id: string;
  status: string;
}

export interface ChunkRecord {
  id: string;
  file_id: string;
  chunk_index: number;
  size: number;
  checksum: string;
  storage_node_id: string;
  provider_object_id: string;
  status: "STORED" | "CORRUPTED" | "MISSING" | string;
  replicas?: ChunkReplicaRecord[];
  created_at: string;
}

export interface FileDetailsResponse {
  file: FileRecord;
  chunks: ChunkRecord[];
  distribution: Record<string, number>;
}

export interface NodeStats {
  id: string;
  name: string;
  account_email?: string;
  provider_type: string;
  total_capacity: number;
  used_capacity: number;
  available_capacity: number;
  status: "ONLINE" | "OFFLINE" | "DEGRADED" | string;
  last_health_check: string;
  created_at?: string;
  chunks_count?: number;
  pool_used_bytes?: number;
  drive_limit_bytes?: number;
  drive_used_bytes?: number;
  personal_used_bytes?: number;
  drive_trash_bytes?: number;
  drive_other_bytes?: number;
  drive_free_bytes?: number;
}

export interface FilePoolUsage {
  file_id: string;
  filename: string;
  status: string;
  file_size: number;
  chunk_bytes: number;
  chunk_count: number;
}

export interface PoolStats {
  total_capacity: number;
  used_capacity: number;
  available_capacity: number;
  node_count: number;
  online_nodes: number;
  offline_nodes: number;
  nodes: NodeStats[];
  pool_used_bytes?: number;
  pool_percent?: number;
  orphaned_chunks_count?: number;
  orphaned_bytes?: number;
  file_breakdown?: FilePoolUsage[];
  drive_limit_bytes?: number;
  drive_total_used_bytes?: number;
  personal_drive_bytes?: number;
  drive_trash_bytes?: number;
  drive_other_bytes?: number;
  drive_free_bytes?: number;
}

export interface SessionSummary {
  upload_id: string;
  file_id: string;
  filename: string;
  total_size: number;
  chunk_size: number;
  total_chunks: number;
  completed_count: number;
  completed_indices: number[];
  failed_count: number;
  failed_chunks: Record<number, string>;
  status: "INITIALIZED" | "UPLOADING" | "COMPLETED" | "FAILED" | "CANCELLED" | string;
  progress_percent: number;
  next_expected: number;
  expected_hash?: string;
  final_hash?: string;
  created_at: string;
  updated_at: string;
}

export interface SystemOperation {
  id: string;
  type: string;
  entity: string;
  status: "SUCCESS" | "RUNNING" | "FAILED" | "WARNING" | string;
  details: string;
  timestamp: string;
}

export interface FailedOperation {
  id: string;
  type: string;
  entity: string;
  reason: string;
  severity: "HIGH" | "MEDIUM" | "LOW" | string;
  timestamp: string;
}

export interface SystemActivityResponse {
  uptime_seconds: number;
  pool_stats: PoolStats;
  total_files: number;
  completed_files: number;
  degraded_files: number;
  failed_files: number;
  active_uploads: number;
  recent_operations: SystemOperation[];
  failed_operations: FailedOperation[];
}

export interface DownloadProgressInfo {
  loadedBytes: number;
  totalBytes: number;
  percent: number;
  assembledChunks: number;
  totalChunks: number;
  chunkSize: number;
  speedBps: number;
  etaSeconds: number | null;
}

export interface DownloadState {
  fileId: string;
  filename: string;
  status: "idle" | "preparing" | "downloading" | "completed" | "failed" | "cancelled";
  loadedBytes: number;
  totalBytes: number;
  percent: number;
  assembledChunks: number;
  totalChunks: number;
  chunkSize: number;
  speedBps: number;
  etaSeconds: number | null;
  blobUrl?: string;
  autoSaved?: boolean;
  error?: string;
  startedAt: number;
}

// Auth Token Storage Management
const TOKEN_STORAGE_KEY = "clouddump_auth_token";
let inMemoryToken: string | null = null;

export function getAuthToken(): string | null {
  if (typeof window !== "undefined") {
    try {
      return localStorage.getItem(TOKEN_STORAGE_KEY) || inMemoryToken;
    } catch {
      return inMemoryToken;
    }
  }
  return inMemoryToken;
}

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
  if (typeof window !== "undefined") {
    try {
      if (token) {
        localStorage.setItem(TOKEN_STORAGE_KEY, token);
      } else {
        localStorage.removeItem(TOKEN_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors in restricted contexts
    }
  }
}

export function clearAuthToken(): void {
  setAuthToken(null);
}

export function getAuthHeaders(headers: HeadersInit = {}): Headers {
  const h = new Headers(headers);
  const token = getAuthToken();
  if (token && !h.has("Authorization")) {
    h.set("Authorization", `Bearer ${token}`);
  }
  return h;
}

// Authentication APIs
export async function register(email: string, password: string, name?: string): Promise<AuthResponse> {
  const res = await fetch(`${API_BASE_URL}/auth/register`, {
    method: "POST",
    headers: getAuthHeaders({ "Content-Type": "application/json" }),
    credentials: "include",
    body: JSON.stringify({ email, password, name }),
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(err || `Registration failed: HTTP ${res.status}`);
  }
  const data: AuthResponse = await res.json();
  if (data.token) {
    setAuthToken(data.token);
  }
  return data;
}

export async function login(email: string, password: string): Promise<AuthResponse> {
  const res = await fetch(`${API_BASE_URL}/auth/login`, {
    method: "POST",
    headers: getAuthHeaders({ "Content-Type": "application/json" }),
    credentials: "include",
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(err || `Login failed: HTTP ${res.status}`);
  }
  const data: AuthResponse = await res.json();
  if (data.token) {
    setAuthToken(data.token);
  }
  return data;
}

export async function logout(): Promise<void> {
  clearAuthToken();
  try {
    await fetch(`${API_BASE_URL}/auth/logout`, {
      method: "POST",
      headers: getAuthHeaders(),
      credentials: "include",
    });
  } catch {
    // Ignore network errors during logout
  }
}

export async function changePassword(
  currentPassword: string,
  newPassword: string
): Promise<{ status: string; message: string }> {
  const res = await fetch(`${API_BASE_URL}/auth/change-password`, {
    method: "POST",
    headers: getAuthHeaders({ "Content-Type": "application/json" }),
    credentials: "include",
    body: JSON.stringify({
      current_password: currentPassword,
      new_password: newPassword,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || `Failed to change password: HTTP ${res.status}`);
  }
  return data;
}

export async function fetchCurrentUser(): Promise<User | null> {
  try {
    const res = await fetch(`${API_BASE_URL}/auth/me`, {
      headers: getAuthHeaders(),
      credentials: "include",
    });
    if (!res.ok) {
      return null;
    }
    const data = await res.json();
    return data.user || null;
  } catch {
    return null;
  }
}

// Google Drive OAuth & Storage Node APIs
export async function fetchGoogleAuthURL(prompt?: string): Promise<{ auth_url: string; configured: boolean }> {
  const params = new URLSearchParams();
  if (prompt) params.set("prompt", prompt);
  const qStr = params.toString() ? `?${params.toString()}` : "";
  const res = await fetch(`${API_BASE_URL}/oauth/google/auth-url${qStr}`, {
    headers: getAuthHeaders(),
    credentials: "include",
  });
  if (!res.ok) {
    throw new Error(`Failed fetching Google Auth URL: HTTP ${res.status}`);
  }
  return res.json();
}

export async function exchangeGoogleOAuthCode(code: string): Promise<any> {
  const res = await fetch(`${API_BASE_URL}/oauth/google/callback`, {
    method: "POST",
    headers: getAuthHeaders({ "Content-Type": "application/json" }),
    credentials: "include",
    body: JSON.stringify({ code }),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to link Google Drive: ${errText}`);
  }
  return res.json();
}

export async function fetchGoogleOAuthStatus(): Promise<{ connected: boolean; expires_at?: string }> {
  const res = await fetch(`${API_BASE_URL}/oauth/google/status`, {
    headers: getAuthHeaders(),
    credentials: "include",
  });
  if (!res.ok) {
    return { connected: false };
  }
  return res.json();
}

export async function disconnectGoogleDrive(): Promise<void> {
  await fetch(`${API_BASE_URL}/oauth/google/disconnect`, {
    method: "POST",
    headers: getAuthHeaders(),
    credentials: "include",
  });
}

export async function disconnectNode(nodeId: string): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/nodes/${encodeURIComponent(nodeId)}`, {
    method: "DELETE",
    headers: getAuthHeaders(),
    credentials: "include",
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to disconnect node: ${errText}`);
  }
}

export async function checkNodeHealth(nodeId: string): Promise<{ healthy: boolean; node: NodeStats }> {
  const res = await fetch(`${API_BASE_URL}/nodes/${encodeURIComponent(nodeId)}/health`, {
    method: "POST",
    headers: getAuthHeaders(),
    credentials: "include",
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Health probe failed: ${errText}`);
  }
  return res.json();
}

export async function createGoogleDriveNode(name?: string, folderId?: string): Promise<NodeStats> {
  const res = await fetch(`${API_BASE_URL}/nodes/google-drive`, {
    method: "POST",
    headers: getAuthHeaders({ "Content-Type": "application/json" }),
    credentials: "include",
    body: JSON.stringify({ name, folder_id: folderId }),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to create Google Drive storage node: ${errText}`);
  }
  return res.json();
}

export interface DriveFileItem {
  id: string;
  name: string;
  mime_type: string;
  size: number;
  modified_time: string;
  icon_link?: string;
  thumbnail_link?: string;
  is_folder: boolean;
}

export interface ListDriveFilesResponse {
  files: DriveFileItem[];
  next_page_token?: string;
}

export async function fetchGoogleDriveFiles(
  query?: string,
  pageToken?: string,
  nodeId?: string
): Promise<ListDriveFilesResponse> {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (pageToken) params.set("pageToken", pageToken);
  if (nodeId) params.set("node_id", nodeId);

  const res = await fetch(`${API_BASE_URL}/oauth/google/files?${params.toString()}`, {
    headers: getAuthHeaders(),
    credentials: "include",
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(errText || `Failed to fetch Google Drive files: HTTP ${res.status}`);
  }
  return res.json();
}

export async function importGoogleDriveFile(
  fileId: string,
  filename?: string,
  replicationFactor: number = 1,
  nodeId?: string
): Promise<any> {
  const res = await fetch(`${API_BASE_URL}/oauth/google/import`, {
    method: "POST",
    headers: getAuthHeaders({ "Content-Type": "application/json" }),
    credentials: "include",
    body: JSON.stringify({
      file_id: fileId,
      filename,
      replication_factor: replicationFactor,
      node_id: nodeId,
    }),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(errText || `Failed to import file from Google Drive: HTTP ${res.status}`);
  }
  return res.json();
}

// Health Check
export async function fetchHealth(): Promise<HealthCheckResponse> {
  const res = await fetch(`${API_BASE_URL}/health`, {
    headers: getAuthHeaders(),
    credentials: "include",
  });
  if (!res.ok) {
    throw new Error(`Health check failed with HTTP ${res.status}`);
  }
  return res.json();
}

// Storage Pool & Nodes
export async function fetchPoolStats(): Promise<PoolStats> {
  const res = await fetch(`${API_BASE_URL}/nodes/stats`, {
    headers: getAuthHeaders(),
    credentials: "include",
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch storage pool stats: HTTP ${res.status}`);
  }
  return res.json();
}

export async function fetchNodes(): Promise<NodeStats[]> {
  const res = await fetch(`${API_BASE_URL}/nodes`, {
    headers: getAuthHeaders(),
    credentials: "include",
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch storage nodes: HTTP ${res.status}`);
  }
  return res.json();
}

export async function simulateNodeFailure(
  nodeId: string,
  offline: boolean
): Promise<{
  node: NodeStats;
  offline: boolean;
  degraded_files: string[];
  recovered_files: string[];
}> {
  const res = await fetch(`${API_BASE_URL}/nodes/${encodeURIComponent(nodeId)}/simulate-failure`, {
    method: "POST",
    headers: getAuthHeaders({ "Content-Type": "application/json" }),
    credentials: "include",
    body: JSON.stringify({ offline }),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to update node status (${res.status}): ${errText}`);
  }
  return res.json();
}

export async function triggerReconcile(): Promise<{
  offline_nodes: string[];
  online_nodes: string[];
  degraded_files: string[];
  recovered_files: string[];
}> {
  const res = await fetch(`${API_BASE_URL}/nodes/reconcile`, {
    method: "POST",
    headers: getAuthHeaders(),
    credentials: "include",
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to reconcile nodes (${res.status}): ${errText}`);
  }
  return res.json();
}

// Files
export async function fetchFiles(): Promise<FileRecord[]> {
  const res = await fetch(`${API_BASE_URL}/files`, {
    headers: getAuthHeaders(),
    credentials: "include",
  });
  if (!res.ok) {
    throw new Error(`Failed to list files: HTTP ${res.status}`);
  }
  return res.json();
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export async function fetchFileDetails(id: string): Promise<FileDetailsResponse> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 12000);

  try {
    const res = await fetch(`${API_BASE_URL}/files/${encodeURIComponent(id)}`, {
      headers: getAuthHeaders(),
      credentials: "include",
      signal: controller.signal,
    });
    if (!res.ok) {
      const msg = res.status === 404 ? "File not found" : `Failed to load file details: HTTP ${res.status}`;
      throw new ApiError(msg, res.status);
    }
    return res.json();
  } catch (err: any) {
    if (err?.name === "AbortError") {
      throw new ApiError("Request timed out while loading file details (12s)", 408);
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function deleteFile(id: string): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/files/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: getAuthHeaders(),
    credentials: "include",
  });
  if (!res.ok) {
    throw new Error(`Failed to delete file: HTTP ${res.status}`);
  }
}

export function downloadFile(id: string, filename: string): void {
  // Use downloadFileWithProgress to ensure Authorization header is supplied
  downloadFileWithProgress(id, filename).catch((err) => {
    alert(`Download failed: ${err.message || err}`);
  });
}

export interface DownloadOptions {
  expectedTotalBytes?: number;
  expectedTotalChunks?: number;
  expectedChunkSize?: number;
  signal?: AbortSignal;
  onProgress?: (info: DownloadProgressInfo) => void;
}

export interface DownloadResult {
  blobUrl: string;
  autoSaved: boolean;
  totalBytes: number;
}

export function triggerBlobDownload(blobUrl: string, filename: string): boolean {
  try {
    const link = document.createElement("a");
    link.href = blobUrl;
    link.setAttribute("download", filename);
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return true;
  } catch {
    return false;
  }
}

export async function downloadFileWithProgress(
  id: string,
  filename: string,
  onProgressOrOptions?: ((loaded: number, total: number, percent: number) => void) | DownloadOptions
): Promise<DownloadResult> {
  const options: DownloadOptions =
    typeof onProgressOrOptions === "function"
      ? {
          onProgress: (info) =>
            onProgressOrOptions(info.loadedBytes, info.totalBytes, info.percent),
        }
      : onProgressOrOptions || {};

  const downloadUrl = `${API_BASE_URL}/files/${encodeURIComponent(id)}/download`;
  const res = await fetch(downloadUrl, {
    headers: getAuthHeaders(),
    credentials: "include",
    signal: options.signal,
  });

  if (!res.ok) {
    let errText = "";
    try {
      errText = await res.text();
    } catch {
      // ignore body read error
    }
    throw new Error(errText ? `Download failed (${res.status}): ${errText}` : `Download failed (HTTP ${res.status})`);
  }

  const contentLengthHeader = res.headers.get("Content-Length");
  const totalChunksHeader = res.headers.get("X-Total-Chunks");
  const chunkSizeHeader = res.headers.get("X-Chunk-Size");

  const headerTotal = contentLengthHeader ? parseInt(contentLengthHeader, 10) : 0;
  const total = headerTotal > 0 ? headerTotal : options.expectedTotalBytes || 0;

  const headerChunks = totalChunksHeader ? parseInt(totalChunksHeader, 10) : 0;
  const totalChunks = headerChunks > 0 ? headerChunks : options.expectedTotalChunks || 1;

  const headerChunkSize = chunkSizeHeader ? parseInt(chunkSizeHeader, 10) : 0;
  const chunkSize =
    headerChunkSize > 0
      ? headerChunkSize
      : options.expectedChunkSize || (total > 0 && totalChunks > 0 ? Math.ceil(total / totalChunks) : 2 * 1024 * 1024);

  let loaded = 0;

  const reader = res.body?.getReader();
  if (!reader) {
    throw new Error("Unable to read download response stream");
  }

  // Emit initial progress immediately once headers arrive using a 6-second sliding window
  const startTime = performance.now();
  const speedWindowMs = 6000;
  const samples: Array<{ time: number; bytes: number }> = [{ time: startTime, bytes: 0 }];
  let smoothedSpeed = 0;
  let smoothedEta: number | null = null;
  let lastEmitTime = 0;

  const emitProgress = (force: boolean) => {
    if (!options.onProgress) return;
    const now = performance.now();
    if (!force && now - lastEmitTime < 150) return;
    lastEmitTime = now;

    const lastSample = samples[samples.length - 1];
    if (now - lastSample.time >= 350 || loaded > lastSample.bytes) {
      samples.push({ time: now, bytes: loaded });
      while (samples.length > 2 && now - samples[1].time > speedWindowMs) {
        samples.shift();
      }
    }

    const windowAnchor = samples[0];
    const windowDt = (now - windowAnchor.time) / 1000;
    if (windowDt >= 0.5 && loaded > windowAnchor.bytes) {
      const rollingSpeed = (loaded - windowAnchor.bytes) / windowDt;
      smoothedSpeed = smoothedSpeed === 0 ? rollingSpeed : smoothedSpeed * 0.7 + rollingSpeed * 0.3;
    } else if (smoothedSpeed === 0 && loaded > 0) {
      const totalDt = Math.max(0.1, (now - startTime) / 1000);
      smoothedSpeed = loaded / totalDt;
    }

    const percent = total > 0 ? Math.min(99, Math.round((loaded / total) * 100)) : 0;
    const assembledChunks =
      loaded === 0
        ? 0
        : totalChunks <= 1
        ? 1
        : Math.min(totalChunks, Math.floor(loaded / chunkSize) + 1);

    let etaSeconds: number | null = null;
    if (smoothedSpeed > 0 && total > loaded) {
      const rawEta = (total - loaded) / smoothedSpeed;
      smoothedEta = smoothedEta === null ? rawEta : smoothedEta * 0.75 + rawEta * 0.25;
      etaSeconds = smoothedEta;
    }

    options.onProgress({
      loadedBytes: loaded,
      totalBytes: total,
      percent,
      assembledChunks,
      totalChunks,
      chunkSize,
      speedBps: Math.max(0, smoothedSpeed),
      etaSeconds,
    });
  };

  emitProgress(true);

  const chunks: BlobPart[] = [];
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value as unknown as BlobPart);
        loaded += value.length;
        emitProgress(false);
      }
    }
  } catch (err) {
    try {
      await reader.cancel();
    } catch {
      // ignore cancel errors
    }
    throw err;
  }

  if (total > 0 && loaded < total) {
    throw new Error(`Download stream interrupted: received ${loaded} of ${total} bytes`);
  }

  const blob = new Blob(chunks, {
    type: res.headers.get("Content-Type") || "application/octet-stream",
  });
  const blobUrl = URL.createObjectURL(blob);
  const autoSaved = triggerBlobDownload(blobUrl, filename);

  return {
    blobUrl,
    autoSaved,
    totalBytes: loaded,
  };
}

// System Telemetry & Monitoring APIs
export async function fetchSystemActivity(): Promise<SystemActivityResponse> {
  const res = await fetch(`${API_BASE_URL}/system/activity`, {
    headers: getAuthHeaders(),
    credentials: "include",
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch system activity: HTTP ${res.status}`);
  }
  return res.json();
}

export async function fetchUploadSessions(): Promise<SessionSummary[]> {
  const res = await fetch(`${API_BASE_URL}/uploads`, {
    headers: getAuthHeaders(),
    credentials: "include",
  });
  if (!res.ok) {
    return [];
  }
  return res.json();
}

// Resumable Upload APIs
export async function initResumableUpload(
  filename: string,
  size: number,
  mimeType: string = "application/octet-stream",
  chunkSize: number = 2 * 1024 * 1024,
  expectedHash?: string
): Promise<SessionSummary> {
  const res = await fetch(`${API_BASE_URL}/uploads`, {
    method: "POST",
    headers: getAuthHeaders({ "Content-Type": "application/json" }),
    credentials: "include",
    body: JSON.stringify({
      filename,
      size,
      mime_type: mimeType,
      chunk_size: chunkSize,
      expected_hash: expectedHash || "",
    }),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to init upload session (${res.status}): ${errText}`);
  }
  return res.json();
}

export async function fetchUploadSession(uploadId: string): Promise<SessionSummary> {
  const res = await fetch(`${API_BASE_URL}/uploads/${encodeURIComponent(uploadId)}`, {
    headers: getAuthHeaders(),
    credentials: "include",
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch upload session: HTTP ${res.status}`);
  }
  return res.json();
}

export async function uploadChunk(
  uploadId: string,
  chunkIndex: number,
  chunkBlob: Blob,
  signal?: AbortSignal
): Promise<any> {
  const headers = getAuthHeaders({
    "Content-Type": "application/octet-stream",
    "Content-Length": chunkBlob.size.toString(),
  });

  const res = await fetch(
    `${API_BASE_URL}/uploads/${encodeURIComponent(uploadId)}/chunks/${chunkIndex}`,
    {
      method: "PUT",
      headers,
      credentials: "include",
      body: chunkBlob,
      signal,
    }
  );
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to upload chunk ${chunkIndex} (${res.status}): ${errText}`);
  }
  return res.json();
}

export function isRetryableUploadError(err: any): boolean {
  if (!err) return false;
  const msg = (err.message || "").toLowerCase();
  // Network failures, connection drops, fetch failures
  if (
    msg.includes("failed to fetch") ||
    msg.includes("network error") ||
    msg.includes("networkrequestfailed") ||
    msg.includes("load failed") ||
    msg.includes("the operation was aborted") ||
    msg.includes("econnreset") ||
    msg.includes("etimedout") ||
    msg.includes("offline")
  ) {
    return true;
  }
  // HTTP status 429 (rate limits) or 5xx (server errors)
  if (msg.includes("(429)") || msg.includes("status 429") || msg.includes("rate limit")) {
    return true;
  }
  if (
    msg.includes("(500)") ||
    msg.includes("(502)") ||
    msg.includes("(503)") ||
    msg.includes("(504)") ||
    msg.includes("status 500") ||
    msg.includes("status 502") ||
    msg.includes("status 503") ||
    msg.includes("status 504")
  ) {
    return true;
  }
  return false;
}

export async function uploadChunkWithRetry(
  uploadId: string,
  chunkIndex: number,
  chunkBlob: Blob,
  maxAttempts: number = 3,
  signal?: AbortSignal,
  onAttempt?: (attempt: number, error?: Error) => void
): Promise<any> {
  let lastError: any = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    if (signal?.aborted) {
      throw new Error("Upload aborted");
    }
    try {
      return await uploadChunk(uploadId, chunkIndex, chunkBlob, signal);
    } catch (err: any) {
      lastError = err;
      if (signal?.aborted) {
        throw err;
      }
      if (attempt < maxAttempts && isRetryableUploadError(err)) {
        if (onAttempt) onAttempt(attempt, err);
        // Exponential backoff: 500ms, 1000ms, 2000ms + random jitter
        const baseMs = 500 * Math.pow(2, attempt - 1);
        const jitter = Math.floor(Math.random() * 150);
        await new Promise((resolve) => setTimeout(resolve, baseMs + jitter));
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}

export async function completeUploadSession(
  uploadId: string,
  expectedHash?: string
): Promise<{ status: string; file_id: string; checksum?: string; summary?: SessionSummary }> {
  const res = await fetch(`${API_BASE_URL}/uploads/${encodeURIComponent(uploadId)}/complete`, {
    method: "POST",
    headers: getAuthHeaders({ "Content-Type": "application/json" }),
    credentials: "include",
    body: JSON.stringify({ expected_hash: expectedHash || "" }),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to complete upload session (${res.status}): ${errText}`);
  }
  return res.json();
}

export async function cancelResumableUpload(uploadId: string): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/uploads/${encodeURIComponent(uploadId)}/cancel`, {
    method: "POST",
    headers: getAuthHeaders(),
    credentials: "include",
  });
  if (!res.ok) {
    throw new Error(`Failed to cancel upload session: HTTP ${res.status}`);
  }
}

// Direct raw streaming upload with optional replication factor
export function uploadFile(
  file: File,
  replicationFactor: number = 1,
  onProgress?: (percent: number, loaded: number, total: number) => void,
  onAbortRef?: { abort?: () => void }
): Promise<FileRecord> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();

    if (onAbortRef) {
      onAbortRef.abort = () => xhr.abort();
    }

    xhr.open("POST", `${API_BASE_URL}/files/upload`, true);
    xhr.withCredentials = true;

    const token = getAuthToken();
    if (token) {
      xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    }

    xhr.setRequestHeader("X-Filename", file.name);
    xhr.setRequestHeader("X-File-Size", file.size.toString());
    xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");
    if (replicationFactor > 1) {
      xhr.setRequestHeader("X-Replication-Factor", replicationFactor.toString());
    }

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        const percent = Math.round((event.loaded / event.total) * 100);
        onProgress(percent, event.loaded, event.total);
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const data = JSON.parse(xhr.responseText);
          resolve(data);
        } catch {
          resolve({
            id: "",
            user_id: "default_user",
            filename: file.name,
            size: file.size,
            mime_type: file.type || "application/octet-stream",
            chunk_size: 4 * 1024 * 1024,
            total_chunks: 1,
            status: "COMPLETED",
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          });
        }
      } else {
        reject(new Error(`Upload failed with status ${xhr.status}: ${xhr.responseText}`));
      }
    };

    xhr.onerror = () => reject(new Error("Network error during file upload"));
    xhr.onabort = () => reject(new Error("Upload cancelled by user"));

    xhr.send(file);
  });
}

// Quick Access APIs
export interface QuickAccessResponse {
  file_ids: string[];
  files: FileRecord[];
}

export async function fetchQuickAccess(): Promise<QuickAccessResponse> {
  const res = await fetch(`${API_BASE_URL}/quick-access`, {
    headers: getAuthHeaders(),
    credentials: "include",
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch quick access: HTTP ${res.status}`);
  }
  return res.json();
}

export async function pinToQuickAccess(fileId: string): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/quick-access/${encodeURIComponent(fileId)}`, {
    method: "POST",
    headers: getAuthHeaders(),
    credentials: "include",
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(errText || `Failed to pin file to Quick Access: HTTP ${res.status}`);
  }
}

export async function unpinFromQuickAccess(fileId: string): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/quick-access/${encodeURIComponent(fileId)}`, {
    method: "DELETE",
    headers: getAuthHeaders(),
    credentials: "include",
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(errText || `Failed to remove file from Quick Access: HTTP ${res.status}`);
  }
}
