import "dotenv/config";
import {
  PrismaClient,
  Role,
  AttendanceStatus,
} from "../app/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import crypto from "crypto";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL wajib diisi di .env.");
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

function hashPassword(plain: string): string {
  return crypto.createHash("sha256").update(plain).digest("hex");
}

async function main() {
  const engineering = await prisma.department.upsert({
    where: { name: "Engineering" },
    update: {},
    create: { name: "Engineering" },
  });

  const shiftRegular = await prisma.shift.upsert({
    where: { name: "Regular WIB" },
    update: {},
    create: {
      name: "Regular WIB",
      startTime: "09:00",
      endTime: "17:00",
      graceMinutes: 15,
    },
  });

  const annualLeave = await prisma.leaveType.upsert({
    where: { code: "ANNUAL" },
    update: {},
    create: {
      code: "ANNUAL",
      name: "Cuti Tahunan",
      defaultQuota: 12,
      deductsQuota: true,
    },
  });

  const sickLeave = await prisma.leaveType.upsert({
    where: { code: "SICK" },
    update: {},
    create: {
      code: "SICK",
      name: "Sakit",
      defaultQuota: 6,
      deductsQuota: false,
    },
  });

  const hrAdmin = await prisma.user.upsert({
    where: { email: "hr@hris-mini.local" },
    update: {},
    create: {
      name: "Siti HR Admin",
      email: "hr@hris-mini.local",
      passwordHash: hashPassword("Password123!"),
      role: Role.HR_ADMIN,
      departmentId: engineering.id,
      shiftId: shiftRegular.id,
    },
  });

  const manager = await prisma.user.upsert({
    where: { email: "manager@hris-mini.local" },
    update: {},
    create: {
      name: "Budi Tech Lead",
      email: "manager@hris-mini.local",
      passwordHash: hashPassword("Password123!"),
      role: Role.MANAGER,
      departmentId: engineering.id,
      shiftId: shiftRegular.id,
      managerId: hrAdmin.id,
    },
  });

  const staff = await prisma.user.upsert({
    where: { email: "staff@hris-mini.local" },
    update: {},
    create: {
      name: "Rina Fullstack",
      email: "staff@hris-mini.local",
      passwordHash: hashPassword("Password123!"),
      role: Role.EMPLOYEE,
      departmentId: engineering.id,
      shiftId: shiftRegular.id,
      managerId: manager.id,
    },
  });

  const holidays = [
    { date: new Date("2026-01-01"), name: "Tahun Baru Masehi" },
    { date: new Date("2026-08-17"), name: "HUT RI" },
    { date: new Date("2026-12-25"), name: "Natal" },
  ];

  for (const h of holidays) {
    await prisma.holiday.upsert({
      where: { date: h.date },
      update: { name: h.name },
      create: h,
    });
  }

  for (const user of [manager, staff]) {
    await prisma.leaveBalance.upsert({
      where: {
        userId_leaveTypeId_year: {
          userId: user.id,
          leaveTypeId: annualLeave.id,
          year: 2026,
        },
      },
      update: {},
      create: {
        userId: user.id,
        leaveTypeId: annualLeave.id,
        year: 2026,
        allocated: 12,
        used: 2,
        pending: 0,
      },
    });

    await prisma.leaveBalance.upsert({
      where: {
        userId_leaveTypeId_year: {
          userId: user.id,
          leaveTypeId: sickLeave.id,
          year: 2026,
        },
      },
      update: {},
      create: {
        userId: user.id,
        leaveTypeId: sickLeave.id,
        year: 2026,
        allocated: 6,
        used: 0,
        pending: 0,
      },
    });
  }

  await prisma.attendance.upsert({
    where: {
      userId_date: {
        userId: staff.id,
        date: new Date("2026-12-24"),
      },
    },
    update: {},
    create: {
      userId: staff.id,
      date: new Date("2026-12-24"),
      clockInAt: new Date("2026-12-24T01:55:00.000Z"),
      clockOutAt: new Date("2026-12-24T10:05:00.000Z"),
      status: AttendanceStatus.ON_TIME,
      notes: "WFH - Sprint review",
    },
  });

  console.log("Seed HRIS Mini selesai.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
