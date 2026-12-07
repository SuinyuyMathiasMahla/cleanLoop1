// How roles are spelled in UsersTable. The auth trigger writes `CITIZEN`, the crew handler
// writes `crew`, so every lookup by role queries both until roles are migrated to upper case.
export const ROLE_SPELLINGS = {
  admin: ['ADMIN', 'admin'],
  crew: ['CREW', 'crew'],
  citizen: ['CITIZEN', 'citizen'],
} as const;
