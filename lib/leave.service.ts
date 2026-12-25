import { prisma } from "@/lib/db";
import { calculateEffectiveLeaveDays, toUtcDateOnly } from "@/lib/leave-calc";
import { AuditAction, LeaveRequestStatus } from "@/app/generated/prisma/client";

export class LeaveServiceError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

export async function submitLeaveRequest(input: {
  userId: string;
  leaveTypeId: string;
  startDate: string;
  endDate: string;
  reason: string;
}) {
  const startDate = toUtcDateOnly(input.startDate);
  const endDate = toUtcDateOnly(input.endDate);
  const year = startDate.getUTCFullYear();

  return prisma.$transaction(async (tx) => {
    const leaveType = await tx.leaveType.findUnique({
      where: { id: input.leaveTypeId },
    });
    if (!leaveType) {
      throw new LeaveServiceError("Jenis cuti tidak ditemukan.", 404);
    }

    const holidays = await tx.holiday.findMany({
      where: {
        date: {
          gte: new Date(Date.UTC(year, 0, 1)),
          lte: new Date(Date.UTC(year, 11, 31)),
        },
      },
      select: { date: true },
    });

    const holidaySet = new Set(
      holidays.map((h) => h.date.toISOString().slice(0, 10)),
    );

    const calc = calculateEffectiveLeaveDays(startDate, endDate, holidaySet);
    if (calc.error) {
      throw new LeaveServiceError(calc.error, 400);
    }

    const overlapping = await tx.leaveRequest.findFirst({
      where: {
        userId: input.userId,
        status: {
          in: [LeaveRequestStatus.PENDING, LeaveRequestStatus.APPROVED],
        },
        startDate: { lte: endDate },
        endDate: { gte: startDate },
      },
      select: { id: true },
    });

    if (overlapping) {
      throw new LeaveServiceError(
        "Tanggal cuti bentrok dengan pengajuan PENDING atau APPROVED yang sudah ada.",
        409,
      );
    }

    let beforeBalance = null;
    let afterBalance = null;

    if (leaveType.deductsQuota) {
      const balance = await tx.leaveBalance.findUnique({
        where: {
          userId_leaveTypeId_year: {
            userId: input.userId,
            leaveTypeId: leaveType.id,
            year,
          },
        },
      });

      if (!balance) {
        throw new LeaveServiceError(
          `Saldo cuti tahun ${year} belum dialokasikan.`,
          400,
        );
      }

      const remaining =
        balance.allocated + balance.carryOver - balance.used - balance.pending;
      if (remaining < calc.daysCount) {
        throw new LeaveServiceError(
          `Saldo cuti tidak cukup. Sisa efektif: ${remaining} hari, diminta: ${calc.daysCount} hari.`,
          400,
        );
      }

      beforeBalance = balance;
      afterBalance = await tx.leaveBalance.update({
        where: { id: balance.id },
        data: { pending: { increment: calc.daysCount } },
      });
    }

    const request = await tx.leaveRequest.create({
      data: {
        userId: input.userId,
        leaveTypeId: leaveType.id,
        startDate,
        endDate,
        daysCount: calc.daysCount,
        reason: input.reason.trim(),
        status: LeaveRequestStatus.PENDING,
      },
    });

    await tx.auditLog.create({
      data: {
        actorId: input.userId,
        action: AuditAction.LEAVE_SUBMITTED,
        entityType: "LeaveRequest",
        entityId: request.id,
        beforeJson: beforeBalance ? { balance: beforeBalance } : undefined,
        afterJson: {
          requestId: request.id,
          daysCount: calc.daysCount,
          balance: afterBalance,
        },
        note: "Pengajuan cuti baru",
      },
    });

    return request;
  });
}

export async function decideLeaveRequest(input: {
  requestId: string;
  actorId: string;
  decision: "APPROVE" | "REJECT";
  rejectReason?: string;
}) {
  if (input.decision === "REJECT" && !input.rejectReason?.trim()) {
    throw new LeaveServiceError("Alasan penolakan wajib diisi.", 400);
  }

  return prisma.$transaction(async (tx) => {
    const req = await tx.leaveRequest.findUnique({
      where: { id: input.requestId },
      include: { leaveType: true },
    });

    if (!req) {
      throw new LeaveServiceError("Pengajuan cuti tidak ditemukan.", 404);
    }

    if (req.status !== LeaveRequestStatus.PENDING) {
      throw new LeaveServiceError(
        `Pengajuan sudah diproses dengan status ${req.status}.`,
        409,
      );
    }

    const year = req.startDate.getUTCFullYear();
    let beforeBalance = null;
    let afterBalance = null;

    if (req.leaveType.deductsQuota) {
      const balance = await tx.leaveBalance.findUnique({
        where: {
          userId_leaveTypeId_year: {
            userId: req.userId,
            leaveTypeId: req.leaveTypeId,
            year,
          },
        },
      });

      if (!balance) {
        throw new LeaveServiceError("Saldo cuti tidak ditemukan.", 404);
      }

      beforeBalance = balance;
      afterBalance = await tx.leaveBalance.update({
        where: { id: balance.id },
        data:
          input.decision === "APPROVE"
            ? {
                pending: { decrement: req.daysCount },
                used: { increment: req.daysCount },
              }
            : {
                pending: { decrement: req.daysCount },
              },
      });
    }

    const nextStatus =
      input.decision === "APPROVE"
        ? LeaveRequestStatus.APPROVED
        : LeaveRequestStatus.REJECTED;

    const updated = await tx.leaveRequest.update({
      where: { id: req.id },
      data: {
        status: nextStatus,
        decidedById: input.actorId,
        decidedAt: new Date(),
        rejectReason:
          input.decision === "REJECT" ? input.rejectReason?.trim() : null,
      },
    });

    await tx.auditLog.create({
      data: {
        actorId: input.actorId,
        action:
          input.decision === "APPROVE"
            ? AuditAction.LEAVE_APPROVED
            : AuditAction.LEAVE_REJECTED,
        entityType: "LeaveRequest",
        entityId: req.id,
        beforeJson: { status: req.status, balance: beforeBalance },
        afterJson: { status: nextStatus, balance: afterBalance },
        note: input.rejectReason?.trim() ?? null,
      },
    });

    return updated;
  });
}
