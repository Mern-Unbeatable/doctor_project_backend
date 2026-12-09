const { prisma } = require("../../shared/lib/prisma");
const { HttpError } = require("../../shared/http/errors");
const { FINANCE_RANGE } = require("./constants");

const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const ONLINE_NAME = { en: "Online video", bn: "অনলাইন ভিডিও" };
const ALL_NAME = { en: "All chambers", bn: "সব চেম্বার" };

function text(locale, en, bn) {
  return locale === "bn" ? bn : en;
}

function isoDate(value) {
  const date = value instanceof Date ? value : new Date(value);
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${date.getUTCFullYear()}-${month}-${day}`;
}

function dayDate(iso) {
  return new Date(`${iso}T00:00:00.000Z`);
}

function todayIso() {
  return isoDate(new Date(Date.now() + DHAKA_OFFSET_MS));
}

function addDays(iso, days) {
  const date = dayDate(iso);
  date.setUTCDate(date.getUTCDate() + days);
  return isoDate(date);
}

function shiftMonth(iso, months) {
  const date = dayDate(iso);
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + months);
  const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(day, last));
  return isoDate(date);
}

function monthStart(iso) {
  return `${iso.slice(0, 7)}-01`;
}

function monthEnd(iso) {
  const date = dayDate(monthStart(iso));
  return isoDate(new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)));
}

function shortDate(iso) {
  const date = dayDate(iso);
  return `${MONTH[date.getUTCMonth()]} ${date.getUTCDate()}`;
}

function rangeLabel(start, end) {
  if (start === end) return shortDate(start);
  return `${shortDate(start)} - ${shortDate(end)}`;
}

function cents(value) {
  return Math.round(Number(value || 0) * 100);
}

function fromCents(value) {
  return value / 100;
}

function inRange(iso, start, end) {
  return iso >= start && iso <= end;
}

function isOnline(row) {
  return row.channel === "ONLINE" || !row.chamberId;
}

async function clinicDoctorId(user) {
  if (!user) return null;
  if (user.role === "DOCTOR" && user.doctorProfile) return user.id;
  if (user.role === "COMPOUNDER" && user.compounderProfile) {
    const grant = await prisma.compounderPermission.findUnique({
      where: { compounderId_area: { compounderId: user.id, area: "FINANCE" } },
    });
    if (grant && grant.allowed) return user.compounderProfile.doctorId;
  }
  return null;
}

function periodRange(period, today) {
  if (period === "today") return { start: today, end: today };
  if (period === "week") return { start: addDays(today, -6), end: today };
  return { start: monthStart(today), end: today };
}

function matchesChamber(row, chamberId) {
  if (!chamberId) return true;
  if (chamberId === "online") return isOnline(row);
  return row.chamberId === chamberId;
}

function sumNet(rows, start, end) {
  return rows.reduce((total, row) => (inRange(row.date, start, end) ? total + row.net : total), 0);
}

async function getFinance(user, query, locale) {
  const doctorId = await clinicDoctorId(user);
  if (!doctorId) {
    throw new HttpError(403, text(locale, "You cannot open finance.", "আপনি হিসাব দেখতে পারবেন না।"));
  }

  const today = todayIso();
  const week = periodRange("week", today);
  const month = periodRange("month", today);
  const selected = periodRange(query.period || "month", today);
  const chamberId = query.chamberId || null;
  const earliest = monthStart(shiftMonth(today, -(FINANCE_RANGE.months - 1)));

  const [chambers, incomeRows, appointmentRows, incomeCount] = await Promise.all([
    prisma.chamber.findMany({
      where: { doctorId },
      select: { id: true, name: true },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    }),
    prisma.incomeEntry.findMany({
      where: { doctorId, occurredOn: { gte: dayDate(earliest), lte: dayDate(today) } },
      select: { occurredOn: true, chamberId: true, channel: true, amount: true, hospitalAmount: true, netAmount: true },
    }),
    prisma.appointment.findMany({
      where: {
        doctorId,
        status: { not: "CANCELLED" },
        appointmentDate: { gte: dayDate(selected.start), lte: dayDate(selected.end) },
      },
      select: { chamberId: true },
    }),
    prisma.incomeEntry.count({
      where: {
        doctorId,
        ...(chamberId === "online" ? { OR: [{ channel: "ONLINE" }, { chamberId: null }] } : {}),
        ...(chamberId && chamberId !== "online" ? { chamberId } : {}),
      },
    }),
  ]);

  if (chamberId && chamberId !== "online" && !chambers.some((chamber) => chamber.id === chamberId)) {
    throw new HttpError(400, text(locale, "chamberId is not valid.", "chamberId সঠিক নয়।"));
  }

  const known = new Set(chambers.map((chamber) => chamber.id));
  const entries = incomeRows.map((row) => ({
    date: isoDate(row.occurredOn),
    chamberId: row.chamberId && known.has(row.chamberId) ? row.chamberId : null,
    channel: row.channel,
    collected: cents(row.amount),
    hospital: cents(row.hospitalAmount),
    net: cents(row.netAmount),
  }));
  const visible = entries.filter((row) => matchesChamber(row, chamberId));
  const visits = appointmentRows.filter((row) => matchesChamber({ chamberId: row.chamberId, channel: "CHAMBER" }, chamberId));

  const daily = [];
  for (let index = FINANCE_RANGE.days - 1; index >= 0; index -= 1) {
    const date = addDays(today, -index);
    daily.push({ date, day: Number(date.slice(8)), amount: fromCents(sumNet(visible, date, date)) });
  }

  const weekly = [];
  for (let index = FINANCE_RANGE.weeks - 1; index >= 0; index -= 1) {
    const end = addDays(today, -index * 7);
    const start = addDays(end, -6);
    weekly.push({ start, end, label: shortDate(start), amount: fromCents(sumNet(visible, start, end)) });
  }

  const monthly = [];
  for (let index = FINANCE_RANGE.months - 1; index >= 0; index -= 1) {
    const cursor = shiftMonth(today, -index);
    const start = monthStart(cursor);
    const end = index === 0 ? today : monthEnd(cursor);
    monthly.push({
      start,
      end,
      label: MONTH[Number(start.slice(5, 7)) - 1],
      amount: fromCents(sumNet(visible, start, end)),
    });
  }

  const listed = chambers.filter((chamber) => !chamberId || chamberId === chamber.id);
  const showOnline = !chamberId || chamberId === "online";

  function incomeFor(id) {
    return entries.reduce((total, row) => {
      if (!inRange(row.date, month.start, month.end)) return total;
      if (id === "online") return isOnline(row) ? total + row.net : total;
      return row.chamberId === id ? total + row.net : total;
    }, 0);
  }

  function periodIncome(id) {
    return visible.reduce((total, row) => {
      if (!inRange(row.date, selected.start, selected.end)) return total;
      if (id === "online") return isOnline(row) ? total + row.net : total;
      if (id === "all") return total + row.net;
      return row.chamberId === id ? total + row.net : total;
    }, 0);
  }

  function consultations(id) {
    return visits.filter((row) => {
      const online = !row.chamberId || !known.has(row.chamberId);
      if (id === "online") return online;
      if (id === "all") return true;
      return row.chamberId === id;
    }).length;
  }

  const incomeByChamber = [
    ...listed.map((chamber) => ({ id: chamber.id, name: chamber.name, amount: fromCents(incomeFor(chamber.id)) })),
    ...(showOnline ? [{ id: "online", name: ONLINE_NAME, amount: fromCents(incomeFor("online")) }] : []),
  ];

  const chamberIncome = [
    ...listed.map((chamber) => ({
      id: chamber.id,
      name: chamber.name,
      consultations: consultations(chamber.id),
      income: fromCents(periodIncome(chamber.id)),
    })),
    ...(showOnline
      ? [{ id: "online", name: ONLINE_NAME, consultations: consultations("online"), income: fromCents(periodIncome("online")) }]
      : []),
    {
      id: "all",
      name: ALL_NAME,
      consultations: consultations("all"),
      income: fromCents(periodIncome("all")),
    },
  ];

  const collected = { collected: 0, hospital: 0, net: 0 };
  for (const row of visible) {
    if (!inRange(row.date, selected.start, selected.end)) continue;
    collected.collected += row.collected;
    collected.hospital += row.hospital;
    collected.net += row.net;
  }

  return {
    currency: "BDT",
    today,
    hasIncome: incomeCount > 0,
    chamberId: chamberId || "all",
    chambers: [
      { id: "all", name: ALL_NAME },
      ...chambers.map((chamber) => ({ id: chamber.id, name: chamber.name })),
      { id: "online", name: ONLINE_NAME },
    ],
    summary: {
      today: fromCents(sumNet(visible, today, today)),
      week: fromCents(sumNet(visible, week.start, week.end)),
      month: fromCents(sumNet(visible, month.start, month.end)),
    },
    daily,
    weekly,
    monthly,
    incomeByChamber: {
      start: month.start,
      end: month.end,
      label: rangeLabel(month.start, month.end),
      items: incomeByChamber,
    },
    period: query.period || "month",
    periodStart: selected.start,
    periodEnd: selected.end,
    periodLabel: rangeLabel(selected.start, selected.end),
    chamberIncome,
    collections: {
      collected: fromCents(collected.collected),
      hospital: fromCents(collected.hospital),
      net: fromCents(collected.net),
    },
  };
}

module.exports = { getFinance };
