/**
 * Compounder access matches the clinic screen: 14 areas, 11 open from the start.
 * Messages, Finance, and Clinic Settings stay closed until the doctor allows them.
 * Only the doctor can add compounders.
 *
 * Publications covers Blog, Health Videos, and Case Studies.
 * Services covers Services and Home Services.
 * Practice info covers Chambers, Reviews, and FAQ.
 */
const PERMISSIONS = [
  {
    area: "DASHBOARD",
    defaultAllowed: true,
    nav: ["dashboard"],
    label: { en: "Dashboard", bn: "ড্যাশবোর্ড" },
  },
  {
    area: "APPOINTMENTS",
    defaultAllowed: true,
    nav: ["appointments"],
    label: { en: "Appointments", bn: "অ্যাপয়েন্টমেন্ট" },
  },
  {
    area: "PATIENTS",
    defaultAllowed: true,
    nav: ["patients"],
    label: { en: "Patients", bn: "রোগী" },
  },
  {
    area: "PATIENT_CARE",
    defaultAllowed: true,
    nav: ["patient-care"],
    label: { en: "Patient Care", bn: "রোগীর সেবা" },
  },
  {
    area: "NOTIFICATIONS",
    defaultAllowed: true,
    nav: ["notifications"],
    label: { en: "Notifications", bn: "বিজ্ঞপ্তি" },
  },
  {
    area: "ABOUT",
    defaultAllowed: true,
    nav: ["about"],
    label: { en: "About Page", bn: "পরিচিতি" },
  },
  {
    area: "PUBLICATIONS",
    defaultAllowed: true,
    nav: ["blog", "health-videos", "case-studies"],
    label: { en: "Blog, videos and case studies", bn: "ব্লগ, ভিডিও ও কেস স্টাডি" },
  },
  {
    area: "SERVICES",
    defaultAllowed: true,
    nav: ["services", "home-services"],
    label: { en: "Services", bn: "সেবা" },
  },
  {
    area: "EXPERTISE",
    defaultAllowed: true,
    nav: ["expertise"],
    label: { en: "Expertise", bn: "দক্ষতা" },
  },
  {
    area: "FEES",
    defaultAllowed: true,
    nav: ["fees"],
    label: { en: "Fees", bn: "ফি" },
  },
  {
    area: "PRACTICE_INFO",
    defaultAllowed: true,
    nav: ["chambers", "reviews", "faq"],
    label: { en: "Chambers, reviews and FAQ", bn: "চেম্বার, রিভিউ ও প্রশ্নোত্তর" },
  },
  {
    area: "MESSAGES",
    defaultAllowed: false,
    nav: ["messages"],
    label: { en: "Messages", bn: "বার্তা" },
  },
  {
    area: "FINANCE",
    defaultAllowed: false,
    nav: ["finance"],
    label: { en: "Finance", bn: "হিসাব" },
  },
  {
    area: "CLINIC_SETTINGS",
    defaultAllowed: false,
    nav: ["settings"],
    label: { en: "Clinic settings", bn: "ক্লিনিক সেটিংস" },
  },
];

const DOCTOR_ONLY_NAV = ["compounders"];

const openByDefault = PERMISSIONS.filter((item) => item.defaultAllowed).length;
const distinctAreas = new Set(PERMISSIONS.map((item) => item.area));

if (PERMISSIONS.length !== 14 || distinctAreas.size !== 14 || openByDefault !== 11) {
  throw new Error("Compounder access must list 14 areas, with 11 open by default.");
}

function defaultPermissionRows() {
  return PERMISSIONS.map((item) => ({
    area: item.area,
    allowed: item.defaultAllowed,
  }));
}

function isAreaAllowed(role, area, grants) {
  if (role === "DOCTOR") return true;
  if (role !== "COMPOUNDER") return false;
  return grants.some((grant) => grant.area === area && grant.allowed);
}

module.exports = {
  PERMISSIONS,
  DOCTOR_ONLY_NAV,
  defaultPermissionRows,
  isAreaAllowed,
};
