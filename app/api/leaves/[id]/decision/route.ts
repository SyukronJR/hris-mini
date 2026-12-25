import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getSession, requireRole } from "@/lib/auth";
import {
  decideLeaveRequest,
  LeaveServiceError,
} from "@/services/leave.service";
import { Role } from "@/app/generated/prisma/client";

const decisionSchema = z.object({
  decision: z.enum(["APPROVE", "REJECT"]),
  rejectReason: z.string().max(500).optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = requireRole(await getSession(), [
      Role.MANAGER,
      Role.HR_ADMIN,
    ]);
    const { id } = await context.params;
    const body = decisionSchema.parse(await req.json());

    if (session.role === Role.MANAGER) {
      const target = await prisma.leaveRequest.findUnique({
        where: { id },
        select: { user: { select: { managerId: true } } },
      });
      if (!target || target.user.managerId !== session.userId) {
        return NextResponse.json(
          { error: "Manager hanya bisa memproses cuti bawahan langsung." },
          { status: 403 },
        );
      }
    }

    const updated = await decideLeaveRequest({
      requestId: id,
      actorId: session.userId,
      decision: body.decision,
      rejectReason: body.rejectReason,
    });

    return NextResponse.json({ item: updated });
  } catch (err: unknown) {
    if (err instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Payload keputusan tidak valid." },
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
