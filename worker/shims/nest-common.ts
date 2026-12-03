/**
 * Phần nhỏ của `@nestjs/common` mà module gala chép từ acta-main-server dùng tới.
 * Giữ cùng tên và cùng hình dạng lỗi để code service gần như không phải sửa.
 */

/** Không có DI: service được khởi tạo tay trong `worker/gala/container.ts`. */
export function Injectable(): ClassDecorator {
  return () => undefined;
}

export class Logger {
  constructor(private readonly context = 'gala') {}
  log(message: string) {
    console.log(`[${this.context}] ${message}`);
  }
  warn(message: string) {
    console.warn(`[${this.context}] ${message}`);
  }
  error(message: string) {
    console.error(`[${this.context}] ${message}`);
  }
  debug(message: string) {
    console.debug(`[${this.context}] ${message}`);
  }
  static error(message: string) {
    console.error(message);
  }
}

type ErrorBody = string | { message?: string; code?: string; [key: string]: unknown };

/** Trả về cùng thân JSON như Nest: `{ statusCode, message, error?, code? }`. */
export class HttpException extends Error {
  constructor(
    readonly response: ErrorBody,
    readonly status: number,
  ) {
    super(typeof response === 'string' ? response : (response.message ?? 'Error'));
    this.name = 'HttpException';
  }

  getStatus() {
    return this.status;
  }

  getResponse(): Record<string, unknown> {
    if (typeof this.response === 'string') {
      return { statusCode: this.status, message: this.response };
    }
    return { statusCode: this.status, ...this.response };
  }
}

export class BadRequestException extends HttpException {
  constructor(response: ErrorBody = 'Bad Request') {
    super(response, 400);
  }
}

export class UnauthorizedException extends HttpException {
  constructor(response: ErrorBody = 'Unauthorized') {
    super(response, 401);
  }
}

export class ForbiddenException extends HttpException {
  constructor(response: ErrorBody = 'Forbidden') {
    super(response, 403);
  }
}

export class NotFoundException extends HttpException {
  constructor(response: ErrorBody = 'Not Found') {
    super(response, 404);
  }
}

export class ConflictException extends HttpException {
  constructor(response: ErrorBody = 'Conflict') {
    super(response, 409);
  }
}

export class PayloadTooLargeException extends HttpException {
  constructor(response: ErrorBody = 'Payload Too Large') {
    super(response, 413);
  }
}

export class UnprocessableEntityException extends HttpException {
  constructor(response: ErrorBody = 'Unprocessable Entity') {
    super(response, 422);
  }
}

export class InternalServerErrorException extends HttpException {
  constructor(response: ErrorBody = 'Internal Server Error') {
    super(response, 500);
  }
}

export class BadGatewayException extends HttpException {
  constructor(response: ErrorBody = 'Bad Gateway') {
    super(response, 502);
  }
}

export class ServiceUnavailableException extends HttpException {
  constructor(response: ErrorBody = 'Service Unavailable') {
    super(response, 503);
  }
}

export class GatewayTimeoutException extends HttpException {
  constructor(response: ErrorBody = 'Gateway Timeout') {
    super(response, 504);
  }
}

export const HttpStatus = {
  OK: 200,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  FAILED_DEPENDENCY: 424,
  TOO_MANY_REQUESTS: 429,
  INTERNAL_SERVER_ERROR: 500,
  BAD_GATEWAY: 502,
  SERVICE_UNAVAILABLE: 503,
  GATEWAY_TIMEOUT: 504,
} as const;
