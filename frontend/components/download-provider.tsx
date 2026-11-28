"use client";

import * as React from "react";
import {
  DownloadState,
  downloadFileWithProgress,
  triggerBlobDownload,
} from "@/lib/api";

export interface StartDownloadParams {
  fileId: string;
  filename: string;
  size?: number;
  totalChunks?: number;
  chunkSize?: number;
}

interface DownloadContextValue {
  downloads: Record<string, DownloadState>;
  downloadsList: DownloadState[];
  activeCount: number;
  getDownload: (fileId: string) => DownloadState | undefined;
  startDownload: (params: StartDownloadParams) => Promise<void>;
  cancelDownload: (fileId: string) => void;
  retryDownload: (fileId: string) => void;
  triggerManualSave: (fileId: string) => void;
  dismissDownload: (fileId: string) => void;
  clearCompleted: () => void;
}

const DownloadContext = React.createContext<DownloadContextValue | null>(null);

export function DownloadProvider({ children }: { children: React.ReactNode }) {
  const [downloads, setDownloads] = React.useState<Record<string, DownloadState>>({});
  const downloadsRef = React.useRef(downloads);
  downloadsRef.current = downloads;

  const abortControllersRef = React.useRef<Map<string, AbortController>>(new Map());

  // Clean up any remaining object URLs on unmount
  React.useEffect(() => {
    return () => {
      abortControllersRef.current.forEach((ctrl) => ctrl.abort());
      abortControllersRef.current.clear();
      Object.values(downloadsRef.current).forEach((d) => {
        if (d.blobUrl) {
          URL.revokeObjectURL(d.blobUrl);
        }
      });
    };
  }, []);

  const startDownload = React.useCallback(async (params: StartDownloadParams) => {
    const { fileId, filename, size = 0, totalChunks = 1, chunkSize = 2 * 1024 * 1024 } = params;

    const existing = downloadsRef.current[fileId];
    if (existing && (existing.status === "preparing" || existing.status === "downloading")) {
      return;
    }

    if (existing?.blobUrl) {
      URL.revokeObjectURL(existing.blobUrl);
    }

    const controller = new AbortController();
    abortControllersRef.current.set(fileId, controller);

    const initialState: DownloadState = {
      fileId,
      filename,
      status: "preparing",
      loadedBytes: 0,
      totalBytes: size,
      percent: 0,
      assembledChunks: 0,
      totalChunks: totalChunks > 0 ? totalChunks : 1,
      chunkSize: chunkSize > 0 ? chunkSize : 2 * 1024 * 1024,
      speedBps: 0,
      etaSeconds: null,
      startedAt: Date.now(),
    };

    setDownloads((prev) => ({
      ...prev,
      [fileId]: initialState,
    }));

    try {
      const result = await downloadFileWithProgress(fileId, filename, {
        expectedTotalBytes: size,
        expectedTotalChunks: totalChunks,
        expectedChunkSize: chunkSize,
        signal: controller.signal,
        onProgress: (info) => {
          setDownloads((prev) => {
            const current = prev[fileId];
            if (!current || current.status === "cancelled") return prev;
            return {
              ...prev,
              [fileId]: {
                ...current,
                status: "downloading",
                loadedBytes: info.loadedBytes,
                totalBytes: info.totalBytes,
                percent: info.percent,
                assembledChunks: info.assembledChunks,
                totalChunks: info.totalChunks,
                chunkSize: info.chunkSize,
                speedBps: info.speedBps,
                etaSeconds: info.etaSeconds,
              },
            };
          });
        },
      });

      abortControllersRef.current.delete(fileId);

      setDownloads((prev) => {
        const current = prev[fileId];
        if (!current) {
          URL.revokeObjectURL(result.blobUrl);
          return prev;
        }
        const finalTotal = result.totalBytes || current.totalBytes;
        return {
          ...prev,
          [fileId]: {
            ...current,
            status: "completed",
            loadedBytes: finalTotal,
            totalBytes: finalTotal,
            percent: 100,
            assembledChunks: current.totalChunks,
            speedBps: 0,
            etaSeconds: 0,
            blobUrl: result.blobUrl,
            autoSaved: result.autoSaved,
            error: undefined,
          },
        };
      });
    } catch (err: any) {
      abortControllersRef.current.delete(fileId);
      const isAborted = controller.signal.aborted || err?.name === "AbortError";

      setDownloads((prev) => {
        const current = prev[fileId];
        if (!current) return prev;
        if (isAborted) {
          return {
            ...prev,
            [fileId]: {
              ...current,
              status: "cancelled",
              speedBps: 0,
              etaSeconds: null,
              error: undefined,
            },
          };
        }
        return {
          ...prev,
          [fileId]: {
            ...current,
            status: "failed",
            speedBps: 0,
            etaSeconds: null,
            error: err?.message || "Download failed",
          },
        };
      });
    }
  }, []);

  const cancelDownload = React.useCallback((fileId: string) => {
    const controller = abortControllersRef.current.get(fileId);
    if (controller) {
      controller.abort();
      abortControllersRef.current.delete(fileId);
    }
    setDownloads((prev) => {
      const current = prev[fileId];
      if (!current) return prev;
      return {
        ...prev,
        [fileId]: {
          ...current,
          status: "cancelled",
          speedBps: 0,
          etaSeconds: null,
        },
      };
    });
  }, []);

  const retryDownload = React.useCallback(
    (fileId: string) => {
      const item = downloadsRef.current[fileId];
      if (!item) return;
      void startDownload({
        fileId: item.fileId,
        filename: item.filename,
        size: item.totalBytes,
        totalChunks: item.totalChunks,
        chunkSize: item.chunkSize,
      });
    },
    [startDownload]
  );

  const triggerManualSave = React.useCallback((fileId: string) => {
    const item = downloadsRef.current[fileId];
    if (!item?.blobUrl) return;
    triggerBlobDownload(item.blobUrl, item.filename);
  }, []);

  const dismissDownload = React.useCallback((fileId: string) => {
    const controller = abortControllersRef.current.get(fileId);
    if (controller) {
      controller.abort();
      abortControllersRef.current.delete(fileId);
    }
    setDownloads((prev) => {
      const item = prev[fileId];
      if (item?.blobUrl) {
        URL.revokeObjectURL(item.blobUrl);
      }
      const next = { ...prev };
      delete next[fileId];
      return next;
    });
  }, []);

  const clearCompleted = React.useCallback(() => {
    setDownloads((prev) => {
      const next: Record<string, DownloadState> = {};
      for (const [id, item] of Object.entries(prev)) {
        if (item.status === "preparing" || item.status === "downloading") {
          next[id] = item;
        } else if (item.blobUrl) {
          URL.revokeObjectURL(item.blobUrl);
        }
      }
      return next;
    });
  }, []);

  const downloadsList = React.useMemo(
    () => Object.values(downloads).sort((a, b) => b.startedAt - a.startedAt),
    [downloads]
  );

  const activeCount = React.useMemo(
    () =>
      downloadsList.filter(
        (d) => d.status === "preparing" || d.status === "downloading"
      ).length,
    [downloadsList]
  );

  const getDownload = React.useCallback(
    (fileId: string) => downloads[fileId],
    [downloads]
  );

  const value = React.useMemo<DownloadContextValue>(
    () => ({
      downloads,
      downloadsList,
      activeCount,
      getDownload,
      startDownload,
      cancelDownload,
      retryDownload,
      triggerManualSave,
      dismissDownload,
      clearCompleted,
    }),
    [
      downloads,
      downloadsList,
      activeCount,
      getDownload,
      startDownload,
      cancelDownload,
      retryDownload,
      triggerManualSave,
      dismissDownload,
      clearCompleted,
    ]
  );

  return (
    <DownloadContext.Provider value={value}>{children}</DownloadContext.Provider>
  );
}

export function useDownloads() {
  const ctx = React.useContext(DownloadContext);
  if (!ctx) {
    throw new Error("useDownloads must be used within a DownloadProvider");
  }
  return ctx;
}
