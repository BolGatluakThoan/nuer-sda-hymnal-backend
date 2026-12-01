export function notFound(req, res) {
  res.status(404).json({ error: `No API route for ${req.method} ${req.path}` });
}

export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  if (error.name === "ZodError") {
    return res.status(400).json({ error: "Invalid request.", details: error.issues });
  }
  if (error.name === "ValidationError") {
    return res.status(400).json({ error: error.message });
  }
  if (error.code === 11000) {
    return res.status(409).json({ error: "A record with that identifier already exists." });
  }
  console.error(error);
  return res.status(500).json({ error: "An unexpected server error occurred." });
}

export function asyncRoute(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}
