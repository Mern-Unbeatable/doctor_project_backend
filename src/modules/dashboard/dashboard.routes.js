const { Router } = require("express");
const { requireAuth } = require("../auth/auth.controller");
const { getDashboard } = require("./dashboard.controller");

const dashboardRouter = Router();

dashboardRouter.get("/", requireAuth, getDashboard);

module.exports = { dashboardRouter };
