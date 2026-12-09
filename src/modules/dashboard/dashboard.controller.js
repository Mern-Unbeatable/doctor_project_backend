const { publicBase } = require("../../shared/uploads");
const dashboardService = require("./dashboard.service");
const { parseDashboardQuery } = require("./dashboard.validation");

async function getDashboard(req, res, next) {
  try {
    const query = parseDashboardQuery(req.query, req.locale);
    res.json(await dashboardService.getDashboard(req.authUser, query, req.locale, publicBase(req)));
  } catch (error) {
    next(error);
  }
}

module.exports = { getDashboard };
