const { HttpError } = require("../http/errors");

function errorHandler(err, req, res, _next) {
  if (err instanceof HttpError) {
    res.status(err.statusCode).json({ message: err.message });
    return;
  }

  console.error(err);
  const message = req.locale === "bn" ? "সার্ভারে একটি সমস্যা হয়েছে।" : "Something went wrong.";
  res.status(500).json({ message });
}

module.exports = { errorHandler };
