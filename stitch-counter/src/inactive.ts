/**
 * Attributes for an inactive control. It uses aria-disabled so it stays focusable,
 * so the click handler must also ignore the press. The reason is the id of its description.
 */
export function inactive(when: boolean, reason?: string) {
  return { 'aria-disabled': when || undefined, 'aria-describedby': when ? reason : undefined };
}
