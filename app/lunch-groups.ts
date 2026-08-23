export const LUNCH_GROUPS = [
  { id: 1, name: "Kindergarten" },
  { id: 2, name: "1st Grade" },
  { id: 3, name: "2nd Grade" },
] as const;

export const DEFAULT_LUNCH_GROUP_ID = LUNCH_GROUPS[0].id;

export type LunchGroup = (typeof LUNCH_GROUPS)[number];

export function isLunchGroupId(value: unknown): value is LunchGroup["id"] {
  return LUNCH_GROUPS.some((group) => group.id === value);
}
