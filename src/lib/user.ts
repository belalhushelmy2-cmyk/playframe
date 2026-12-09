export const USER_ROLES = ["admin", "member"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export type User = {
  id: string;
  username: string;
  passwordHash: string;
  role: UserRole;
  createdAt: string;
};

export type UserPublic = Omit<User, "passwordHash">;

export class UsernameTakenError extends Error {
  constructor() {
    super("That username is already taken.");
    this.name = "UsernameTakenError";
  }
}

export function isUserRole(value: unknown): value is UserRole {
  return value === "admin" || value === "member";
}

export function publicUser(user: User): UserPublic {
  return {
    id: user.id,
    username: user.username,
    role: user.role,
    createdAt: user.createdAt,
  };
}

export function normalizeUsername(value: string): string {
  return value.trim();
}

export function usernameKey(value: string): string {
  return normalizeUsername(value).toLowerCase();
}

/** Returns a human-readable error, or null when the username is valid. */
export function validateUsername(value: string): string | null {
  const username = normalizeUsername(value);
  if (username.length < 3 || username.length > 32) {
    return "Username must be between 3 and 32 characters.";
  }
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(username)) {
    return "Use letters, numbers, dots, dashes and underscores. Start with a letter or number.";
  }
  if (username.endsWith(".") || username.endsWith("-") || username.endsWith("_")) {
    return "Username cannot end with a dot, dash or underscore.";
  }
  return null;
}

/** Returns a human-readable error, or null when the password is valid. */
export function validatePassword(value: string): string | null {
  if (value.length < 8) return "Password must be at least 8 characters.";
  if (value.length > 200) return "Password must be 200 characters or fewer.";
  return null;
}

export function normalizeUser(raw: unknown): User | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const row = raw as Record<string, unknown>;

  const id = typeof row.id === "string" ? row.id.trim() : "";
  const username = typeof row.username === "string" ? row.username.trim() : "";
  const passwordHash = typeof row.passwordHash === "string" ? row.passwordHash : "";
  const role = row.role;
  const createdAt = typeof row.createdAt === "string" ? row.createdAt.trim() : "";

  if (!id || !username || !passwordHash.startsWith("scrypt$") || !isUserRole(role)) return null;

  return {
    id,
    username,
    passwordHash,
    role,
    createdAt: createdAt || new Date().toISOString(),
  };
}
