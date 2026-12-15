import { useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";
import {
  SafetyCertificateOutlined,
  SunOutlined,
  MoonOutlined,
  ArrowRightOutlined,
  LockOutlined,
  DatabaseOutlined,
  DeploymentUnitOutlined,
  ClusterOutlined,
} from "@ant-design/icons";
import TrustDiagram from "./TrustDiagram";
import cdacLogo from "../../assets/cdac-logo.png";
import "./Home.css";
import { roleLabel } from "../../copy/terms";

const Home = () => {
  const { user, isLoading, logout } = useAuth();
  const { dark, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const bottomFeatures = [
    {
      icon: <DatabaseOutlined />,
      title: "Open standards",
      desc: "Works with other digital ID systems",
    },
    {
      icon: <DeploymentUnitOutlined />,
      title: "Works across organizations",
      desc: "No single company holds your data",
    },
    {
      icon: <LockOutlined />,
      title: "Private",
      desc: "Share only what is needed"
    },
    {
      icon: <SafetyCertificateOutlined />,
      title: "Ready for organizations",
      desc: "Secure, with a full record of activity",
    },
  ];

  if (isLoading) {
    return (
      <div className="home-page loading-screen">
        <div className="loading-container">
          <ClusterOutlined spin style={{ fontSize: 36, color: "var(--primary-color)" }} />
          <p style={{ marginTop: 16, fontWeight: 600 }}>Connecting...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="home-page">
      {/* Background Subtle Contour Grid */}
      <div className="subtle-bg-grid" />

      {/* Top Navigation */}
      <header className="home-navbar">
        <div className="home-brand">
          <div className="home-brand-icon">
            <img src={cdacLogo} alt="C-DAC" />
          </div>
          <div className="home-brand-name">SSI Platform</div>
        </div>

        <div className="home-nav-actions">
          <button
            className="theme-toggle-btn"
            onClick={toggleTheme}
            title={dark ? "Switch to light mode" : "Switch to dark mode"}
            aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
          >
            {dark ? <SunOutlined /> : <MoonOutlined />}
          </button>

          <button
            className="nav-portal-btn"
            onClick={() => navigate("/login")}
          >
            Sign in <ArrowRightOutlined />
          </button>
        </div>
      </header>

      {/* Active User Session Notice (if logged in) */}
      {user && (
        <div className="home-session-bar">
          <div>
            <span>Signed in as </span>
            <strong>{user.username}</strong>
            <span className="tag tag-primary" style={{ marginLeft: 8 }}>
              {roleLabel(user.role)}
            </span>
          </div>
          <div style={{ display: "flex", gap: "10px" }}>
            <button
              className="btn btn-primary btn-sm"
              onClick={() => navigate(`/${user.role}-dashboard`)}
            >
              Go to my portal
            </button>
            <button className="btn btn-outline btn-sm" onClick={() => logout()}>
              Sign Out
            </button>
          </div>
        </div>
      )}

      {/* Hero Section: 2-Column Split */}
      <section className="home-hero-split">
        <div className="hero-left">
          <h1 className="hero-heading">
            Your digital documents, in your hands
          </h1>
          <p className="hero-subtext">
            Organizations issue digital documents, you keep them in your digital identity wallet, and you choose what to share when someone needs to check them.
          </p>

          <div className="hero-value-props">
            <div className="prop-item">
              <SafetyCertificateOutlined className="prop-icon" />
              <span>Private by design</span>
            </div>
            <div className="prop-divider" />
            <div className="prop-item">
              <DeploymentUnitOutlined className="prop-icon" />
              <span>Genuine and tamper-proof</span>
            </div>
            <div className="prop-divider" />
            <div className="prop-item">
              <LockOutlined className="prop-icon" />
              <span>Share only what is needed</span>
            </div>
          </div>

          <div className="hero-cta-group">
            <button
              className="hero-primary-btn"
              onClick={() => navigate("/login")}
            >
              Sign in to your portal <ArrowRightOutlined />
            </button>
          </div>
        </div>

        <div className="hero-right">
          <TrustDiagram onSelectRole={(role) => navigate(`/login/${role}`)} />
          <div className="diagram-click-hint">
            <span>Choose who you are to go to your sign-in page</span>
          </div>
        </div>
      </section>

      {/* Trust & Specs Bottom Footer */}
      <footer className="home-bottom-footer">
        <div className="bottom-features-row">
          {bottomFeatures.map((feat, idx) => (
            <div key={idx} className="bottom-feature-item">
              <div className="bottom-feature-icon">
                {feat.icon}
              </div>
              <div className="bottom-feature-text">
                <div className="feature-title">{feat.title}</div>
                <div className="feature-desc">{feat.desc}</div>
              </div>
            </div>
          ))}
        </div>

        <div className="copyright-bar">
          Copyright © 2026 C-DAC Mumbai. All Rights Reserved.
        </div>
      </footer>
    </div>
  );
};

export default Home;
