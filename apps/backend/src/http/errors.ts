export class HttpError extends Error {
    public readonly statusCode: number;
    public readonly isOperational: boolean;
    public readonly details?: any;

    constructor(
        message: string,
        statusCode: number,
        isOperational: boolean = true,
        details?: any
    ) {
        super(message);
        this.statusCode = statusCode;
        this.isOperational = isOperational;
        this.details = details;
        Error.captureStackTrace(this);
    }
}

export class NotFoundError extends HttpError {
    constructor(message: string = "Resource not found") {
        super(message, 404);
    }
}

export class ValidationError extends HttpError {
    constructor(message: string = "Invalid request data", details?: any) {
        super(message, 404, true, details)
    }
}

export class AuthenticationError extends HttpError {
    constructor(message: string = "Unauthenticated") {
        super(message, 401)
    }
}

export class ForbiddenError extends HttpError {
    constructor(message: string = "Forbidden acces") {
        super(message, 403)
    }
}

export class RateLimitError extends HttpError {
    constructor(message: string = "Forbidden acces") {
        super(message, 403)
    }
}
