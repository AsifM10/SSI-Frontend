import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { isPortalRole, dashboardPathFor } from "../utils/roles";

/**
 * Pages for people who are not signed in (home, portal choice). A signed-in person is sent
 * to their own dashboard instead.
 */
const PublicOnly = ({ children }) => {
  const { user, isLoading } = useAuth();
  if (isLoading) return null;
  if (isPortalRole(user?.role)) return <Navigate to={dashboardPathFor(user.role)} replace />;
  return children;
};

export default PublicOnly;
