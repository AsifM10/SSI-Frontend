import { lazy, Suspense } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import PageLoading from "../components/motion/PageLoading";
import RoleGuard from "./RoleGuard";
import PublicOnly from "./PublicOnly";
import { PORTAL_ROLES as ALL_ROLES } from "../utils/roles";
import Home from "../pages/Home/Home";
import LoginPage from "../pages/LoginPage/LoginPage";
const IssuerDashboard = lazy(() => import("../pages/IssuerDashboard/IssuerDashboard"));
const HolderDashboard = lazy(() => import("../pages/HolderDashboard/HolderDashboard"));
const VerifierDashboard = lazy(() => import("../pages/VerifierDashboard/VerifierDashboard"));
const VerifierPlugins = lazy(() => import("../pages/VerifierPlugins/VerifierPlugins"));
const VerifierQrCodes = lazy(() => import("../pages/VerifierQrCodes/VerifierQrCodes"));
const AdminDashboard = lazy(() => import("../pages/AdminDashboard/AdminDashboard"));
const ProfilePage = lazy(() => import("../pages/Profile/ProfilePage"));
const NotificationsPage = lazy(() => import("../pages/Notifications/NotificationsPage"));
const MessagesPage = lazy(() => import("../pages/Messages/MessagesPage"));
const DirectoryPage = lazy(() => import("../pages/Directory/DirectoryPage"));

