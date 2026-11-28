"use client";

import * as React from "react";
import { Download, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useDownloads } from "@/components/download-provider";

interface DownloadButtonProps {
  file: {
    id: string;
    filename: string;
    size?: number;
    total_chunks?: number;
    chunk_size?: number;
    status?: string;
  };
  compact?: boolean;
  className?: string;
}

export function DownloadButton({ file, compact = false, className = "" }: DownloadButtonProps) {
  const { getDownload, startDownload } = useDownloads();
  const dl = getDownload(file.id);

  const isPreparing = dl?.status === "preparing";
  const isDownloading = dl?.status === "downloading";
  const isActive = isPreparing || isDownloading;
  const isDeleting = file.status === "DELETING";
  const isNotReady =
    file.status !== undefined &&
    file.status !== "COMPLETED" &&
    file.status !== "DEGRADED";

  const handleClick = () => {
    if (isActive || isDeleting) return;
    void startDownload({
      fileId: file.id,
      filename: file.filename,
      size: file.size,
      totalChunks: file.total_chunks,
      chunkSize: file.chunk_size,
    });
  };

  if (isActive) {
    return (
      <Button
        variant={compact ? "ghost" : "default"}
        size={compact ? "sm" : "default"}
        disabled
        title={isPreparing ? "Preparing download…" : `Downloading (${dl?.percent ?? 0}%)`}
        className={
          compact
            ? `h-8 px-2.5 text-xs text-indigo-700 bg-indigo-50/90 inline-flex items-center gap-1.5 whitespace-nowrap ${className}`
            : `flex items-center gap-2 bg-slate-900 text-white shadow-xs opacity-80 whitespace-nowrap ${className}`
        }
      >
        <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
        <span>
          {isPreparing
            ? "Preparing download…"
            : dl && dl.percent > 0
            ? `Downloading ${dl.percent}%`
            : "Downloading…"}
        </span>
      </Button>
    );
  }

  if (compact) {
    return (
      <Button
        variant="ghost"
        size="icon"
        onClick={handleClick}
        disabled={isDeleting}
        title={isDeleting ? "File is being deleted" : "Download file"}
        className={`h-8 w-8 text-gray-500 hover:text-slate-900 disabled:opacity-40 ${className}`}
      >
        <Download className="h-4 w-4" />
      </Button>
    );
  }

  return (
    <Button
      onClick={handleClick}
      disabled={isNotReady || isDeleting}
      className={`flex items-center gap-2 bg-slate-900 hover:bg-slate-800 text-white shadow-xs disabled:opacity-40 ${className}`}
      title={
        file.status === "DEGRADED"
          ? "File is degraded: node offline"
          : isDeleting
          ? "File is being deleted"
          : "Download File"
      }
    >
      <Download className="h-4 w-4" />
      Download File
    </Button>
  );
}
