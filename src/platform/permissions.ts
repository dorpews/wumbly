/**
 * Permission bitfield, overwrite helpers and permission calculation.
 *
 * Permissions are represented as `bigint` and use the same bit positions as
 * Discord. Nothing here talks to the REST API by itself: channels edit
 * overwrites through the manager created by the platform client.
 */

export const PermissionFlags = {
  CreateInstantInvite: 1n << 0n,
  KickMembers: 1n << 1n,
  BanMembers: 1n << 2n,
  Administrator: 1n << 3n,
  ManageChannels: 1n << 4n,
  ManageGuild: 1n << 5n,
  AddReactions: 1n << 6n,
  ViewAuditLog: 1n << 7n,
  PrioritySpeaker: 1n << 8n,
  Stream: 1n << 9n,
  ViewChannel: 1n << 10n,
  SendMessages: 1n << 11n,
  SendTtsMessages: 1n << 12n,
  ManageMessages: 1n << 13n,
  EmbedLinks: 1n << 14n,
  AttachFiles: 1n << 15n,
  ReadMessageHistory: 1n << 16n,
  MentionEveryone: 1n << 17n,
  UseExternalEmojis: 1n << 18n,
  ViewGuildInsights: 1n << 19n,
  Connect: 1n << 20n,
  Speak: 1n << 21n,
  MuteMembers: 1n << 22n,
  DeafenMembers: 1n << 23n,
  MoveMembers: 1n << 24n,
  UseVad: 1n << 25n,
  ChangeNickname: 1n << 26n,
  ManageNicknames: 1n << 27n,
  ManageRoles: 1n << 28n,
  ManageWebhooks: 1n << 29n,
  ManageGuildExpressions: 1n << 30n,
  UseApplicationCommands: 1n << 31n,
  RequestToSpeak: 1n << 32n,
  ManageEvents: 1n << 33n,
  ManageThreads: 1n << 34n,
  CreatePublicThreads: 1n << 35n,
  CreatePrivateThreads: 1n << 36n,
  UseExternalStickers: 1n << 37n,
  SendMessagesInThreads: 1n << 38n,
  UseEmbeddedActivities: 1n << 39n,
  ModerateMembers: 1n << 40n,
} as const;

export type PermissionName = keyof typeof PermissionFlags;
export type PermissionResolvable = bigint | number | string | Permissions;

/** Every known permission bit set. */
export const ALL_PERMISSIONS = (1n << 64n) - 1n;

export const OverwriteType = {
  Role: 0,
  Member: 1,
} as const;

export type OverwriteTypeValue = (typeof OverwriteType)[keyof typeof OverwriteType];

export interface PermissionOverwrite {
  id: string;
  type: number;
  allow: bigint;
  deny: bigint;
}

/** Turn a permission name, number, string or Permissions into a bitfield. */
export function resolvePermission(value: PermissionResolvable): bigint {
  if (typeof value === 'bigint') return value;
  if (typeof value === 'number') {
    return Number.isFinite(value) ? BigInt(Math.trunc(value)) : 0n;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return 0n;
    const named = (PermissionFlags as Record<string, bigint>)[trimmed];
    if (named !== undefined) return named;
    try {
      return BigInt(trimmed);
    } catch {
      return 0n;
    }
  }
  if (value instanceof Permissions) return value.bitfield;
  return 0n;
}

/** Combine several resolvables with a bitwise OR. */
export function resolvePermissions(
  ...values: Array<PermissionResolvable | PermissionResolvable[]>
): bigint {
  let bitfield = 0n;
  for (const value of values.flat()) bitfield |= resolvePermission(value);
  return bitfield;
}

/** `true` when every given flag is present. */
export function hasPermission(
  bitfield: PermissionResolvable,
  ...flags: PermissionResolvable[]
): boolean {
  const bits = resolvePermission(bitfield);
  return flags.every((flag) => {
    const required = resolvePermission(flag);
    return (bits & required) === required;
  });
}

/** `true` when at least one of the given flags is present. */
export function hasAnyPermission(
  bitfield: PermissionResolvable,
  ...flags: PermissionResolvable[]
): boolean {
  const bits = resolvePermission(bitfield);
  return flags.some((flag) => (bits & resolvePermission(flag)) !== 0n);
}

/**
 * A permission bitfield with helpers. Members expose one for the guild
 * (`member.permissions`) and one per channel (`member.permissionsIn(channel)`).
 */
export class Permissions {
  readonly bitfield: bigint;

  constructor(value: PermissionResolvable = 0n) {
    this.bitfield = resolvePermission(value);
    Object.freeze(this);
  }

  /** `true` when every given flag is present. */
  has(...flags: PermissionResolvable[]): boolean {
    return hasPermission(this.bitfield, ...flags);
  }

  /** `true` when at least one of the given flags is present. */
  any(...flags: PermissionResolvable[]): boolean {
    return hasAnyPermission(this.bitfield, ...flags);
  }

  /** Names of the given flags that are not present. */
  missing(...flags: PermissionResolvable[]): PermissionName[] {
    const missing: PermissionName[] = [];
    for (const [name, bit] of Object.entries(PermissionFlags)) {
      const requested = flags.some((flag) => resolvePermission(flag) === bit);
      if (requested && (this.bitfield & bit) === 0n) missing.push(name as PermissionName);
    }
    return missing;
  }

