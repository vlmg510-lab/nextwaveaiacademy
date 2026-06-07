export class HttpError extends Error {
  constructor(status, code, message, details = undefined) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export class ToolInputError extends Error {
  constructor(message, details = undefined) {
    super(message);
    this.name = "ToolInputError";
    this.details = details;
  }
}

export class UpstreamError extends Error {
  constructor(message, details = undefined) {
    super(message);
    this.name = "UpstreamError";
    this.details = details;
  }
}
