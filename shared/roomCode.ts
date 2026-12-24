// Room codes: 4 digits. Shared by client and server (runtime code, no imports, erasable TypeScript only).

export const CODE_LENGTH = 4;

export const isRoomCode = (code: unknown): code is string => typeof code === 'string' && /^\d{4}$/.test(code);
