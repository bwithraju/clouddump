"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { fetchFiles, fetchFileDetails, deleteFile, FileRecord, FileDetailsResponse, ApiError } from "@/lib/api";

export function useFiles() {
  return useQuery<FileRecord[], Error>({
    queryKey: ["files"],
    queryFn: fetchFiles,
    refetchInterval: (query) => {
      const files = query.state.data;
      if (files?.some((f) => f.status === "DELETING")) {
        return 1000;
      }
      return 5000;
    },
  });
}

export function useFileDetails(id: string) {
  return useQuery<FileDetailsResponse, Error>({
    queryKey: ["file", id],
    queryFn: () => fetchFileDetails(id),
    enabled: Boolean(id),
    refetchInterval: (query) => {
      if (query.state.error) return false;
      if (query.state.data?.file?.status === "DELETING") return 1000;
      return 5000;
    },
    retry: (failureCount, error) => {
      if (error instanceof ApiError && [401, 403, 404].includes(error.status)) {
        return false;
      }
      return failureCount < 1;
    },
  });
}

export function useDeleteFile() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => deleteFile(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["files"] });
      queryClient.invalidateQueries({ queryKey: ["nodes-stats"] });
      queryClient.invalidateQueries({ queryKey: ["nodes"] });
    },
  });
}
