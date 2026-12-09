const { prisma } = require("../../shared/lib/prisma");
const { HttpError } = require("../../shared/http/errors");

const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;
const WEEK = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTH_LONG = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const STATUS_TEXT = {
  PENDING: ["Pending", "অপেক্ষমাণ"],
  CONFIRMED: ["Confirmed", "নিশ্চিত"],
  COMPLETED: ["Completed", "সম্পন্ন"],
  CANCELLED: ["Cancelled", "বাতিল"],
};
const TYPE_TEXT = {
  PRESCRIPTION: "Prescription",
  MEDICAL_REPORT: "Medical report",
  DOCUMENT: "Document",
  DOCUMENT_IMAGE: "Document image",
};

function text(locale, en, bn) {
  return locale === "bn" ? bn : en;
}

function dhakaNow() {
  return new Date(Date.now() + DHAKA_OFFSET_MS);
}

function todayIso() {
  const date = dhakaNow();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${date.getUTCFullYear()}-${month}-${day}`;
}

function nowClock() {
  const date = dhakaNow();
  return `${String(date.getUTCHours()).padStart(2, "0")}:${String(date.getUTCMinutes()).padStart(2, "0")}`;
}

function isoDate(value) {
  if (!value) return null;
  const date = new Date(value);
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${date.getUTCFullYear()}-${month}-${day}`;
}

function dayDate(iso) {
  return new Date(`${iso}T00:00:00.000Z`);
}

function dateText(iso) {
  if (!iso) return "";
  const date = new Date(`${iso}T00:00:00.000Z`);
  return `${WEEK[date.getUTCDay()]}, ${MONTH[date.getUTCMonth()]} ${date.getUTCDate()}`;
}

function clockText(value) {
  if (!value) return "";
  const [hourText, minute] = value.split(":");
  const hour = Number(hourText);
  const suffix = hour >= 12 ? "PM" : "AM";
  const twelve = hour % 12 || 12;
  return `${twelve}:${minute} ${suffix}`;
}

function greeting(name, locale) {
  const hour = dhakaNow().getUTCHours();
  let en = "Good Evening";
  let bn = "শুভ সন্ধ্যা";
  if (hour < 5 || hour >= 21) {
    en = "Good Night";
    bn = "শুভ রাত্রি";
  } else if (hour < 12) {
    en = "Good Morning";
    bn = "সুপ্রভাত";
  } else if (hour < 17) {
    en = "Good Afternoon";
    bn = "শুভ অপরাহ্ন";
  }
  const hello = text(locale, en, bn);
  return name ? `${hello}, ${name}!` : `${hello}!`;
}

