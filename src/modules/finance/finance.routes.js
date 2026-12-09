const { Router } = require("express");
const { requireAuth } = require("../auth/auth.controller");
const { getFinance } = require("./finance.controller");

const financeRouter = Router();

financeRouter.get("/", requireAuth, getFinance);

module.exports = { financeRouter };
