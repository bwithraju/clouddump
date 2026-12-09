"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  FolderOpen,
  Download,
  Trash2,
  UploadCloud,
  Search,
  AlertCircle,
  RefreshCw,
  CheckCircle2,
  FileText,
  FileCode,
  Image as ImageIcon,
  Film,
  Archive,
  List as ListIcon,
  LayoutGrid,
  Loader2,
  ArrowRight,
  Cloud,
  CloudOff,
  Plus,
  Pin,
} from "lucide-react";
import { useFiles, useDeleteFile } from "@/hooks/use-files";
import { usePoolStats } from "@/hooks/use-nodes";
import { useQuickAccess, usePinQuickAccess, useUnpinQuickAccess } from "@/hooks/use-quick-access";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button, getButtonClassName } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatBytes, formatCount, formatDate } from "@/lib/utils";
import { DownloadButton } from "@/components/download-button";

function FileManagerContent() {
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q") || "";

  const { data: files, isLoading, isError, refetch } = useFiles();
  const { data: poolStats, isLoading: poolLoading } = usePoolStats();
  const { data: quickAccess } = useQuickAccess();
  const pinMutation = usePinQuickAccess();
  const unpinMutation = useUnpinQuickAccess();
  const deleteMutation = useDeleteFile();

  const pinnedIds = React.useMemo(
    () => new Set(quickAccess?.file_ids || []),
    [quickAccess]
  );

  const toggleQuickAccess = (fileId: string, filename: string) => {
    if (pinnedIds.has(fileId)) {
      unpinMutation.mutate(fileId);
      setSuccessMsg(`Removed "${filename}" from Quick Access.`);
    } else {
      pinMutation.mutate(fileId);
      setSuccessMsg(`Pinned "${filename}" to Quick Access.`);
    }
    setTimeout(() => setSuccessMsg(null), 3500);
  };

  const isPoolConfirmed = !poolLoading && Boolean(poolStats);
  const onlineNodes = poolStats?.online_nodes ?? 0;
  const hasOnlineNodes = isPoolConfirmed && onlineNodes > 0;
  const hasConfirmedZeroNodes = isPoolConfirmed && onlineNodes === 0;
  const [searchQuery, setSearchQuery] = React.useState(initialQuery);
  const [deletingId, setDeletingId] = React.useState<string | null>(null);
  const [successMsg, setSuccessMsg] = React.useState<string | null>(null);
  const [viewMode, setViewMode] = React.useState<"list" | "grid">("list");

  React.useEffect(() => {
    if (initialQuery) {
      setSearchQuery(initialQuery);
    }
  }, [initialQuery]);

  const filteredFiles = React.useMemo(() => {
    if (!files) return [];
    if (!searchQuery.trim()) return files;
    const q = searchQuery.toLowerCase();
    return files.filter((f) => f.filename.toLowerCase().includes(q));
  }, [files, searchQuery]);

  const getFileIcon = (filename: string) => {
    const ext = filename.split(".").pop()?.toLowerCase();
    if (["pdf"].includes(ext || "")) return <FileText className="h-5 w-5 text-rose-500" />;
    if (["png", "jpg", "jpeg", "webp", "svg"].includes(ext || "")) return <ImageIcon className="h-5 w-5 text-emerald-500" />;
    if (["mp4", "mov", "mkv", "webm"].includes(ext || "")) return <Film className="h-5 w-5 text-purple-500" />;
    if (["zip", "tar", "gz", "rar"].includes(ext || "")) return <Archive className="h-5 w-5 text-amber-500" />;
    if (["js", "ts", "tsx", "go", "json", "py", "html"].includes(ext || "")) return <FileCode className="h-5 w-5 text-indigo-500" />;
    return <FileText className="h-5 w-5 text-blue-500" />;
  };

  const handleDelete = async (id: string, filename: string) => {
    if (!confirm(`Are you sure you want to permanently delete "${filename}" and all its distributed chunks?`)) {
      return;
    }

    try {
      setDeletingId(id);
      await deleteMutation.mutateAsync(id);
      setSuccessMsg(`Deleted "${filename}" successfully.`);
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err: any) {
      alert(`Failed to delete file: ${err.message || err}`);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2.5">
            <FolderOpen className="h-6 w-6 text-indigo-600" />
            My files
          </h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Browse, inspect distributed chunks, and manage all files stored across the pool.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            className="text-xs flex items-center gap-1.5 text-gray-600 hover:text-slate-900 whitespace-nowrap shrink-0"
          >
            <RefreshCw className="h-3.5 w-3.5 shrink-0" />
            Refresh
          </Button>
          <Link
            href={!isPoolConfirmed || hasOnlineNodes ? "/upload" : "/nodes"}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold shadow-xs transition-colors whitespace-nowrap shrink-0 ${
              !isPoolConfirmed || hasOnlineNodes
                ? "bg-slate-900 text-white hover:bg-slate-800"
                : "bg-indigo-600 text-white hover:bg-indigo-700"
            }`}
          >
            {!isPoolConfirmed ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                Upload file
              </>
            ) : hasOnlineNodes ? (
              <>
                <UploadCloud className="h-4 w-4 shrink-0" />
                Upload file
              </>
            ) : (
              <>
                <Cloud className="h-4 w-4 shrink-0" />
                Connect Drive to Upload
              </>
            )}
          </Link>
        </div>
      </div>

      {/* Storage Node Restriction Warning Banner */}
      {hasConfirmedZeroNodes && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-4 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-amber-900 shadow-xs">
          <div className="flex items-center gap-2.5">
            <CloudOff className="h-5 w-5 text-amber-600 shrink-0" />
            <div>
              <span className="font-semibold block sm:inline">Storage Nodes Required: </span>
              <span>
                Uploads are currently disabled because 0 storage nodes are connected. Connect at least one Google Drive account to activate chunk distribution.
              </span>
            </div>
          </div>
          <Link
            href="/nodes"
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-amber-700 transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <Plus className="h-3.5 w-3.5 shrink-0" />
            Connect Drive Node
          </Link>
        </div>
      )}

      {/* Active File Deletion Progress Banner */}
      {(() => {
        const activeDeleting = (files || []).filter(
          (f) => f.status === "DELETING" || deletingId === f.id
        );
        if (activeDeleting.length === 0) return null;
        return (
          <div className="rounded-xl border border-amber-200 bg-amber-50/90 p-4 space-y-3 shadow-xs">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-900">
              <Loader2 className="h-4 w-4 animate-spin text-amber-600 shrink-0" />
              <span>
                {`Deleting ${activeDeleting.length} ${activeDeleting.length === 1 ? "file" : "files"} from storage pool…`}
              </span>
            </div>
            <div className="space-y-2.5">
              {activeDeleting.map((df) => {
                const deletedChunks = df.deletion_progress?.deleted_chunks ?? 0;
                const totalChunks = df.deletion_progress?.total_chunks ?? df.total_chunks ?? 0;
                const pct =
                  df.deletion_progress?.percent ??
                  (totalChunks > 0 ? Math.round((deletedChunks / totalChunks) * 100) : 0);
                return (
                  <div key={df.id} className="rounded-lg border border-amber-200/80 bg-white/80 p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-900 truncate">{df.filename}</span>
                      <span className="font-mono text-[11px] font-semibold text-amber-800 shrink-0">
                        {totalChunks > 0
                          ? `Purging ${deletedChunks}/${totalChunks} chunks (${pct}%)`
                          : "Purging chunks…"}
                      </span>
                    </div>
                    <Progress value={pct} className="h-2 bg-amber-100" />
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}

      {/* Success Notification */}
      {successMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-3.5 text-xs text-emerald-900 flex items-center gap-2 shadow-xs">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Controls Bar: Search & View Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input
            type="text"
            placeholder="Filter files by name..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-lg border border-gray-200 bg-white pl-9 pr-4 py-2 text-xs text-slate-900 placeholder:text-gray-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/15 shadow-xs transition-all"
          />
        </div>

        <div className="flex items-center gap-3">
          {isLoading || !files ? (
            <span className="inline-flex items-center gap-1.5 text-xs text-gray-400 font-medium" aria-busy="true">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-500" />
              <span>Loading files…</span>
            </span>
          ) : (
            <span className="text-xs text-gray-500 font-medium">
              {`${filteredFiles.length} of ${formatCount(files.length, "file", "files")}`}
            </span>
          )}

          <div className="flex rounded-lg border border-gray-200 bg-white p-0.5 shadow-xs text-xs">
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={`flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition-colors ${
                viewMode === "list"
                  ? "bg-gray-100 text-slate-900 font-semibold"
                  : "text-gray-500 hover:text-slate-900"
              }`}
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
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span>Grid</span>
            </button>
          </div>
        </div>
      </div>

      {/* Files Display */}
      {isLoading ? (
        <div className="rounded-xl border border-gray-200/80 bg-white p-16 text-center text-xs text-gray-400 shadow-xs">
          <Loader2 className="mx-auto h-6 w-6 text-indigo-600 animate-spin mb-2" />
          Loading files from repository...
        </div>
      ) : isError ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-12 text-center space-y-2 text-rose-700 shadow-xs">
          <AlertCircle className="mx-auto h-8 w-8 text-rose-500" />
          <div className="text-sm font-semibold">Failed to load files</div>
          <p className="text-xs text-gray-500">Ensure the backend server is active at localhost:8080.</p>
        </div>
      ) : filteredFiles.length === 0 ? (
        <div className="rounded-xl border border-gray-200/80 bg-white p-16 text-center space-y-3 shadow-xs">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gray-50 text-gray-400">
            <FolderOpen className="h-6 w-6" />
          </div>
          <div className="text-sm font-semibold text-slate-900">
            {searchQuery ? "No matching files" : "No files stored in pool yet"}
          </div>
          <p className="text-xs text-gray-500 max-w-sm mx-auto">
            {searchQuery
              ? "Try searching for a different file name."
              : "Upload a file to distribute chunks across your storage nodes."}
          </p>
          {!searchQuery && (
            <Link
              href={!isPoolConfirmed || hasOnlineNodes ? "/upload" : "/nodes"}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold shadow-xs transition-colors whitespace-nowrap ${
                !isPoolConfirmed || hasOnlineNodes
                  ? "bg-slate-900 text-white hover:bg-slate-800"
                  : "bg-indigo-600 text-white hover:bg-indigo-700"
              }`}
            >
              {!isPoolConfirmed || hasOnlineNodes ? (
                <>
                  <UploadCloud className="h-4 w-4 shrink-0" />
                  Upload Now
                </>
              ) : (
                <>
                  <Cloud className="h-4 w-4 shrink-0" />
                  Connect Drive to Upload
                </>
              )}
            </Link>
          )}
        </div>
      ) : viewMode === "list" ? (
        <div className="rounded-xl border border-gray-200/80 bg-white shadow-xs overflow-hidden">
          <Table className="w-full">
            <TableHeader>
              <TableRow className="border-b border-gray-100 bg-gray-50/50 text-[11px]">
                <TableHead className="px-2.5">File name</TableHead>
                <TableHead className="px-2.5 hidden 2xl:table-cell whitespace-nowrap">Date uploaded</TableHead>
                <TableHead className="px-2.5 whitespace-nowrap">Status &amp; Chunks</TableHead>
                <TableHead className="px-2.5 whitespace-nowrap">File size</TableHead>
                <TableHead className="px-2.5 text-right whitespace-nowrap">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredFiles.map((file) => (
                <TableRow key={file.id} className="hover:bg-gray-50/60 transition-colors">
                  <TableCell className="px-2.5 max-w-[180px] sm:max-w-[220px] xl:max-w-[260px]">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gray-50 border border-gray-100">
                        {getFileIcon(file.filename)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <Link
                          href={`/files/${file.id}`}
                          className="font-medium text-slate-900 hover:text-indigo-600 hover:underline truncate block text-xs sm:text-sm"
                          title={file.filename}
                        >
                          {file.filename}
                        </Link>
                        <span className="text-[10px] text-gray-400 font-mono truncate hidden xl:block" title={file.id}>
                          {file.id}
                        </span>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="px-2.5 text-xs text-gray-500 hidden 2xl:table-cell whitespace-nowrap">
                    {formatDate(file.created_at)}
                  </TableCell>
                  <TableCell className="px-2.5 whitespace-nowrap">
                    <div className="flex items-center gap-1.5 flex-nowrap">
                      {file.status === "DELETING" || deletingId === file.id ? (
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700 border border-amber-200 shrink-0">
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
                          <div className="w-20 hidden sm:block">
                            <Progress
                              value={file.deletion_progress?.percent ?? 0}
                              className="h-1.5 bg-amber-100"
                            />
                          </div>
                        </div>
                      ) : file.status === "DELETION_FAILED" ? (
                        <span
                          className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 border border-rose-200 cursor-help shrink-0"
                          title={file.error_message || "Deletion failed on one or more storage nodes"}
                        >
                          <AlertCircle className="h-3 w-3 text-rose-600 shrink-0" />
                          <span>Deletion Failed</span>
                        </span>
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
                          className="shrink-0"
                        >
                          {file.status}
                        </Badge>
                      )}
                      <span className="text-xs text-gray-400 font-mono shrink-0">
                        {`${file.total_chunks} ${file.total_chunks === 1 ? "chunk" : "chunks"}`}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-medium border whitespace-nowrap shrink-0 ${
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
                          ? "Partial"
                          : "No replicas"}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="px-2.5 text-xs font-medium text-slate-700 whitespace-nowrap">
                    {formatBytes(file.size)}
                  </TableCell>
                  <TableCell className="px-2.5 text-right whitespace-nowrap">
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        disabled={file.status === "DELETING"}
                        onClick={() => toggleQuickAccess(file.id, file.filename)}
                        title={
                          pinnedIds.has(file.id)
                            ? "Remove from Quick Access"
                            : "Pin to Quick Access"
                        }
                        className={`h-8 w-8 ${
                          pinnedIds.has(file.id)
                            ? "text-indigo-600 bg-indigo-50 hover:bg-indigo-100"
                            : "text-gray-400 hover:text-indigo-600 hover:bg-indigo-50"
                        }`}
                      >
                        <Pin className={`h-4 w-4 ${pinnedIds.has(file.id) ? "fill-indigo-600" : ""}`} />
                      </Button>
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
                        disabled={deletingId === file.id || file.status === "DELETING"}
                        onClick={() => handleDelete(file.id, file.filename)}
                        className={`h-8 w-8 ${
                          file.status === "DELETION_FAILED"
                            ? "text-rose-600 hover:bg-rose-100 bg-rose-50"
                            : "text-gray-400 hover:text-rose-600 hover:bg-rose-50"
                        }`}
                        title={
                          file.status === "DELETION_FAILED"
                            ? "Retry deletion"
                            : file.status === "DELETING"
                            ? "Deletion in progress..."
                            : "Delete file"
                        }
                      >
                        {deletingId === file.id || file.status === "DELETING" ? (
                          <Loader2 className="h-4 w-4 animate-spin text-rose-600" />
                        ) : (
                          <Trash2 className="h-4 w-4" />
                        )}
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        /* Grid View Mode */
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {filteredFiles.map((file) => (
            <div
              key={file.id}
              className="rounded-xl border border-gray-200/80 bg-white p-4 shadow-xs hover:border-gray-300 hover:shadow-sm transition-all flex flex-col justify-between group space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gray-50 border border-gray-100">
                  {getFileIcon(file.filename)}
                </div>
                {file.status === "DELETING" || deletingId === file.id ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700 border border-amber-200">
                    <Loader2 className="h-2.5 w-2.5 animate-spin text-amber-600 shrink-0" />
                    <span>
                      {file.deletion_progress
                        ? `${file.deletion_progress.percent}%`
                        : "Deleting"}
                    </span>
                  </span>
                ) : file.status === "DELETION_FAILED" ? (
                  <span
                    className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700 border border-rose-200"
                    title={file.error_message || "Deletion failed"}
                  >
                    <AlertCircle className="h-2.5 w-2.5 text-rose-600 shrink-0" />
                    <span>Failed</span>
                  </span>
                ) : (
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
                )}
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
                  <Button
                    variant="ghost"
                    size="icon"
                    disabled={file.status === "DELETING"}
                    onClick={() => toggleQuickAccess(file.id, file.filename)}
                    title={
                      pinnedIds.has(file.id)
                        ? "Remove from Quick Access"
                        : "Pin to Quick Access"
                    }
                    className={`h-7 w-7 ${
                      pinnedIds.has(file.id)
                        ? "text-indigo-600 bg-indigo-50 hover:bg-indigo-100"
                        : "text-gray-400 hover:text-indigo-600 hover:bg-indigo-50"
                    }`}
                  >
                    <Pin className={`h-3.5 w-3.5 ${pinnedIds.has(file.id) ? "fill-indigo-600" : ""}`} />
                  </Button>
                  <DownloadButton file={file} compact className="h-7 px-2" />
                  <Button
                    variant="ghost"
                    size="icon"
                    disabled={deletingId === file.id || file.status === "DELETING"}
                    onClick={() => handleDelete(file.id, file.filename)}
                    className={`h-7 w-7 ${
                      file.status === "DELETION_FAILED"
                        ? "text-rose-600 bg-rose-50 hover:bg-rose-100"
                        : "text-gray-400 hover:text-rose-600 hover:bg-rose-50"
                    }`}
                    title={
                      file.status === "DELETION_FAILED"
                        ? "Retry deletion"
                        : file.status === "DELETING"
                        ? "Deleting..."
                        : "Delete file"
                    }
                  >
                    {deletingId === file.id || file.status === "DELETING" ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-rose-600" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" />
                    )}
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function FileManagerPage() {
  return (
    <React.Suspense fallback={<div className="py-20 text-center text-xs text-gray-400">Loading file manager...</div>}>
      <FileManagerContent />
    </React.Suspense>
  );
}
