const { Router } = require("express");
const { requireAuth } = require("../auth/auth.controller");
const {
  createCollection,
  updateCollection,
  deleteCollection,
  listCollections,
  lookupPatient,
} = require("./collections.controller");

const collectionsRouter = Router();

collectionsRouter.get("/lookup", requireAuth, lookupPatient);
collectionsRouter.get("/", requireAuth, listCollections);
collectionsRouter.post("/", requireAuth, createCollection);
collectionsRouter.patch("/:id", requireAuth, updateCollection);
collectionsRouter.delete("/:id", requireAuth, deleteCollection);

module.exports = { collectionsRouter };