  /** Names of every single-bit permission that is present. */
  toArray(): PermissionName[] {
    const names: PermissionName[] = [];
    for (const [name, bit] of Object.entries(PermissionFlags)) {
      if ((this.bitfield & bit) === bit) names.push(name as PermissionName);
    }
    return names;
  }

  equals(other: PermissionResolvable): boolean {
    return this.bitfield === resolvePermission(other);
  }

  toString(): string {
    return this.bitfield.toString();
  }

  toJSON(): string {
    return this.toString();
  }

  valueOf(): bigint {
    return this.bitfield;
  }

  [Symbol.toPrimitive](): bigint {
    return this.bitfield;
  }
}

export interface PermissionRole {
  id: string;
  permissions?: PermissionResolvable;
}

export interface PermissionGuild {
  id: string;
  owner_id?: string | null;
  ownerId?: string | null;
  roles?: PermissionRole[];
}

export interface PermissionMember {
  id?: string;
  user?: { id?: string };
  roles?: Array<string | { id?: string }>;
}

export interface PermissionChannel {
  id?: string;
  permission_overwrites?: unknown[];
  permissionOverwrites?: unknown;
}

export const normalizeOverwrite = (raw: any): PermissionOverwrite => ({
  id: String(raw?.id ?? ''),
  type: Number(raw?.type ?? OverwriteType.Role),
  allow: resolvePermission(raw?.allow ?? 0n),
  deny: resolvePermission(raw?.deny ?? 0n),
});

/**
 * Read the overwrites of a channel, accepting raw arrays, a Map, or the
 * overwrite manager attached by the platform client.
 */
export function readOverwrites(channel: PermissionChannel | null | undefined): PermissionOverwrite[] {
  if (!channel) return [];

  const manager = channel.permissionOverwrites as any;
  if (manager instanceof Map) {
    return [...manager.values()].map(normalizeOverwrite);
  }
  if (manager?.cache instanceof Map) {
    return [...manager.cache.values()].map(normalizeOverwrite);
  }
  if (typeof manager?.values === 'function') {
    return [...manager.values()].map(normalizeOverwrite);
  }

  const raw = Array.isArray(channel.permission_overwrites)
    ? channel.permission_overwrites
    : Array.isArray(manager)
      ? manager
      : [];

  return raw.map(normalizeOverwrite);
}

export const memberRoleIds = (member: PermissionMember | null | undefined): string[] => {
  const roles = member?.roles;
  if (!Array.isArray(roles)) return [];
  return roles
    .map((role) => (typeof role === 'string' ? role : role?.id))
    .filter((id): id is string => typeof id === 'string' && id.length > 0);
};

/**
 * Calculate a member's permissions.
 *
 * Without a channel this is the guild-level permission set. With a channel the
 * @everyone, role and member overwrites are applied in that order. Guild owners
 * and administrators always get every permission, matching Discord's bypass.
 */
export function computePermissions(
  guild: PermissionGuild | null | undefined,
  member: PermissionMember | null | undefined,
  channel: PermissionChannel | null = null,
): Permissions {
  const guildId = String(guild?.id ?? '');
  const memberId = String(member?.id ?? member?.user?.id ?? '');
  const ownerId = String(guild?.ownerId ?? guild?.owner_id ?? '');

  if (ownerId && ownerId === memberId) return new Permissions(ALL_PERMISSIONS);

  const roles = Array.isArray(guild?.roles) ? guild.roles : [];
  const roleIds = new Set(memberRoleIds(member));
  let bitfield = 0n;

  for (const role of roles) {
    const roleId = String(role?.id ?? '');
    if (!roleId) continue;
    if (roleId === guildId || roleIds.has(roleId)) {
      bitfield |= resolvePermission(role.permissions ?? 0n);
    }
  }

  if ((bitfield & PermissionFlags.Administrator) === PermissionFlags.Administrator) {
    return new Permissions(ALL_PERMISSIONS);
  }

  if (!channel) return new Permissions(bitfield);

  const overwrites = readOverwrites(channel);

  const everyone = overwrites.find(
    (overwrite) => overwrite.id === guildId && overwrite.type === OverwriteType.Role,
  );
  if (everyone) bitfield = (bitfield & ~everyone.deny) | everyone.allow;

  let roleAllow = 0n;
  let roleDeny = 0n;
  for (const overwrite of overwrites) {
    if (overwrite.type !== OverwriteType.Role) continue;
    if (overwrite.id === guildId) continue;
    if (!roleIds.has(overwrite.id)) continue;
    roleAllow |= overwrite.allow;
    roleDeny |= overwrite.deny;
  }
  bitfield = (bitfield & ~roleDeny) | roleAllow;

  const memberOverwrite = overwrites.find(
    (overwrite) => overwrite.id === memberId && overwrite.type === OverwriteType.Member,
  );
  if (memberOverwrite) {
    bitfield = (bitfield & ~memberOverwrite.deny) | memberOverwrite.allow;
  }

  return new Permissions(bitfield);
}
