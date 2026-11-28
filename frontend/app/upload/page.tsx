"use client";

import * as React from "react";
import Link from "next/link";
import {
  UploadCloud,
  FileText,
  CheckCircle2,
  XCircle,
  AlertCircle,
  ArrowRight,
  Pause,
  Play,
  RotateCcw,
  Layers,
  ShieldCheck,
  LogIn,
  Trash2,
  Download,
  Loader2,
  CloudOff,
  Plus,
  Clock,
  Zap,
  Check,
} from "lucide-react";
import {
  initResumableUpload,
  fetchUploadSession,
  uploadChunkWithRetry,
  completeUploadSession,
  cancelResumableUpload,
  SessionSummary,
  deleteFile,
  downloadFile,
} from "@/lib/api";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { usePoolStats } from "@/hooks/use-nodes";
import { useFiles } from "@/hooks/use-files";
import { useUploadSessions } from "@/hooks/use-system";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { AuthModal } from "@/components/auth-modal";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { formatBytes } from "@/lib/utils";

const CHUNK_SIZE = 2 * 1024 * 1024; // 2 MB chunks
const MAX_PARALLEL = 3; // max 3 parallel chunk uploads
const STORAGE_KEY = "clouddump_active_upload";

interface SavedUpload {
  uploadId: string;
  fileId: string;
  filename: string;
  size: number;
  mimeType: string;
  chunkSize: number;
  totalChunks: number;
  savedAt: number;
}

function formatETA(seconds: number): string {
  if (!seconds || seconds <= 0 || !isFinite(seconds)) return "Calculating ETA...";
  if (seconds < 60) return `${Math.ceil(seconds)}s remaining`;
  if (seconds < 3600) {
    const mins = Math.floor(seconds / 60);
    const secs = Math.ceil(seconds % 60);
    return `${mins}m ${secs}s remaining`;
  }
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  return `${hrs}h ${mins}m remaining`;
}

