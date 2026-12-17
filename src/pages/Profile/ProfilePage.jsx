import { useEffect, useState, useMemo } from "react";
import {
  Form,
  Input,
  Button,
  Avatar,
  Table,
  Upload,
  message,
  Space,
  Tag,
  Popconfirm,
  Row,
  Col,
  Tooltip,
  Progress,
  Badge,
  Select,
  Modal,
  Alert,
} from "antd";
import { normalizePhone, phoneFormRule } from "../../utils/phone";
import {
  UserOutlined,
  LockOutlined,
  UploadOutlined,
  DeleteOutlined,
  LaptopOutlined,
  LogoutOutlined,
  CopyOutlined,
  FileDoneOutlined,
  PlusOutlined,
  MailOutlined,
  BankOutlined,
  IdcardOutlined,
  GlobalOutlined,
  KeyOutlined,
  PhoneOutlined,
  ApartmentOutlined,
  InfoCircleOutlined,
  CheckCircleFilled,
  ReloadOutlined,
  QrcodeOutlined,
  SaveOutlined,
  CameraOutlined,
} from "@ant-design/icons";
import { useSelector, useDispatch } from "react-redux";
import DashboardLayout from "../../layouts/DashboardLayout/DashboardLayout";
import { selectUser, setUser } from "../../store/slices/authSlice";
import { profileApi } from "../../services/api/index.js";
import { describeApiError } from "../../utils/apiErrors";
import { useAuth } from "../../context/AuthContext";
import "./ProfilePage.css";

const ROLE_META = {
  verifier: {
    label: "Verifying organization",
    accent: "#0d9488",
    tagColor: "default",
    orgPlaceholder: "e.g. Global Audit Corp",
  },
  issuer: {
    label: "Issuing organization",
    accent: "var(--primary-color)",
    tagColor: "default",
    orgPlaceholder: "e.g. Apex Institute of Technology",
  },
  holder: {
    label: "Individual",
    accent: "var(--primary-color)",
    tagColor: "default",
    orgPlaceholder: "e.g. Independent / Student",
  },
  admin: {
    label: "Administrator",
    accent: "var(--primary-color)",
    tagColor: "default",
    orgPlaceholder: "e.g. C-DAC Mumbai",
  },
};

const ORG_TYPE_OPTIONS = [
  { value: "educational_institution", label: "Educational Institution" },
  { value: "government_agency", label: "Government Agency" },
  { value: "government", label: "Government" },
  { value: "financial_institution", label: "Financial Institution" },
  { value: "healthcare_provider", label: "Healthcare Provider" },
  { value: "private_enterprise", label: "Private Enterprise" },
  { value: "enterprise", label: "Enterprise" },
  { value: "non_profit", label: "Non-Profit Organization" },
];

const ISSUER_DOMAIN_OPTIONS = [
  { value: "education", label: "Education & Academia" },
  { value: "identity", label: "Identity & Civil Status" },
  { value: "finance", label: "Finance & Banking" },
  { value: "employment", label: "Employment & Corporate" },
  { value: "healthcare", label: "Healthcare & Medical" },
  { value: "health", label: "Health" },
  { value: "governance", label: "Governance & Public Services" },
  { value: "membership", label: "Membership & Professional" },
  { value: "business", label: "Business & Trade" },
];

const GENDER_OPTIONS = [
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
  { value: "other", label: "Other" },
];

const OCCUPATION_OPTIONS = [
  { value: "student", label: "Student" },
  { value: "self-employed", label: "Self-Employed" },
  { value: "salaried", label: "Salaried Professional" },
];

const NAV_SECTIONS = [
  { key: "general", label: "General", icon: <UserOutlined /> },
  { key: "security", label: "Password & Security", icon: <LockOutlined /> },
  { key: "apikeys", label: "API key", icon: <KeyOutlined /> },
  { key: "sessions", label: "Sessions", icon: <LaptopOutlined /> },
  { key: "dids", label: "ID addresses", icon: <QrcodeOutlined /> },
];

/**
 * The API sends snake_case names (profile_details, avatar_url, organization_name). Copy the ones
 * this page reads to their camelCase names; the nested details object keeps its camelCase twins
 * from the API client (see services/api/caseAliases.js).
 */
const normalizeProfile = (raw) => {
  if (!raw || typeof raw !== "object") return {};
  return {
    ...raw,
    profileDetails: raw.profileDetails || raw.profile_details || {},
    avatarUrl: raw.avatarUrl ?? raw.avatar_url ?? null,
    logoUrl: raw.logoUrl ?? raw.logo_url ?? null,
    organizationName: raw.organizationName || raw.organization_name || "",
  };
};

