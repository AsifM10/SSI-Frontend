import { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import { useAuth } from "../../context/AuthContext";
import { useNavigate } from "react-router-dom";
import { Avatar } from "antd";
import {
  UserOutlined,
  LogoutOutlined,
  MoonOutlined,
  SunOutlined,
  DownOutlined,
  LockOutlined,
  MenuOutlined,
} from "@ant-design/icons";
import { useTheme } from "../../context/ThemeContext";
import ChangePasswordModal from "../../components/modals/ChangePasswordModal/ChangePasswordModal";
import NotificationBell from "../../components/NotificationBell/NotificationBell";
import "./Topbar.css";
import { roleLabel, PORTAL_NAMES } from "../../copy/terms";

const Topbar = ({ title, role, actions, breadcrumb, onOpenMobileMenu }) => {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { dark, toggleTheme } = useTheme();

  const [profileOpen, setProfileOpen] = useState(false);
  const [profilePos, setProfilePos] = useState({ top: 0, right: 0 });
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);

  const profileBtnRef = useRef(null);
  const profileDropdownRef = useRef(null);

  // Position calculation
  const updateProfilePos = () => {
    if (profileBtnRef.current) {
      const rect = profileBtnRef.current.getBoundingClientRect();
      setProfilePos({
        top: rect.bottom + 8,
        right: Math.max(16, window.innerWidth - rect.right),
      });
    }
  };

  const toggleProfile = () => {
    if (!profileOpen) {
      updateProfilePos();
    }
    setProfileOpen((prev) => !prev);
  };

  // Close when clicking outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      // Check profile dropdown
      if (profileOpen) {
        const isClickOnBtn = profileBtnRef.current && profileBtnRef.current.contains(e.target);
        const isClickInsideDropdown = profileDropdownRef.current && profileDropdownRef.current.contains(e.target);
        if (!isClickOnBtn && !isClickInsideDropdown) {
          setProfileOpen(false);
        }
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [profileOpen]);

  // Keep dropdown aligned on resize/scroll
  useEffect(() => {
    const handleReposition = () => {
      if (profileOpen) updateProfilePos();
    };

    window.addEventListener("resize", handleReposition);
    window.addEventListener("scroll", handleReposition, true);
    return () => {
      window.removeEventListener("resize", handleReposition);
      window.removeEventListener("scroll", handleReposition, true);
    };
  }, [profileOpen]);

  const handleLogout = () => {
    setProfileOpen(false);
    navigate("/");
    logout();
  };

  const effectiveRole = role || user?.role || "issuer";
  const displayUsername = user?.username ? user.username.split("@")[0] : "Admin";

  // Organizations see their own name where the generic portal name was
  // ("Northfield Registrar • Connections", not "Issuing organization • Connections").
  const orgName = String(user?.organization || "").trim();
  const portal = PORTAL_NAMES[String(effectiveRole).toLowerCase()];
  const showsOrg = orgName && portal && ["issuer", "verifier"].includes(String(effectiveRole).toLowerCase());
  const displayTitle =
    showsOrg && typeof title === "string" && (title === portal || title.startsWith(`${portal} • `))
      ? orgName + title.slice(portal.length)
      : title;

  return (
    <div className="topbar">
      {/* Title & Accent Rail */}
      <div className="topbar-title">
        {onOpenMobileMenu && (
          <button
            type="button"
            className="topbar-mobile-menu-btn"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            title="Open menu"
          >
            <MenuOutlined />
          </button>
        )}
        <div className="topbar-title-text">
          {breadcrumb && <div className="topbar-breadcrumb">{breadcrumb}</div>}
          <h1 title={showsOrg ? `${displayTitle} (${roleLabel(effectiveRole)})` : displayTitle}>{displayTitle}</h1>
        </div>
      </div>

      {/* Right Actions */}
      <div className="topbar-actions">
        {actions && <div className="topbar-custom-actions">{actions}</div>}

        {/* Dynamic Role Badge */}
        <span className="topbar-role-tag">{roleLabel(effectiveRole)}</span>

        {/* Theme Toggle Button */}
        <button
          className="topbar-icon-btn"
          onClick={toggleTheme}
          title={dark ? "Switch to light mode" : "Switch to dark mode"}
          aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
        >
          {dark ? <SunOutlined /> : <MoonOutlined />}
        </button>

        {/* Notification Bell */}
        <NotificationBell />

        {/* Profile Button */}
        <div className="topbar-profile-wrapper" ref={profileBtnRef}>
          <button
            className="topbar-profile-btn"
            onClick={toggleProfile}
            type="button"
            aria-haspopup="menu"
            aria-expanded={profileOpen}
          >
            <Avatar size={28} icon={<UserOutlined />} className="topbar-avatar" />
            <span className="topbar-profile-name">{displayUsername}</span>
            <DownOutlined className="topbar-arrow" style={{ fontSize: 10 }} />
          </button>
        </div>
      </div>

      {/* Profile Popover rendered via React Portal directly into body */}
      {profileOpen &&
        createPortal(
          <div
            ref={profileDropdownRef}
            className="topbar-dropdown topbar-dropdown--profile"
            role="menu"
            style={{
              position: "fixed",
              top: profilePos.top,
              right: profilePos.right,
              zIndex: 999999,
            }}
          >
            <div className="topbar-profile-head">
              <Avatar size={36} icon={<UserOutlined />} className="topbar-avatar" />
              <div>
                <div className="profile-name-lg">{user?.username || "Admin"}</div>
                <div className="profile-role-sub">
                  Account type: <strong>{roleLabel(user?.role || effectiveRole)}</strong>
                </div>
              </div>
            </div>
            <div className="dropdown-divider" />
            <button
              className="topbar-dropdown-item"
              onClick={() => {
                setProfileOpen(false);
                navigate("/profile");
              }}
            >
              <UserOutlined /> My Profile
            </button>
            <button
              className="topbar-dropdown-item"
              onClick={() => {
                setProfileOpen(false);
                setChangePasswordOpen(true);
              }}
            >
              <LockOutlined /> Change Password
            </button>
            <button className="topbar-dropdown-item logout" onClick={handleLogout}>
              <LogoutOutlined /> Sign Out
            </button>
          </div>,
          document.body
        )}

      {/* Change Password Modal */}
      <ChangePasswordModal
        open={changePasswordOpen}
        onClose={() => setChangePasswordOpen(false)}
      />
    </div>
  );
};

export default Topbar;