function initials(name) {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return "";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function statusText(status, locale) {
  const pair = STATUS_TEXT[status] || [status, status];
  return locale === "bn" ? pair[1] : pair[0];
}

function localized(value, locale) {
  if (!value || typeof value !== "object") return "";
  const primary = locale === "bn" ? value.bn : value.en;
  const fallback = locale === "bn" ? value.en : value.bn;
  return String(primary || fallback || "").trim();
}

function phoneText(phone) {
  if (!phone) return "";
  const digits = String(phone).replace(/\D/g, "");
  if (digits.startsWith("880") && digits.length === 13) {
    return `+880 ${digits.slice(3, 7)} ${digits.slice(7)}`;
  }
  return phone;
}

function ageOf(patient, today) {
  if (!patient) return null;
  if (patient.age !== null && patient.age !== undefined) return patient.age;
  if (!patient.dateOfBirth) return null;
  const birth = isoDate(patient.dateOfBirth);
  let age = Number(today.slice(0, 4)) - Number(birth.slice(0, 4));
  if (today.slice(5) < birth.slice(5)) age -= 1;
  return age < 0 ? null : age;
}

function bySchedule(left, right) {
  const leftDate = isoDate(left.appointmentDate);
  const rightDate = isoDate(right.appointmentDate);
  if (leftDate !== rightDate) return leftDate < rightDate ? -1 : 1;
  if (left.appointmentTime && right.appointmentTime && left.appointmentTime !== right.appointmentTime) {
    return left.appointmentTime < right.appointmentTime ? -1 : 1;
  }
  if (left.appointmentTime && !right.appointmentTime) return -1;
  if (!left.appointmentTime && right.appointmentTime) return 1;
  return new Date(left.createdAt) - new Date(right.createdAt);
}

function isAhead(row, today, clock) {
  const date = isoDate(row.appointmentDate);
  if (date > today) return true;
  if (date < today) return false;
  if (!row.appointmentTime) return true;
  return row.appointmentTime >= clock;
}

function placeText(row, locale) {
  if (!row.chamber) return text(locale, "Online", "অনলাইন");
  return [localized(row.chamber.name, locale), localized(row.chamber.address, locale)].filter(Boolean).join(", ");
}

function listItem(row) {
  return {
    appointmentId: row.id,
    patientId: row.patientId,
    patientName: row.patientName,
    initials: initials(row.patientName),
    service: row.serviceLabel,
    time: row.appointmentTime,
    timeText: clockText(row.appointmentTime),
    status: row.status,
  };
}

function consultationOf(row, today, locale) {
  const patient = row.patient;
  const age = ageOf(patient, today);
  const lastVisit = patient ? isoDate(patient.lastVisit) : null;
  const phone = row.phone || (patient && patient.phone) || "";
  const timeText = clockText(row.appointmentTime);
  return {
    appointmentId: row.id,
    patientId: row.patientId,
    patientName: row.patientName,
    initials: initials(row.patientName),
    age,
    ageText: age === null ? "" : text(locale, `${age} years`, `${age} বছর`),
    nextVisitText: timeText ? text(locale, `Next visit ${timeText}`, `পরের ভিজিট ${timeText}`) : "",
    status: row.status,
    statusText: statusText(row.status, locale),
    condition: (patient && patient.mainCondition) || "",
    service: row.serviceLabel,
    phone,
    phoneText: phoneText(phone),
    lastVisit,
    lastVisitText: dateText(lastVisit),
    notes: row.notes || (patient && patient.notes) || "",
  };
}

function upcomingOf(row) {
  const date = isoDate(row.appointmentDate);
  const timeText = clockText(row.appointmentTime);
  return {
    appointmentId: row.id,
    patientName: row.patientName,
    initials: initials(row.patientName),
    date,
    dateText: dateText(date),
    time: row.appointmentTime,
    timeText,
    whenText: timeText ? `${dateText(date)} | ${timeText}` : dateText(date),
  };
}

function postTitle(post, locale) {
  const bold = localized(post.titleBold, locale);
  const light = localized(post.titleLight, locale);
  return [bold, light].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
}

function uploadedAtText(value) {
  const date = new Date(new Date(value).getTime() + DHAKA_OFFSET_MS);
  let hours = date.getUTCHours();
  const minutes = String(date.getUTCMinutes()).padStart(2, "0");
  const suffix = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;
  return `${MONTH[date.getUTCMonth()]} ${date.getUTCDate()}, ${date.getUTCFullYear()}, ${hours}.${minutes} ${suffix}`;
}

function documentCard(row, baseUrl) {
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    typeText: TYPE_TEXT[row.type] || row.type,
    uploadedAtText: uploadedAtText(row.createdAt),
    viewUrl: `${baseUrl}/api/documents/${row.id}/file`,
    downloadUrl: `${baseUrl}/api/documents/${row.id}/download`,
  };
}

async function clinicDoctorId(user) {
  if (!user) return null;
  if (user.role === "DOCTOR" && user.doctorProfile) return user.id;
  if (user.role === "COMPOUNDER" && user.compounderProfile) {
    const grant = await prisma.compounderPermission.findUnique({
      where: { compounderId_area: { compounderId: user.id, area: "DASHBOARD" } },
    });
    if (grant && grant.allowed) return user.compounderProfile.doctorId;
  }
  return null;
}

const appointmentInclude = {
  patient: {
    select: {
      age: true,
      dateOfBirth: true,
      mainCondition: true,
      phone: true,
      lastVisit: true,
      notes: true,
    },
  },
  chamber: { select: { name: true, address: true } },
};

