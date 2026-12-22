/** Display helpers for the analytics page. Numbers come from the API as-is. */

/** Vietnamese text for the backend's frequency `note_code` (null for an unknown code). */
export const FREQUENCY_NOTE: Record<string, string> = {
  LOW_FREQUENCY_BY_DESIGN:
    "Ít lệnh là bình thường khi thị trường không thỏa điều kiện chiến lược. Ngưỡng chất lượng tín hiệu không bao giờ bị hạ để có thêm lệnh.",
};

export function frequencyNote(code: string | null | undefined): string | null {
  return code ? FREQUENCY_NOTE[code] ?? null : null;
}
