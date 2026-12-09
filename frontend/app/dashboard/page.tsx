"use client";

import { useState } from "react";
import Link from "next/link";
import {
  UploadCloud,
  Download,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Activity,
  RefreshCw,
  Loader2,
  Trash2,
  Folder,
  FileText,
  FileCode,
  Image as ImageIcon,
  Film,
  Archive,
  MoreVertical,
  Filter,
  List as ListIcon,
  LayoutGrid,
  HardDrive,
  Server,
  Cloud,
  ArrowRight,
  ShieldAlert,
  Sparkles,
  Plus,
  Pin,
  X,
  RotateCcw,
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { usePoolStats } from "@/hooks/use-nodes";
import { useFiles } from "@/hooks/use-files";
import { useQuickAccess, usePinQuickAccess, useUnpinQuickAccess } from "@/hooks/use-quick-access";
import { useSystemActivity, useUploadSessions } from "@/hooks/use-system";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button, getButtonClassName } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatBytes, formatCount, formatDate, sortNodesDeterministically } from "@/lib/utils";
import { deleteFile } from "@/lib/api";
import { DownloadButton } from "@/components/download-button";
import { StorageBreakdownCards } from "@/components/storage-breakdown";

export default function DashboardPage() {
  const queryClient = useQueryClient();
  const { data: stats, isLoading: statsLoading, refetch: refetchStats } = usePoolStats();
  const { data: files, isLoading: filesLoading } = useFiles();
  const { data: quickAccess, isLoading: quickAccessLoading } = useQuickAccess();
  const pinMutation = usePinQuickAccess();
  const unpinMutation = useUnpinQuickAccess();
  const { data: activity, isLoading: activityLoading, refetch: refetchActivity } = useSystemActivity();
  const { data: uploadSessions } = useUploadSessions();

  // View state: List vs Grid
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");
  const [opFilter, setOpFilter] = useState<"ALL" | "UPLOADS" | "DELETIONS">("ALL");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [selectedFileIds, setSelectedFileIds] = useState<Record<string, boolean>>({});
  const [undoToast, setUndoToast] = useState<{ fileId: string; filename: string } | null>(null);
  const undoTimerRef = useState<{ current: ReturnType<typeof setTimeout> | null }>({ current: null })[0];

  const handleRemoveFromQuickAccess = (fileId: string, filename: string) => {
    unpinMutation.mutate(fileId);
    setUndoToast({ fileId, filename });
    if (undoTimerRef.current) {
      clearTimeout(undoTimerRef.current);
    }
    undoTimerRef.current = setTimeout(() => {
      setUndoToast(null);
    }, 5000);
  };

  const handleUndoRemove = () => {
    if (!undoToast) return;
    if (undoTimerRef.current) {
      clearTimeout(undoTimerRef.current);
    }
    pinMutation.mutate(undoToast.fileId);
    setUndoToast(null);
  };

  const totalCapacity = stats?.total_capacity || activity?.pool_stats?.total_capacity || 0;
  const usedCapacity = stats?.used_capacity || activity?.pool_stats?.used_capacity || 0;
  const freeCapacity = stats?.available_capacity || activity?.pool_stats?.available_capacity || Math.max(0, totalCapacity - usedCapacity);
  const usedPercent = totalCapacity > 0 ? Math.min(100, Math.round((usedCapacity / totalCapacity) * 100)) : 0;
  const isStatsConfirmed = !statsLoading && Boolean(stats || activity?.pool_stats);
  const nodeCount = stats?.node_count || activity?.pool_stats?.node_count || 0;
  const onlineNodes = stats?.online_nodes || activity?.pool_stats?.online_nodes || 0;
  const offlineNodes = stats?.offline_nodes || activity?.pool_stats?.offline_nodes || 0;

  const recentFiles = files ? [...files].slice(0, 8) : [];
  const activeUploads = uploadSessions
    ? uploadSessions.filter((s) => s.status === "UPLOADING" || s.status === "INITIALIZED")
    : [];

  const recentOps = activity?.recent_operations || [];
  const failedOps = activity?.failed_operations || [];

  // Helper to get matching file type icon & color
  const getFileIcon = (filename: string) => {
    const ext = filename.split(".").pop()?.toLowerCase();
    if (["pdf"].includes(ext || "")) return <FileText className="h-5 w-5 text-rose-500" />;
    if (["png", "jpg", "jpeg", "webp", "svg"].includes(ext || "")) return <ImageIcon className="h-5 w-5 text-emerald-500" />;
    if (["mp4", "mov", "mkv", "webm"].includes(ext || "")) return <Film className="h-5 w-5 text-purple-500" />;
    if (["zip", "tar", "gz", "rar"].includes(ext || "")) return <Archive className="h-5 w-5 text-amber-500" />;
    if (["js", "ts", "tsx", "go", "json", "py", "html"].includes(ext || "")) return <FileCode className="h-5 w-5 text-indigo-500" />;
    return <FileText className="h-5 w-5 text-blue-500" />;
  };

  const handleDelete = async (fileId: string, filename: string) => {
    if (
      !window.confirm(
        `Are you sure you want to delete "${filename}"? All stored chunks across distributed nodes will be permanently removed.`
      )
    ) {
      return;
    }

    setDeletingId(fileId);
    try {
      await deleteFile(fileId);
      queryClient.invalidateQueries({ queryKey: ["files"] });
      queryClient.invalidateQueries({ queryKey: ["nodes-stats"] });
      queryClient.invalidateQueries({ queryKey: ["nodes"] });
      queryClient.invalidateQueries({ queryKey: ["system/activity"] });
    } catch (err: any) {
      alert(`Failed to delete file: ${err.message || err}`);
    } finally {
      setDeletingId(null);
    }
  };

  const toggleSelectAll = (checked: boolean) => {
    const next: Record<string, boolean> = {};
    if (checked) {
      recentFiles.forEach((f) => {
        next[f.id] = true;
      });
    }
    setSelectedFileIds(next);
  };

  const toggleSelectOne = (id: string) => {
    setSelectedFileIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const isAllSelected = recentFiles.length > 0 && recentFiles.every((f) => selectedFileIds[f.id]);

  return (
    <div className="space-y-7">
      {/* 1. Header with Title & "+ Upload file" Button (Matching BacCloud Reference) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Dashboard</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Overview of your distributed cloud storage, active nodes, and recent files.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              refetchStats();
              refetchActivity();
            }}
            className="text-xs flex items-center gap-1.5 text-gray-600 hover:text-slate-900"
            title="Refresh pool telemetry"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
          <Link
            href={!isStatsConfirmed || onlineNodes > 0 ? "/upload" : "/nodes"}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            title={
              !isStatsConfirmed
                ? "Checking storage nodes…"
                : onlineNodes > 0
                ? "Upload file"
                : "Connect at least one Google Drive account first to upload files"
            }
          >
            {!isStatsConfirmed ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                <span>Upload file</span>
              </>
            ) : onlineNodes > 0 ? (
              <>
                <UploadCloud className="h-4 w-4 shrink-0" />
                <span>Upload file</span>
              </>
            ) : (
              <>
                <Plus className="h-4 w-4 shrink-0" />
                <span>Connect Drive to Upload</span>
              </>
            )}
          </Link>
        </div>
      </div>

      {/* 2. Soft Purple BacCloud-Style Notice Banner */}
      <div className="rounded-xl border border-indigo-100 bg-indigo-50/70 p-3.5 px-4 text-xs text-indigo-950 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-xs">
        <div className="flex items-center gap-2.5">
          <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-200 text-indigo-800 font-bold text-[11px]">
            !
          </div>
          <div>
            {!isStatsConfirmed ? (
              <span className="inline-flex items-center gap-1.5">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600" />
                <span>Checking connected Google Drive nodes and pool health…</span>
              </span>
            ) : onlineNodes === 0 ? (
              <span>
                Attention: <strong className="font-semibold">No storage nodes connected</strong>. Connect at least one Google Drive account in Storage Nodes before uploading files.
              </span>
            ) : offlineNodes > 0 ? (
              <span>
                Attention: <strong className="font-semibold">{offlineNodes} storage {offlineNodes === 1 ? "node is" : "nodes are"} offline</strong>.{" "}
                {onlineNodes >= 2
                  ? "Multi-node failover is active."
                  : "Only 1 node online — connect another node for replication."}
              </span>
            ) : onlineNodes === 1 ? (
              <span>
                <strong className="font-semibold">Single node — no replication yet.</strong> Connect another Google Drive node for redundant chunk replication.
              </span>
            ) : (
              <span>
                All <strong className="font-semibold">{formatCount(onlineNodes, "storage node", "storage nodes")}</strong> are healthy and online.{" "}
                {files?.some((f) => (f.replica_count ?? 0) > 0)
                  ? "Distributed chunk replication is active."
                  : "Multi-node chunk replication is ready for new uploads."}
              </span>
            )}
          </div>
        </div>
        <Link
          href="/nodes"
          className="text-indigo-700 hover:text-indigo-900 font-semibold underline underline-offset-2 shrink-0 text-xs"
        >
          {isStatsConfirmed && onlineNodes === 0 ? "Connect storage node →" : "View storage nodes →"}
        </Link>
      </div>

      {/* 3. Separated Pool Usage & Personal Drive Usage */}
      <StorageBreakdownCards stats={stats} isLoading={statsLoading} />

      {/* 4. "Quick access" Section (User-Pinned Files Only) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-slate-900">Quick access</h2>
            {quickAccess?.files && quickAccess.files.length > 0 && (
              <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 border border-indigo-100">
                {quickAccess.files.length} pinned
              </span>
            )}
          </div>
          <Link
            href="/files"
            className="text-xs font-medium text-indigo-600 hover:text-indigo-800"
          >
            Manage in My Files →
          </Link>
        </div>

        {/* 5-second Undo Toast */}
        {undoToast && (
          <div className="rounded-xl border border-slate-200 bg-slate-900 text-white px-4 py-2.5 text-xs flex items-center justify-between gap-3 shadow-md">
            <span className="truncate">
              Removed <strong className="font-semibold">{undoToast.filename}</strong> from Quick Access (file remains in My Files).
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleUndoRemove}
                className="inline-flex items-center gap-1 rounded-md bg-indigo-500 hover:bg-indigo-400 px-2.5 py-1 text-xs font-semibold text-white transition-colors cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                Undo
              </button>
              <button
                type="button"
                onClick={() => setUndoToast(null)}
                className="rounded p-1 text-slate-400 hover:text-white transition-colors cursor-pointer"
                aria-label="Dismiss notification"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {quickAccessLoading ? (
          <div className="rounded-xl border border-gray-200/80 bg-white p-6 text-center text-xs text-gray-400">
            Loading Quick Access…
          </div>
        ) : !quickAccess?.files || quickAccess.files.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-200 bg-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gray-50 border border-gray-100 text-gray-400">
                <Pin className="h-5 w-5" />
              </div>
              <p className="text-xs text-gray-600 font-medium">
                No files in Quick Access — pin a file from My Files to add it here
              </p>
            </div>
            <Link
              href="/files"
              className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-gray-50 transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
            >
              Browse My Files →
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {quickAccess.files.map((file) => (
              <div
                key={file.id}
                className="rounded-xl border border-gray-200/80 bg-white p-4 shadow-xs hover:border-gray-300 hover:shadow-sm transition-all flex flex-col justify-between group space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gray-50 border border-gray-100 shrink-0">
                    {getFileIcon(file.filename)}
                  </div>
                  <div className="flex items-center gap-1">
                    <DownloadButton file={file} compact className="h-7 px-2" />
                    <button
                      type="button"
                      onClick={() => handleRemoveFromQuickAccess(file.id, file.filename)}
                      className="rounded-lg p-1.5 text-gray-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                      title="Remove from Quick Access"
                      aria-label={`Remove ${file.filename} from Quick Access`}
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                <div>
                  <Link
                    href={`/files/${file.id}`}
                    className="font-semibold text-sm text-slate-900 hover:text-indigo-600 truncate block"
                    title={file.filename}
                  >
                    {file.filename}
                  </Link>
                  <div className="text-xs text-gray-400 mt-0.5">
                    {formatBytes(file.size)} • {file.total_chunks} {file.total_chunks === 1 ? "chunk" : "chunks"}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 4b. Storage Nodes & Shortcuts */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">Storage nodes</h2>
          <Link
            href="/nodes"
            className="text-xs font-medium text-indigo-600 hover:text-indigo-800"
          >
            See all nodes →
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {!isStatsConfirmed ? (
            [0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="rounded-xl border border-gray-200/80 bg-white p-4 shadow-xs space-y-4 animate-pulse"
              >
                <div className="h-10 w-10 rounded-xl bg-gray-100" />
                <div className="space-y-1.5">
                  <div className="h-3.5 w-32 rounded bg-gray-200" />
                  <div className="h-2.5 w-24 rounded bg-gray-100" />
                </div>
              </div>
            ))
          ) : (() => {
            const rawNodes = sortNodesDeterministically(stats?.nodes || []);
            const cards = [];

            // 1. Add connected Google Drive nodes first
            for (let i = 0; i < rawNodes.length && cards.length < 4; i++) {
              const node = rawNodes[i];
              const colorClasses = [
                { bg: "bg-blue-50 text-blue-600" },
                { bg: "bg-indigo-50 text-indigo-600" },
                { bg: "bg-purple-50 text-purple-600" },
                { bg: "bg-teal-50 text-teal-600" },
              ][i % 4];

              cards.push(
                <div
                  key={node.id}
                  className="rounded-xl border border-gray-200/80 bg-white p-4 shadow-xs hover:border-gray-300 hover:shadow-sm transition-all flex flex-col justify-between group"
                >
                  <div className="flex items-center justify-between mb-4">
                    <div
                      className={`flex h-10 w-10 items-center justify-center rounded-xl ${colorClasses.bg} group-hover:scale-105 transition-transform`}
                    >
                      <Cloud className="h-5 w-5" />
                    </div>
                    <Link
                      href="/nodes"
                      className="text-gray-400 hover:text-slate-700 p-1"
                      title="Node settings"
                    >
                      <MoreVertical className="h-4 w-4" />
                    </Link>
                  </div>
                  <div>
                    <div
                      className="font-semibold text-sm text-slate-900 truncate"
                      title={node.account_email || node.name}
                    >
                      {node.account_email || node.name}
                    </div>
                    <div className="text-xs text-gray-400 mt-0.5 flex items-center gap-1.5">
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          node.status === "ONLINE" ? "bg-emerald-500" : "bg-rose-500"
                        }`}
                      />
                      <span>
                        {formatBytes(node.used_capacity)} • {node.chunks_count ?? 0} chunks
                      </span>
                    </div>
                  </div>
                </div>
              );
            }

            // 2. If room, add "+ Add Google Drive Node" card
            if (cards.length < 4) {
              cards.push(
                <Link
                  key="add-drive-node"
                  href="/nodes"
                  className="rounded-xl border border-dashed border-gray-200 bg-gray-50/50 p-4 hover:border-indigo-300 hover:bg-indigo-50/30 transition-all flex flex-col justify-between group cursor-pointer"
                >
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white border border-gray-200/80 text-slate-600 group-hover:border-indigo-200 group-hover:text-indigo-600 transition-colors">
                      <Plus className="h-5 w-5" />
                    </div>
                    <span className="text-[11px] font-semibold text-indigo-600 group-hover:underline">
                      Connect →
                    </span>
                  </div>
                  <div>
                    <div className="font-semibold text-sm text-slate-900">
                      {rawNodes.length === 0 ? "Connect Google Drive" : "Add Another Drive"}
                    </div>
                    <div className="text-xs text-gray-400 mt-0.5">
                      {rawNodes.length === 0
                        ? "Add storage node to begin"
                        : "Expand multi-drive pool"}
                    </div>
                  </div>
                </Link>
              );
            }

            // 3. If room, add Upload Center shortcut
            if (cards.length < 4) {
              cards.push(
                <Link
                  key="upload-center"
                  href="/upload"
                  className="rounded-xl border border-gray-200/80 bg-white p-4 shadow-xs hover:border-gray-300 hover:shadow-sm transition-all flex flex-col justify-between group"
                >
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 group-hover:scale-105 transition-transform">
                      <UploadCloud className="h-5 w-5 text-indigo-600" />
                    </div>
                    <span className="text-gray-400 group-hover:text-slate-700 p-1">
                      <MoreVertical className="h-4 w-4" />
                    </span>
                  </div>
                  <div>
                    <div className="font-semibold text-sm text-slate-900">Upload Center</div>
                    <div className="text-xs text-gray-400 mt-0.5">Distributed chunk upload</div>
                  </div>
                </Link>
              );
            }

            return cards;
          })()}
        </div>
      </div>

      {/* 5. Live Upload / Download Progress Trackers */}
      {activeUploads.length > 0 && (
        <div className="rounded-xl border border-indigo-100 bg-white p-4 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Loader2 className="h-4 w-4 text-indigo-600 animate-spin" />
              <span className="text-xs font-semibold text-slate-900">Active Chunk Upload</span>
            </div>
            <Link href="/upload" className="text-xs text-indigo-600 font-medium hover:underline">
              Upload center →
            </Link>
          </div>
          {activeUploads.map((session) => (
            <div key={session.upload_id} className="space-y-1.5">
              <div className="flex justify-between text-xs text-slate-700">
                <span className="font-medium truncate max-w-md">{session.filename}</span>
                <span className="font-mono text-indigo-600">{session.progress_percent}%</span>
              </div>
              <Progress value={session.progress_percent} className="h-2" />
              <div className="flex justify-between text-[11px] text-gray-400">
                <span>Chunks: {session.completed_count} / {session.total_chunks}</span>
                <span>{formatBytes(session.total_size)}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 6. "All documents" Section (Matching BacCloud Reference Table) */}
      <div className="space-y-3">
        {/* Section Header Controls */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-base font-bold text-slate-900">All documents</h2>
          <div className="flex items-center gap-2">
            <Link
              href="/files"
              className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-gray-50 transition-colors shadow-xs"
            >
              <Filter className="h-3.5 w-3.5 text-gray-500" />
              <span>Filter</span>
            </Link>

            <div className="flex rounded-lg border border-gray-200 bg-white p-0.5 shadow-xs text-xs">
              <button
                type="button"
                onClick={() => setViewMode("list")}
                className={`flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition-colors ${
                  viewMode === "list"
                    ? "bg-gray-100 text-slate-900 font-semibold"
                    : "text-gray-500 hover:text-slate-900"
                }`}
                title="List view"
              >
                <ListIcon className="h-3.5 w-3.5" />
                <span>List</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                className={`flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition-colors ${
                  viewMode === "grid"
                    ? "bg-gray-100 text-slate-900 font-semibold"
                    : "text-gray-500 hover:text-slate-900"
                }`}
                title="Grid view"
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span>Grid</span>
              </button>
            </div>
          </div>
        </div>

        {/* Files Content: Table or Grid */}
        {filesLoading ? (
          <div className="rounded-xl border border-gray-200/80 bg-white p-12 text-center text-xs text-gray-400">
            <Loader2 className="mx-auto h-6 w-6 text-indigo-600 animate-spin mb-2" />
            Loading distributed files...
          </div>
        ) : recentFiles.length === 0 ? (
          <div className="rounded-xl border border-gray-200/80 bg-white p-12 text-center space-y-3">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gray-50 text-gray-400">
              <Folder className="h-6 w-6" />
            </div>
            <div className="text-sm font-semibold text-slate-900">No documents yet</div>
            <p className="text-xs text-gray-500 max-w-sm mx-auto">
              Upload your first document to distribute chunks across your storage nodes.
            </p>
            <Link
              href="/upload"
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-slate-800 transition-colors"
            >
              <UploadCloud className="h-4 w-4" />
              Upload Now
            </Link>
          </div>
        ) : viewMode === "list" ? (
          <div className="rounded-xl border border-gray-200/80 bg-white shadow-xs overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow className="border-b border-gray-100 bg-gray-50/50">
                  <TableHead className="w-10">
                    <input
                      type="checkbox"
                      checked={isAllSelected}
                      onChange={(e) => toggleSelectAll(e.target.checked)}
                      className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500 h-3.5 w-3.5"
                    />
                  </TableHead>
                  <TableHead className="px-3">File name</TableHead>
                  <TableHead className="px-3 hidden md:table-cell whitespace-nowrap">Date uploaded</TableHead>
                  <TableHead className="px-3 whitespace-nowrap">Status & Chunks</TableHead>
                  <TableHead className="px-3 whitespace-nowrap">File size</TableHead>
                  <TableHead className="px-3 text-right sticky right-0 z-10 bg-gray-50/95 backdrop-blur-xs shadow-[-8px_0_12px_-8px_rgba(0,0,0,0.08)]">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recentFiles.map((file) => {
                  const isSelected = !!selectedFileIds[file.id];
                  return (
                    <TableRow key={file.id} className="hover:bg-gray-50/60 transition-colors">
                      <TableCell className="w-10">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectOne(file.id)}
                          className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500 h-3.5 w-3.5"
                        />
                      </TableCell>
                      <TableCell className="px-3 max-w-[180px] sm:max-w-[240px] lg:max-w-[300px]">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gray-50 border border-gray-100">
                            {getFileIcon(file.filename)}
                          </div>
                          <div className="min-w-0 flex-1">
                            <Link
                              href={`/files/${file.id}`}
                              className="font-medium text-slate-900 hover:text-indigo-600 hover:underline truncate block text-sm"
                              title={file.filename}
                            >
                              {file.filename}
                            </Link>
                            <span className="text-[11px] text-gray-400 font-mono truncate block" title={file.id}>
                              {file.id.slice(0, 16)}...
                            </span>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="px-3 text-xs text-gray-500 hidden md:table-cell whitespace-nowrap">
                        {formatDate(file.created_at)}
                      </TableCell>
                      <TableCell className="px-3 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          {file.status === "DELETING" || deletingId === file.id ? (
                            <div className="flex items-center gap-2">
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700 border border-amber-200">
                                <Loader2 className="h-3 w-3 animate-spin text-amber-600 shrink-0" />
                                <span>
                                  {(() => {
                                    const d = file.deletion_progress?.deleted_chunks ?? 0;
                                    const t = file.deletion_progress?.total_chunks ?? file.total_chunks ?? 0;
                                    const p = file.deletion_progress?.percent ?? 0;
                                    return t > 0 ? `Deleting ${d}/${t} (${p}%)` : "Deleting...";
                                  })()}
                                </span>
                              </span>
                              <div className="w-16 hidden sm:block">
                                <Progress
                                  value={file.deletion_progress?.percent ?? 0}
                                  className="h-1.5 bg-amber-100"
                                />
                              </div>
                            </div>
                          ) : (
                            <Badge
                              variant={
                                file.status === "COMPLETED"
                                  ? "success"
                                  : file.status === "UPLOADING"
                                  ? "warning"
                                  : file.status === "DEGRADED"
                                  ? "warning"
                                  : "destructive"
                              }
                            >
                              {file.status}
                            </Badge>
                          )}
                          <span className="text-xs text-gray-400 font-mono">
                            {`${file.total_chunks} ${file.total_chunks === 1 ? "chunk" : "chunks"}`}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-medium border ${
                              file.replication_status === "REPLICATED"
                                ? "bg-indigo-50 text-indigo-700 border-indigo-200"
                                : file.replication_status === "PARTIAL"
                                ? "bg-amber-50 text-amber-700 border-amber-200"
                                : "bg-gray-50 text-gray-500 border-gray-200"
                            }`}
                            title={
                              file.replication_status === "REPLICATED"
                                ? `${file.replica_count} replica chunk(s) stored across secondary nodes`
                                : file.replication_status === "PARTIAL"
                                ? "Some chunks have replicas; others are single-copy"
                                : "No replicas — stored on a single node"
                            }
                          >
                            {file.replication_status === "REPLICATED"
                              ? "Replicated"
                              : file.replication_status === "PARTIAL"
                              ? "Partial replicas"
                              : "No replicas"}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="px-3 text-xs font-medium text-slate-700 whitespace-nowrap">
                        {formatBytes(file.size)}
                      </TableCell>
                      <TableCell className="px-3 text-right sticky right-0 z-10 bg-white/95 backdrop-blur-xs shadow-[-8px_0_12px_-8px_rgba(0,0,0,0.08)]">
                        <div className="flex items-center justify-end gap-1">
                          <DownloadButton file={file} compact />
                          <Link
                            href={`/files/${file.id}`}
                            className={getButtonClassName("ghost", "sm", "h-8 px-2 text-xs text-gray-600 hover:text-slate-900")}
                          >
                            Details
                          </Link>
                          <Button
                            variant="ghost"
                            size="icon"
                            disabled={deletingId === file.id}
                            onClick={() => handleDelete(file.id, file.filename)}
                            className="h-8 w-8 text-gray-400 hover:text-rose-600 hover:bg-rose-50"
                            title="Delete file"
                          >
                            {deletingId === file.id ? (
                              <Loader2 className="h-4 w-4 animate-spin text-rose-600" />
                            ) : (
                              <Trash2 className="h-4 w-4" />
                            )}
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        ) : (
          /* Grid View Mode */
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {recentFiles.map((file) => (
              <div
                key={file.id}
                className="rounded-xl border border-gray-200/80 bg-white p-4 shadow-xs hover:border-gray-300 hover:shadow-sm transition-all flex flex-col justify-between group space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gray-50 border border-gray-100">
                    {getFileIcon(file.filename)}
                  </div>
                  <Badge
                    variant={
                      file.status === "COMPLETED"
                        ? "success"
                        : file.status === "UPLOADING"
                        ? "warning"
                        : "destructive"
                    }
                  >
                    {file.status}
                  </Badge>
                </div>
                <div>
                  <Link
                    href={`/files/${file.id}`}
                    className="font-semibold text-sm text-slate-900 hover:text-indigo-600 truncate block"
                  >
                    {file.filename}
                  </Link>
                  <div className="flex items-center justify-between text-xs text-gray-400 mt-1">
                    <span>{formatBytes(file.size)}</span>
                    <span>{`${file.total_chunks} ${file.total_chunks === 1 ? "chunk" : "chunks"}`}</span>
                  </div>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-gray-100 text-xs">
                  <span className="text-[11px] text-gray-400">{formatDate(file.created_at)}</span>
                  <div className="flex items-center gap-1">
                    <DownloadButton file={file} compact className="h-7 px-2" />
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleDelete(file.id, file.filename)}
                      className="h-7 w-7 text-gray-400 hover:text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 7. Bottom Grid: Recent System Operations & Diagnostics Log */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2">
        {/* Recent Operations */}
        <div className="rounded-xl border border-gray-200/80 bg-white p-5 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Recent Operations</h3>
              <p className="text-xs text-gray-500">Chunk distribution, deletions, and background tasks</p>
            </div>
            <div className="flex items-center gap-1 rounded-lg border border-gray-200 bg-gray-50 p-0.5 text-[11px]">
              {(
                [
                  { id: "ALL", label: "All", count: recentOps.length },
                  {
                    id: "UPLOADS",
                    label: "Uploads",
                    count: recentOps.filter((op) => op.type === "UPLOAD").length,
                  },
                  {
                    id: "DELETIONS",
                    label: "Deletions",
                    count: recentOps.filter((op) => op.type.includes("DELETE")).length,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setOpFilter(tab.id)}
                  className={`rounded-md px-2 py-1 font-medium transition-colors cursor-pointer ${
                    opFilter === tab.id
                      ? "bg-white text-slate-900 shadow-2xs font-semibold"
                      : "text-gray-500 hover:text-slate-900"
                  }`}
                >
                  {`${tab.label} (${tab.count})`}
                </button>
              ))}
            </div>
          </div>

          {(() => {
            const filteredOps =
              opFilter === "UPLOADS"
                ? recentOps.filter((op) => op.type === "UPLOAD")
                : opFilter === "DELETIONS"
                ? recentOps.filter((op) => op.type.includes("DELETE"))
                : recentOps;

            if (activityLoading) {
              return <div className="py-6 text-center text-xs text-gray-400">Loading operations...</div>;
            }
            if (filteredOps.length === 0) {
              return (
                <div className="py-6 text-center text-xs text-gray-400">
                  {opFilter === "DELETIONS"
                    ? "No deletions yet"
                    : opFilter === "UPLOADS"
                    ? "No uploads yet"
                    : "No recent operations recorded."}
                </div>
              );
            }

            return (
              <div className="divide-y divide-gray-100 max-h-60 overflow-y-auto pr-1 text-xs">
                {filteredOps.slice(0, 8).map((op) => (
                  <div key={op.id} className="py-2.5 flex items-center justify-between">
                    <div className="min-w-0 pr-3">
                      <div className="font-medium text-slate-800 truncate flex items-center gap-1.5">
                        <span
                          className={`font-mono text-[10px] font-semibold uppercase ${
                            op.type.includes("DELETE") ? "text-rose-600" : "text-indigo-600"
                          }`}
                        >
                          [{op.type}]
                        </span>
                        <span className="truncate">{op.entity}</span>
                      </div>
                      <div className="text-[11px] text-gray-400 truncate">{op.details}</div>
                    </div>
                    <div className="text-right shrink-0">
                      <Badge
                        variant={
                          op.status === "SUCCESS"
                            ? "success"
                            : op.status === "FAILED"
                            ? "destructive"
                            : "warning"
                        }
                        className="text-[10px]"
                      >
                        {op.status}
                      </Badge>
                      <div className="text-[10px] text-gray-400 font-mono mt-0.5">{formatDate(op.timestamp)}</div>
                    </div>
                  </div>
                ))}
              </div>
            );
          })()}
        </div>

        {/* Diagnostics & Node Health Status */}
        <div className="rounded-xl border border-gray-200/80 bg-white p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between border-b border-gray-100 pb-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Diagnostics & Failover</h3>
              <p className="text-xs text-gray-500">Node health checks and failed chunk retries</p>
            </div>
            <Badge variant={failedOps.length > 0 ? "destructive" : "success"} className="text-[10px]">
              {failedOps.length === 0 ? "All Healthy" : `${failedOps.length} alerts`}
            </Badge>
          </div>

          {failedOps.length === 0 ? (
            <div className="py-8 text-center space-y-2">
              <CheckCircle2 className="mx-auto h-7 w-7 text-emerald-500" />
              <div className="text-xs font-semibold text-slate-900">System Fully Operational</div>
              <p className="text-xs text-gray-500 max-w-xs mx-auto">
                All storage nodes are connected with 0 degraded files and 0 chunk write errors.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-gray-100 max-h-60 overflow-y-auto pr-1 text-xs">
              {failedOps.map((f) => (
                <div key={f.id} className="py-2.5 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-medium text-rose-700 flex items-center gap-1.5 truncate">
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                      <span className="font-mono text-[10px]">[{f.type}]</span>
                      <span className="truncate">{f.entity}</span>
                    </div>
                    <div className="text-[11px] text-gray-500 mt-0.5">{f.reason}</div>
                  </div>
                  <Badge variant={f.severity === "HIGH" ? "destructive" : "warning"} className="text-[10px]">
                    {f.severity}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
