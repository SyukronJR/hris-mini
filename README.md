<div align="center">

# hris-mini

![Next.js](https://img.shields.io/badge/Next.js-16-000000?style=flat-square&logo=nextdotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-7-2D3748?style=flat-square&logo=prisma&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Neon-4169E1?style=flat-square&logo=postgresql&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)

</div>

Mini HRIS web application built with **Next.js (App Router)**, **TypeScript**, **Prisma**, and **Neon PostgreSQL** for WIB-based attendance tracking, effective leave balance calculation, and multi-role leave approvals.

## Key Features

- **Custom Cookie Authentication & RBAC**: HMAC-signed session cookies with role-based access for `EMPLOYEE`, `MANAGER`, and `HR_ADMIN` (`/login`, `/dashboard`).
- **WIB Attendance Tracking**: Clock-in and clock-out endpoints (`POST /api/attendance`) with daily duplicate-entry guards and optional shift notes.
- **Automated Effective Leave Calculation**: Computes working days excluding weekends and seeded holidays (`Holiday`), with atomic `pending` balance holds to prevent quota conflicts.
- **Multi-Role Approval & Audit Flow**: Managers and HR Admins can approve or reject pending requests (`POST /api/leaves/[id]/decision`), releasing `pending` holds on rejection or moving days to `used` on approval.
- **Seeded Demo Accounts**: Ready-to-test accounts via `prisma/seed.ts` (`hr@hris-mini.local`, `manager@hris-mini.local`, `staff@hris-mini.local`).

## Tech Stack

- **Framework & Language**: Next.js 16 (App Router), React, TypeScript
- **Styling**: Tailwind CSS
- **Database & ORM**: Neon PostgreSQL, Prisma (`pg` adapter), Zod validation
- **Deployment**: Vercel

## Folder Structure

```text
hris-mini/
├── app/
│   ├── api/
│   │   ├── auth/         # Login, logout, and session handlers
│   │   ├── attendance/   # Clock-in / clock-out endpoint
│   │   └── leaves/       # Leave submission, listing, and approval decisions
│   ├── dashboard/        # Protected HRIS workspace entry
│   └── login/            # Portal sign-in page
├── components/
│   └── HrisWorkspace.tsx # Attendance, leave balance, form, and approval table UI
├── lib/                  # Auth helpers, Prisma client, and leave calculation logic
├── prisma/
│   ├── schema.prisma     # User, Attendance, LeaveType, LeaveBalance, LeaveRequest, Holiday
│   └── seed.ts           # Idempotent seed script
└── package.json
```

## Local Setup

1. **Install dependencies**:

   ```bash
   npm install
   ```

2. **Configure environment variables** in `.env` / `.env.local`:

   ```env
   DATABASE_URL="postgresql://..."
   DIRECT_URL="postgresql://..."
   AUTH_SECRET="replace-with-a-strong-random-secret"
   ```

3. **Generate Prisma client, push schema, and seed data**:

   ```bash
   npx prisma generate
   npx prisma db push
   npx tsx prisma/seed.ts
   ```

4. **Run the development server**:

   ```bash
   npm run dev
   ```

5. **Open** `http://localhost:3000/login` and sign in with the seeded accounts (`Password123!`).

## Production Build & Deploy

```bash
npm run build
npx vercel --prod
```

## Author

Developed by **Muhammad Syukron** ([GitHub: SyukronJR](https://github.com/SyukronJR)).
