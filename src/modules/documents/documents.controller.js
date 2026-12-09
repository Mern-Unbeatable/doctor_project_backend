const path = require("path");
const { HttpError } = require("../../shared/http/errors");
const { storedFilePath } = require("../../shared/uploads");
const documentService = require("./documents.service");
const { parseListQuery, parseSend } = require("./documents.validation");

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function documentId(req) {
  if (!UUID.test(req.params.id || "")) {
    throw new HttpError(404, req.locale === "bn" ? "ডকুমেন্ট পাওয়া যায়নি।" : "Document not found.");
  }
  return req.params.id;
}

function downloadName(row) {
  const raw = row.fileName || row.name || "document";
  const cleaned = String(raw).replace(/[\r\n"]/g, "").trim() || "document";
  if (path.extname(cleaned)) return cleaned;
  const ext = path.extname(storedFilePath(row.fileUrl) || "");
  return `${cleaned}${ext}`;
}

async function listDocuments(req, res, next) {
  try {
    const query = parseListQuery(req.query, req.locale);
    res.json(await documentService.listDocuments(req.authUser, query, req.locale, documentService.requestBase(req)));
  } catch (error) {
    next(error);
  }
}

async function sendDocument(req, res, next) {
  try {
    const body = parseSend(req.body, req.locale);
    const row = await documentService.sendDocument(
      req.authUser,
      body,
      req.file,
      req.locale,
      documentService.requestBase(req),
    );
    res.status(201).json(row);
  } catch (error) {
    next(error);
  }
}

async function getDocument(req, res, next) {
  try {
    res.json(
      await documentService.getDocument(req.authUser, documentId(req), req.locale, documentService.requestBase(req)),
    );
  } catch (error) {
    next(error);
  }
}

async function sendFile(req, res, next, attachment) {
  try {
    const row = await documentService.openDocument(req.authUser, documentId(req), req.locale);
    const fullPath = storedFilePath(row.fileUrl);
    const disposition = attachment ? "attachment" : "inline";
    res.setHeader("Content-Type", row.mimeType || "application/octet-stream");
    res.setHeader("Content-Disposition", `${disposition}; filename="${downloadName(row)}"`);
    res.sendFile(fullPath, (error) => {
      if (error && !res.headersSent) next(error);
    });
  } catch (error) {
    next(error);
  }
}

function viewDocument(req, res, next) {
  return sendFile(req, res, next, false);
}

function downloadDocument(req, res, next) {
  return sendFile(req, res, next, true);
}

async function deleteDocument(req, res, next) {
  try {
    res.json(await documentService.deleteDocument(req.authUser, documentId(req), req.locale));
  } catch (error) {
    next(error);
  }
}

module.exports = {
  listDocuments,
  sendDocument,
  getDocument,
  viewDocument,
  downloadDocument,
  deleteDocument,
};