export default function UploadPage() {
  const queryClient = useQueryClient();
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const { data: poolStats, isLoading: poolLoading, isError: poolError, refetch: refetchPool } = usePoolStats();
  const { data: uploadSessions } = useUploadSessions();
  const { data: recentFiles } = useFiles();
  const [authModalOpen, setAuthModalOpen] = React.useState(false);

  const isPoolConfirmed = !poolLoading && Boolean(poolStats);
  const onlineNodes = poolStats?.online_nodes ?? 0;
  const nodeCount = poolStats?.node_count ?? 0;
  const hasConnectedDrives = isPoolConfirmed && onlineNodes > 0;
  const hasConfirmedZeroNodes = isPoolConfirmed && onlineNodes === 0;
  const freePoolBytes = poolStats?.drive_free_bytes ?? poolStats?.available_capacity ?? 0;
  const onlineNodeList = React.useMemo(
    () => (poolStats?.nodes || []).filter((n) => n.status === "ONLINE"),
    [poolStats]
  );
  const [selectedDestNodeId, setSelectedDestNodeId] = React.useState<string>("auto");

  const [dragActive, setDragActive] = React.useState(false);
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);

  // Resumable upload states
  const [isUploading, setIsUploading] = React.useState(false);
  const [isPaused, setIsPaused] = React.useState(false);
  const [isVerifying, setIsVerifying] = React.useState(false);
  const [session, setSession] = React.useState<SessionSummary | null>(null);
  const [completedIndices, setCompletedIndices] = React.useState<number[]>([]);
  const [activeWorkers, setActiveWorkers] = React.useState<number[]>([]);
  const [retryingChunks, setRetryingChunks] = React.useState<Record<number, number>>({});
  const [failedChunks, setFailedChunks] = React.useState<Record<number, string>>({});
  const [uploadSpeed, setUploadSpeed] = React.useState<number>(0);
  const [etaSeconds, setEtaSeconds] = React.useState<number>(0);

  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [completedFileId, setCompletedFileId] = React.useState<string | null>(null);
  const [verifiedChecksum, setVerifiedChecksum] = React.useState<string | null>(null);
  const [isDeleting, setIsDeleting] = React.useState(false);
  const [actionFeedback, setActionFeedback] = React.useState<{ type: "success" | "error"; message: string } | null>(null);

  // Persistent session resumption from localStorage
  const [pendingResumption, setPendingResumption] = React.useState<{
    saved: SavedUpload;
    session: SessionSummary;
  } | null>(null);

  const pausedRef = React.useRef(false);
  const cancelledRef = React.useRef(false);
  const abortControllerRef = React.useRef<AbortController | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const progressHistoryRef = React.useRef<{ time: number; loaded: number }[]>([]);

  // 1. Check for pending upload in localStorage on mount
  React.useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved: SavedUpload = JSON.parse(raw);
      if (saved && saved.uploadId) {
        fetchUploadSession(saved.uploadId)
          .then((srvSession) => {
            if (srvSession.status === "COMPLETED") {
              localStorage.removeItem(STORAGE_KEY);
            } else if (srvSession.status === "UPLOADING" || srvSession.status === "INITIALIZED") {
              setPendingResumption({ saved, session: srvSession });
            }
          })
          .catch(() => {
            localStorage.removeItem(STORAGE_KEY);
          });
      }
    } catch {
      localStorage.removeItem(STORAGE_KEY);
    }
  }, []);

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!hasConnectedDrives) return;
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (!hasConnectedDrives) {
      setErrorMsg("Upload restricted: Please connect at least one Google Drive account in Storage Nodes before uploading files.");
      return;
    }
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleSelectFile(e.dataTransfer.files[0]);
    }
  };

  const handleSelectFile = (file: File) => {
    if (!hasConnectedDrives) {
      setErrorMsg("Upload restricted: Please connect at least one Google Drive account in Storage Nodes before uploading files.");
      return;
    }

    if (freePoolBytes > 0 && file.size > freePoolBytes) {
      setErrorMsg(
        `File "${file.name}" (${formatBytes(file.size)}) exceeds remaining free Drive space (${formatBytes(freePoolBytes)}). Free up space or connect another Google Drive node.`
      );
      return;
    }

    // Check if selecting the file matching an incomplete upload session
    if (pendingResumption && file.name === pendingResumption.saved.filename && file.size === pendingResumption.saved.size) {
      setSelectedFile(file);
      setSession(pendingResumption.session);
      setCompletedIndices(pendingResumption.session.completed_indices || []);
      setErrorMsg(null);
      setActionFeedback({
        type: "success",
        message: `File matched! Resuming upload for "${file.name}" from chunk ${pendingResumption.session.next_expected} (${pendingResumption.session.completed_count}/${pendingResumption.session.total_chunks} chunks already stored on server).`,
      });
      return;
    }

    setSelectedFile(file);
    setErrorMsg(null);
    setActionFeedback(null);
    setSession(null);
    setCompletedFileId(null);
    setVerifiedChecksum(null);
    setIsUploading(false);
    setIsPaused(false);
    setIsVerifying(false);
    setFailedChunks({});
    setActiveWorkers([]);
    setCompletedIndices([]);
    setUploadSpeed(0);
    setEtaSeconds(0);
  };

  // Verify final hash and mark file READY / COMPLETED
  const verifyAndCompleteUpload = async (uploadId: string, filename: string) => {
    setIsUploading(false);
    setIsVerifying(true);
    try {
      const res = await completeUploadSession(uploadId);
      setCompletedFileId(res.file_id);
      setVerifiedChecksum(res.checksum || null);
      setIsVerifying(false);
      localStorage.removeItem(STORAGE_KEY);
      setPendingResumption(null);

      queryClient.invalidateQueries({ queryKey: ["files"] });
      queryClient.invalidateQueries({ queryKey: ["nodes-stats"] });
      queryClient.invalidateQueries({ queryKey: ["nodes"] });
      queryClient.invalidateQueries({ queryKey: ["system/activity"] });
    } catch (err: any) {
      setIsVerifying(false);
      setErrorMsg(`Final hash verification failed: ${err.message || err}`);
    }
  };

  // Parallel Resumable Chunk Upload Loop (Max 3 parallel, per-chunk retry with exponential backoff)
  const startParallelUploadLoop = async (file: File, currentSession: SessionSummary) => {
    setIsUploading(true);
    setIsPaused(false);
    setIsVerifying(false);
    setErrorMsg(null);
    pausedRef.current = false;
    cancelledRef.current = false;

    const abortController = new AbortController();
    abortControllerRef.current = abortController;

    const totalChunks = currentSession.total_chunks;
    const completedSet = new Set<number>(currentSession.completed_indices || []);
    setCompletedIndices(Array.from(completedSet));

    // Save session metadata into localStorage for refresh/network drop resilience
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          uploadId: currentSession.upload_id,
          fileId: currentSession.file_id,
          filename: file.name,
          size: file.size,
          mimeType: file.type || "application/octet-stream",
          chunkSize: currentSession.chunk_size,
          totalChunks: currentSession.total_chunks,
          savedAt: Date.now(),
        })
      );
    } catch {
      // Ignore localStorage errors
    }

    // Determine pending chunks
    const pendingIndices: number[] = [];
    for (let i = 0; i < totalChunks; i++) {
      if (!completedSet.has(i)) {
        pendingIndices.push(i);
      }
    }

    if (pendingIndices.length === 0) {
      await verifyAndCompleteUpload(currentSession.upload_id, file.name);
      return;
    }

    let queueCursor = 0;
    const activeSet = new Set<number>();
    const failedMap = new Map<number, string>();

    // Initial bytes already completed
    let totalLoadedBytes = Array.from(completedSet).reduce((sum, idx) => {
      const start = idx * currentSession.chunk_size;
      const end = Math.min(start + currentSession.chunk_size, file.size);
      return sum + (end - start);
    }, 0);

    progressHistoryRef.current = [{ time: Date.now(), loaded: totalLoadedBytes }];

    const updateMetrics = () => {
      const now = Date.now();
      progressHistoryRef.current.push({ time: now, loaded: totalLoadedBytes });
      const cutoff = now - 4000;
      progressHistoryRef.current = progressHistoryRef.current.filter((s) => s.time >= cutoff);

      if (progressHistoryRef.current.length >= 2) {
        const first = progressHistoryRef.current[0];
        const last = progressHistoryRef.current[progressHistoryRef.current.length - 1];
        const timeDiff = (last.time - first.time) / 1000;
        const bytesDiff = last.loaded - first.loaded;
        if (timeDiff > 0.4 && bytesDiff > 0) {
          const speed = bytesDiff / timeDiff;
          setUploadSpeed(speed);
          const remaining = Math.max(0, file.size - totalLoadedBytes);
          setEtaSeconds(speed > 0 ? remaining / speed : 0);
        }
      }
    };

    const runWorker = async () => {
      while (queueCursor < pendingIndices.length && !pausedRef.current && !cancelledRef.current) {
        const chunkIndex = pendingIndices[queueCursor++];
        if (completedSet.has(chunkIndex)) continue;

        activeSet.add(chunkIndex);
        setActiveWorkers(Array.from(activeSet));

        const start = chunkIndex * currentSession.chunk_size;
        const end = Math.min(start + currentSession.chunk_size, file.size);
        const chunkBlob = file.slice(start, end);
        const chunkSizeActual = end - start;

        try {
          await uploadChunkWithRetry(
            currentSession.upload_id,
            chunkIndex,
            chunkBlob,
            3,
            abortController.signal,
            (attempt) => {
              setRetryingChunks((prev) => ({ ...prev, [chunkIndex]: attempt }));
            }
          );

          setRetryingChunks((prev) => {
            const next = { ...prev };
            delete next[chunkIndex];
            return next;
          });

          completedSet.add(chunkIndex);
          setCompletedIndices(Array.from(completedSet));
          failedMap.delete(chunkIndex);
          totalLoadedBytes += chunkSizeActual;
          updateMetrics();

          setSession((prev) => {
            if (!prev) return prev;
            const completedCount = completedSet.size;
            const progress = (completedCount / prev.total_chunks) * 100;
            return {
              ...prev,
              completed_count: completedCount,
              completed_indices: Array.from(completedSet),
              progress_percent: progress,
            };
          });
        } catch (err: any) {
          if (abortController.signal.aborted) break;
          // A single chunk failure must never abort the whole upload!
          failedMap.set(chunkIndex, err.message || "Failed after 3 retries");
          setFailedChunks(Object.fromEntries(failedMap.entries()));
        } finally {
          activeSet.delete(chunkIndex);
          setActiveWorkers(Array.from(activeSet));
        }
      }
    };

    // Spawn up to MAX_PARALLEL workers
    const workerPromises: Promise<void>[] = [];
    const workerCount = Math.min(MAX_PARALLEL, pendingIndices.length);
    for (let w = 0; w < workerCount; w++) {
      workerPromises.push(runWorker());
    }

    await Promise.all(workerPromises);

    if (pausedRef.current || cancelledRef.current) {
      setIsUploading(false);
      return;
    }

    if (failedMap.size > 0) {
      setIsUploading(false);
      setIsPaused(true);
      setErrorMsg(
        `${failedMap.size} chunk(s) encountered network/server errors after 3 retries. All ${completedSet.size} completed chunks remain safely stored on server. Click "Retry Failed Chunks" to continue.`
      );
      return;
    }

    if (completedSet.size === totalChunks) {
      await verifyAndCompleteUpload(currentSession.upload_id, file.name);
    }
  };

  const handleStartUpload = async () => {
    if (!selectedFile) return;

    setErrorMsg(null);
    setActionFeedback(null);
    setCompletedFileId(null);
    setVerifiedChecksum(null);

    if (!hasConnectedDrives) {
      setErrorMsg("Upload blocked: No active Google Drive storage nodes are connected. Please connect at least one Google Drive account in Storage Nodes first.");
      return;
    }

    if (!isAuthenticated) {
      setErrorMsg("Authentication required: Please sign in or create an account to start an upload session.");
      setAuthModalOpen(true);
      return;
    }

    try {
      let activeSession = session;
      if (!activeSession || activeSession.status === "COMPLETED" || activeSession.status === "CANCELLED") {
        activeSession = await initResumableUpload(
          selectedFile.name,
          selectedFile.size,
          selectedFile.type || "application/octet-stream",
          CHUNK_SIZE
        );
        setSession(activeSession);
      } else {
        activeSession = await fetchUploadSession(activeSession.upload_id);
        setSession(activeSession);
      }

      await startParallelUploadLoop(selectedFile, activeSession);
    } catch (err: any) {
      const msg = err.message || "Failed to initialize upload session";
      if (msg.includes("401") || msg.toLowerCase().includes("unauthorized") || msg.toLowerCase().includes("authentication required")) {
        setErrorMsg("Authentication required: Your session may have expired. Please sign in.");
        setAuthModalOpen(true);
      } else {
        setErrorMsg(msg);
      }
    }
  };

  const handlePause = () => {
    pausedRef.current = true;
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    setIsPaused(true);
    setIsUploading(false);
    setActiveWorkers([]);
  };

  const handleResume = async () => {
    if (!selectedFile || !session) return;
    try {
      const refreshed = await fetchUploadSession(session.upload_id);
      setSession(refreshed);
      setFailedChunks({});
      await startParallelUploadLoop(selectedFile, refreshed);
    } catch (err: any) {
      setErrorMsg(`Resume failed: ${err.message || err}`);
    }
  };

  const handleRetryFailedChunks = async () => {
    if (!selectedFile || !session) return;
    setFailedChunks({});
    setErrorMsg(null);
    try {
      const refreshed = await fetchUploadSession(session.upload_id);
      setSession(refreshed);
      await startParallelUploadLoop(selectedFile, refreshed);
    } catch (err: any) {
      setErrorMsg(`Retry failed: ${err.message || err}`);
    }
  };

  const handleCancel = async () => {
    if (!window.confirm("Are you sure you want to cancel this upload? Partially stored chunks will be cleared from storage nodes.")) {
      return;
    }

    cancelledRef.current = true;
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    setIsUploading(false);
    setIsPaused(false);
    setIsVerifying(false);
    setActiveWorkers([]);
    setFailedChunks({});
    localStorage.removeItem(STORAGE_KEY);
    setPendingResumption(null);

    if (session) {
      try {
        await cancelResumableUpload(session.upload_id);
      } catch {
        // ignore
      }
    }

    setSession(null);
    setCompletedIndices([]);
    setErrorMsg("Upload session was cancelled and partially stored chunks were cleared.");
  };

  const handleReset = () => {
    setSelectedFile(null);
    setSession(null);
    setCompletedFileId(null);
    setVerifiedChecksum(null);
    setErrorMsg(null);
    setActionFeedback(null);
    setIsUploading(false);
    setIsPaused(false);
    setIsVerifying(false);
    setFailedChunks({});
    setActiveWorkers([]);
    setCompletedIndices([]);
    setUploadSpeed(0);
    setEtaSeconds(0);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleDeleteCompleted = async () => {
    if (!completedFileId) return;
    const filename = session?.filename || selectedFile?.name || "this file";
    if (
      !window.confirm(
        `Are you sure you want to delete "${filename}"? All chunks across storage nodes will be permanently removed.`
      )
    ) {
      return;
    }

    setIsDeleting(true);
    setActionFeedback(null);

    try {
      await deleteFile(completedFileId);
      queryClient.invalidateQueries({ queryKey: ["files"] });
      queryClient.invalidateQueries({ queryKey: ["nodes-stats"] });
      queryClient.invalidateQueries({ queryKey: ["nodes"] });
      queryClient.invalidateQueries({ queryKey: ["system/activity"] });

      setActionFeedback({
        type: "success",
        message: `File "${filename}" was successfully deleted and its chunks were purged.`,
      });
      setCompletedFileId(null);
      setSelectedFile(null);
      setSession(null);
      setVerifiedChecksum(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    } catch (err: any) {
      setActionFeedback({
        type: "error",
        message: err.message || "Failed to delete file from storage pool.",
      });
    } finally {
      setIsDeleting(false);
    }
  };

  const handleDownloadCompleted = () => {
    if (!completedFileId) return;
    const filename = session?.filename || selectedFile?.name || "download";
    downloadFile(completedFileId, filename);
  };

  const totalChunks = session?.total_chunks || (selectedFile ? Math.ceil(selectedFile.size / CHUNK_SIZE) : 0);
  const completedCount = completedIndices.length;
  const progressPercent = totalChunks > 0 ? Math.min(100, Math.round((completedCount / totalChunks) * 100)) : 0;
  const hasFailedChunks = Object.keys(failedChunks).length > 0;

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Title */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2.5">
          <UploadCloud className="h-6 w-6 text-indigo-600" />
          Upload file
        </h1>
        <p className="text-xs text-gray-500 mt-0.5">
          High-performance distributed chunk streaming with 2 MB chunks, 3-worker concurrency, per-chunk retry, and persistent resumption.
        </p>
      </div>

      {/* Zero Storage Nodes Connected Restriction Banner (only after confirmed response) */}
      {hasConfirmedZeroNodes && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/90 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs shadow-xs text-amber-950">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
              <CloudOff className="h-5 w-5 shrink-0" />
            </div>
            <div>
              <div className="font-bold text-sm text-amber-900">
                Storage Nodes Required Before Uploading
              </div>
              <p className="text-amber-800 mt-0.5 leading-relaxed">
                CloudDump stores file chunks entirely across connected Google Drive accounts. You currently have <strong className="font-semibold">{nodeCount} connected drives</strong> ({onlineNodes} online). Please connect at least one Google Drive account in Storage Nodes before uploading files.
              </p>
            </div>
          </div>
          <Link
            href="/nodes"
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700 transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <Plus className="h-4 w-4" />
            Connect Drive Node
          </Link>
        </div>
      )}

      {/* Persistent Resumption Banner (Found in localStorage on page refresh/return) */}
      {pendingResumption && !selectedFile && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50/80 p-4 text-xs text-indigo-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-600">
              <RotateCcw className="h-5 w-5" />
            </div>
            <div>
              <div className="font-bold text-sm text-indigo-900">
                Incomplete Upload Found ({Math.round(pendingResumption.session.progress_percent)}% completed)
              </div>
              <p className="text-indigo-800 mt-0.5 leading-relaxed">
                <strong>{pendingResumption.saved.filename}</strong> ({formatBytes(pendingResumption.saved.size)}) was interrupted with {pendingResumption.session.completed_count} of {pendingResumption.session.total_chunks} chunks stored on server. Select or drop this file to resume immediately without losing progress.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
            <Button
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              className="h-8 px-3 text-xs bg-indigo-600 hover:bg-indigo-700 text-white font-semibold shadow-xs"
            >
              Select File to Resume
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                localStorage.removeItem(STORAGE_KEY);
                setPendingResumption(null);
              }}
              className="h-8 px-2 text-xs text-gray-500 hover:text-slate-900"
            >
              Dismiss
            </Button>
          </div>
        </div>
      )}

      {/* Authentication Banner when unauthenticated */}
      {!isAuthenticated && !authLoading && (
        <div className="rounded-xl border border-indigo-100 bg-indigo-50/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs shadow-xs">
          <div className="flex items-center gap-2.5 text-indigo-950">
            <ShieldCheck className="h-5 w-5 text-indigo-600 shrink-0" />
            <div>
              <span className="font-semibold block sm:inline">Authentication Required: </span>
              <span>Sign in to initialize resumable upload sessions and distribute chunks across storage nodes.</span>
            </div>
          </div>
          <Button
            size="sm"
            onClick={() => setAuthModalOpen(true)}
            className="h-8 px-3 text-xs bg-slate-900 hover:bg-slate-800 text-white shrink-0 self-start sm:self-auto flex items-center gap-1.5 shadow-xs"
          >
            <LogIn className="h-3.5 w-3.5" />
            Log In / Register
          </Button>
        </div>
      )}

      {/* Feedback Banner */}
      {actionFeedback && !completedFileId && (
        <div
          className={`rounded-xl p-3.5 text-xs flex items-center justify-between gap-2 shadow-xs ${
            actionFeedback.type === "success"
              ? "border border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border border-rose-200 bg-rose-50 text-rose-900"
          }`}
        >
          <div className="flex items-center gap-2">
            {actionFeedback.type === "success" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            )}
            <span>{actionFeedback.message}</span>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setActionFeedback(null)}
            className="h-6 px-1.5 text-xs text-gray-500 hover:text-slate-900"
          >
            Dismiss
          </Button>
        </div>
      )}

      <div className="rounded-xl border border-gray-200/80 bg-white p-6 shadow-xs space-y-6">
        {/* Verification in Progress State */}
        {isVerifying ? (
          <div className="text-center py-12 space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 border border-indigo-200 text-indigo-600">
              <Loader2 className="h-8 w-8 animate-spin" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900">Verifying Final Hash & Integrity</h3>
              <p className="text-xs text-gray-500 mt-1 max-w-md mx-auto">
                All {totalChunks} chunks have reached your storage nodes. Validating composite SHA-256 integrity hash before marking file as READY...
              </p>
            </div>
          </div>
        ) : completedFileId ? (
          /* Success State */
          <div className="text-center py-8 space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900">Upload Completed & Verified!</h3>
              <p className="text-xs text-gray-500 mt-1 max-w-md mx-auto">
                File <span className="text-slate-900 font-semibold">{session?.filename || selectedFile?.name}</span> (
                {formatBytes(session?.total_size || selectedFile?.size || 0)}) was successfully chunked into{" "}
                {totalChunks} chunks and distributed across storage nodes.
              </p>
              {verifiedChecksum && (
                <div className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-1 text-[11px] font-mono text-emerald-800">
                  <Check className="h-3 w-3 text-emerald-600" />
                  <span>SHA-256 Verified: {verifiedChecksum.substring(0, 16)}...</span>
                </div>
              )}
            </div>

            {actionFeedback && (
              <div
                className={`mx-auto max-w-md rounded-xl p-3 text-xs flex items-center justify-center gap-2 shadow-xs ${
                  actionFeedback.type === "success"
                    ? "border border-emerald-200 bg-emerald-50 text-emerald-900"
                    : "border border-rose-200 bg-rose-50 text-rose-900"
                }`}
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>{actionFeedback.message}</span>
              </div>
            )}

            <div className="pt-4 flex flex-wrap items-center justify-center gap-2.5">
              <Button variant="outline" onClick={handleReset} className="flex items-center gap-1.5 text-xs">
                <RotateCcw className="h-3.5 w-3.5" />
                Upload Another File
              </Button>
              <Button
                variant="outline"
                onClick={handleDownloadCompleted}
                className="flex items-center gap-1.5 text-xs"
              >
                <Download className="h-3.5 w-3.5 text-indigo-600" />
                Download
              </Button>
              <Link
                href={`/files/${completedFileId}`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-slate-800 transition-colors"
              >
                View File Chunks <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/files"
                className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-xs hover:bg-gray-50 transition-colors"
              >
                Go to File Manager
              </Link>
              <Button
                variant="destructive"
                onClick={handleDeleteCompleted}
                disabled={isDeleting}
                className="flex items-center gap-1.5 text-xs shadow-xs"
                title="Delete file and permanently remove all chunks"
              >
                {isDeleting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Trash2 className="h-3.5 w-3.5" />
                )}
                {isDeleting ? "Deleting..." : "Delete File"}
              </Button>
            </div>
          </div>
        ) : (
          <>
            {/* Loading State while verifying connected storage nodes */}
            {!selectedFile && (poolLoading || (!poolStats && !poolError)) && (
              <div className="relative flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-gray-200 bg-gray-50/50 p-12 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-indigo-600 border border-gray-200 shadow-2xs mb-3">
                  <Loader2 className="h-6 w-6 animate-spin" />
                </div>
                <div className="text-sm font-semibold text-slate-800 mb-1">
                  Checking connected storage nodes…
                </div>
                <p className="text-xs text-gray-500 max-w-sm leading-relaxed">
                  Verifying your active Google Drive pool capacity before preparing uploads.
                </p>
              </div>
            )}

            {/* Error State if node check failed */}
            {!selectedFile && poolError && !poolStats && (
              <div className="relative flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-rose-200 bg-rose-50/40 p-12 text-center">
                <AlertCircle className="h-8 w-8 text-rose-500 mb-3" />
                <div className="text-sm font-bold text-slate-800 mb-1">
                  Unable to verify storage nodes
                </div>
                <p className="text-xs text-gray-500 max-w-sm leading-relaxed mb-4">
                  Could not reach the backend to check connected Google Drive nodes.
                </p>
                <Button variant="outline" size="sm" onClick={() => refetchPool()} className="text-xs">
                  Retry
                </Button>
              </div>
            )}

            {/* Locked Dropzone when confirmed 0 online storage nodes */}
            {!selectedFile && hasConfirmedZeroNodes && (
              <div className="relative flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-gray-200 bg-gray-50/70 p-12 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-gray-400 border border-gray-200 shadow-2xs mb-3">
                  <CloudOff className="h-6 w-6 text-amber-500" />
                </div>

                <div className="text-sm font-bold text-slate-800 mb-1">
                  Uploads are locked — No Storage Nodes Connected
                </div>
                <p className="text-xs text-gray-500 max-w-sm leading-relaxed">
                  Distributed chunk streaming requires at least one active Google Drive storage node. Connect a Google Drive account to activate upload sessions.
                </p>

                <Link
                  href="/nodes"
                  className="mt-5 inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 text-white shadow-xs h-9 px-4 text-xs font-semibold hover:bg-indigo-700 transition-colors whitespace-nowrap"
                >
                  <Plus className="h-4 w-4" />
                  Connect Google Drive Node
                </Link>
              </div>
            )}

            {/* Upload Guardrails Summary Bar */}
            {hasConnectedDrives && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div className="rounded-lg border border-gray-200/80 bg-gray-50/70 p-3">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                    Max File Size
                  </div>
                  <div className="font-mono font-semibold text-slate-900 mt-0.5">
                    Up to {formatBytes(freePoolBytes)}
                  </div>
                  <div className="text-[11px] text-gray-500">2 MB resumable chunks</div>
                </div>

                <div className="rounded-lg border border-gray-200/80 bg-gray-50/70 p-3">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                    Allowed File Types
                  </div>
                  <div className="font-semibold text-slate-900 mt-0.5">All file types</div>
                  <div className="text-[11px] text-gray-500">Video, docs, archives, binary</div>
                </div>

                <div className="rounded-lg border border-gray-200/80 bg-gray-50/70 p-3">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                    Remaining Free Space
                  </div>
                  <div className="font-mono font-semibold text-emerald-700 mt-0.5">
                    {formatBytes(freePoolBytes)}
                  </div>
                  <div className="text-[11px] text-gray-500">
                    Across {onlineNodes} online {onlineNodes === 1 ? "node" : "nodes"}
                  </div>
                </div>

                <div className="rounded-lg border border-gray-200/80 bg-gray-50/70 p-3">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                    Destination Node
                  </div>
                  {onlineNodeList.length <= 1 ? (
                    <>
                      <div
                        className="font-semibold text-slate-900 mt-0.5 truncate"
                        title={onlineNodeList[0]?.account_email || onlineNodeList[0]?.name}
                      >
                        {onlineNodeList[0]?.account_email || onlineNodeList[0]?.name || "Drive Node"}
                      </div>
                      <div className="text-[11px] text-gray-500">Single active target</div>
                    </>
                  ) : (
                    <>
                      <select
                        value={selectedDestNodeId}
                        onChange={(e) => setSelectedDestNodeId(e.target.value)}
                        className="mt-1 w-full rounded border border-gray-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                        aria-label="Destination storage node"
                      >
                        <option value="auto">Auto-balance ({onlineNodeList.length} nodes)</option>
                        {onlineNodeList.map((n) => (
                          <option key={n.id} value={n.id}>
                            {n.account_email || n.name} ({formatBytes(n.drive_free_bytes ?? n.available_capacity)} free)
                          </option>
                        ))}
                      </select>
                      <div className="text-[10px] text-gray-500 mt-0.5">Capacity-aware placement</div>
                    </>
                  )}
                </div>
              </div>
            )}

            {/* Active Dropzone when storage nodes are online */}
            {!selectedFile && hasConnectedDrives && (
              <div
                onDragEnter={handleDrag}
                onDragOver={handleDrag}
                onDragLeave={handleDrag}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`relative flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-12 text-center transition-all cursor-pointer ${
                  dragActive
                    ? "border-indigo-500 bg-indigo-50/50 scale-[0.99]"
                    : "border-gray-200 bg-gray-50/50 hover:border-indigo-400 hover:bg-indigo-50/20"
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files && e.target.files[0]) {
                      handleSelectFile(e.target.files[0]);
                    }
                  }}
                />

                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-indigo-600 border border-gray-200 shadow-xs mb-3">
                  <UploadCloud className="h-6 w-6" />
                </div>

                <div className="text-sm font-semibold text-slate-900 mb-1">
                  Choose a file or drag & drop it here
                </div>
                <p className="text-xs text-gray-500 max-w-sm">
                  Resumable 2 MB chunks with 3-worker concurrency. Refreshing or network drops resume from the last completed chunk without starting over.
                </p>

                <div className="mt-4 inline-flex items-center justify-center rounded-lg bg-white text-slate-800 border border-gray-200 shadow-xs h-8 px-3 text-xs font-medium pointer-events-none">
                  Select File
                </div>
              </div>
            )}

            {/* Selected File Card */}
            {selectedFile && !isUploading && !isPaused && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-gray-200 bg-gray-50/60 p-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white border border-gray-200 shadow-xs text-indigo-600 shrink-0">
                    <FileText className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-slate-900">{selectedFile.name}</div>
                    <div className="text-xs text-gray-500">
                      {formatBytes(selectedFile.size)} · {selectedFile.type || "application/octet-stream"} ·{" "}
                      {totalChunks} chunks (2 MB each)
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
                  <Button variant="ghost" size="sm" onClick={handleReset} className="text-xs">
                    Change
                  </Button>
                  <Button
                    size="sm"
                    disabled={!hasConnectedDrives}
                    onClick={handleStartUpload}
                    className="flex items-center gap-1.5 text-xs bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shadow-xs"
                    title={!hasConnectedDrives ? "Connect at least one Google Drive account first" : undefined}
                  >
                    <UploadCloud className="h-4 w-4" />
                    {completedCount > 0 ? `Resume Upload (${completedCount}/${totalChunks})` : "Start Resumable Upload"}
                  </Button>
                </div>
              </div>
            )}

            {/* Live Upload Progress Panel */}
            {(isUploading || isPaused) && (
              <div className="rounded-xl border border-gray-200 bg-gray-50/50 p-5 space-y-4 shadow-xs">
                {/* Header with Title and Percent */}
                <div className="flex items-center justify-between text-sm">
                  <div className="flex items-center gap-2">
                    {isPaused ? (
                      <Badge variant="warning" className="flex items-center gap-1">
                        <Pause className="h-3 w-3" /> Paused
                      </Badge>
                    ) : (
                      <div className="flex items-center gap-2">
                        <UploadCloud className="h-4 w-4 text-indigo-600 animate-pulse" />
                        <span className="font-semibold text-slate-900 text-xs">
                          Uploading: Chunk {completedCount + 1} of {totalChunks}
                        </span>
                      </div>
                    )}
                  </div>
                  <span className="font-mono text-indigo-600 font-bold text-xs">{progressPercent}%</span>
                </div>

                {/* Progress Bar */}
                <Progress value={progressPercent} className="h-2.5" />

                {/* Live Real-Time Telemetry Bar (Chunk x/y, Speed, ETA) */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 py-2 px-3 rounded-lg bg-white border border-gray-200 text-xs text-slate-700">
                  <div className="flex items-center gap-1.5">
                    <Layers className="h-3.5 w-3.5 text-indigo-500 shrink-0" />
                    <span>
                      <strong className="font-semibold text-slate-900">{completedCount}</strong> of{" "}
                      <strong className="font-semibold text-slate-900">{totalChunks}</strong> chunks
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Zap className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                    <span>
                      Speed:{" "}
                      <strong className="font-semibold text-slate-900">
                        {uploadSpeed > 0 ? `${formatBytes(uploadSpeed)}/s` : "Calculating..."}
                      </strong>
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                    <span>
                      ETA:{" "}
                      <strong className="font-semibold text-slate-900">
                        {isPaused ? "Paused" : formatETA(etaSeconds)}
                      </strong>
                    </span>
                  </div>
                </div>

                {/* Active Parallel Workers Badges (Max 3) */}
                {isUploading && activeWorkers.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-gray-500 pt-1">
                    <span className="text-[11px] font-medium text-gray-400">Parallel Workers (3 max):</span>
                    {activeWorkers.map((idx) => {
                      const retryAttempt = retryingChunks[idx];
                      return (
                        <span
                          key={idx}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 border border-indigo-200 text-indigo-700 font-mono text-[11px] animate-pulse"
                        >
                          <Loader2 className="h-3 w-3 animate-spin text-indigo-500" />
                          <span>Chunk #{idx + 1}</span>
                          {retryAttempt && retryAttempt > 1 && (
                            <span className="text-amber-600 font-semibold">(retry {retryAttempt}/3)</span>
                          )}
                        </span>
                      );
                    })}
                  </div>
                )}

                {/* Footer Controls: Pause / Resume / Cancel */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-gray-500 pt-2 border-t border-gray-200/70">
                  <span className="text-[11px]">
                    {formatBytes(completedCount * CHUNK_SIZE)} of {formatBytes(selectedFile?.size || 0)} stored
                  </span>

                  <div className="flex items-center gap-2">
                    {hasFailedChunks && (
                      <Button
                        size="sm"
                        onClick={handleRetryFailedChunks}
                        className="h-7 px-2.5 text-xs flex items-center gap-1 bg-amber-600 hover:bg-amber-700 text-white font-medium"
                      >
                        <RotateCcw className="h-3 w-3" /> Retry Failed Chunks
                      </Button>
                    )}

                    {isUploading ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={handlePause}
                        className="h-7 px-3 text-xs flex items-center gap-1"
                      >
                        <Pause className="h-3 w-3" /> Pause
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        onClick={handleResume}
                        className="h-7 px-3 text-xs flex items-center gap-1 bg-indigo-600 hover:bg-indigo-700 text-white"
                      >
                        <Play className="h-3 w-3" /> Resume
                      </Button>
                    )}

                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={handleCancel}
                      className="h-7 px-3 text-xs flex items-center gap-1"
                    >
                      <XCircle className="h-3 w-3" /> Cancel
                    </Button>
                  </div>
                </div>

                {/* Visual Chunk Grid Map */}
                {totalChunks > 0 && totalChunks <= 120 && (
                  <div className="pt-2 border-t border-gray-200/80">
                    <div className="text-[11px] font-mono text-gray-500 mb-1.5 flex items-center justify-between">
                      <div className="flex items-center gap-1">
                        <Layers className="h-3 w-3 text-indigo-600" />
                        <span>Chunk Grid Map ({completedCount}/{totalChunks}):</span>
                      </div>
                      <span className="text-[10px] text-gray-400">Green: Stored · Blue: Active · Red: Retried</span>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {Array.from({ length: totalChunks }).map((_, idx) => {
                        const isCompleted = completedIndices.includes(idx);
                        const isActive = activeWorkers.includes(idx);
                        const isFailed = failedChunks[idx] !== undefined;

                        let bg = "bg-gray-100 text-gray-500 border border-gray-200";
                        if (isCompleted) bg = "bg-emerald-600 text-white border-transparent";
                        else if (isActive) bg = "bg-indigo-600 text-white font-bold animate-pulse border-transparent";
                        else if (isFailed) bg = "bg-rose-500 text-white border-transparent";

                        return (
                          <span
                            key={idx}
                            title={`Chunk #${idx + 1}: ${
                              isCompleted ? "Completed" : isActive ? "Uploading (parallel worker)" : isFailed ? "Failed" : "Pending"
                            }`}
                            className={`h-5 w-6 rounded text-[10px] flex items-center justify-center font-mono ${bg}`}
                          >
                            {idx + 1}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Error Box */}
            {errorMsg && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-xs">
                <div className="flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 mt-0.5" />
                  <span className="leading-relaxed">{errorMsg}</span>
                </div>
                {session && !isUploading && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={hasFailedChunks ? handleRetryFailedChunks : handleResume}
                    className="h-7 px-2.5 text-xs flex items-center gap-1 border-rose-300 bg-white text-rose-900 hover:bg-rose-50 shrink-0 self-start sm:self-auto"
                  >
                    <RotateCcw className="h-3 w-3" /> {hasFailedChunks ? "Retry Failed Chunks" : "Resume"}
                  </Button>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* Recent Uploads & Active Queue */}
      {((uploadSessions && uploadSessions.length > 0) || (recentFiles && recentFiles.length > 0)) && (
        <div className="rounded-xl border border-gray-200/80 bg-white p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Recent Uploads &amp; Queue</h2>
              <p className="text-xs text-gray-500">Active resumable sessions and recently completed files</p>
            </div>
            <Link href="/files" className="text-xs font-medium text-indigo-600 hover:text-indigo-800">
              View all in My Files →
            </Link>
          </div>

          <div className="divide-y divide-gray-100">
            {(uploadSessions || [])
              .filter((s) => s.status !== "COMPLETED")
              .slice(0, 3)
              .map((s) => (
                <div key={s.upload_id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 truncate">{s.filename}</div>
                    <div className="text-[11px] text-gray-500 font-mono">
                      {formatBytes(s.total_size)} · {s.completed_count}/{s.total_chunks} chunks ({Math.round(s.progress_percent)}%)
                    </div>
                  </div>
                  <Badge variant={s.status === "FAILED" ? "destructive" : "warning"}>{s.status}</Badge>
                </div>
              ))}

            {(recentFiles || []).slice(0, 5).map((f) => (
              <div key={f.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <Link
                    href={`/files/${f.id}`}
                    className="font-medium text-slate-900 hover:text-indigo-600 hover:underline truncate block"
                  >
                    {f.filename}
                  </Link>
                  <div className="text-[11px] text-gray-400 font-mono">
                    {formatBytes(f.size)} · {f.total_chunks} {f.total_chunks === 1 ? "chunk" : "chunks"}
                  </div>
                </div>
                <Badge
                  variant={
                    f.status === "COMPLETED"
                      ? "success"
                      : f.status === "UPLOADING"
                      ? "warning"
                      : "destructive"
                  }
                >
                  {f.status}
                </Badge>
              </div>
            ))}
          </div>
        </div>
      )}

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        defaultMode="login"
      />
    </div>
  );
}
