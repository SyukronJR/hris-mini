"use client";

import { useState, useEffect, useRef, FormEvent } from "react";
import { useRouter } from "next/navigation";

interface LeaveTypeItem {
  id: string;
  code: string;
  name: string;
}

interface LeaveBalanceItem {
  id: string;
  year: number;
  allocated: number;
  carryOver: number;
  used: number;
  pending: number;
  leaveType: { code: string; name: string };
}

interface LeaveRequestItem {
  id: string;
  startDate: string;
  endDate: string;
  daysCount: number;
  reason: string;
  status: "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";
  rejectReason: string | null;
  user: { id: string; name: string; email: string };
  leaveType: { code: string; name: string };
}

interface Props {
  currentUser: { id: string; name: string; role: string };
  leaveTypes: LeaveTypeItem[];
  balances: LeaveBalanceItem[];
  initialLeaves: LeaveRequestItem[];
}

type SectionKey = "overview" | "attendance" | "leaves" | "approvals";

const STATUS_BADGE: Record<LeaveRequestItem["status"], string> = {
  PENDING: "bg-amber-50 text-amber-800 border-amber-200/80",
  APPROVED: "bg-slate-900 text-white border-slate-900",
  REJECTED: "bg-rose-50 text-rose-700 border-rose-200/80",
  CANCELLED: "bg-slate-100 text-slate-500 border-slate-200",
};