const extractProfileFields = (source, user) => {
  const p = source || {};
  const pd = p.profileDetails || {};
  const regionObj =
    typeof pd.region === "object" && pd.region !== null
      ? pd.region
      : typeof p.region === "object" && p.region !== null
      ? p.region
      : {};

  return {
    username: p.username || pd.username || user?.username || "",
    email: p.email || pd.contactEmail || pd.email || user?.email || "",
    first_name:
      pd.first_name || pd.firstName || p.first_name || p.firstName || user?.first_name || user?.firstName || "",
    last_name:
      pd.last_name || pd.lastName || p.last_name || p.lastName || user?.last_name || user?.lastName || "",
    phone:
      pd.phone ||
      pd.contactPhone ||
      pd.contact_phone ||
      p.phone ||
      p.contactPhone ||
      p.contact_phone ||
      p.phoneNumber ||
      user?.phone ||
      user?.contactPhone ||
      "",
    designation: pd.designation || pd.displayName || p.designation || user?.designation || "",
    organization:
      p.organizationName ||
      pd.organizationName ||
      pd.institutionOrOrganization ||
      p.institutionOrOrganization ||
      p.organization ||
      pd.organization ||
      p.org ||
      user?.organizationName ||
      user?.organization ||
      "",
    organizationType:
      pd.organizationType || p.organizationType || pd.sector || p.sector || user?.organizationType || undefined,
    CredentialIssuerDomain:
      pd.CredentialIssuerDomain ||
      p.CredentialIssuerDomain ||
      pd.domain ||
      p.domain ||
      user?.CredentialIssuerDomain ||
      undefined,
    regionState: regionObj.state || pd.regionState || p.regionState || user?.regionState || "",
    regionCity: regionObj.city || pd.regionCity || p.regionCity || user?.regionCity || "",
    department: pd.department || p.department || user?.department || "",
    website: pd.website || p.website || user?.website || "",
    bio: pd.description || pd.bio || p.description || p.bio || user?.bio || "",
    dob: pd.dob || p.dob || user?.dob || "",
    gender: pd.gender || p.gender || user?.gender || undefined,
    occupation: pd.occupation || p.occupation || user?.occupation || undefined,
    institutionOrOrganization:
      pd.institutionOrOrganization ||
      p.institutionOrOrganization ||
      pd.organizationName ||
      p.organizationName ||
      user?.institutionOrOrganization ||
      "",
  };
};

