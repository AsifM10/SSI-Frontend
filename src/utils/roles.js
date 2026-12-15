export const WRITE_ROLES = ["CENTRAL_ADMIN", "DEPT_ADMIN"];

export const canWrite = (role) => WRITE_ROLES.includes(role);

// The four portals. A role read from the browser or the server is checked against this list
// before it is used to build a path.
export const PORTAL_ROLES = ["issuer", "holder", "verifier", "admin"];

export const isPortalRole = (role) => PORTAL_ROLES.includes(role);

export const dashboardPathFor = (role) => (isPortalRole(role) ? `/${role}-dashboard` : "/");
