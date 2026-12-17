import {
  HomeOutlined,
  EyeOutlined,
  UsergroupAddOutlined,
  ApiOutlined,
  ClockCircleOutlined,
  SettingOutlined,
  FileSearchOutlined,
  AuditOutlined,
  WalletOutlined,
  BankOutlined,
  MessageOutlined,
  CompassOutlined,
  BellOutlined,
  UserOutlined,
  AppstoreAddOutlined,
  QrcodeOutlined,
} from "@ant-design/icons";
import { NavLink } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import cdacLogo from "../../assets/cdac-logo.png";
import "./Sidebar.css";
import { roleLabel } from "../../copy/terms";

const Sidebar = ({ collapsed, role, onNavClick }) => {
  const { user } = useAuth();

  const currentRole = role || user?.role || "issuer";
  const isIssuer = currentRole === "issuer";
  const isHolder = currentRole === "holder";
  const isVerifier = currentRole === "verifier";
  const isAdmin = currentRole === "admin";

  const navigationSections = [];

  if (isIssuer) {
    navigationSections.push({
      title: "Core",
      items: [
        { key: "issuer-dashboard", path: "/issuer-dashboard", icon: HomeOutlined, label: "Overview" },
      ],
    });
    navigationSections.push({
      title: "Documents",
      items: [
        { key: "issuer-schemas", path: "/issuer-schemas", icon: ApiOutlined, label: "Document templates" },
        { key: "issuer-connections", path: "/issuer-connections", icon: UsergroupAddOutlined, label: "Connections" },
        { key: "issuer-issuance", path: "/issuer-issuance", icon: ClockCircleOutlined, label: "Issued documents" },
      ],
    });
  }

  if (isHolder) {
    navigationSections.push({
      title: "My Digital ID",
      items: [
        { key: "holder-dashboard", path: "/holder-dashboard", icon: HomeOutlined, label: "Overview" },
        { key: "holder-credentials", path: "/holder-credentials", icon: WalletOutlined, label: "My documents" },
        { key: "holder-offers", path: "/holder-offers", icon: ApiOutlined, label: "Documents offered to me" },
        { key: "holder-proof-requests", path: "/holder-proof-requests", icon: EyeOutlined, label: "Verification requests" },
        { key: "holder-connections", path: "/holder-connections", icon: UsergroupAddOutlined, label: "Connections" },
      ],
    });
  }

  if (isVerifier) {
    navigationSections.push({
      title: "Core",
      items: [
        { key: "verifier-dashboard", path: "/verifier-dashboard", icon: HomeOutlined, label: "Overview" },
      ],
    });
    navigationSections.push({
      title: "Verification",
      items: [
        { key: "verifier-proof-requests", path: "/verifier-proof-requests", icon: EyeOutlined, label: "Verification requests" },
        { key: "verifier-qr-codes", path: "/verifier-qr-codes", icon: QrcodeOutlined, label: "QR codes" },
        { key: "verifier-history", path: "/verifier-history", icon: AuditOutlined, label: "Verification history" },
        { key: "verifier-connections", path: "/verifier-connections", icon: UsergroupAddOutlined, label: "Connected people" },
        { key: "verifier-plugins", path: "/verifier-plugins", icon: AppstoreAddOutlined, label: "Add-ons" },
      ],
    });
  }

  if (isAdmin) {
    navigationSections.push({
      title: "Core",
      items: [
        { key: "admin-dashboard", path: "/admin-dashboard", icon: HomeOutlined, label: "Overview" },
      ],
    });
    navigationSections.push({
      title: "Management",
      items: [
        { key: "admin-requests", path: "/admin-requests", icon: BankOutlined, label: "Organization requests" },
        { key: "admin-users", path: "/admin-users", icon: UsergroupAddOutlined, label: "User accounts" },
      ],
    });
    navigationSections.push({
      title: "System",
      items: [
        { key: "admin-system", path: "/admin-system", icon: SettingOutlined, label: "System health" },
        { key: "admin-audit", path: "/admin-audit", icon: FileSearchOutlined, label: "Activity log" },
      ],
    });
  }

  // Shared Communication & Ecosystem Navigation
  const ecosystemItems = [
    { key: "messages", path: "/messages", icon: MessageOutlined, label: "Messages" },
    // Only individuals look for organizations to get documents from; verifiers only check them
    ...(isHolder
      ? [{ key: "directory", path: "/directory", icon: CompassOutlined, label: "Issuing organizations" }]
      : []),
    { key: "notifications", path: "/notifications", icon: BellOutlined, label: "Notifications" },
    { key: "profile", path: "/profile", icon: UserOutlined, label: "My profile" },
  ];

  navigationSections.push({
    title: "General",
    items: ecosystemItems,
  });

  return (
    <aside className={`sidebar ${collapsed ? "collapsed" : ""}`}>
      <div className="sidebar-top">
        {/* Brand Logo Header */}
        <div className="sidebar-logo">
          <div className="logo-icon">
            <img src={cdacLogo} alt="C-DAC" />
          </div>
          {!collapsed && (
            <div>
              <div className="sidebar-brand-title">SSI Platform</div>
              <p className="sidebar-brand-subtitle">C-DAC Mumbai</p>
            </div>
          )}
        </div>

        {/* Navigation Sections */}
        <div className="sidebar-menu">
          {navigationSections.map((section, idx) => (
            <div key={idx} className="sidebar-section">
              {!collapsed && (
                <div className="sidebar-section-title">{section.title}</div>
              )}
              {section.items.map((item) => (
                <NavLink
                  key={item.key}
                  to={item.path}
                  onClick={onNavClick}
                  className={({ isActive }) =>
                    `sidebar-menu-item ${isActive ? "active" : ""}`
                  }
                  title={collapsed ? item.label : ""}
                >
                  <item.icon className="sidebar-item-icon" />
                  {!collapsed && <span className="sidebar-item-label">{item.label}</span>}
                </NavLink>
              ))}
            </div>
          ))}
        </div>
      </div>

      <div className="sidebar-footer" title={user?.username || ""}>
        Signed in as {roleLabel(currentRole)}
      </div>
    </aside>
  );
};

export default Sidebar;
