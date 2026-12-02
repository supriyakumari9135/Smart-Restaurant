export const STAFF_SHIFT_STATUSES = ['on-duty', 'break', 'off-duty'] as const;
export type StaffShiftStatus = (typeof STAFF_SHIFT_STATUSES)[number];
