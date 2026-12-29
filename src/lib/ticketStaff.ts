/** Who the server lets a ticket be given to. */
const TICKET_ROLES = ['STAFF', 'TECHNICIAN', 'HELPDESK_ADMIN', 'MANAGER', 'COMMUNITY_ADMIN', 'ADMIN', 'SUPER_ADMIN'];

export function takesTickets(person: { roles: string[] }): boolean {
  return person.roles.some((role) => TICKET_ROLES.includes(role.trim().toUpperCase().replace(/^ROLE_/, '')));
}
