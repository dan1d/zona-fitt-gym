export type ErrorCode =
  | 'VALIDATION'
  | 'NOT_FOUND'
  | 'DUPLICATE_DNI'
  | 'INVALID_CREDENTIALS'
  | 'MEMBRESIA_VENCIDA'
  | 'MEMBRESIA_INACTIVA'
  | 'FORBIDDEN'
  | 'BACKUP_NOT_CONNECTED'
  | 'BACKUP_FAILED'
  | 'IMPORT_FAILED'
  | 'INTERNAL';

export class AppError extends Error {
  constructor(
    public readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'AppError';
  }
}
