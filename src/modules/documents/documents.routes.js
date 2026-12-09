const { Router } = require("express");
const { requireAuth } = require("../auth/auth.controller");
const { uploadDocument } = require("../../shared/uploads");
const {
  deleteDocument,
  downloadDocument,
  getDocument,
  listDocuments,
  sendDocument,
  viewDocument,
} = require("./documents.controller");

const documentsRouter = Router();

documentsRouter.get("/", requireAuth, listDocuments);
documentsRouter.post("/", requireAuth, uploadDocument("file"), sendDocument);
documentsRouter.get("/:id/file", requireAuth, viewDocument);
documentsRouter.get("/:id/download", requireAuth, downloadDocument);
documentsRouter.get("/:id", requireAuth, getDocument);
documentsRouter.delete("/:id", requireAuth, deleteDocument);

module.exports = { documentsRouter };
