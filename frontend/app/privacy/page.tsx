import type { Metadata } from "next";
import Link from "next/link";
import {
  Shield,
  Lock,
  Database,
  Key,
  HardDrive,
  Trash2,
  ExternalLink,
  Mail,
  CheckCircle2,
  Server,
  Cloud,
  FileCheck,
  AlertTriangle,
  ArrowLeft,
} from "lucide-react";

export const metadata: Metadata = {
  title: "Privacy Policy | CloudDump",
  description:
    "Privacy Policy for CloudDump distributed cloud storage, detailing Google Drive OAuth integration, data chunking, security, and user rights.",
};

export default function PrivacyPolicyPage() {
  const lastUpdated = "November 14, 2026";

  return (
    <div className="space-y-8 max-w-4xl mx-auto pb-12">
      {/* Header Banner */}
      <div className="bg-white border border-gray-200/80 rounded-2xl p-6 sm:p-8 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-gray-100">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 shadow-xs">
              <Shield className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                Privacy Policy
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                Last updated: {lastUpdated} · Effective immediately
              </p>
            </div>
          </div>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 self-start sm:self-auto px-3.5 py-1.5 text-xs font-medium text-slate-600 bg-gray-50 hover:bg-gray-100 border border-gray-200/80 rounded-lg transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Dashboard</span>
          </Link>
        </div>

        <p className="text-sm leading-relaxed text-slate-600 mt-6">
          Welcome to <strong>CloudDump</strong> (&quot;we,&quot; &quot;our,&quot; or &quot;us&quot;). CloudDump is a distributed, heterogeneous cloud storage platform that securely partitions, distributes, and aggregates storage nodes—including connected Google Drive accounts, object storage buckets, and dedicated storage targets—into a unified logical storage volume.
        </p>
        <p className="text-sm leading-relaxed text-slate-600 mt-3">
          We treat the privacy and integrity of your files as a fundamental design principle. This Privacy Policy outlines what information we collect, how Google OAuth authentication works, what permissions we request, and how your data is distributed and protected.
        </p>

        {/* Limited Use Policy Banner */}
        <div className="mt-6 p-4 rounded-xl bg-indigo-50/60 border border-indigo-100/80 flex items-start gap-3">
          <CheckCircle2 className="h-5 w-5 text-indigo-600 shrink-0 mt-0.5" />
          <div className="text-xs sm:text-sm text-slate-700 leading-relaxed">
            <strong className="font-semibold text-slate-900">Google API Limited Use Disclosure:</strong> CloudDump&apos;s use and transfer to any other app of information received from Google APIs will adhere to the{" "}
            <a
              href="https://developers.google.com/terms/api-services-user-data-policy"
              target="_blank"
              rel="noopener noreferrer"
              className="text-indigo-600 underline hover:text-indigo-800 font-medium inline-flex items-center gap-0.5"
            >
              Google API Services User Data Policy
              <ExternalLink className="h-3 w-3 inline ml-0.5" />
            </a>
            , including the Limited Use requirements.
          </div>
        </div>
      </div>

      {/* Main Policy Sections */}
      <div className="space-y-6">
        {/* Section 1 */}
        <section className="bg-white border border-gray-200/80 rounded-2xl p-6 sm:p-8 shadow-xs">
          <div className="flex items-center gap-3 mb-4">
            <div className="h-9 w-9 rounded-lg bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center">
              <FileCheck className="h-4.5 w-4.5" />
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">
              1. Information We Collect
            </h2>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed mb-4">
            We adhere strictly to data minimization and only collect information required to operate and maintain the distributed storage service:
          </p>
          <ul className="space-y-2.5 text-sm text-slate-600">
            <li className="flex items-start gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-indigo-600 mt-2 shrink-0" />
              <span>
                <strong className="text-slate-900 font-medium">Account Credentials:</strong> If you register an account, we store your email address and a cryptographically salted and hashed representation of your password (using bcrypt). We never store plaintext passwords.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-indigo-600 mt-2 shrink-0" />
              <span>
                <strong className="text-slate-900 font-medium">Distributed File Metadata:</strong> Information necessary to manage files in your distributed pool, including filenames, file sizes, MIME types, cryptographic chunk checksums (SHA-256), and node allocation maps (which chunk resides on which storage node).
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-indigo-600 mt-2 shrink-0" />
              <span>
                <strong className="text-slate-900 font-medium">Google OAuth Tokens:</strong> When you connect Google Drive, we store your Google User ID, Google Account email, OAuth access token, and refresh token securely in our database.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-indigo-600 mt-2 shrink-0" />
              <span>
                <strong className="text-slate-900 font-medium">What We Never Collect:</strong> CloudDump does not read, inspect, monetize, or train AI models on the contents of your files. File contents are treated as opaque binary data.
              </span>
            </li>
          </ul>
        </section>

        {/* Section 2 */}
        <section className="bg-white border border-gray-200/80 rounded-2xl p-6 sm:p-8 shadow-xs">
          <div className="flex items-center gap-3 mb-4">
            <div className="h-9 w-9 rounded-lg bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center">
              <Cloud className="h-4.5 w-4.5" />
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">
              2. Google Account Authentication & OAuth 2.0
            </h2>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed mb-4">
            CloudDump integrates with Google via Google&apos;s official OAuth 2.0 Authorization Code Grant protocol.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs sm:text-sm">
            <div className="p-4 rounded-xl bg-gray-50 border border-gray-200/70">
              <h3 className="font-semibold text-slate-900 mb-1 flex items-center gap-2">
                <Lock className="h-4 w-4 text-indigo-600" /> Direct Google Consent
              </h3>
              <p className="text-slate-600 leading-relaxed">
                When connecting Google Drive, you are redirected directly to Google&apos;s authentication servers (<code className="text-xs bg-white px-1 py-0.5 rounded border border-gray-200">accounts.google.com</code>). You authenticate directly with Google; CloudDump never sees or handles your Google password.
              </p>
            </div>
            <div className="p-4 rounded-xl bg-gray-50 border border-gray-200/70">
              <h3 className="font-semibold text-slate-900 mb-1 flex items-center gap-2">
                <Key className="h-4 w-4 text-indigo-600" /> Isolated Server-Side Tokens
              </h3>
              <p className="text-slate-600 leading-relaxed">
                The authorization code returned by Google is exchanged server-side by our Go backend for an access token and refresh token. Client secrets and tokens are never sent to your browser or client-side JavaScript.
              </p>
            </div>
          </div>
        </section>

        {/* Section 3 */}
        <section className="bg-white border border-gray-200/80 rounded-2xl p-6 sm:p-8 shadow-xs">
          <div className="flex items-center gap-3 mb-4">
            <div className="h-9 w-9 rounded-lg bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center">
              <HardDrive className="h-4.5 w-4.5" />
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">
              3. Google Drive Permissions & Why We Need Them
            </h2>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed mb-4">
            CloudDump requests only the scopes necessary to enable distributed cloud storage pooling:
          </p>
          <div className="space-y-3">
            <div className="p-4 rounded-xl border border-gray-200/80 bg-gray-50/50">
              <div className="flex items-center gap-2 text-xs font-mono font-medium text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md w-fit mb-2">
                https://www.googleapis.com/auth/drive.file
              </div>
              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                <strong>View and manage Google Drive files and folders that you have opened or created with this app:</strong> Used to create and write encrypted storage chunk fragments inside a dedicated CloudDump folder on your Google Drive, allowing your Drive capacity to participate in the storage pool.
              </p>
            </div>

            <div className="p-4 rounded-xl border border-gray-200/80 bg-gray-50/50">
              <div className="flex items-center gap-2 text-xs font-mono font-medium text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md w-fit mb-2">
                https://www.googleapis.com/auth/drive
              </div>
              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                <strong>See, edit, create, and delete all of your Google Drive files:</strong> Requested strictly to power the in-app Google Drive File Browser modal, allowing you to browse existing Drive files and import or back them up into your distributed CloudDump storage pool. CloudDump never modifies or deletes your existing personal Drive files.
              </p>
            </div>
          </div>
        </section>

        {/* Section 4 */}
        <section className="bg-white border border-gray-200/80 rounded-2xl p-6 sm:p-8 shadow-xs">
          <div className="flex items-center gap-3 mb-4">
            <div className="h-9 w-9 rounded-lg bg-purple-50 border border-purple-100 text-purple-600 flex items-center justify-center">
              <Server className="h-4.5 w-4.5" />
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">
              4. How Imported & Uploaded Files Are Distributed
            </h2>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed mb-3">
            CloudDump uses an innovative distributed architecture that enhances privacy and data resilience:
          </p>
          <div className="space-y-2.5 text-xs sm:text-sm text-slate-600">
            <p className="leading-relaxed">
              <strong className="text-slate-900">Chunking &amp; Striping:</strong> Files are sliced into uniform chunk segments (default 2 MB or configured chunk size). Rather than storing the entire file on a single drive, chunks are striped across multiple connected storage nodes.
            </p>
            <p className="leading-relaxed">
              <strong className="text-slate-900">No Complete File Exposure:</strong> No single connected storage provider (e.g. Google Drive, AWS, or local target) possesses your complete file. Each provider only stores isolated, numbered binary chunk fragments.
            </p>
            <p className="leading-relaxed">
              <strong className="text-slate-900">Integrity Verification:</strong> Each chunk is verified using cryptographic SHA-256 hashes to prevent tampering or corruption during transit and storage.
            </p>
            <p className="leading-relaxed">
              <strong className="text-slate-900">On-Demand Reassembly:</strong> Chunks are only retrieved and stitched back together in real-time when the authenticated account owner requests a download.
            </p>
          </div>
        </section>

        {/* Section 5 */}
        <section className="bg-white border border-gray-200/80 rounded-2xl p-6 sm:p-8 shadow-xs">
          <div className="flex items-center gap-3 mb-4">
            <div className="h-9 w-9 rounded-lg bg-amber-50 border border-amber-100 text-amber-600 flex items-center justify-center">
              <Lock className="h-4.5 w-4.5" />
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">
              5. Security & Protection of OAuth Credentials
            </h2>
          </div>
          <div className="space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
            <p>
              We enforce strict industry security controls to protect authentication credentials and tokens:
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-slate-600">
              <li>
                <strong>Encrypted at Rest:</strong> OAuth tokens and refresh credentials are stored in encrypted form in our managed PostgreSQL metadata repository.
              </li>
              <li>
                <strong>Encrypted in Transit:</strong> All data transmissions between your browser, our API server, Google APIs, and storage targets are encrypted via TLS 1.3 / HTTPS.
              </li>
              <li>
                <strong>Strict Secret Isolation:</strong> The Google OAuth Client Secret is stored exclusively in secure server-side environment configurations and never committed to version control or accessible to client-side scripts.
              </li>
              <li>
                <strong>Secure Session Cookies:</strong> Application authentication uses stateless JSON Web Tokens (JWT) stored in HTTP-only, secure, SameSite cookies to protect against cross-site scripting (XSS) and cross-site request forgery (CSRF).
              </li>
            </ul>
          </div>
        </section>

        {/* Section 6 */}
        <section className="bg-white border border-gray-200/80 rounded-2xl p-6 sm:p-8 shadow-xs">
          <div className="flex items-center gap-3 mb-4">
            <div className="h-9 w-9 rounded-lg bg-rose-50 border border-rose-100 text-rose-600 flex items-center justify-center">
              <Trash2 className="h-4.5 w-4.5" />
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">
              6. Data Retention & Deletion
            </h2>
          </div>
          <div className="space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
            <p>
              You maintain total control over your data stored in CloudDump:
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-slate-600">
              <li>
                <strong>File Deletion:</strong> When you delete a file in CloudDump, its metadata is deleted from the PostgreSQL repository and its constituent chunk fragments are permanently purged from all participating storage nodes.
              </li>
              <li>
                <strong>Disconnecting Providers:</strong> Disconnecting a Google Drive node immediately purges the associated OAuth access and refresh tokens from CloudDump&apos;s active database.
              </li>
              <li>
                <strong>Account Deletion:</strong> You may request complete deletion of your CloudDump account and associated metadata at any time by contacting our support team.
              </li>
            </ul>
          </div>
        </section>

        {/* Section 7 */}
        <section className="bg-white border border-gray-200/80 rounded-2xl p-6 sm:p-8 shadow-xs">
          <div className="flex items-center gap-3 mb-4">
            <div className="h-9 w-9 rounded-lg bg-teal-50 border border-teal-100 text-teal-600 flex items-center justify-center">
              <Key className="h-4.5 w-4.5" />
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">
              7. How to Disconnect Google Drive
            </h2>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed mb-4">
            You can disconnect Google Drive from CloudDump at any time using either of two methods:
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs sm:text-sm">
            <div className="p-4 rounded-xl bg-gray-50 border border-gray-200/70">
              <h3 className="font-semibold text-slate-900 mb-1.5">
                Method A: Inside CloudDump
              </h3>
              <p className="text-slate-600 leading-relaxed">
                Go to the{" "}
                <Link href="/nodes" className="text-indigo-600 underline font-medium">
                  Nodes & Storage
                </Link>{" "}
                page in CloudDump and click <strong>Disconnect Google Drive</strong>. This immediately deletes your OAuth tokens from our backend.
              </p>
            </div>
            <div className="p-4 rounded-xl bg-gray-50 border border-gray-200/70">
              <h3 className="font-semibold text-slate-900 mb-1.5 flex items-center gap-1.5">
                Method B: Google Account Security Hub
                <ExternalLink className="h-3 w-3 text-slate-400" />
              </h3>
              <p className="text-slate-600 leading-relaxed">
                Visit your official{" "}
                <a
                  href="https://myaccount.google.com/permissions"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-indigo-600 underline font-medium"
                >
                  Google Third-Party Account Permissions
                </a>{" "}
                page, locate <strong>CloudDump</strong>, and click <strong>Remove Access</strong>. Google will instantly revoke all tokens issued to CloudDump.
              </p>
            </div>
          </div>
        </section>

        {/* Section 8 */}
        <section className="bg-white border border-gray-200/80 rounded-2xl p-6 sm:p-8 shadow-xs">
          <div className="flex items-center gap-3 mb-4">
            <div className="h-9 w-9 rounded-lg bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center">
              <Mail className="h-4.5 w-4.5" />
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">
              8. Contact & Privacy Inquiries
            </h2>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed mb-3">
            If you have any questions, concerns, or data deletion requests regarding this Privacy Policy or your personal information, please reach out to us:
          </p>
          <div className="p-4 rounded-xl bg-gray-50 border border-gray-200/70 text-xs sm:text-sm space-y-1.5">
            <p className="text-slate-700">
              <strong>Project:</strong> CloudDump Distributed Storage
            </p>
            <p className="text-slate-700">
              <strong>Website:</strong>{" "}
              <a
                href="https://clouddump.antideploy.app"
                className="text-indigo-600 hover:underline"
              >
                https://clouddump.antideploy.app
              </a>
            </p>
            <p className="text-slate-700">
              <strong>Privacy Inquiries:</strong>{" "}
              <a
                href="mailto:privacy@clouddump.antideploy.app"
                className="text-indigo-600 hover:underline font-medium"
              >
                privacy@clouddump.antideploy.app
              </a>
            </p>
            <p className="text-slate-700">
              <strong>Support:</strong>{" "}
              <a
                href="mailto:support@clouddump.antideploy.app"
                className="text-indigo-600 hover:underline font-medium"
              >
                support@clouddump.antideploy.app
              </a>
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
