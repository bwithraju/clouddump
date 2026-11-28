import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatBytes(bytes: number, decimals = 2): string {
  if (bytes === 0) return "0 Bytes";
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ["Bytes", "KB", "MB", "GB", "TB", "PB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
}

export function formatExactBytes(bytes: number): string {
  return `${bytes.toLocaleString()} bytes`;
}

export function formatCount(count: number, singular: string, plural?: string): string {
  const label = count === 1 ? singular : plural ?? `${singular}s`;
  return `${count.toLocaleString()} ${label}`;
}

export function sortNodesDeterministically<T extends { id: string; created_at?: string }>(nodes: T[]): T[] {
  return [...nodes].sort((a, b) => {
    const tA = a.created_at ? Date.parse(a.created_at) : NaN;
    const tB = b.created_at ? Date.parse(b.created_at) : NaN;
    const validA = !Number.isNaN(tA);
    const validB = !Number.isNaN(tB);
    if (validA && validB && tA !== tB) {
      return tA - tB;
    }
    if (validA !== validB) {
      return validA ? -1 : 1;
    }
    return a.id.localeCompare(b.id);
  });
}

export function formatDate(dateStr: string): string {
  if (!dateStr) return "-";
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return (
      d.toLocaleString("en-US", {
        timeZone: "UTC",
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      }) + " UTC"
    );
  } catch {
    return dateStr;
  }
}