export default function AppRoutes() {
  return (
    <BrowserRouter>
      {/* Signed-in pages load on demand, so the first page appears sooner */}
      <Suspense fallback={<PageLoading />}>
      <Routes>
        {/* ========================= */}
        {/* Public Routes             */}
        {/* ========================= */}
        <Route path="/" element={<PublicOnly><Home /></PublicOnly>} />
        {/* Portal choice, registration and the status check all live on the login page now. */}
        <Route path="/role-selection" element={<Navigate to="/login" replace />} />
        <Route path="/check-status" element={<LoginPage key="check-status" role="holder" initialMode="check-status" />} />

        {/* Public Login Routes (Role specific & unified) */}
        <Route path="/login" element={<LoginPage role="issuer" />} />
        <Route path="/select-role" element={<LoginPage role="issuer" />} />
        <Route path="/login/issuer" element={<LoginPage key="issuer" role="issuer" />} />
        <Route path="/login/holder" element={<LoginPage key="holder" role="holder" />} />
        <Route path="/login/verifier" element={<LoginPage key="verifier" role="verifier" />} />
        <Route path="/login/admin" element={<LoginPage key="admin" role="admin" />} />
        <Route path="/login/:role" element={<LoginPage />} />

        {/* Public Register Routes */}
        <Route path="/register" element={<LoginPage initialMode="register" role="issuer" />} />
        <Route path="/register/issuer" element={<LoginPage key="reg-issuer" initialMode="register" role="issuer" />} />
        <Route path="/register/holder" element={<LoginPage key="reg-holder" initialMode="register" role="holder" />} />
        <Route path="/register/verifier" element={<LoginPage key="reg-verifier" initialMode="register" role="verifier" />} />
        <Route path="/register/:role" element={<LoginPage initialMode="register" />} />

        {/* ========================= */}
        {/* Shared Authenticated      */}
        {/* ========================= */}
        <Route
          path="/profile"
          element={
            <RoleGuard allowedRoles={ALL_ROLES}>
              <ProfilePage />
            </RoleGuard>
          }
        />
        <Route
          path="/notifications"
          element={
            <RoleGuard allowedRoles={ALL_ROLES}>
              <NotificationsPage />
            </RoleGuard>
          }
        />
        <Route
          path="/messages"
          element={
            <RoleGuard allowedRoles={ALL_ROLES}>
              <MessagesPage />
            </RoleGuard>
          }
        />
        <Route
          path="/directory"
          element={
            <RoleGuard allowedRoles={["holder"]}>
              <DirectoryPage />
            </RoleGuard>
          }
        />

        {/* ========================= */}
        {/* Issuer Role Routes        */}
        {/* ========================= */}
        <Route
          path="/issuer-dashboard"
          element={
            <RoleGuard allowedRoles={["issuer"]}>
              <IssuerDashboard activeTab="dashboard" />
            </RoleGuard>
          }
        />
        <Route
          path="/issuer-schemas"
          element={
            <RoleGuard allowedRoles={["issuer"]}>
              <IssuerDashboard activeTab="schemas" />
            </RoleGuard>
          }
        />
        <Route
          path="/issuer-did"
          element={<Navigate to="/issuer-dashboard" replace />}
        />
        <Route
          path="/issuer-credentials"
          element={<Navigate to="/issuer-schemas" replace />}
        />
        <Route
          path="/issuer-connections"
          element={
            <RoleGuard allowedRoles={["issuer"]}>
              <IssuerDashboard activeTab="connections" />
            </RoleGuard>
          }
        />
        <Route
          path="/issuer-issuance"
          element={
            <RoleGuard allowedRoles={["issuer"]}>
              <IssuerDashboard activeTab="issuance" />
            </RoleGuard>
          }
        />

        {/* ========================= */}
        {/* Holder Role Routes        */}
        {/* ========================= */}
        <Route
          path="/holder-dashboard"
          element={
            <RoleGuard allowedRoles={["holder"]}>
              <HolderDashboard activeTab="dashboard" />
            </RoleGuard>
          }
        />
        <Route
          path="/holder-connections"
          element={
            <RoleGuard allowedRoles={["holder"]}>
              <HolderDashboard activeTab="connections" />
            </RoleGuard>
          }
        />
        <Route
          path="/holder-credentials"
          element={
            <RoleGuard allowedRoles={["holder"]}>
              <HolderDashboard activeTab="credentials" />
            </RoleGuard>
          }
        />
        <Route
          path="/holder-offers"
          element={
            <RoleGuard allowedRoles={["holder"]}>
              <HolderDashboard activeTab="offers" />
            </RoleGuard>
          }
        />
        <Route
          path="/holder-proof-requests"
          element={
            <RoleGuard allowedRoles={["holder"]}>
              <HolderDashboard activeTab="proofs" />
            </RoleGuard>
          }
        />
        <Route
          path="/holder-proofs"
          element={
            <RoleGuard allowedRoles={["holder"]}>
              <HolderDashboard activeTab="proofs" />
            </RoleGuard>
          }
        />

        {/* ========================= */}
        {/* Verifier Role Routes      */}
        {/* ========================= */}
        <Route
          path="/verifier-dashboard"
          element={
            <RoleGuard allowedRoles={["verifier"]}>
              <VerifierDashboard activeTab="dashboard" />
            </RoleGuard>
          }
        />
        <Route
          path="/verifier-connections"
          element={
            <RoleGuard allowedRoles={["verifier"]}>
              <VerifierDashboard activeTab="connections" />
            </RoleGuard>
          }
        />
        <Route
          path="/verifier-proof-requests"
          element={
            <RoleGuard allowedRoles={["verifier"]}>
              <VerifierDashboard activeTab="proof-requests" />
            </RoleGuard>
          }
        />
        <Route
          path="/verifier-history"
          element={
            <RoleGuard allowedRoles={["verifier"]}>
              <VerifierDashboard activeTab="history" />
            </RoleGuard>
          }
        />
        <Route
          path="/verifier-qr-codes"
          element={
            <RoleGuard allowedRoles={["verifier"]}>
              <VerifierQrCodes />
            </RoleGuard>
          }
        />
        <Route
          path="/verifier-plugins"
          element={
            <RoleGuard allowedRoles={["verifier"]}>
              <VerifierPlugins />
            </RoleGuard>
          }
        />

        {/* ========================= */}
        {/* Admin Role Routes         */}
        {/* ========================= */}
        <Route
          path="/admin-dashboard"
          element={
            <RoleGuard allowedRoles={["admin"]}>
              <AdminDashboard activeTab="dashboard" />
            </RoleGuard>
          }
        />
        <Route
          path="/admin-requests"
          element={
            <RoleGuard allowedRoles={["admin"]}>
              <AdminDashboard activeTab="requests" />
            </RoleGuard>
          }
        />
        <Route
          path="/admin-users"
          element={
            <RoleGuard allowedRoles={["admin"]}>
              <AdminDashboard activeTab="users" />
            </RoleGuard>
          }
        />
        <Route
          path="/admin-system"
          element={
            <RoleGuard allowedRoles={["admin"]}>
              <AdminDashboard activeTab="system" />
            </RoleGuard>
          }
        />
        <Route
          path="/admin-audit"
          element={
            <RoleGuard allowedRoles={["admin"]}>
              <AdminDashboard activeTab="audit" />
            </RoleGuard>
          }
        />

        {/* Fallback */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
