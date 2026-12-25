// app/api/auth/login/route.ts
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { hashPassword, SESSION_COOKIE_NAME, signSession } from "@/lib/auth";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { email, password } = loginSchema.parse(body);

    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase().trim() },
      select: { id: true, name: true, role: true, isActive: true, passwordHash: true },
    });

    if (!user || !user.isActive || user.passwordHash !== hashPassword(password)) {
      return NextResponse.json({ error: "Email atau password salah." }, { status: 401 });
    }

    const token = signSession({ userId: user.id, role: user.role, name: user.name });
    const res = NextResponse.json({
      user: { id: user.id, name: user.name, role: user.role },
    });

    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });

    return res;
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: "Format input tidak valid." }, { status: 400 });
    }
    return NextResponse.json({ error: "Gagal login." }, { status: 500 });
  }
}