"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  fetchQuickAccess,
  pinToQuickAccess,
  unpinFromQuickAccess,
  QuickAccessResponse,
} from "@/lib/api";

export function useQuickAccess() {
  return useQuery<QuickAccessResponse, Error>({
    queryKey: ["quick-access"],
    queryFn: fetchQuickAccess,
    refetchInterval: 10000,
  });
}

export function usePinQuickAccess() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (fileId: string) => pinToQuickAccess(fileId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["quick-access"] });
    },
  });
}

export function useUnpinQuickAccess() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (fileId: string) => unpinFromQuickAccess(fileId),
    onMutate: async (fileId: string) => {
      await queryClient.cancelQueries({ queryKey: ["quick-access"] });
      const prev = queryClient.getQueryData<QuickAccessResponse>(["quick-access"]);
      if (prev) {
        queryClient.setQueryData<QuickAccessResponse>(["quick-access"], {
          file_ids: prev.file_ids.filter((id) => id !== fileId),
          files: prev.files.filter((f) => f.id !== fileId),
        });
      }
      return { prev };
    },
    onError: (_err, _fileId, context) => {
      if (context?.prev) {
        queryClient.setQueryData(["quick-access"], context.prev);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["quick-access"] });
    },
  });
}