export const ProfilePage = () => {
  const { logout } = useAuth();
  const dispatch = useDispatch();
  const user = useSelector(selectUser);

  const [formProfile] = Form.useForm();
  const [formPassword] = Form.useForm();
  const [formApiKey] = Form.useForm();

  const [activeSection, setActiveSection] = useState("general");
  const [loading, setLoading] = useState(false);
  const [profileData, setProfileData] = useState(null);
  const [apiKeys, setApiKeys] = useState([]);
  const [dids, setDids] = useState([]);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [changingPass, setChangingPass] = useState(false);
  const [creatingKey, setCreatingKey] = useState(false);
  // A new or replaced key is returned once by the API and never again: show it until saved.
  const [shownApiKey, setShownApiKey] = useState(null);
  const [passwordInput, setPasswordInput] = useState("");

  const currentRole = (profileData?.role || user?.role || "holder").toLowerCase();
  const roleMeta = useMemo(() => ROLE_META[currentRole] || ROLE_META.holder, [currentRole]);
  // Only verifiers use an API key (to call the verifier API from their own server)
  const canUseApiKey = currentRole === "verifier";
  const navSections = useMemo(
    () => NAV_SECTIONS.filter((item) => item.key !== "apikeys" || canUseApiKey),
    [canUseApiKey]
  );

  const primaryDid = useMemo(() => {
    return (
      profileData?.did ||
      profileData?.publicDid ||
      user?.did ||
      user?.publicDid ||
      dids?.[0]?.did ||
      ""
    );
  }, [profileData, user, dids]);

  const extracted = useMemo(() => extractProfileFields(profileData, user), [profileData, user]);
  const username = extracted.username || "ssi_user";
  const email = extracted.email;
  const organization = extracted.organization;
  const fullName = [extracted.first_name, extracted.last_name].filter(Boolean).join(" ").trim();

  const syncFormValues = (source) => {
    formProfile.setFieldsValue(extractProfileFields(source, user));
  };

  const fetchProfile = async () => {
    setLoading(true);
    try {
      const res = await profileApi.getMyProfile();
      const p = normalizeProfile(res?.data?.user || res?.data?.profile || res?.data || res?.user || res || user || {});
      setProfileData(p);
      syncFormValues(p);
    } catch {
      const fallback = user || {};
      setProfileData(fallback);
      syncFormValues(fallback);
    } finally {
      setLoading(false);
    }
  };

  const fetchApiKeys = async () => {
    try {
      const res = await profileApi.getApiKeys();
      const list = res?.data?.results || res?.data?.apiKeys || res?.data || [];
      setApiKeys(Array.isArray(list) ? list : []);
    } catch {
      setApiKeys([]);
    }
  };

  const fetchDids = async () => {
    try {
      const res = await profileApi.getDids();
      const list = res?.data?.dids || res?.data || [];
      setDids(Array.isArray(list) ? list : []);
    } catch {
      setDids(
        primaryDid
          ? [{ did: primaryDid, method: "did:sov", status: "active", role: roleMeta.label }]
          : []
      );
    }
  };

  useEffect(() => {
    fetchProfile();
    fetchApiKeys();
    fetchDids();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleUpdateProfile = async (values) => {
    setSavingProfile(true);
    // Saved in one form (+91XXXXXXXXXX); the form rule has already checked it.
    const phoneCheck = values.phone ? normalizePhone(values.phone) : null;
    const phoneValue = phoneCheck?.ok ? phoneCheck.value : values.phone || "";
    const payload = {
      first_name: values.first_name || "",
      last_name: values.last_name || "",
      contactEmail: values.email || "",
      phone: phoneValue,
      contactPhone: phoneValue,
      designation: values.designation || "",
      organizationName: values.organization || "",
      organizationType: values.organizationType || "",
      CredentialIssuerDomain: values.CredentialIssuerDomain || "",
      department: values.department || "",
      website: values.website || "",
      description: values.bio || "",
      dob: values.dob || "",
      gender: values.gender || "",
      occupation: values.occupation || "",
      institutionOrOrganization: values.institutionOrOrganization || "",
      region:
        values.regionState || values.regionCity
          ? { state: values.regionState || "", city: values.regionCity || "" }
          : undefined,
      profileDetails: {
        ...(profileData?.profileDetails || {}),
        first_name: values.first_name || "",
        last_name: values.last_name || "",
        fullName: [values.first_name, values.last_name].filter(Boolean).join(" ").trim(),
        contactEmail: values.email || "",
        phone: values.phone || "",
        contactPhone: values.phone || "",
        designation: values.designation || "",
        organizationName: values.organization || "",
        organizationType: values.organizationType || "",
        CredentialIssuerDomain: values.CredentialIssuerDomain || "",
        department: values.department || "",
        website: values.website || "",
        description: values.bio || "",
        dob: values.dob || "",
        gender: values.gender || "",
        occupation: values.occupation || "",
        institutionOrOrganization: values.institutionOrOrganization || "",
        ...(values.regionState || values.regionCity
          ? { region: { state: values.regionState || "", city: values.regionCity || "" } }
          : {}),
      },
    };

    try {
      try {
        await profileApi.patchMyProfile(payload);
      } catch {
        await profileApi.updateMyProfile(payload);
      }
      const mergedUser = { ...user, ...profileData, ...payload };
      setProfileData(mergedUser);
      dispatch(setUser(mergedUser));
      try {
        localStorage.setItem("user", JSON.stringify(mergedUser));
      } catch {
        // ignore storage errors
      }
      message.success("Profile changes saved");
      fetchProfile();
    } catch (err) {
      message.error(describeApiError(err, "Your profile changes could not be saved"));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (values) => {
    setChangingPass(true);
    try {
      await profileApi.changePassword({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      });
      message.success("Password updated");
      formPassword.resetFields();
      setPasswordInput("");
    } catch (err) {
      message.error(err?.message || "Failed to update password");
    } finally {
      setChangingPass(false);
    }
  };

  const handleAvatarUpload = async ({ file, onSuccess, onError }) => {
    setUploadingAvatar(true);
    try {
      const res = await profileApi.uploadAvatar(file);
      const avatarUrl = res?.data?.avatar_url || res?.data?.avatarUrl || null;
      onSuccess?.(res);
      message.success("Profile photo updated");
      if (avatarUrl) dispatch(setUser({ ...user, avatarUrl }));
      fetchProfile();
    } catch (err) {
      onError?.(err);
      message.error(describeApiError(err, "Your profile photo could not be updated"));
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleDeleteAvatar = async () => {
    try {
      await profileApi.deleteAvatar();
      message.success("Profile photo removed");
      dispatch(setUser({ ...user, avatarUrl: null, avatar: null }));
      fetchProfile();
    } catch (err) {
      message.error(describeApiError(err, "Your profile photo could not be removed"));
    }
  };

  const handleCreateApiKey = async (values) => {
    setCreatingKey(true);
    try {
      const res = await profileApi.createApiKey(values.name);
      const raw = res?.data?.rawKey || res?.data?.apiKey;
      if (raw) setShownApiKey({ name: res?.data?.name || values.name, key: raw });
      else message.success("API key created");
      formApiKey.resetFields();
      fetchApiKeys();
    } catch (err) {
      // Never show a made-up key: the user would copy something that does not work
      if (err?.response?.data?.code === "API_KEY_EXISTS") fetchApiKeys();
      message.error(describeApiError(err, "The API key could not be created"));
    } finally {
      setCreatingKey(false);
    }
  };

  const handleRevokeApiKey = async (id) => {
    try {
      await profileApi.revokeApiKey(id);
      message.success("API key deleted. You can create a new one.");
      fetchApiKeys();
    } catch (err) {
      // The key is still active: keep it listed so the user knows to try again
      message.error(describeApiError(err, "The API key could not be deleted. It still works."));
    }
  };

  // Signs out one sign-in session. This browser's own session goes through the normal logout.
  const handleEndSession = async (record) => {
    if (record.current) {
      logout();
      return;
    }
    try {
      await profileApi.revokeApiKey(record.id);
      message.success("That session is signed out");
      fetchApiKeys();
    } catch (err) {
      message.error(describeApiError(err, "The session could not be signed out. It is still active."));
    }
  };

  const copyToClipboard = (text, label = "Item") => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    message.success(`${label} copied`);
  };

  const passwordStrength = useMemo(() => {
    if (!passwordInput) return { percent: 0, status: "normal", label: "None" };
    let score = 0;
    if (passwordInput.length >= 8) score += 25;
    if (passwordInput.length >= 12) score += 15;
    if (/[A-Z]/.test(passwordInput)) score += 20;
    if (/[0-9]/.test(passwordInput)) score += 20;
    if (/[^A-Za-z0-9]/.test(passwordInput)) score += 20;

    if (score < 40) return { percent: score, status: "exception", label: "Weak" };
    if (score < 75) return { percent: score, status: "active", label: "Medium" };
    return { percent: score, status: "success", label: "Strong" };
  }, [passwordInput]);

  // The list holds both the account's API key and its sign-in sessions; older servers send no kind
  const isSession = (k) => k.kind === "session" || (!k.kind && String(k.name || "").startsWith("Browser Session"));
  const isLive = (k) => !k.isRevoked && !k.revokedAt && !k.isExpired;
  const activeApiKey = apiKeys.find((k) => !isSession(k) && isLive(k)) || null;
  // This browser's own session is always shown, so it can be logged out from here
  const sessions = apiKeys
    .filter((k) => isSession(k) && (k.current || isLive(k)))
    .sort((a, b) => (b.current ? 1 : 0) - (a.current ? 1 : 0) || new Date(b.lastUsedAt || b.createdAt) - new Date(a.lastUsedAt || a.createdAt));
  const formatDateTime = (d) => (d ? new Date(d).toLocaleString() : "—");

  // "Browser Session · Chrome on Windows" -> "Chrome on Windows"; older sessions have no device
  const sessionDevice = (k) => k.device || String(k.name || "").split(" · ")[1] || "Unknown browser";

  const sessionColumns = [
    {
      title: "Browser",
      key: "device",
      render: (_, record) => (
        <Space>
          <LaptopOutlined />
          <span style={{ fontWeight: 600 }}>{sessionDevice(record)}</span>
          {record.current && <Tag color="blue">This browser</Tag>}
        </Space>
      ),
    },
    {
      title: "Signed in",
      dataIndex: "createdAt",
      key: "createdAt",
      render: (d) => formatDateTime(d),
    },
    {
      title: "Last active",
      dataIndex: "lastUsedAt",
      key: "lastUsedAt",
      render: (d) => formatDateTime(d),
    },
    {
      title: "Action",
      key: "actions",
      align: "right",
      render: (_, record) => (
        <Popconfirm
          title={record.current ? "Log out of this browser?" : "Log out this session?"}
          description={record.current ? "You will go back to the sign-in page." : "That browser will have to sign in again."}
          onConfirm={() => handleEndSession(record)}
          okText="Log out"
          cancelText="Cancel"
          okButtonProps={{ danger: true }}
        >
          <Button size="small" danger icon={<LogoutOutlined />}>
            Log out
          </Button>
        </Popconfirm>
      ),
    },
  ];

  const didColumns = [
    {
      title: "Digital identity address",
      dataIndex: "did",
      key: "did",
      render: (did) => (
        <Space>
          <code className="settings-inline-code">{did}</code>
          <Tooltip title="Copy ID address">
            <Button
              type="text"
              icon={<CopyOutlined />}
              size="small"
              onClick={() => copyToClipboard(did, "ID address")}
            />
          </Tooltip>
        </Space>
      ),
    },
    {
      title: "Method",
      dataIndex: "method",
      key: "method",
      render: (m) => <Tag>{m || "did:sov"}</Tag>,
    },
    {
      title: "Role",
      dataIndex: "role",
      key: "role",
      render: (r) => <Tag color={roleMeta.tagColor}>{r || roleMeta.label}</Tag>,
    },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      render: () => <Badge status="success" text="Active" />,
    },
  ];

  const hasAvatar = Boolean(profileData?.avatarUrl || profileData?.avatar);

  return (
    <DashboardLayout title="Account Settings" role={currentRole}>
      <div className="settings-shell">
        {/* Clean Page Header */}
        <header className="settings-page-header">
          <div>
            <h1 className="settings-page-title">Account &amp; Profile Settings</h1>
            <p className="settings-page-subtitle">
              Manage your contact details, password, API keys, and decentralized identifiers.
            </p>
          </div>
          <Button icon={<ReloadOutlined />} loading={loading} onClick={fetchProfile}>
            Refresh
          </Button>
        </header>

        {/* Two-Pane Settings Workbench */}
        <div className="settings-workbench">
          {/* Left Sticky Identity & Navigation Rail */}
          <aside className="settings-rail">
            <div className="rail-identity-block">
              <div className="rail-avatar-wrap">
                <Avatar
                  size={72}
                  src={profileData?.avatarUrl || profileData?.avatar}
                  icon={<UserOutlined />}
                  style={{ backgroundColor: roleMeta.accent }}
                />
                <Upload
                  customRequest={handleAvatarUpload}
                  showUploadList={false}
                  accept="image/*"
                >
                  <Tooltip title={uploadingAvatar ? "Uploading..." : "Change photo"}>
                    <button
                      type="button"
                      className="rail-avatar-edit"
                      disabled={uploadingAvatar}
                    >
                      <CameraOutlined />
                    </button>
                  </Tooltip>
                </Upload>
              </div>

              <div className="rail-identity-meta">
                <div className="rail-name-row">
                  <span className="rail-username">{fullName || username}</span>
                  <Tag color={roleMeta.tagColor} style={{ marginInlineEnd: 0 }}>
                    {roleMeta.label}
                  </Tag>
                </div>
                {fullName && <div className="rail-org">@{username}</div>}
                {email && <div className="rail-email">{email}</div>}
                {organization && <div className="rail-org">{organization}</div>}
              </div>

              <div className="rail-avatar-actions">
                <Upload
                  customRequest={handleAvatarUpload}
                  showUploadList={false}
                  accept="image/*"
                >
                  <Button size="small" icon={<UploadOutlined />} loading={uploadingAvatar}>
                    Upload photo
                  </Button>
                </Upload>
                {hasAvatar && (
                  <Button
                    size="small"
                    type="text"
                    danger
                    icon={<DeleteOutlined />}
                    onClick={handleDeleteAvatar}
                  >
                    Remove
                  </Button>
                )}
              </div>

              {primaryDid && (
                <div className="rail-did-box">
                  <div className="rail-did-label">Digital identity address</div>
                  <div className="rail-did-value">
                    <span>{primaryDid}</span>
                    <Tooltip title="Copy ID address">
                      <Button
                        type="text"
                        size="small"
                        icon={<CopyOutlined />}
                        onClick={() => copyToClipboard(primaryDid, "ID address")}
                      />
                    </Tooltip>
                  </div>
                </div>
              )}
            </div>

            <nav className="rail-nav" aria-label="Profile settings sections">
              {navSections.map((item) => {
                const isActive = activeSection === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    className={`rail-nav-item ${isActive ? "active" : ""}`}
                    onClick={() => setActiveSection(item.key)}
                  >
                    <span className="rail-nav-icon">{item.icon}</span>
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>

          {/* Right Workspace Panel */}
          <main className="settings-panel">
            {activeSection === "general" && (
              <section className="settings-section">
                <div className="settings-section-head">
                  <h2>General information</h2>
                  <p>Your contact details and organization, as shown in the portal.</p>
                </div>

                <Form
                  form={formProfile}
                  layout="vertical"
                  onFinish={handleUpdateProfile}
                  className="settings-form"
                >
                  <div className="settings-group">
                    <h3 className="settings-group-title">Contact Details</h3>
                    <Row gutter={16}>
                      <Col xs={24} md={12}>
                        <Form.Item name="username" label="Username">
                          <Input
                            disabled
                            prefix={<UserOutlined className="input-prefix-muted" />}
                            suffix={<Tag style={{ marginInlineEnd: 0 }}>Fixed</Tag>}
                          />
                        </Form.Item>
                      </Col>
                      <Col xs={24} md={12}>
                        <Form.Item
                          name="email"
                          label="Email Address"
                          rules={[{ type: "email", message: "Enter a valid email address" }]}
                        >
                          <Input
                            prefix={<MailOutlined className="input-prefix-muted" />}
                            placeholder="name@organization.org"
                          />
                        </Form.Item>
                      </Col>
                      <Col xs={24} md={12}>
                        <Form.Item name="first_name" label="First Name">
                          <Input
                            prefix={<UserOutlined className="input-prefix-muted" />}
                            placeholder="First name"
                          />
                        </Form.Item>
                      </Col>
                      <Col xs={24} md={12}>
                        <Form.Item name="last_name" label="Last Name">
                          <Input
                            prefix={<UserOutlined className="input-prefix-muted" />}
                            placeholder="Last name"
                          />
                        </Form.Item>
                      </Col>
                      <Col xs={24} md={12}>
                        <Form.Item name="phone" label="Phone Number" rules={[phoneFormRule]} validateTrigger="onBlur">
                          <Input
                            type="tel"
                            maxLength={25}
                            prefix={<PhoneOutlined className="input-prefix-muted" />}
                            placeholder="+91 98765 43210"
                          />
                        </Form.Item>
                      </Col>
                      {currentRole !== "holder" && (
                        <Col xs={24} md={12}>
                          <Form.Item name="designation" label="Job Title / Designation">
                            <Input
                              prefix={<IdcardOutlined className="input-prefix-muted" />}
                              placeholder="e.g. Verification Officer"
                            />
                          </Form.Item>
                        </Col>
                      )}
                    </Row>
                  </div>

                  {currentRole === "holder" ? (
                    <div className="settings-group">
                      <h3 className="settings-group-title">Personal &amp; Affiliation Details</h3>
                      <Row gutter={16}>
                        <Col xs={24} md={12}>
                          <Form.Item name="dob" label="Date of Birth">
                            <Input placeholder="YYYY-MM-DD or DD-MM-YYYY" />
                          </Form.Item>
                        </Col>
                        <Col xs={24} md={12}>
                          <Form.Item name="gender" label="Gender">
                            <Select
                              allowClear
                              placeholder="Select gender"
                              options={GENDER_OPTIONS}
                            />
                          </Form.Item>
                        </Col>
                        <Col xs={24} md={12}>
                          <Form.Item name="occupation" label="Occupation">
                            <Select
                              allowClear
                              placeholder="Select occupation"
                              options={OCCUPATION_OPTIONS}
                            />
                          </Form.Item>
                        </Col>
                        <Col xs={24} md={12}>
                          <Form.Item
                            name="institutionOrOrganization"
                            label="Affiliated Institution / Organization"
                          >
                            <Input
                              prefix={<BankOutlined className="input-prefix-muted" />}
                              placeholder={roleMeta.orgPlaceholder}
                            />
                          </Form.Item>
                        </Col>
                        <Col xs={24}>
                          <Form.Item name="bio" label="About">
                            <Input.TextArea
                              rows={3}
                              placeholder="Brief note about yourself..."
                            />
                          </Form.Item>
                        </Col>
                      </Row>
                    </div>
                  ) : (
                    <div className="settings-group">
                      <h3 className="settings-group-title">Organization</h3>
                      <Row gutter={16}>
                        <Col xs={24} md={12}>
                          <Form.Item name="organization" label="Organization Name">
                            <Input
                              prefix={<BankOutlined className="input-prefix-muted" />}
                              placeholder={roleMeta.orgPlaceholder}
                            />
                          </Form.Item>
                        </Col>
                        <Col xs={24} md={12}>
                          <Form.Item name="organizationType" label="Organization Type">
                            <Select
                              allowClear
                              placeholder="Select organization type"
                              options={ORG_TYPE_OPTIONS}
                            />
                          </Form.Item>
                        </Col>
                        {currentRole === "issuer" && (
                          <>
                            <Col xs={24} md={12}>
                              <Form.Item name="CredentialIssuerDomain" label="Issuer Domain">
                                <Select
                                  allowClear
                                  placeholder="Choose the kind of documents you issue"
                                  options={ISSUER_DOMAIN_OPTIONS}
                                />
                              </Form.Item>
                            </Col>
                            <Col xs={24} md={6}>
                              <Form.Item name="regionState" label="State">
                                <Input placeholder="e.g. Delhi" />
                              </Form.Item>
                            </Col>
                            <Col xs={24} md={6}>
                              <Form.Item name="regionCity" label="City">
                                <Input placeholder="e.g. New Delhi" />
                              </Form.Item>
                            </Col>
                          </>
                        )}
                        <Col xs={24} md={12}>
                          <Form.Item name="department" label="Department">
                            <Input
                              prefix={<ApartmentOutlined className="input-prefix-muted" />}
                              placeholder="e.g. Admissions / Compliance"
                            />
                          </Form.Item>
                        </Col>
                        <Col xs={24} md={12}>
                          <Form.Item name="website" label="Website">
                            <Input
                              prefix={<GlobalOutlined className="input-prefix-muted" />}
                              placeholder="https://organization.org"
                            />
                          </Form.Item>
                        </Col>
                        <Col xs={24}>
                          <Form.Item name="bio" label="About">
                            <Input.TextArea
                              rows={3}
                              placeholder="Brief description about your organization or role..."
                            />
                          </Form.Item>
                        </Col>
                      </Row>
                    </div>
                  )}

                  <div className="settings-form-footer">
                    <Button
                      onClick={() => syncFormValues(profileData)}
                      disabled={savingProfile}
                    >
                      Reset
                    </Button>
                    <Button
                      type="primary"
                      htmlType="submit"
                      icon={<SaveOutlined />}
                      loading={savingProfile}
                    >
                      Save changes
                    </Button>
                  </div>
                </Form>
              </section>
            )}

            {activeSection === "security" && (
              <section className="settings-section">
                <div className="settings-section-head">
                  <h2>Password and security</h2>
                  <p>Change your password to keep your account safe.</p>
                </div>

                <div className="settings-narrow-box">
                  <Form
                    form={formPassword}
                    layout="vertical"
                    onFinish={handleChangePassword}
                  >
                    <Form.Item
                      name="currentPassword"
                      label="Current Password"
                      rules={[{ required: true, message: "Enter your current password" }]}
                    >
                      <Input.Password prefix={<LockOutlined className="input-prefix-muted" />} />
                    </Form.Item>

                    <Form.Item
                      name="newPassword"
                      label="New Password"
                      rules={[
                        { required: true, message: "Enter a new password" },
                        { min: 8, message: "Password must be at least 8 characters" },
                      ]}
                    >
                      <Input.Password
                        prefix={<LockOutlined className="input-prefix-muted" />}
                        onChange={(e) => setPasswordInput(e.target.value)}
                      />
                    </Form.Item>

                    {passwordInput && (
                      <div className="password-strength-box">
                        <div className="password-strength-header">
                          <span>
                            Strength: <strong>{passwordStrength.label}</strong>
                          </span>
                          <span>{passwordStrength.percent}%</span>
                        </div>
                        <Progress
                          percent={passwordStrength.percent}
                          status={passwordStrength.status}
                          showInfo={false}
                          size="small"
                        />
                        <div className="security-checklist">
                          <div className={`security-checklist-item ${passwordInput.length >= 8 ? "satisfied" : ""}`}>
                            {passwordInput.length >= 8 ? <CheckCircleFilled /> : <InfoCircleOutlined />}
                            <span>At least 8 characters</span>
                          </div>
                          <div className={`security-checklist-item ${/[A-Z]/.test(passwordInput) ? "satisfied" : ""}`}>
                            {/[A-Z]/.test(passwordInput) ? <CheckCircleFilled /> : <InfoCircleOutlined />}
                            <span>One uppercase letter</span>
                          </div>
                          <div className={`security-checklist-item ${/[0-9]/.test(passwordInput) ? "satisfied" : ""}`}>
                            {/[0-9]/.test(passwordInput) ? <CheckCircleFilled /> : <InfoCircleOutlined />}
                            <span>One number</span>
                          </div>
                          <div className={`security-checklist-item ${/[^A-Za-z0-9]/.test(passwordInput) ? "satisfied" : ""}`}>
                            {/[^A-Za-z0-9]/.test(passwordInput) ? <CheckCircleFilled /> : <InfoCircleOutlined />}
                            <span>One special character</span>
                          </div>
                        </div>
                      </div>
                    )}

                    <Form.Item
                      name="confirmPassword"
                      label="Confirm New Password"
                      dependencies={["newPassword"]}
                      rules={[
                        { required: true, message: "Confirm your new password" },
                        ({ getFieldValue }) => ({
                          validator(_, value) {
                            if (!value || getFieldValue("newPassword") === value) {
                              return Promise.resolve();
                            }
                            return Promise.reject(new Error("Passwords do not match"));
                          },
                        }),
                      ]}
                    >
                      <Input.Password prefix={<LockOutlined className="input-prefix-muted" />} />
                    </Form.Item>

                    <div className="settings-form-footer" style={{ justifyContent: "flex-start" }}>
                      <Button type="primary" htmlType="submit" loading={changingPass}>
                        Update password
                      </Button>
                    </div>
                  </Form>
                </div>
              </section>
            )}

            {activeSection === "apikeys" && canUseApiKey && (
              <section className="settings-section">
                <div className="settings-section-head">
                  <h2>API key</h2>
                  <p>
                    Lets your own server call this portal&apos;s API as you. You can have one API key; to get a new
                    one, delete the old key first.
                  </p>
                </div>

                {activeApiKey ? (
                  <div className="did-spotlight-row">
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="did-spotlight-label">{activeApiKey.name || "API key"}</div>
                      <code className="did-spotlight-code">
                        {activeApiKey.keyPrefix ? `${activeApiKey.keyPrefix}…` : "Hidden"}
                      </code>
                      <div style={{ color: "var(--text-muted)", fontSize: 12, marginTop: 6 }}>
                        Created {formatDateTime(activeApiKey.createdAt)} · Last used{" "}
                        {activeApiKey.lastUsedAt ? formatDateTime(activeApiKey.lastUsedAt) : "never"}
                        {activeApiKey.expiresAt ? ` · Expires ${formatDateTime(activeApiKey.expiresAt)}` : ""}
                      </div>
                    </div>
                    <Popconfirm
                      title="Delete this API key?"
                      description="Any server using it stops working at once."
                      onConfirm={() => handleRevokeApiKey(activeApiKey.id)}
                      okText="Delete"
                      cancelText="Cancel"
                      okButtonProps={{ danger: true }}
                    >
                      <Button danger icon={<DeleteOutlined />}>
                        Delete key
                      </Button>
                    </Popconfirm>
                  </div>
                ) : (
                  <Form
                    form={formApiKey}
                    layout="inline"
                    onFinish={handleCreateApiKey}
                    className="apikey-create-form"
                  >
                    <Form.Item
                      name="name"
                      rules={[{ required: true, message: "Enter a label for the key" }]}
                      style={{ flex: 1, minWidth: 240 }}
                    >
                      <Input
                        placeholder="Key label (e.g. Backend Integration)"
                        maxLength={80}
                        prefix={<KeyOutlined className="input-prefix-muted" />}
                      />
                    </Form.Item>
                    <Form.Item>
                      <Button
                        type="primary"
                        htmlType="submit"
                        icon={<PlusOutlined />}
                        loading={creatingKey}
                      >
                        Create API key
                      </Button>
                    </Form.Item>
                  </Form>
                )}
              </section>
            )}

            {activeSection === "sessions" && (
              <section className="settings-section">
                <div className="settings-section-head">
                  <h2>Sessions</h2>
                  <p>Browsers signed in to your account. Log out any you do not recognise.</p>
                </div>

                <Table
                  columns={sessionColumns}
                  dataSource={sessions}
                  rowKey="id"
                  pagination={false}
                  locale={{ emptyText: "No other sessions" }}
                />
              </section>
            )}

            {activeSection === "dids" && (
              <section className="settings-section">
                <div className="settings-section-head">
                  <h2>Digital identity addresses</h2>
                  <p>The addresses other organizations use to recognise your account.</p>
                </div>

                <div className="did-spotlight-row">
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="did-spotlight-label">Primary Identifier</div>
                    <code className="did-spotlight-code">
                      {primaryDid || "Not assigned yet"}
                    </code>
                  </div>

                  {primaryDid && (
                    <Space wrap>
                      <Button
                        icon={<CopyOutlined />}
                        onClick={() => copyToClipboard(primaryDid, "ID address")}
                      >
                        Copy
                      </Button>
                      <Button
                        type="primary"
                        icon={<FileDoneOutlined />}
                        onClick={() =>
                          copyToClipboard(
                            JSON.stringify(
                              {
                                "@context": "https://www.w3.org/ns/did/v1",
                                id: primaryDid,
                                verificationMethod: [
                                  {
                                    id: `${primaryDid}#key-1`,
                                    type: "Ed25519VerificationKey2020",
                                    controller: primaryDid,
                                    publicKeyBase58: primaryDid.replace("did:sov:", ""),
                                  },
                                ],
                                authentication: [`${primaryDid}#key-1`],
                              },
                              null,
                              2
                            ),
                            "Technical record"
                          )
                        }
                      >
                        Copy technical record
                      </Button>
                    </Space>
                  )}
                </div>

                <Table
                  columns={didColumns}
                  dataSource={
                    dids.length > 0
                      ? dids
                      : primaryDid
                      ? [{ did: primaryDid, method: "did:sov", role: roleMeta.label, status: "active" }]
                      : []
                  }
                  rowKey={(d) => d.did}
                  pagination={false}
                  locale={{ emptyText: "No ID addresses yet" }}
                />
              </section>
            )}

          </main>
        </div>
      </div>

      <Modal
        title={`Access key "${shownApiKey?.name || ""}"`}
        open={!!shownApiKey}
        closable={false}
        maskClosable={false}
        keyboard={false}
        destroyOnHidden
        footer={[
          <Button key="copy" icon={<CopyOutlined />} onClick={() => copyToClipboard(shownApiKey?.key, "Access key")}>
            Copy access key
          </Button>,
          <Button key="done" type="primary" onClick={() => setShownApiKey(null)}>
            I've saved it
          </Button>,
        ]}
      >
        <Alert
          type="warning"
          showIcon
          message="Copy this access key now. It will not be shown again."
          description={
            shownApiKey?.replaced
              ? "The old key no longer works. Anyone with this key can act as your account through the API."
              : "Anyone with this key can act as your account through the API. Keep it on your app's server."
          }
          style={{ marginBottom: 12 }}
        />
        <Input.TextArea value={shownApiKey?.key || ""} readOnly autoSize style={{ fontFamily: "var(--font-mono)" }} />
      </Modal>
    </DashboardLayout>
  );
};

export default ProfilePage;
