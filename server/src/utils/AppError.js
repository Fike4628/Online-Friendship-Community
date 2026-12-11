/** An error that is safe to show to the client. `code` lets the UI react to specific cases. */
export class AppError extends Error {
  constructor(status, message, { code, errors } = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.errors = errors;
  }
}