function getInitials(name: string) {
  return name
    .split(" ")
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

function countEffectiveDays(startStr: string, endStr: string): number | null {
  if (!startStr || !endStr) return null;
  const start = new Date(`${startStr}T00:00:00`);
  const end = new Date(`${endStr}T00:00:00`);
  if (
    Number.isNaN(start.getTime()) ||
    Number.isNaN(end.getTime()) ||
    start > end
  ) {
    return null;
  }
  let days = 0;
  const cur = new Date(start);
  while (cur <= end) {
    const d = cur.getDay();
    if (d !== 0 && d !== 6) days += 1;
    cur.setDate(cur.getDate() + 1);
  }
  return days;
}

export function HrisWorkspace({
  currentUser,
  leaveTypes,
  balances,
  initialLeaves,
}: Props) {
  const router = useRouter();
  const [activeSection, setActiveSection] = useState<SectionKey>("overview");
  const [leaves, setLeaves] = useState<LeaveRequestItem[]>(initialLeaves);
  const [statusFilter, setStatusFilter] = useState<
    "ALL" | "PENDING" | "APPROVED" | "REJECTED"
  >("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  const [leaveTypeId, setLeaveTypeId] = useState(leaveTypes[0]?.id ?? "");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");

  const [lastAttendance, setLastAttendance] = useState<{
    action: "CLOCK_IN" | "CLOCK_OUT";
    time: string;
    note?: string;
  } | null>(null);

  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [clockText, setClockText] = useState("");

  const [rejectTargetId, setRejectTargetId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  const attendanceRef = useRef<HTMLDivElement>(null);
  const leavesRef = useRef<HTMLDivElement>(null);

  const canDecide =
    currentUser.role === "MANAGER" || currentUser.role === "HR_ADMIN";

  useEffect(() => {
    const updateClock = () => {
      const formatted = new Intl.DateTimeFormat("id-ID", {
        timeZone: "Asia/Jakarta",
        weekday: "short",
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      }).format(new Date());
      setClockText(`${formatted} WIB`);
    };
    updateClock();
    const timer = setInterval(updateClock, 1000);
    return () => clearInterval(timer);
  }, []);

  function navigateSection(section: SectionKey) {
    setActiveSection(section);
    if (section === "approvals") {
      setStatusFilter("PENDING");
      leavesRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    if (section === "attendance") {
      attendanceRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
      return;
    }
    if (section === "leaves") {
      leavesRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function refreshLeaves() {
    const res = await fetch("/api/leaves", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setLeaves(data.items ?? []);
    }
    router.refresh();
  }

  async function handleClock(action: "CLOCK_IN" | "CLOCK_OUT") {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, notes: notes.trim() || undefined }),
      });
      const data = await res.json();
      const timeLabel = new Intl.DateTimeFormat("id-ID", {
        timeZone: "Asia/Jakarta",
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date());

      if (!res.ok) {
        const msg = data.error || "Gagal mencatat absensi.";
        if (msg.toLowerCase().includes("clock-out")) {
          setLastAttendance({ action: "CLOCK_OUT", time: `${timeLabel} WIB` });
        }
        setFeedback({ type: "err", text: msg });
        return;
      }

      setLastAttendance({
        action,
        time: `${timeLabel} WIB`,
        note: notes.trim() || undefined,
      });
      setNotes("");
      setFeedback({
        type: "ok",
        text:
          action === "CLOCK_IN" ? "Clock-in tercatat." : "Clock-out tercatat.",
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmitLeave(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/leaves", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leaveTypeId, startDate, endDate, reason }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "err",
          text: data.error || "Gagal mengajukan cuti.",
        });
        return;
      }
      setStartDate("");
      setEndDate("");
      setReason("");
      setFeedback({
        type: "ok",
        text: "Pengajuan cuti terkirim (status PENDING).",
      });
      await refreshLeaves();
    } finally {
      setBusy(false);
    }
  }

  async function submitDecision(
    id: string,
    decision: "APPROVE" | "REJECT",
    reasonText?: string,
  ) {
    if (decision === "REJECT" && !reasonText?.trim()) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/leaves/${id}/decision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, rejectReason: reasonText }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "err",
          text: data.error || "Gagal memproses keputusan.",
        });
        return;
      }
      setRejectTargetId(null);
      setRejectReason("");
      setFeedback({
        type: "ok",
        text:
          decision === "APPROVE"
            ? "Pengajuan disetujui."
            : "Pengajuan ditolak.",
      });
      await refreshLeaves();
    } finally {
      setBusy(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const effectiveDays = countEffectiveDays(startDate, endDate);
  const pendingCount = leaves.filter((l) => l.status === "PENDING").length;
  const totalRemaining = balances.reduce(
    (acc, b) =>
      acc + Math.max(0, b.allocated + b.carryOver - b.used - b.pending),
    0,
  );

  const filteredLeaves = leaves.filter((item) => {
    const matchesStatus =
      statusFilter === "ALL" || item.status === statusFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesQuery =
      !q ||
      item.user.name.toLowerCase().includes(q) ||
      item.leaveType.name.toLowerCase().includes(q) ||
      item.reason.toLowerCase().includes(q);
    return matchesStatus && matchesQuery;
  });

  const navItems: { key: SectionKey; label: string; badge?: number }[] = [
    { key: "overview", label: "Overview" },
    { key: "attendance", label: "Attendance" },
    { key: "leaves", label: "Leaves", badge: leaves.length },
    ...(canDecide
      ? [{ key: "approvals" as const, label: "Approvals", badge: pendingCount }]
      : []),
  ];

  return (
    <div className="min-h-screen w-full bg-[#F4F6F9] text-[#0F172A] flex flex-col">
      {/* Top Shell */}
      <header className="sticky top-0 z-20 bg-[#0F172A] text-white border-b border-slate-800">
        <div className="w-full px-5 lg:px-10 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6 min-w-0">
            <div className="flex items-center gap-3 shrink-0">
              <div className="h-8 w-8 rounded-lg bg-slate-800 border border-slate-700 text-xs font-semibold flex items-center justify-center tracking-tight">
                WL
              </div>
              <div className="leading-tight">
                <p className="text-sm font-semibold tracking-tight">
                  Workforce Ledger
                </p>
                <p className="text-[10px] text-slate-400 uppercase tracking-[0.14em]">
                  {currentUser.role.replace("_", " ")}
                </p>
              </div>
            </div>

            <nav className="hidden md:flex items-center gap-1">
              {navItems.map((item) => {
                const isActive = activeSection === item.key;
                return (
                  <button
                    key={item.key}
                    onClick={() => navigateSection(item.key)}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                      isActive
                        ? "bg-white text-[#0F172A]"
                        : "text-slate-300 hover:bg-slate-800 hover:text-white"
                    }`}
                  >
                    <span>{item.label}</span>
                    {typeof item.badge === "number" && item.badge > 0 && (
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded tabular-nums ${
                          isActive
                            ? "bg-slate-200 text-[#0F172A]"
                            : "bg-slate-800 text-slate-200"
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden xl:inline text-xs text-slate-300 tabular-nums">
              {clockText || "WIB"}
            </span>

            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama atau cuti..."
              className="w-40 sm:w-56 rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-xs text-white placeholder:text-slate-400 focus:bg-white focus:text-[#0F172A] focus:placeholder:text-slate-500 focus:outline-none transition"
            />

            <div className="hidden sm:flex items-center gap-2 pl-2 border-l border-slate-800">
              <span className="h-7 w-7 rounded-full bg-slate-800 border border-slate-700 text-slate-100 text-[11px] font-semibold flex items-center justify-center">
                {getInitials(currentUser.name)}
              </span>
              <span className="text-xs font-medium text-slate-200 max-w-[140px] truncate">
                {currentUser.name}
              </span>
            </div>

            <button
              onClick={handleLogout}
              className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 transition cursor-pointer"
            >
              Keluar
            </button>
          </div>
        </div>
      </header>

      <main className="w-full px-5 lg:px-10 py-7 space-y-6">
        {feedback && (
          <div
            className={`rounded-xl border px-4 py-3 text-xs flex items-center justify-between gap-3 shadow-2xs ${
              feedback.type === "ok"
                ? "bg-white border-slate-200 text-[#0F172A]"
                : "bg-white border-l-4 border-l-amber-600 border-slate-200 text-slate-800"
            }`}
          >
            <span className="font-medium">{feedback.text}</span>
            <button
              onClick={() => setFeedback(null)}
              className="text-slate-500 hover:text-[#0F172A] cursor-pointer"
            >
              Tutup
            </button>
          </div>
        )}

        {/* Ringkasan Operasional */}
        <section className="rounded-2xl bg-white border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
          <div className="px-6 py-5 flex flex-col md:flex-row md:items-end md:justify-between gap-4 border-b border-slate-100">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">
                Ringkasan Operasional · {clockText || "WIB"}
              </p>
              <h1 className="text-2xl font-semibold tracking-tight text-[#0F172A] mt-1">
                {currentUser.name}
              </h1>
            </div>
            <p className="text-xs text-slate-500">
              Shift reguler WIB · Hold saldo & audit approval tersinkronisasi.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-100">
            <div className="px-6 py-4">
              <p className="text-xs text-slate-500">Total Sisa Kuota</p>
              <p className="text-2xl font-semibold tabular-nums text-[#0F172A] mt-1">
                {totalRemaining}{" "}
                <span className="text-xs font-normal text-slate-400">hari</span>
              </p>
            </div>
            <div className="px-6 py-4">
              <p className="text-xs text-slate-500">Pengajuan Menunggu</p>
              <p className="text-2xl font-semibold tabular-nums text-amber-700 mt-1">
                {pendingCount}
              </p>
            </div>
            <div className="px-6 py-4">
              <p className="text-xs text-slate-500">Status Sesi Absensi</p>
              <p className="text-sm font-semibold tabular-nums text-[#0F172A] mt-2">
                {lastAttendance
                  ? `${lastAttendance.action === "CLOCK_IN" ? "Clock-In" : "Clock-Out"} · ${lastAttendance.time}`
                  : feedback?.type === "err" &&
                      feedback.text.toLowerCase().includes("clock-out")
                    ? "Sudah clock-out hari ini"
                    : "Belum ada catatan sesi ini"}
              </p>
            </div>
          </div>
        </section>

        {/* Saldo Cuti */}
        {balances.length > 0 && (
          <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {balances.map((b) => {
              const total = Math.max(1, b.allocated + b.carryOver);
              const remaining = Math.max(
                0,
                b.allocated + b.carryOver - b.used - b.pending,
              );
              const usedPct = Math.min(100, Math.round((b.used / total) * 100));
              const pendingPct = Math.min(
                100 - usedPct,
                Math.round((b.pending / total) * 100),
              );

              return (
                <div
                  key={b.id}
                  className="rounded-2xl bg-white border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5 space-y-3.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700">
                      {b.leaveType.name}
                    </span>
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      {b.year}
                    </span>
                  </div>

                  <div className="flex items-baseline justify-between">
                    <p className="text-3xl font-semibold tabular-nums text-[#0F172A]">
                      {remaining}
                    </p>
                    <p className="text-xs text-slate-500 tabular-nums">
                      dari {total} hari
                    </p>
                  </div>

                  <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden flex">
                    <div
                      className="bg-[#0F172A]"
                      style={{ width: `${usedPct}%` }}
                    />
                    <div
                      className="bg-amber-400"
                      style={{ width: `${pendingPct}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                    <span>Terpakai {b.used}</span>
                    <span>Hold {b.pending}</span>
                  </div>
                </div>
              );
            })}
          </section>
        )}

        {/* Absensi + Form Pengajuan Cuti */}
        <section className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <div
            ref={attendanceRef}
            className="xl:col-span-4 rounded-2xl bg-white border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-6 flex flex-col justify-between gap-5 scroll-mt-24"
          >
            <div className="space-y-3.5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[#0F172A]">
                  Absensi Harian
                </h2>
                <span className="text-[11px] text-slate-400 tabular-nums">
                  {clockText}
                </span>
              </div>

              <p className="text-xs text-slate-500 leading-relaxed">
                {lastAttendance
                  ? `Terakhir: ${lastAttendance.action === "CLOCK_IN" ? "Clock-In" : "Clock-Out"} pukul ${lastAttendance.time}${lastAttendance.note ? ` (${lastAttendance.note})` : ""}.`
                  : "Catat kehadiran masuk dan pulang sesuai shift WIB."}
              </p>

              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Catatan singkat (misal: WFH, Sprint review)"
                className="w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2.5 text-xs text-[#0F172A] placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-[#0F172A] transition"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                disabled={busy}
                onClick={() => handleClock("CLOCK_IN")}
                className="rounded-xl bg-[#0F172A] hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold py-2.5 transition cursor-pointer"
              >
                Clock-In
              </button>
              <button
                disabled={busy}
                onClick={() => handleClock("CLOCK_OUT")}
                className="rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 text-[#0F172A] text-xs font-semibold py-2.5 transition cursor-pointer"
              >
                Clock-Out
              </button>
            </div>
          </div>

          <form
            onSubmit={handleSubmitLeave}
            className="xl:col-span-8 rounded-2xl bg-white border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-6 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#0F172A]">
                Ajukan Cuti
              </h2>
              <span className="text-xs text-slate-500 tabular-nums">
                {effectiveDays !== null
                  ? `${effectiveDays} hari kerja efektif`
                  : "Pilih tanggal mulai & selesai"}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-slate-500">
                  Jenis Cuti
                </label>
                <select
                  value={leaveTypeId}
                  onChange={(e) => setLeaveTypeId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2.5 text-xs text-[#0F172A] focus:bg-white focus:outline-none focus:border-[#0F172A]"
                >
                  {leaveTypes.map((lt) => (
                    <option key={lt.id} value={lt.id}>
                      {lt.name} ({lt.code})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-medium text-slate-500">
                  Mulai
                </label>
                <input
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2.5 text-xs text-[#0F172A] focus:bg-white focus:outline-none focus:border-[#0F172A]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-medium text-slate-500">
                  Selesai
                </label>
                <input
                  type="date"
                  required
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2.5 text-xs text-[#0F172A] focus:bg-white focus:outline-none focus:border-[#0F172A]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 sm:items-end">
              <div className="sm:col-span-9 space-y-1">
                <label className="text-[11px] font-medium text-slate-500">
                  Alasan
                </label>
                <input
                  type="text"
                  required
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Keperluan cuti..."
                  className="w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2.5 text-xs text-[#0F172A] placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-[#0F172A]"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="sm:col-span-3 rounded-xl bg-[#0F172A] hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold px-5 py-2.5 whitespace-nowrap transition cursor-pointer"
              >
                {busy ? "Mengirim..." : "Kirim Pengajuan"}
              </button>
            </div>
          </form>
        </section>

        {/* Tabel Pengajuan Cuti */}
        <section
          ref={leavesRef}
          className="rounded-2xl bg-white border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-6 space-y-4 scroll-mt-24"
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[#0F172A]">
                Daftar Pengajuan Cuti
              </h2>
              <p className="text-xs text-slate-500 tabular-nums">
                {filteredLeaves.length} dari {leaves.length} data
              </p>
            </div>

            <div className="inline-flex rounded-xl bg-slate-100 p-1 self-start">
              {(["ALL", "PENDING", "APPROVED", "REJECTED"] as const).map(
                (tab) => (
                  <button
                    key={tab}
                    onClick={() => setStatusFilter(tab)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                      statusFilter === tab
                        ? "bg-white text-[#0F172A] shadow-2xs"
                        : "text-slate-600 hover:text-[#0F172A]"
                    }`}
                  >
                    {tab === "ALL"
                      ? "Semua"
                      : tab === "PENDING"
                        ? `Pending (${pendingCount})`
                        : tab === "APPROVED"
                          ? "Approved"
                          : "Rejected"}
                  </button>
                ),
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-200/80 text-[11px] uppercase tracking-wider text-slate-400">
                  <th className="py-3 pr-4 font-semibold">Karyawan</th>
                  <th className="py-3 pr-4 font-semibold">Jenis</th>
                  <th className="py-3 pr-4 font-semibold">Periode</th>
                  <th className="py-3 pr-4 font-semibold">Hari</th>
                  <th className="py-3 pr-4 font-semibold">Status</th>
                  {canDecide && (
                    <th className="py-3 text-right font-semibold">Aksi</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLeaves.length === 0 ? (
                  <tr>
                    <td
                      colSpan={canDecide ? 6 : 5}
                      className="py-9 text-center text-slate-400"
                    >
                      Belum ada pengajuan cuti pada filter ini.
                    </td>
                  </tr>
                ) : (
                  filteredLeaves.map((item) => (
                    <tr
                      key={item.id}
                      className="hover:bg-slate-50/80 transition"
                    >
                      <td className="py-3.5 pr-4">
                        <div className="flex items-center gap-2.5">
                          <span className="h-7 w-7 rounded-full bg-slate-100 text-[#0F172A] text-[10px] font-semibold flex items-center justify-center shrink-0">
                            {getInitials(item.user.name)}
                          </span>
                          <div className="min-w-0">
                            <p className="font-medium text-[#0F172A]">
                              {item.user.name}
                            </p>
                            <p className="text-[11px] text-slate-500 truncate max-w-[260px]">
                              {item.reason}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 pr-4 text-slate-700 whitespace-nowrap">
                        {item.leaveType.name}
                      </td>
                      <td className="py-3.5 pr-4 text-slate-700 tabular-nums whitespace-nowrap">
                        {item.startDate.slice(0, 10)} →{" "}
                        {item.endDate.slice(0, 10)}
                      </td>
                      <td className="py-3.5 pr-4 font-semibold text-[#0F172A] tabular-nums whitespace-nowrap">
                        {item.daysCount}h
                      </td>
                      <td className="py-3.5 pr-4 whitespace-nowrap">
                        <span
                          className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${STATUS_BADGE[item.status]}`}
                        >
                          {item.status}
                        </span>
                      </td>
                      {canDecide && (
                        <td className="py-3.5 text-right space-x-1.5 whitespace-nowrap">
                          {item.status === "PENDING" &&
                          item.user.id !== currentUser.id ? (
                            <>
                              <button
                                disabled={busy}
                                onClick={() =>
                                  submitDecision(item.id, "APPROVE")
                                }
                                className="px-2.5 py-1 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white text-[11px] font-medium cursor-pointer"
                              >
                                Approve
                              </button>
                              <button
                                disabled={busy}
                                onClick={() => {
                                  setRejectTargetId(item.id);
                                  setRejectReason("");
                                }}
                                className="px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 text-[11px] font-medium cursor-pointer"
                              >
                                Reject
                              </button>
                            </>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      {/* Modal Reject */}
      {rejectTargetId && (
        <div className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 p-6 space-y-4 shadow-xl">
            <div>
              <h3 className="text-sm font-semibold text-[#0F172A]">
                Tolak Pengajuan Cuti
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Saldo hold (`pending`) akan dilepas otomatis setelah ditolak.
              </p>
            </div>
            <textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Tuliskan alasan penolakan..."
              className="w-full rounded-xl border border-slate-200 bg-[#F8FAFC] p-3 text-xs text-[#0F172A] focus:bg-white focus:outline-none focus:border-[#0F172A]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectTargetId(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={busy || !rejectReason.trim()}
                onClick={() =>
                  submitDecision(rejectTargetId, "REJECT", rejectReason)
                }
                className="px-4 py-2 rounded-xl bg-rose-700 hover:bg-rose-800 disabled:opacity-50 text-white text-xs font-medium cursor-pointer"
              >
                Konfirmasi Tolak
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
