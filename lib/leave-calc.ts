export function toUtcDateOnly(date: Date | string): Date {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()),
  );
}

export function calculateEffectiveLeaveDays(
  startDateInput: Date | string,
  endDateInput: Date | string,
  holidayIsoDates: Set<string>,
): { daysCount: number; error?: string } {
  const start = toUtcDateOnly(startDateInput);
  const end = toUtcDateOnly(endDateInput);

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return { daysCount: 0, error: "Format tanggal tidak valid." };
  }

  if (start > end) {
    return {
      daysCount: 0,
      error: "Tanggal mulai tidak boleh lebih besar dari tanggal selesai.",
    };
  }

  let daysCount = 0;
  const cursor = new Date(start);

  while (cursor <= end) {
    const dayOfWeek = cursor.getUTCDay(); // 0 = Minggu, 6 = Sabtu
    const isoDate = cursor.toISOString().slice(0, 10);

    if (dayOfWeek !== 0 && dayOfWeek !== 6 && !holidayIsoDates.has(isoDate)) {
      daysCount += 1;
    }

    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  if (daysCount === 0) {
    return {
      daysCount: 0,
      error: "Rentang tanggal hanya jatuh pada akhir pekan atau hari libur.",
    };
  }

  return { daysCount };
}

export function hasDateOverlap(
  aStart: Date,
  aEnd: Date,
  bStart: Date,
  bEnd: Date,
): boolean {
  const s1 = toUtcDateOnly(aStart).getTime();
  const e1 = toUtcDateOnly(aEnd).getTime();
  const s2 = toUtcDateOnly(bStart).getTime();
  const e2 = toUtcDateOnly(bEnd).getTime();

  return s1 <= e2 && e1 >= s2;
}
