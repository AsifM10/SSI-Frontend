import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

/**
 * Pages for people who are not signed in (home, portal choice). A signed-in person is sent
 * to their own dashboard instead.
 */
const PublicOnly = ({ children }) => {
  const { user, isLoading } = useAuth();
  if (isLoading) return null;
  if (user?.role) return <Navigate to={`/${user.role}-dashboard`} replace />;
  return children;
};

export default PublicOnly;
