import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getSession, requireRole } from "@/lib/auth";
import { AttendanceStatus, Role } from "@/app/generated/prisma/client";

const clockSchema = z.object({
  action: z.enum(["CLOCK_IN", "CLOCK_OUT"]),
  notes: z.string().max(300).optional(),
});

function getWibDateAndMinutes(now = new Date()) {
  const wib = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  const dateOnly = new Date(
    Date.UTC(wib.getUTCFullYear(), wib.getUTCMonth(), wib.getUTCDate()),
  );
  const minutesFromMidnight = wib.getUTCHours() * 60 + wib.getUTCMinutes();
  return { dateOnly, minutesFromMidnight };
}

function parseHhMm(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

export async function GET() {
  try {
    const session = requireRole(await getSession(), [
      Role.EMPLOYEE,
      Role.MANAGER,
      Role.HR_ADMIN,
    ]);

    const rows = await prisma.attendance.findMany({
      where: session.role === Role.HR_ADMIN ? {} : { userId: session.userId },
      include: { user: { select: { name: true, email: true } } },
      orderBy: { date: "desc" },
      take: 30,
    });

    return NextResponse.json({ items: rows });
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
    const { action, notes } = clockSchema.parse(await req.json());

    const now = new Date();
    const { dateOnly, minutesFromMidnight } = getWibDateAndMinutes(now);

    const user = await prisma.user.findUnique({
      where: { id: session.userId },
      include: { shift: true },
    });

    const shiftStart = parseHhMm(user?.shift?.startTime ?? "09:00");
    const grace = user?.shift?.graceMinutes ?? 15;

    const existing = await prisma.attendance.findUnique({
      where: { userId_date: { userId: session.userId, date: dateOnly } },
    });

    if (action === "CLOCK_IN") {
      if (existing?.clockInAt) {
        return NextResponse.json(
          { error: "Sudah clock-in hari ini." },
          { status: 409 },
        );
      }
      const status =
        minutesFromMidnight <= shiftStart + grace
          ? AttendanceStatus.ON_TIME
          : AttendanceStatus.LATE;

      const record = await prisma.attendance.upsert({
        where: { userId_date: { userId: session.userId, date: dateOnly } },
        update: {
          clockInAt: now,
          status,
          notes: notes ?? existing?.notes ?? null,
        },
        create: {
          userId: session.userId,
          date: dateOnly,
          clockInAt: now,
          status,
          notes: notes ?? null,
        },
      });
      return NextResponse.json({ item: record }, { status: 201 });
    }

    if (!existing?.clockInAt) {
      return NextResponse.json(
        { error: "Belum clock-in hari ini." },
        { status: 400 },
      );
    }
    if (existing.clockOutAt) {
      return NextResponse.json(
        { error: "Sudah clock-out hari ini." },
        { status: 409 },
      );
    }

    const updated = await prisma.attendance.update({
      where: { id: existing.id },
      data: { clockOutAt: now, notes: notes ?? existing.notes },
    });

    return NextResponse.json({ item: updated });
  } catch (err: unknown) {
    if (err instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Input absensi tidak valid." },
        { status: 400 },
      );
    }
    const status = (err as { statusCode?: number })?.statusCode ?? 500;
    return NextResponse.json({ error: (err as Error).message }, { status });
  }
}
