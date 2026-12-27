/** Maps monolith backend Analytics Hub drilldown links onto routes present in mana-community-admin. */
export function resolveCommunityAdminLink(link: string | null | undefined): string | null {
  if (!link) return null;
  const path = link.split(/[?#]/, 1)[0].replace(/\/+$/, "") || "/";
  if (path === "/admin" || path === "/members") return "/members";
  if (path === "/events" || path.startsWith("/events/")) return "/events";
  if (path === "/facilities" || path.startsWith("/facilities/")) return "/facilities";
  if (path === "/bookings" || path === "/facility-bookings" || path.startsWith("/resource-booking")) {
    return "/facility-bookings";
  }
  if (path === "/helpdesk" || path.startsWith("/helpdesk/") || path === "/complaints") return "/complaints";
  if (path === "/finance/reconciliation" || path === "/reports") return "/reports";
  if (path === "/finance" || path.startsWith("/finance/") || path === "/payments" || path.startsWith("/cfbos")) {
    return "/finance";
  }
  if (path === "/cpos/crm" || path.startsWith("/cpos/crm/")) return path;
  if (path === "/cpos/properties" || path === "/cpos/leases") return path;
  if (path === "/governance" || path === "/kyc" || path === "/notices" || path === "/workforce" || path === "/procurement" || path === "/maintenance") {
    return path;
  }
  if (path === "/academy" || path.startsWith("/academy/")) return "/academy";
  if (path === "/wellness-basket" || path.startsWith("/wellness-basket/")) return "/wellness-basket";
  if (path === "/enterprise-ops" || path === "/iot-ops" || path === "/adtech" || path === "/accounting") {
    return path;
  }
  return null;
}
