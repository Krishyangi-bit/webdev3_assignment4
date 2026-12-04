// Error type carrying an HTTP status, thrown from routes and middleware
// and turned into a JSON response by the error handler.
class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

module.exports = HttpError;
