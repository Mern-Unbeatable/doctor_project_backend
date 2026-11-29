function notFoundHandler(req, res) {
  const message = req.locale === "bn" ? "পাওয়া যায়নি।" : "Not found.";
  res.status(404).json({ message });
}

module.exports = { notFoundHandler };
