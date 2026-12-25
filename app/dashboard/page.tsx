// app/dashboard/page.tsx
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { Role } from "@/app/generated/prisma/client";
import { HrisWorkspace } from "@/components/HrisWorkspace";

async function DashboardContent() {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }

  const leaveTypes = await prisma.leaveType.findMany({
    select: { id: true, code: true, name: true },
    orderBy: { name: "asc" },
  });

  const balances = await prisma.leaveBalance.findMany({
    where: { userId: session.userId, year: 2026 },
    include: { leaveType: { select: { code: true, name: true } } },
  });

  const whereLeaves =
    session.role === Role.HR_ADMIN
      ? {}
      : session.role === Role.MANAGER
        ? {
            OR: [
              { userId: session.userId },
              { user: { managerId: session.userId } },
            ],
          }
        : { userId: session.userId };

  const rawLeaves = await prisma.leaveRequest.findMany({
    where: whereLeaves,
    include: {
      user: { select: { id: true, name: true, email: true } },
      leaveType: { select: { code: true, name: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  const serializedLeaves = rawLeaves.map((l) => ({
    id: l.id,
    startDate: l.startDate.toISOString(),
    endDate: l.endDate.toISOString(),
    daysCount: l.daysCount,
    reason: l.reason,
    status: l.status,
    rejectReason: l.rejectReason,
    user: l.user,
    leaveType: l.leaveType,
  }));

  return (
    <HrisWorkspace
      currentUser={{
        id: session.userId,
        name: session.name,
        role: session.role,
      }}
      leaveTypes={leaveTypes}
      balances={balances}
      initialLeaves={serializedLeaves}
    />
  );
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F5F7F6] flex items-center justify-center text-sm text-slate-600">
          Memuat workspace HRIS Mini...
        </div>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}
