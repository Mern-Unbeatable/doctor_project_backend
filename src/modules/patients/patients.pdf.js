const PDFDocument = require("pdfkit");

const COLUMN_LAYOUT = [
  { label: "PATIENT", share: 0.22, align: "left", bold: true },
  { label: "AGE / GENDER", share: 0.15, align: "left" },
  { label: "CONDITION", share: 0.2, align: "left" },
  { label: "PHONE", share: 0.2, align: "left" },
  { label: "VISITS", share: 0.08, align: "center" },
  { label: "LAST VISIT", share: 0.15, align: "left" },
];

const GENDER_LABEL = {
  MALE: "Male",
  FEMALE: "Female",
  OTHER: "Other",
};

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const INK = "#1c2b33";
const MUTED = "#6d7b86";
const BODY = "#3c4b59";
const LINE = "#e1eaeb";
const PAGE = "#e4ecee";
const CARD = "#f7fbfb";
const CARD_EDGE = "#d3e0e2";

function displayPhone(phone) {
  if (!phone) return "";
  const digits = String(phone).replace(/\D/g, "");
  if (digits.startsWith("880") && digits.length === 13) {
    return `+880 ${digits.slice(3, 7)} ${digits.slice(7)}`;
  }
  if (digits.startsWith("1") && digits.length === 11) {
    return `+1 ${digits.slice(1, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`;
  }
  return String(phone);
}

function ageGender(row) {
  const gender = row.gender ? GENDER_LABEL[row.gender] || "" : "";
  if (row.age == null && !gender) return "";
  if (row.age == null) return gender;
  if (!gender) return String(row.age);
  return `${row.age} / ${gender}`;
}

function lastVisitLabel(value) {
  if (!value) return "";
  const date = new Date(value);
  return `${WEEKDAYS[date.getUTCDay()]}, ${MONTHS[date.getUTCMonth()]} ${date.getUTCDate()}`;
}

