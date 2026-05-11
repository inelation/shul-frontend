/**
 * Display-name for a membership role. Database / wire values stay
 * lowercase ('rabbi', 'admin', 'member'); user-facing text capitalizes
 * — "Rabbi" specifically as a matter of respect, the others for
 * consistency. Any future role gets the same first-letter rule.
 */
export function roleLabel(role: string | null | undefined): string {
  if (!role) return ''
  return role.charAt(0).toUpperCase() + role.slice(1)
}
