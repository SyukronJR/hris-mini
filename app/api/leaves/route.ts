import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getSession, requireRole } from "@/lib/auth";
import {
  LeaveServiceError,
  submitLeaveRequest,
} from "@/services/leave.service";
import { Role } from "@/app/generated/prisma/client";

const createLeaveSchema = z.object({
  leaveTypeId: z.string().min(1),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reason: z.string().min(3).max(500),
});

export async function GET() {
  try {
    const session = requireRole(await getSession(), [
      Role.EMPLOYEE,
      Role.MANAGER,
      Role.HR_ADMIN,
    ]);

    const where =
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

    const items = await prisma.leaveRequest.findMany({
      where,
      include: {
        user: { select: { id: true, name: true, email: true } },
        leaveType: { select: { code: true, name: true } },
        decidedBy: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ items });
  } catch (err: unknown) {
    const status = (err as { statusCode?: number })?.statusCode ?? 500;
    return NextResponse.json({ error: (err as Error).message }, { status });
  }
}

export async function POST(req: Request) {
  try {
    const session = requireRole(await getSession(), [
      Role.EMPLOYEE,
      Role.MANAGER,
      Role.HR_ADMIN,
    ]);

    const parsed = createLeaveSchema.parse(await req.json());
    const request = await submitLeaveRequest({
      userId: session.userId,
      ...parsed,
    });

    return NextResponse.json({ item: request }, { status: 201 });
  } catch (err: unknown) {
    if (err instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Input cuti tidak valid." },
        { status: 400 },
      );
    }
    if (err instanceof LeaveServiceError) {
      return NextResponse.json(
        { error: err.message },
        { status: err.statusCode },
      );
    }
    const status = (err as { statusCode?: number })?.statusCode ?? 500;
    return NextResponse.json({ error: (err as Error).message }, { status });
  }
}
