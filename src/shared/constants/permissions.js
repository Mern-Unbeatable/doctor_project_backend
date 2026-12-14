const { prisma } = require("../lib/prisma");

/**
 * Switches on the compounder permission screen.
 * Messages and Finance start closed. The other 12 start open.
 * Dashboard has no switch: a compounder can still open it.
 * Clinic settings has no switch: only the doctor can change it.
 * Package Management and Consultation Fees both open the fee plans.
 */
const GROUPS = [
  {
    key: "clinic",
    label: { en: "Clinic work", bn: "ক্লিনিকের কাজ" },
    items: [
      {
        area: "APPOINTMENTS",
        defaultAllowed: true,
        label: { en: "Appointment Management", bn: "অ্যাপয়েন্টমেন্ট ব্যবস্থাপনা" },
        detail: {
          en: "See, add, confirm and cancel bookings.",
          bn: "বুকিং দেখা, যোগ, নিশ্চিত এবং বাতিল করা।",
        },
      },
      {
        area: "PATIENTS",
        defaultAllowed: true,
        label: { en: "Patient Management", bn: "রোগী ব্যবস্থাপনা" },
        detail: {
          en: "Patient records and the Patient Care page.",
          bn: "রোগীর তথ্য এবং রোগীর সেবা পাতা।",
        },
      },
      {
        area: "COLLECTIONS",
        defaultAllowed: true,
        label: { en: "Patient Collections", bn: "রোগীর কালেকশন" },
        detail: {
          en: "Record what patients pay at their chamber.",
          bn: "চেম্বারে রোগী যা দেয় তা লিখে রাখা।",
        },
      },
      {
        area: "DOCUMENTS",
        defaultAllowed: true,
        label: { en: "Document Management", bn: "ডকুমেন্ট ব্যবস্থাপনা" },
        detail: { en: "Nothing opens with this yet.", bn: "এখনো কোনো পাতা খোলে না।" },
      },
      {
        area: "MESSAGES",
        defaultAllowed: false,
        label: { en: "Messages with Patients", bn: "রোগীর সাথে বার্তা" },
        detail: {
          en: "Read and answer chats with patients.",
          bn: "রোগীর চ্যাট পড়া এবং উত্তর দেওয়া।",
        },
      },
      {
        area: "FINANCE",
        defaultAllowed: false,
        label: { en: "Finance and Income", bn: "হিসাব ও আয়" },
        detail: {
          en: "The income book, totals and charts.",
          bn: "আয়ের খাতা, মোট এবং চার্ট।",
        },
      },
    ],
  },
  {
    key: "website",
    label: { en: "Website content", bn: "ওয়েবসাইট কনটেন্ট" },
    items: [
      {
        area: "BLOG",
        defaultAllowed: true,
        label: { en: "Blog and Health Videos", bn: "ব্লগ ও স্বাস্থ্য ভিডিও" },
        detail: { en: "Blog articles and health videos.", bn: "ব্লগ লেখা এবং স্বাস্থ্য ভিডিও।" },
      },
      {
        area: "ABOUT",
        defaultAllowed: true,
        label: { en: "About Section Management", bn: "পরিচিতি ব্যবস্থাপনা" },
        detail: {
          en: "The About page: the story, plans and chambers.",
          bn: "পরিচিতি পাতা: গল্প, পরিকল্পনা এবং চেম্বার।",
        },
      },
      {
        area: "WEBSITE",
        defaultAllowed: true,
        label: { en: "Website Content Management", bn: "ওয়েবসাইট কনটেন্ট ব্যবস্থাপনা" },
        detail: {
          en: "Services, expertise and case studies.",
          bn: "সেবা, দক্ষতা এবং কেস স্টাডি।",
        },
      },
      {
        area: "PACKAGES",
        defaultAllowed: true,
        label: { en: "Package Management", bn: "প্যাকেজ ব্যবস্থাপনা" },
        detail: { en: "The fee plans shown on the website.", bn: "ওয়েবসাইটে দেখানো ফি প্ল্যান।" },
      },
      {
        area: "CONSULTATION_FEES",
        defaultAllowed: true,
        label: { en: "Consultation Fees Management", bn: "পরামর্শ ফি ব্যবস্থাপনা" },
        detail: { en: "Consultation fees.", bn: "পরামর্শ ফি।" },
      },
      {
        area: "CHAMBERS",
        defaultAllowed: true,
        label: { en: "Chambers and Hours", bn: "চেম্বার ও সময়" },
        detail: {
          en: "Chambers, opening hours and hospital charge.",
          bn: "চেম্বার, খোলার সময় এবং হাসপাতাল চার্জ।",
        },
      },
      {
        area: "REVIEWS",
        defaultAllowed: true,
        label: { en: "Patient Reviews", bn: "রোগীর রিভিউ" },
        detail: { en: "Patient reviews shown on the website.", bn: "ওয়েবসাইটে দেখানো রোগীর রিভিউ।" },
      },
      {
        area: "FAQ",
        defaultAllowed: true,
        label: { en: "FAQ Management", bn: "প্রশ্নোত্তর ব্যবস্থাপনা" },
        detail: { en: "Questions and answers on the website.", bn: "ওয়েবসাইটের প্রশ্ন ও উত্তর।" },
      },
    ],
  },
];

const PERMISSIONS = GROUPS.flatMap((group) =>
  group.items.map((item) => ({
    area: item.area,
    defaultAllowed: item.defaultAllowed,
    label: item.label,
    detail: item.detail,
    group: group.key,
  })),
);

const DOCTOR_ONLY_NAV = ["compounders"];

const openByDefault = PERMISSIONS.filter((item) => item.defaultAllowed).length;
const distinctAreas = new Set(PERMISSIONS.map((item) => item.area));

if (PERMISSIONS.length !== 14 || distinctAreas.size !== 14 || openByDefault !== 12) {
  throw new Error("Compounder access must list 14 areas, with 12 open by default.");
}

function defaultPermissionRows() {
  return PERMISSIONS.map((item) => ({
    area: item.area,
    allowed: item.defaultAllowed,
  }));
}

function permissionView(grants) {
  const allowed = new Map((grants || []).map((grant) => [grant.area, grant.allowed]));
  const groups = GROUPS.map((group) => ({
    key: group.key,
    label: group.label,
    items: group.items.map((item) => ({
      area: item.area,
      allowed: allowed.has(item.area) ? allowed.get(item.area) : item.defaultAllowed,
      label: item.label,
      detail: item.detail,
    })),
  }));
  const enabledCount = groups.reduce(
    (sum, group) => sum + group.items.filter((item) => item.allowed).length,
    0,
  );
  return { enabledCount, areaCount: PERMISSIONS.length, groups };
}

function isAreaAllowed(role, area, grants) {
  if (role === "DOCTOR") return true;
  if (role !== "COMPOUNDER") return false;
  return grants.some((grant) => grant.area === area && grant.allowed);
}

async function grantedDoctorId(user, area) {
  if (!user) return null;
  if (user.role === "DOCTOR" && user.doctorProfile) return user.id;
  if (user.role === "COMPOUNDER" && user.compounderProfile) {
    const grant = await prisma.compounderPermission.findUnique({
      where: { compounderId_area: { compounderId: user.id, area } },
    });
    if (grant && grant.allowed) return user.compounderProfile.doctorId;
  }
  return null;
}

module.exports = {
  GROUPS,
  PERMISSIONS,
  DOCTOR_ONLY_NAV,
  defaultPermissionRows,
  permissionView,
  isAreaAllowed,
  grantedDoctorId,
};
