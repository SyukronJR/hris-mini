"use client";

import { useState, FormEvent } from "react";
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

export function HrisWorkspace({
  currentUser,
  leaveTypes,
  balances,
  initialLeaves,
}: Props) {
  const router = useRouter();
  const [leaves, setLeaves] = useState<LeaveRequestItem[]>(initialLeaves);
  const [leaveTypeId, setLeaveTypeId] = useState(leaveTypes[0]?.id ?? "");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  const canDecide =
    currentUser.role === "MANAGER" || currentUser.role === "HR_ADMIN";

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
        body: JSON.stringify({ action, notes: notes || undefined }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "err", text: data.error || "Gagal absen." });
        return;
      }
      setFeedback({
        type: "ok",
        text:
          action === "CLOCK_IN"
            ? "Clock-in berhasil dicatat."
            : "Clock-out berhasil dicatat.",
      });
      setNotes("");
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
      setFeedback({
        type: "ok",
        text: "Pengajuan cuti terkirim (status PENDING).",
      });
      setStartDate("");
      setEndDate("");
      setReason("");
      await refreshLeaves();
    } finally {
      setBusy(false);
    }
  }

  async function handleDecision(id: string, decision: "APPROVE" | "REJECT") {
    const rejectReason =
      decision === "REJECT"
        ? (window.prompt("Alasan penolakan (wajib):") ?? "")
        : undefined;
    if (decision === "REJECT" && !rejectReason?.trim()) return;

    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/leaves/${id}/decision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, rejectReason }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "err",
          text: data.error || "Gagal memproses keputusan.",
        });
        return;
      }
      setFeedback({
        type: "ok",
        text: decision === "APPROVE" ? "Cuti disetujui." : "Cuti ditolak.",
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

  return (
    <div className="min-h-screen bg-[#F5F7F6] text-slate-900">
      <header className="sticky top-0 z-10 bg-white/90 backdrop-blur border-b border-emerald-950/10">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="font-bold text-[#1F3B2D] text-lg">HRIS Mini</span>
            <span className="text-xs font-medium px-2.5 py-0.5 rounded-full bg-emerald-50 text-[#0D6E5D]">
              {currentUser.role}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-sm text-slate-700 hidden sm:inline">
              {currentUser.name}
            </span>
            <button
              onClick={handleLogout}
              className="text-sm px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 cursor-pointer"
            >
              Keluar
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-6 space-y-6">
        {feedback && (
          <div
            className={`rounded-xl px-4 py-3 text-sm border ${
              feedback.type === "ok"
                ? "bg-emerald-50 border-emerald-200 text-[#0D6E5D]"
                : "bg-red-50 border-red-200 text-red-700"
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* Saldo Cuti */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {balances.map((b) => {
            const remaining = b.allocated + b.carryOver - b.used - b.pending;
            return (
              <div
                key={b.id}
                className="rounded-2xl bg-white border border-emerald-950/10 p-5 shadow-sm"
              >
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {b.leaveType.name} ({b.year})
                </p>
                <p className="text-3xl font-bold text-[#1F3B2D] mt-1">
                  {remaining} hari
                </p>
                <p className="text-xs text-slate-500 mt-2">
                  Kuota: {b.allocated + b.carryOver} · Terpakai: {b.used} ·
                  Ditahan (Pending): {b.pending}
                </p>
              </div>
            );
          })}
        </section>

        {/* Absensi + Form Cuti */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-2xl bg-white border border-emerald-950/10 p-6 shadow-sm space-y-4">
            <h2 className="text-lg font-semibold text-[#1F3B2D]">
              Absensi Harian (WIB)
            </h2>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Catatan opsional (misal: WFH / Sprint sync)"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
            <div className="flex gap-3">
              <button
                disabled={busy}
                onClick={() => handleClock("CLOCK_IN")}
                className="flex-1 rounded-xl bg-[#0D6E5D] hover:bg-[#14A085] text-white font-medium py-2.5 text-sm cursor-pointer"
              >
                Clock-In
              </button>
              <button
                disabled={busy}
                onClick={() => handleClock("CLOCK_OUT")}
                className="flex-1 rounded-xl border border-[#0D6E5D] text-[#0D6E5D] hover:bg-emerald-50 font-medium py-2.5 text-sm cursor-pointer"
              >
                Clock-Out
              </button>
            </div>
          </div>

          <form
            onSubmit={handleSubmitLeave}
            className="rounded-2xl bg-white border border-emerald-950/10 p-6 shadow-sm space-y-3"
          >
            <h2 className="text-lg font-semibold text-[#1F3B2D]">
              Ajukan Cuti
            </h2>
            <select
              value={leaveTypeId}
              onChange={(e) => setLeaveTypeId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm bg-white"
            >
              {leaveTypes.map((lt) => (
                <option key={lt.id} value={lt.id}>
                  {lt.name} ({lt.code})
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="date"
                required
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <textarea
              required
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Alasan pengajuan cuti..."
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-[#1F3B2D] hover:bg-[#0D6E5D] text-white font-medium py-2.5 text-sm cursor-pointer"
            >
              Kirim Pengajuan
            </button>
          </form>
        </section>

        {/* Tabel Riwayat & Approval */}
        <section className="rounded-2xl bg-white border border-emerald-950/10 p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-[#1F3B2D] mb-4">
            Daftar Pengajuan Cuti
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 pr-4">Karyawan</th>
                  <th className="py-2.5 pr-4">Jenis</th>
                  <th className="py-2.5 pr-4">Tanggal</th>
                  <th className="py-2.5 pr-4">Hari</th>
                  <th className="py-2.5 pr-4">Status</th>
                  {canDecide && <th className="py-2.5">Aksi</th>}
                </tr>
              </thead>
              <tbody>
                {leaves.map((item) => (
                  <tr key={item.id} className="border-b border-slate-100">
                    <td className="py-3 pr-4 font-medium">{item.user.name}</td>
                    <td className="py-3 pr-4">{item.leaveType.name}</td>
                    <td className="py-3 pr-4">
                      {item.startDate.slice(0, 10)} s/d{" "}
                      {item.endDate.slice(0, 10)}
                    </td>
                    <td className="py-3 pr-4">{item.daysCount}</td>
                    <td className="py-3 pr-4">
                      <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
                        {item.status}
                      </span>
                    </td>
                    {canDecide && (
                      <td className="py-3 space-x-2 whitespace-nowrap">
                        {item.status === "PENDING" &&
                        item.user.id !== currentUser.id ? (
                          <>
                            <button
                              disabled={busy}
                              onClick={() => handleDecision(item.id, "APPROVE")}
                              className="px-2.5 py-1 rounded-lg bg-[#0D6E5D] text-white text-xs cursor-pointer"
                            >
                              Approve
                            </button>
                            <button
                              disabled={busy}
                              onClick={() => handleDecision(item.id, "REJECT")}
                              className="px-2.5 py-1 rounded-lg border border-red-300 text-red-700 text-xs cursor-pointer"
                            >
                              Reject
                            </button>
                          </>
                        ) : (
                          <span className="text-xs text-slate-400">-</span>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}
