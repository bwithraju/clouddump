"use client";

import * as React from "react";
import {
  Download,
  Loader2,
  CheckCircle2,
  AlertCircle,
  X,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  Save,
  XCircle,
} from "lucide-react";
import { useDownloads } from "@/components/download-provider";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { formatBytes } from "@/lib/utils";

function formatSpeed(bps: number): string {
  if (!bps || bps <= 0) return "0 B/s";
  return `${formatBytes(bps)}/s`;
}

function formatEta(seconds: number | null): string {
  if (seconds === null || !isFinite(seconds) || seconds < 0) return "calculating…";
  if (seconds < 1) return "<1s";
  const mins = Math.floor(seconds / 60);
  const secs = Math.ceil(seconds % 60);
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    const remMins = mins % 60;
    return `${hrs}h ${remMins}m`;
  }
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

export function DownloadsPanel() {
  const {
    downloadsList,
    activeCount,
    cancelDownload,
    retryDownload,
    triggerManualSave,
    dismissDownload,
    clearCompleted,
  } = useDownloads();

  const [collapsed, setCollapsed] = React.useState(false);

  // Auto-expand when a new active download starts
  const prevActiveRef = React.useRef(0);
  React.useEffect(() => {
    if (activeCount > prevActiveRef.current) {
      setCollapsed(false);
    }
    prevActiveRef.current = activeCount;
  }, [activeCount]);

  if (downloadsList.length === 0) {
    return null;
  }

  const hasFinished = downloadsList.some(
    (d) => d.status === "completed" || d.status === "failed" || d.status === "cancelled"
  );

  return (
    <div
      className="fixed bottom-4 right-4 z-50 w-[calc(100vw-2rem)] max-w-md rounded-xl border border-gray-200/90 bg-white shadow-xl overflow-hidden"
      role="region"
      aria-label="Active Downloads"
    >
      {/* Persistent Panel Header */}
      <div className="flex items-center justify-between gap-2 bg-slate-900 px-3.5 py-2.5 text-white">
        <div className="flex items-center gap-2 min-w-0">
          {activeCount > 0 ? (
            <Loader2 className="h-4 w-4 animate-spin text-indigo-400 shrink-0" />
          ) : (
            <Download className="h-4 w-4 text-emerald-400 shrink-0" />
          )}
          <span className="text-xs font-semibold truncate">
            {activeCount > 0
              ? `Downloading ${activeCount} ${activeCount === 1 ? "file" : "files"}…`
              : "Downloads"}
          </span>
          <span className="rounded-full bg-white/15 px-1.5 py-0.5 text-[10px] font-mono">
            {downloadsList.length}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {hasFinished && (
            <button
              type="button"
              onClick={clearCompleted}
              className="rounded px-2 py-1 text-[11px] text-slate-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
            >
              Clear done
            </button>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="rounded p-1 text-slate-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
            title={collapsed ? "Expand downloads" : "Minimize downloads"}
            aria-label={collapsed ? "Expand downloads" : "Minimize downloads"}
          >
            {collapsed ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Downloads List */}
      {!collapsed && (
        <div className="max-h-80 overflow-y-auto divide-y divide-gray-100">
          {downloadsList.map((item) => {
            const isPreparing = item.status === "preparing";
            const isDownloading = item.status === "downloading";
            const isCompleted = item.status === "completed";
            const isFailed = item.status === "failed";
            const isCancelled = item.status === "cancelled";

            return (
              <div key={item.fileId} className="p-3.5 space-y-2 bg-white">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {isPreparing || isDownloading ? (
                      <Loader2 className="h-4 w-4 animate-spin text-indigo-600 shrink-0" />
                    ) : isCompleted ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    ) : isFailed ? (
                      <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
                    ) : (
                      <XCircle className="h-4 w-4 text-gray-400 shrink-0" />
                    )}
                    <span
                      className="text-xs font-semibold text-slate-900 truncate"
                      title={item.filename}
                    >
                      {item.filename}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {(isPreparing || isDownloading) && (
                      <button
                        type="button"
                        onClick={() => cancelDownload(item.fileId)}
                        className="rounded px-2 py-0.5 text-[11px] font-medium text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                        title="Cancel download"
                      >
                        Cancel
                      </button>
                    )}
                    {!isPreparing && !isDownloading && (
                      <button
                        type="button"
                        onClick={() => dismissDownload(item.fileId)}
                        className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600 transition-colors cursor-pointer"
                        title="Dismiss"
                        aria-label="Dismiss download"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Preparing state */}
                {isPreparing && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-indigo-700 font-medium">
                      <span>Preparing download…</span>
                      <span className="text-gray-400 font-mono">
                        {item.totalBytes > 0 ? formatBytes(item.totalBytes) : "Connecting"}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-indigo-100">
                      <div className="h-full w-1/3 rounded-full bg-indigo-600 animate-pulse" />
                    </div>
                  </div>
                )}

                {/* Downloading state */}
                {isDownloading && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-medium text-slate-700">
                        {`Assembling chunks ${item.assembledChunks}/${item.totalChunks}`}
                      </span>
                      <span className="font-mono font-semibold text-indigo-600">
                        {`${item.percent}%`}
                      </span>
                    </div>
                    <Progress value={item.percent} className="h-1.5" />
                    <div className="flex items-center justify-between text-[11px] text-gray-500 font-mono">
                      <span>
                        {`${formatBytes(item.loadedBytes)} / ${
                          item.totalBytes > 0 ? formatBytes(item.totalBytes) : "…"
                        }`}
                      </span>
                      <span>
                        {`${formatSpeed(item.speedBps)} · ETA ${formatEta(item.etaSeconds)}`}
                      </span>
                    </div>
                  </div>
                )}

                {/* Completed state */}
                {isCompleted && (
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <div className="text-[11px] text-emerald-700 font-medium">
                      Download complete · {formatBytes(item.totalBytes)}
                    </div>
                    {item.blobUrl && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => triggerManualSave(item.fileId)}
                        className="h-7 px-2.5 text-[11px] border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 hover:text-emerald-900 flex items-center gap-1"
                      >
                        <Save className="h-3 w-3 shrink-0" />
                        <span>Click to save file</span>
                      </Button>
                    )}
                  </div>
                )}

                {/* Failed state */}
                {isFailed && (
                  <div className="space-y-2 pt-0.5">
                    <p className="text-[11px] text-rose-600 leading-snug break-words">
                      {item.error || "Download failed"}
                    </p>
                    <div className="flex justify-end">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => retryDownload(item.fileId)}
                        className="h-7 px-2.5 text-[11px] border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 flex items-center gap-1"
                      >
                        <RotateCcw className="h-3 w-3 shrink-0" />
                        <span>Retry</span>
                      </Button>
                    </div>
                  </div>
                )}

                {/* Cancelled state */}
                {isCancelled && (
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <span className="text-[11px] text-gray-500">Download cancelled</span>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => retryDownload(item.fileId)}
                      className="h-7 px-2.5 text-[11px] flex items-center gap-1"
                    >
                      <RotateCcw className="h-3 w-3 shrink-0" />
                      <span>Retry</span>
                    </Button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
