"use client";

import { useState, FormEvent } from "react";
import { useRouter } from "next/navigation";

const DEMO_ACCOUNTS = [
  { label: "HR Admin", email: "hr@hris-mini.local", pass: "Password123!" },
  { label: "Manager", email: "manager@hris-mini.local", pass: "Password123!" },
  { label: "Employee", email: "staff@hris-mini.local", pass: "Password123!" },
];

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Login gagal.");
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Terjadi gangguan jaringan.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#EEF2FA] flex flex-col items-center justify-center px-4 py-10 text-slate-900">
      {/* Mark kecil di atas kartu */}
      <div className="mb-5 flex items-center justify-center">
        <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-[#2563EB] to-[#60A5FA] shadow-sm flex items-center justify-center">
          <svg
            className="h-5 w-5 text-white"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M4 16c2.5-5 5.5-5 8 0s5.5 5 8 0" />
            <path d="M4 10c2.5-5 5.5-5 8 0s5.5 5 8 0" />
          </svg>
        </div>
      </div>

      {/* Kartu Utama */}
      <div className="w-full max-w-[420px] rounded-2xl bg-white/95 border border-slate-200/80 shadow-[0_12px_36px_rgba(15,23,42,0.06)] px-7 py-8 sm:px-9 sm:py-9">
        <div className="text-center mb-6">
          <h1 className="text-2xl font-semibold tracking-tight text-[#0F3D75]">
            Welcome Back
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Enter your credentials to access your account.
          </p>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs sm:text-sm text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="relative">
            <svg
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#2563EB]"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect width="20" height="16" x="2" y="4" rx="2" />
              <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
            </svg>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter your email"
              className="w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/15 transition"
            />
          </div>

          <div className="relative">
            <svg
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#2563EB]"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
              <path d="M7 11V7a5 5 0 0 1 10 0v4" />
            </svg>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/15 transition"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="mt-1 w-full rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] active:scale-[0.99] disabled:opacity-60 text-white font-medium py-3 text-sm transition cursor-pointer shadow-[0_6px_18px_rgba(37,99,235,0.28)]"
          >
            {loading ? "Signing In..." : "Sign In"}
          </button>
        </form>

        {/* Isi cepat akun uji coba */}
        <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-center gap-2 flex-wrap">
          {DEMO_ACCOUNTS.map((acc) => (
            <button
              key={acc.email}
              type="button"
              onClick={() => {
                setEmail(acc.email);
                setPassword(acc.pass);
                setError(null);
              }}
              className="text-[11px] font-medium text-slate-500 hover:text-[#2563EB] px-2.5 py-1 rounded-md hover:bg-blue-50 transition cursor-pointer"
            >
              {acc.label}
            </button>
          ))}
        </div>
      </div>

      <p className="mt-5 text-xs text-slate-500">
        Need access?{" "}
        <span className="font-medium text-[#2563EB]">Contact HR Admin</span>
      </p>
    </main>
  );
}