function generatedLabel(date) {
  return `${MONTHS[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;
}

function rowValues(row) {
  return [
    row.fullName || "",
    ageGender(row),
    row.mainCondition || "",
    displayPhone(row.phone),
    String(row.visitCount ?? 0),
    lastVisitLabel(row.lastVisit),
  ];
}

function columnsFor(width) {
  return COLUMN_LAYOUT.map((column) => ({
    ...column,
    width: Math.floor(width * column.share),
  }));
}

function paintPage(doc) {
  doc.save();
  doc.rect(0, 0, doc.page.width, doc.page.height).fill(PAGE);
  doc.restore();
}

function drawPageHeading(doc, meta) {
  const left = 32;
  const rightWidth = 250;
  const rightX = doc.page.width - 32 - rightWidth;

  doc.fillColor(INK).font("Helvetica-Bold").fontSize(22);
  doc.text("Patients", left, 26, { lineBreak: false });
  doc.font("Helvetica").fontSize(9).fillColor(MUTED);
  doc.text("Patient records, kept private. They are never shown on the website.", left, 54, {
    width: 430,
    lineGap: 1,
  });

  doc.font("Helvetica-Bold").fontSize(11).fillColor(INK);
  doc.text(meta.doctorName || "Clinic", rightX, 26, { width: rightWidth, align: "right" });
  doc.font("Helvetica").fontSize(9).fillColor(MUTED);
  let metaY = 44;
  if (meta.specialty) {
    doc.text(meta.specialty, rightX, metaY, { width: rightWidth, align: "right" });
    metaY += 13;
  }
  doc.text(`Generated ${meta.generated}`, rightX, metaY, { width: rightWidth, align: "right" });
  if (meta.search) {
    doc.text(`Search: ${meta.search}`, rightX, metaY + 13, { width: rightWidth, align: "right" });
  }
}

function cardFrame(doc, meta) {
  const cardX = 28;
  const cardY = meta.search ? 102 : 88;
  const cardW = doc.page.width - 56;
  const maxCardH = doc.page.height - cardY - 28;
  const left = cardX + 20;
  const width = cardW - 40;
  const headerBand = 34;
  const footerBand = 28;
  const maxRowsH = maxCardH - headerBand - footerBand;
  return { cardX, cardY, cardW, maxCardH, left, width, headerBand, footerBand, maxRowsH };
}

function drawCard(doc, frame, cardH) {
  doc.save();
  doc.roundedRect(frame.cardX, frame.cardY, frame.cardW, cardH, 12).clip();
  doc.rect(frame.cardX, frame.cardY, frame.cardW, cardH).fill(CARD);
  doc.rect(frame.cardX, frame.cardY, frame.cardW, frame.headerBand).fill("#eef3f4");
  doc.restore();
  doc.roundedRect(frame.cardX, frame.cardY, frame.cardW, cardH, 12).lineWidth(1).stroke(CARD_EDGE);
}

function drawTableHeader(doc, frame) {
  const columns = columnsFor(frame.width);
  const headerY = frame.cardY + 12;
  doc.font("Helvetica-Bold").fontSize(8).fillColor("#7d8b96");
  let x = frame.left;
  columns.forEach((column) => {
    doc.text(column.label, x, headerY, {
      width: column.width - 12,
      align: column.align,
      lineBreak: false,
    });
    x += column.width;
  });
  return columns;
}

function rowHeight(doc, columns, values) {
  let height = 12;
  values.forEach((value, index) => {
    doc.font(columns[index].bold ? "Helvetica-Bold" : "Helvetica").fontSize(10);
    height = Math.max(height, doc.heightOfString(String(value), { width: columns[index].width - 12 }));
  });
  return height + 16;
}

function drawRow(doc, columns, values, x, y, width, last) {
  const height = rowHeight(doc, columns, values);
  let cursor = x;
  values.forEach((value, index) => {
    const column = columns[index];
    doc.font(column.bold ? "Helvetica-Bold" : "Helvetica").fontSize(10).fillColor(column.bold ? INK : BODY);
    doc.text(String(value), cursor, y + 6, {
      width: column.width - 12,
      align: column.align,
    });
    cursor += column.width;
  });
  if (!last) {
    doc
      .moveTo(x, y + height)
      .lineTo(x + width, y + height)
      .strokeColor(LINE)
      .lineWidth(0.7)
      .stroke();
  }
  return height;
}

function drawCardFooter(doc, frame, cardH, total, pageIndex, pageCount) {
  const y = frame.cardY + cardH - 18;
  const label = total === 1 ? "1 patient" : `${total} patients`;
  doc.font("Helvetica").fontSize(8).fillColor(MUTED);
  doc.text(label, frame.left, y, { lineBreak: false });
  if (pageCount > 1) {
    doc.text(`Page ${pageIndex + 1} of ${pageCount}`, frame.left, y, {
      width: frame.width,
      align: "right",
      lineBreak: false,
    });
  }
}

function packRows(doc, columns, rows, maxRowsH) {
  const measured = rows.map((row) => {
    const values = rowValues(row);
    return { values, height: rowHeight(doc, columns, values) };
  });
  const pages = [];
  let current = [];
  let used = 0;
  measured.forEach((item) => {
    if (current.length && used + item.height > maxRowsH) {
      pages.push(current);
      current = [];
      used = 0;
    }
    current.push(item);
    used += item.height;
  });
  if (current.length || !pages.length) pages.push(current);
  return pages;
}

function patientsPdf(rows, meta = {}) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      layout: "landscape",
      margin: 28,
      bufferPages: true,
    });
    const chunks = [];
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const details = {
      doctorName: meta.doctorName || "",
      specialty: meta.specialty || "",
      search: meta.search || "",
      generated: generatedLabel(meta.generatedAt || new Date()),
    };

    doc.on("pageAdded", () => paintPage(doc));
    paintPage(doc);

    const frame = cardFrame(doc, details);
    const columns = columnsFor(frame.width);
    const pages = rows.length ? packRows(doc, columns, rows, frame.maxRowsH) : [[]];

    pages.forEach((pageRows, pageIndex) => {
      if (pageIndex > 0) {
        doc.addPage();
      }
      drawPageHeading(doc, details);
      const rowsH = pageRows.reduce((sum, item) => sum + item.height, 0);
      const cardH = pageRows.length
        ? Math.min(frame.maxCardH, frame.headerBand + rowsH + frame.footerBand)
        : frame.headerBand + 72;
      drawCard(doc, frame, cardH);
      drawTableHeader(doc, frame);
      if (!pageRows.length) {
        doc.font("Helvetica").fontSize(11).fillColor(MUTED);
        doc.text("No patients.", frame.left, frame.cardY + frame.headerBand + 16, {
          width: frame.width,
          align: "center",
        });
      }
      let y = frame.cardY + frame.headerBand;
      pageRows.forEach((item, rowIndex) => {
        y += drawRow(doc, columns, item.values, frame.left, y, frame.width, rowIndex === pageRows.length - 1);
      });
      drawCardFooter(doc, frame, cardH, rows.length, pageIndex, pages.length);
    });

    doc.end();
  });
}

module.exports = { patientsPdf };