async function doctorDashboard(user, query, locale) {
  const doctorId = await clinicDoctorId(user);
  if (!doctorId) {
    throw new HttpError(403, text(locale, "You cannot open the dashboard.", "আপনি ড্যাশবোর্ড দেখতে পারবেন না।"));
  }
  const today = todayIso();
  const selected = query.date || today;
  const todayDate = dayDate(today);
  const selectedDate = dayDate(selected);
  const [year, month] = selected.split("-").map(Number);
  const monthStart = new Date(Date.UTC(year, month - 1, 1));
  const monthEnd = new Date(Date.UTC(year, month, 1));
  const active = { doctorId, status: { not: "CANCELLED" } };

  const [doctor, visitsToday, pendingRequests, confirmedToday, dayRows, monthRows, upcomingRows, latestPost] =
    await Promise.all([
      prisma.doctorProfile.findUnique({
        where: { id: doctorId },
        select: { fullName: true, specialty: true, photoUrl: true },
      }),
      prisma.appointment.count({ where: { ...active, appointmentDate: todayDate } }),
      prisma.appointment.count({ where: { doctorId, status: "PENDING" } }),
      prisma.appointment.count({ where: { doctorId, status: "CONFIRMED", appointmentDate: todayDate } }),
      prisma.appointment.findMany({
        where: { ...active, appointmentDate: selectedDate },
        include: appointmentInclude,
        orderBy: [{ appointmentTime: "asc" }, { createdAt: "asc" }],
      }),
      prisma.appointment.findMany({
        where: { ...active, appointmentDate: { gte: monthStart, lt: monthEnd } },
        select: { appointmentDate: true },
        distinct: ["appointmentDate"],
      }),
      prisma.appointment.findMany({
        where: { ...active, appointmentDate: { gte: todayDate } },
        orderBy: [{ appointmentDate: "asc" }, { createdAt: "asc" }],
        take: 200,
      }),
      prisma.blogPost.findFirst({
        where: { doctorId },
        orderBy: [{ publishedOn: "desc" }, { createdAt: "desc" }],
      }),
    ]);

  const patientList = [...dayRows].sort(bySchedule);
  let selectedRow = null;
  if (query.appointmentId) {
    selectedRow = patientList.find((row) => row.id === query.appointmentId) || null;
    if (!selectedRow) {
      selectedRow = await prisma.appointment.findFirst({
        where: { id: query.appointmentId, doctorId },
        include: appointmentInclude,
      });
      if (!selectedRow) {
        throw new HttpError(404, text(locale, "Appointment not found.", "অ্যাপয়েন্টমেন্ট পাওয়া যায়নি।"));
      }
    }
  } else {
    selectedRow = patientList[0] || null;
  }

  const upcomingRow = [...upcomingRows].sort(bySchedule).find((row) => isAhead(row, today, nowClock()));
  const doctorName = doctor ? doctor.fullName : "";

  return {
    role: "DOCTOR",
    greeting: greeting(doctorName, locale),
    doctorName,
    specialty: doctor ? doctor.specialty : "",
    photoUrl: doctor ? doctor.photoUrl : null,
    today,
    date: selected,
    visitsToday,
    pendingRequests,
    confirmedToday,
    patientList: patientList.map(listItem),
    consultation: selectedRow ? consultationOf(selectedRow, today, locale) : null,
    upcoming: upcomingRow ? upcomingOf(upcomingRow) : null,
    calendar: {
      year,
      month,
      monthText: `${MONTH_LONG[month - 1]} ${year}`,
      today,
      selected,
      dates: monthRows.map((row) => isoDate(row.appointmentDate)).sort(),
    },
    latestPost: latestPost
      ? {
          id: latestPost.id,
          slug: latestPost.slug,
          title: postTitle(latestPost, locale),
          imageUrl: latestPost.imageUrl,
          publishedOn: isoDate(latestPost.publishedOn),
        }
      : null,
  };
}

function patientVisit(row, locale) {
  if (!row) return null;
  const date = isoDate(row.appointmentDate);
  const timeText = clockText(row.appointmentTime);
  const day = dateText(date);
  return {
    appointmentId: row.id,
    date,
    dateText: day,
    time: row.appointmentTime,
    timeText,
    whenText: timeText ? `${day} at ${timeText}` : day,
    placeText: placeText(row, locale),
    notes: row.notes || "",
  };
}

async function patientDashboard(user, locale, baseUrl) {
  if (!user.patientRecord) {
    throw new HttpError(403, text(locale, "You do not have a patient record.", "আপনার রোগীর তথ্য নেই।"));
  }
  const patientId = user.patientRecord.id;
  const today = todayIso();
  const todayDate = dayDate(today);
  const [prescriptionCount, documentCount, unreadNotificationCount, prescriptions, documents, upcomingRows] =
    await Promise.all([
      prisma.patientDocument.count({ where: { patientId, type: "PRESCRIPTION" } }),
      prisma.patientDocument.count({ where: { patientId, type: { not: "PRESCRIPTION" } } }),
      prisma.notification.count({ where: { patientId, readAt: null } }),
      prisma.patientDocument.findMany({
        where: { patientId, type: "PRESCRIPTION" },
        orderBy: { createdAt: "desc" },
        take: 4,
      }),
      prisma.patientDocument.findMany({
        where: { patientId, type: { not: "PRESCRIPTION" } },
        orderBy: { createdAt: "desc" },
        take: 4,
      }),
      prisma.appointment.findMany({
        where: {
          patientId,
          status: { not: "CANCELLED" },
          appointmentDate: { gte: todayDate },
        },
        include: { chamber: { select: { name: true, address: true } } },
        orderBy: [{ appointmentDate: "asc" }, { createdAt: "asc" }],
        take: 50,
      }),
    ]);
  const next = [...upcomingRows].sort(bySchedule).find((row) => isAhead(row, today, nowClock()));
  return {
    role: "PATIENT",
    patientName: user.patientRecord.fullName,
    phone: user.phone || "",
    nextAppointment: patientVisit(next, locale),
    prescriptionCount,
    documentCount,
    unreadNotificationCount,
    recentPrescriptions: prescriptions.map((row) => documentCard(row, baseUrl)),
    recentDocuments: documents.map((row) => documentCard(row, baseUrl)),
  };
}

async function getDashboard(user, query, locale, baseUrl) {
  if (user.role === "PATIENT") return patientDashboard(user, locale, baseUrl);
  return doctorDashboard(user, query, locale);
}

module.exports = { getDashboard };
