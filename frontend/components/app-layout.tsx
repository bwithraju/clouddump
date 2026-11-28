"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Sidebar } from "@/components/sidebar";
import { Header } from "@/components/header";
import { DownloadsPanel } from "@/components/downloads-panel";
import { useAuth } from "@/hooks/use-auth";
import { Loader2 } from "lucide-react";

export function AppLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isAuthenticated, isLoading } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);

  // Define public routes
  const isMarketingOrAuth =
    pathname === "/" ||
    pathname === "/login" ||
    pathname === "/signup";

  const isPublicDoc =
    pathname === "/privacy" ||
    pathname === "/terms" ||
    pathname === "/status" ||
    (pathname?.startsWith("/privacy/") ?? false) ||
    (pathname?.startsWith("/terms/") ?? false) ||
    (pathname?.startsWith("/status/") ?? false);

  const isPublicRoute = isMarketingOrAuth || isPublicDoc;

  // Route protection redirect effect for protected pages
  React.useEffect(() => {
    if (!isLoading && !isAuthenticated && !isPublicRoute) {
      const redirectUrl = `/login?redirect=${encodeURIComponent(pathname || "/dashboard")}`;
      router.replace(redirectUrl);
    }
  }, [isLoading, isAuthenticated, isPublicRoute, pathname, router]);

  // If authenticated user visits /login or /signup, redirect to /dashboard
  React.useEffect(() => {
    if (!isLoading && isAuthenticated && (pathname === "/login" || pathname === "/signup")) {
      router.replace("/dashboard");
    }
  }, [isLoading, isAuthenticated, pathname, router]);

  // Public marketing landing, login, and signup routes render directly (standalone)
  if (isMarketingOrAuth) {
    return <>{children}</>;
  }

  // Public docs (privacy, terms): if not logged in, render cleanly without the app shell
  if (isPublicDoc && !isAuthenticated) {
    return (
      <div className="min-h-screen bg-[#f8f9fb] text-slate-900 antialiased font-sans flex flex-col">
        {/* Minimal Public Navigation Header */}
        <header className="sticky top-0 z-20 flex h-16 w-full items-center justify-between border-b border-gray-200/80 bg-white/95 px-4 sm:px-8 backdrop-blur-xs">
          <Link href="/" className="flex items-center gap-2.5 group">
            <div className="relative flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 shadow-sm transition-transform group-hover:scale-105">
              <span className="absolute -top-1 -right-1 h-3 w-3 rounded-sm bg-purple-500 opacity-90" />
              <div className="h-3 w-3 rounded-xs bg-white" />
            </div>
            <span className="text-lg font-bold tracking-tight text-slate-900">
              CloudDump
            </span>
          </Link>
          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="text-xs font-semibold text-slate-600 hover:text-slate-900 px-3 py-1.5 rounded-lg hover:bg-gray-100 transition-colors"
            >
              Sign In
            </Link>
            <Link
              href="/signup"
              className="text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 px-3.5 py-1.5 rounded-lg shadow-xs transition-colors"
            >
              Get Started
            </Link>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-8 max-w-5xl w-full mx-auto">
          {children}
        </main>

        <footer className="border-t border-gray-200/80 bg-white py-6 text-center text-xs text-gray-500 select-none flex flex-wrap items-center justify-center gap-x-4 gap-y-1 px-4">
          <span>CloudDump · Distributed Heterogeneous Cloud Storage Pool</span>
          <span className="text-gray-300">·</span>
          <Link href="/terms" className="text-indigo-600 hover:underline">
            Terms of Service
          </Link>
          <span className="text-gray-300">·</span>
          <Link href="/privacy" className="text-indigo-600 hover:underline">
            Privacy Policy
          </Link>
        </footer>
      </div>
    );
  }

  // Loading state for protected routes - ensures NO flash of unauthenticated content
  if (isLoading && !isPublicRoute) {
    return (
      <div className="min-h-screen bg-[#f8f9fb] flex flex-col items-center justify-center p-4">
        <div className="flex flex-col items-center gap-4 text-center">
          <div className="relative flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-600 shadow-md animate-pulse">
            <span className="absolute -top-1 -right-1 h-4 w-4 rounded-md bg-purple-500 opacity-90" />
            <div className="h-4 w-4 rounded-xs bg-white" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-semibold text-slate-800">Verifying session...</p>
            <p className="text-xs text-slate-500">Connecting to CloudDump security perimeter</p>
          </div>
        </div>
      </div>
    );
  }

  // If not authenticated and on a protected route, render loading while router.replace executes
  if (!isAuthenticated && !isPublicRoute) {
    return (
      <div className="min-h-screen bg-[#f8f9fb] flex items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
      </div>
    );
  }

  // Authenticated internal app shell (Dashboard, Files, Upload, Nodes, or Authenticated Docs)
  return (
    <div className="min-h-screen bg-[#f8f9fb] text-slate-900 antialiased font-sans flex">
      {/* Sidebar - fixed left on desktop, drawer on mobile */}
      <Sidebar
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      {/* Main Content Shell (offset by 240px / w-60 on lg screens) */}
      <div className="flex flex-1 flex-col lg:pl-60 min-w-0 transition-all">
        {/* Top Header */}
        <Header onToggleMobileMenu={() => setMobileMenuOpen(true)} />

        {/* Page Content Canvas */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-7xl w-full mx-auto">
          {children}
        </main>

        {/* Minimal Clean Footer */}
        <footer className="border-t border-gray-200/80 bg-white py-4 text-center text-xs text-gray-500 select-none flex flex-wrap items-center justify-center gap-x-4 gap-y-1 px-4">
          <span>CloudDump · Distributed Heterogeneous Cloud Storage Pool</span>
          <span className="text-gray-300">·</span>
          <Link
            href="/terms"
            className="text-indigo-600 hover:text-indigo-800 hover:underline transition-colors"
          >
            Terms of Service
          </Link>
          <span className="text-gray-300">·</span>
          <Link
            href="/privacy"
            className="text-indigo-600 hover:text-indigo-800 hover:underline transition-colors"
          >
            Privacy Policy
          </Link>
        </footer>
      </div>

      {/* Persistent Downloads Indicator */}
      <DownloadsPanel />
    </div>
  );
}
