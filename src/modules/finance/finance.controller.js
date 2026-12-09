const financeService = require("./finance.service");
const { parseFinanceQuery } = require("./finance.validation");

async function getFinance(req, res, next) {
  try {
    const query = parseFinanceQuery(req.query, req.locale);
    res.json(await financeService.getFinance(req.authUser, query, req.locale));
  } catch (error) {
    next(error);
  }
}

module.exports = { getFinance };
