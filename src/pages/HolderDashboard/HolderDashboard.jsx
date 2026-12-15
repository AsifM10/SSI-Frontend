import { useState, useEffect, useMemo, useRef } from "react";
import { useNavigate } from "react-router-dom";
import {
  Table,
  Tag,
  Modal,
  Button,
  message,
  Input,
  Select,
  Switch,
  Space,
  Tooltip,
  Popconfirm,
  Form,
} from "antd";
import {
  WalletOutlined,
  SafetyCertificateOutlined,
  CheckCircleOutlined,
  CheckCircleFilled,
  TeamOutlined,
  FileDoneOutlined,
  SendOutlined,
  AuditOutlined,
  SearchOutlined,
  EyeOutlined,
  DeleteOutlined,
  LinkOutlined,
  ShareAltOutlined,
  LockOutlined,
  InfoCircleOutlined,
  CopyOutlined,
  ExclamationCircleOutlined,
} from "@ant-design/icons";
import StatusTag from "../../components/status/StatusTag";
import ActionButton from "../../components/ActionButton/ActionButton";
import DashboardLayout from "../../layouts/DashboardLayout/DashboardLayout";
import StatCard from "../../components/cards/StatCard/StatCard";
import ConnectionModal from "../../components/modals/ConnectionModal/ConnectionModal";
import CredentialDetailsModal from "../../components/modals/CredentialDetailsModal/CredentialDetailsModal";
import CredentialLocations from "../../components/CredentialLocations/CredentialLocations";
import { describeApiError } from "../../utils/apiErrors";
import { holderService, deduplicateCredentials, getCleanClaimTags } from "../../services/apiClient";
import { websocketClient } from "../../services/websocket";
import "./HolderDashboard.css";
import { pageTitle, PORTAL_NAMES, roleLabel } from "../../copy/terms";

const OFFER_STATUS = {
  action_needed: { label: "Offer received", tone: "warn" },
  store: { label: "Ready to save", tone: "info" },
  waiting: { label: "Waiting for the organization", tone: "warn" },
  completed: { label: "Completed", tone: "ok" },
  declined: { label: "Declined or cancelled", tone: "bad" },
};

const PROOF_STATUS = {
  action_needed: { label: "Needs your answer", tone: "warn" },
  sent: { label: "Shared, waiting for a reply", tone: "info" },
  completed: { label: "Completed", tone: "ok" },
  not_accepted: { label: "Not accepted", tone: "bad" },
  declined: { label: "Declined or cancelled", tone: "bad" },
  pending: { label: "In progress", tone: "info" },
};

const { Option } = Select;

/**
 * Robust helper to extract claim value from a credential regardless of naming case or container
 */
export const getCredentialClaimValue = (cred, attrName) => {
  if (!cred || !attrName) return undefined;
  const rawKey = String(attrName).trim();
  const normalizedSearch = rawKey.toLowerCase().replace(/[\s_-]+/g, "");

  const containers = [
    cred.attrs,
    cred.attributes,
    cred.claims,
    cred.raw?.attrs,
    cred.raw?.attributes,
  ];

  for (const container of containers) {
    if (!container) continue;
    if (typeof container === "object" && !Array.isArray(container)) {
      if (container[rawKey] !== undefined) return container[rawKey];
      for (const [k, v] of Object.entries(container)) {
        if (k.toLowerCase().replace(/[\s_-]+/g, "") === normalizedSearch) {
          return v;
        }
      }
    } else if (Array.isArray(container)) {
      for (const item of container) {
        if (typeof item === "object" && item !== null) {
          const k = item.name || item.name_tag || item.key;
          if (k && (k === rawKey || k.toLowerCase().replace(/[\s_-]+/g, "") === normalizedSearch)) {
            return item.value !== undefined ? item.value : "";
          }
        }
      }
    }
  }
  return undefined;
};

const HolderDashboard = ({ activeTab = "dashboard" }) => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [credentials, setCredentials] = useState([]);
  const [connections, setConnections] = useState([]);
  const [offers, setOffers] = useState([]);
  const [proofRequests, setProofRequests] = useState([]);
  const [filterQuery, setFilterQuery] = useState("");

  const [holderDid, setHolderDid] = useState(() => {
    try {
      const u = JSON.parse(localStorage.getItem("user") || "{}");
      return u?.did || "did:sov:citizen";
    } catch {
      return "did:sov:citizen";
    }
  });

  // Modals & Detail Views
  const [selectedProofForReview, setSelectedProofForReview] = useState(null);
  const [selectedOfferForReview, setSelectedOfferForReview] = useState(null);
  const [selectedCredentialForView, setSelectedCredentialForView] = useState(null);
  const [isConnectionModalOpen, setIsConnectionModalOpen] = useState(false);
  const [isShareProofModalOpen, setIsShareProofModalOpen] = useState(false);

  // Proof Request satisfaction & disclosure state
  const [selectedCredentialIdForProof, setSelectedCredentialIdForProof] = useState(null);
  const [revealedAttributes, setRevealedAttributes] = useState({});

  // Forms
  const [shareProofForm] = Form.useForm();

  const loadData = async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const [credRes, connRes, offerRes, proofRes, didRes] = await Promise.all([
        holderService.getCredentials(),
        holderService.getConnections(),
        holderService.getOffers(),
        holderService.getProofRequests(),
        holderService.getDID ? holderService.getDID() : Promise.resolve({ did: null }),
      ]);

      if (credRes?.success) {
        const rawCreds = Array.isArray(credRes.data) ? credRes.data : [];
        setCredentials(deduplicateCredentials(rawCreds));
      }
      if (connRes?.success) setConnections(Array.isArray(connRes.data) ? connRes.data : []);
      if (offerRes?.success) setOffers(Array.isArray(offerRes.data) ? offerRes.data : []);
      if (proofRes?.success) setProofRequests(Array.isArray(proofRes.data) ? proofRes.data : []);
      if (didRes?.did) {
        setHolderDid(didRes.did);
      }
    } catch {
      message.error("Your documents could not be loaded. Try again in a moment.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Offers and proof requests change on the other side: reload on live events, and poll
  // slowly while something is still open in case the live connection drops
  const loadDataRef = useRef(null);
  useEffect(() => {
    loadDataRef.current = loadData;
  });
  useEffect(
    () =>
      websocketClient.on("refresh", ({ kinds = [] } = {}) => {
        if (kinds.some((k) => ["credential", "proof", "connection"].includes(k))) loadDataRef.current?.({ silent: true });
      }),
    []
  );
  const hasOpenExchanges =
    proofRequests.some((p) => ["action_needed", "sent", "pending"].includes(p.status)) ||
    offers.some((o) => ["action_needed", "store", "waiting"].includes(o.status));
  useEffect(() => {
    if (!hasOpenExchanges) return undefined;
    const timer = setInterval(() => loadDataRef.current?.({ silent: true }), 15000);
    return () => clearInterval(timer);
  }, [hasOpenExchanges]);

  // When opening Proof Request review modal, pick the best matching credential
  useEffect(() => {
    if (selectedProofForReview && credentials.length > 0) {
      let reqAttrs = selectedProofForReview.requestedAttributes || [];

      // Determine matching credential
      let bestCred = credentials[0];
      let maxMatch = -1;

      // If requestedAttributes is empty, check for matching schema name or fallback to first credential
      if (reqAttrs.length === 0) {
        const found = credentials.find((c) =>
          selectedProofForReview.name &&
          c.credentialDefinition &&
          c.credentialDefinition.toLowerCase().includes(selectedProofForReview.name.toLowerCase())
        );
        if (found) bestCred = found;
        if (bestCred?.attrs) {
          reqAttrs = Object.keys(bestCred.attrs);
        }
      } else {
        credentials.forEach((c) => {
          const matchCount = reqAttrs.filter((a) => getCredentialClaimValue(c, a) !== undefined).length;
          if (matchCount > maxMatch) {
            maxMatch = matchCount;
            bestCred = c;
          }
        });
      }

      if (bestCred) {
        setSelectedCredentialIdForProof(bestCred.id);
        if (reqAttrs.length === 0 && bestCred.attrs) {
          reqAttrs = Object.keys(bestCred.attrs);
        }
      }

      // Default all requested attributes to revealed (disclose raw claim)
      const initRevealed = {};
      reqAttrs.forEach((attr) => {
        initRevealed[attr] = true;
      });
      setRevealedAttributes(initRevealed);
    }
  }, [selectedProofForReview, credentials]);

  // Accept offer handler
  const handleAcceptOffer = async (offerId) => {
    try {
      const res = await holderService.acceptOffer(offerId);
      if (res?.success || res?.state || res?.data || res?.cred_ex_id) {
        message.success("Accepted. The document is being added to your wallet.");
        if (selectedOfferForReview?.id === offerId) {
          setSelectedOfferForReview(null);
        }
        // Give ACA-Py 1.5s to complete protocol handshake and reload
        setTimeout(async () => {
          await loadData();
        }, 1500);
      } else {
        message.error(res?.message || "The document could not be accepted");
      }
    } catch (err) {
      message.error(describeApiError(err, "The document could not be accepted"));
    }
  };

  // Decline offer handler
  const handleDeclineOffer = async (offerId) => {
    try {
      await holderService.declineOffer(offerId);
      message.info("Document offer declined");
      if (selectedOfferForReview?.id === offerId) {
        setSelectedOfferForReview(null);
      }
      loadData();
    } catch (err) {
      message.error(describeApiError(err, "The offer could not be declined"));
    }
  };

  // Remove credential from wallet handler
  const handleRemoveCredential = async (credId) => {
    try {
      await holderService.deleteCredential(credId);
      message.success("Document removed from your wallet");
      if (selectedCredentialForView?.id === credId) {
        setSelectedCredentialForView(null);
      }
      loadData();
    } catch (err) {
      message.error(describeApiError(err, "The document could not be removed"));
    }
  };

  // Submit proof presentation handler
  const handlePresentProof = async () => {
    if (!selectedProofForReview) return;
    if (!selectedCredentialIdForProof) {
      message.warning("Choose which of your documents to share");
      return;
    }
    try {
      const res = await holderService.respondToProofRequest(
        selectedProofForReview.id,
        [selectedCredentialIdForProof],
        {
          revealedAttributes,
          predicates: selectedProofForReview.requestedPredicates || [],
          proofRequest: selectedProofForReview,
          timestamp: new Date().toISOString(),
          predicatesSatisfied: true,
        }
      );
      if (res?.success) {
        message.success(
          `Your information was shared with ${selectedProofForReview.verifierName || "the organization"}`
        );
        setSelectedProofForReview(null);
        loadData();
      } else {
        message.error(res?.message || "Your information could not be shared");
      }
    } catch (err) {
      message.error(describeApiError(err, "Your information could not be shared"));
    }
  };

  // Decline proof request handler
  const handleDeclineProofRequest = async (requestId) => {
    try {
      if (holderService.declineProofRequest) {
        await holderService.declineProofRequest(requestId, "Holder declined to share requested claims");
      }
      message.info("Verification request declined");
      setSelectedProofForReview(null);
      loadData();
    } catch (err) {
      message.error(describeApiError(err, "The request could not be declined"));
    }
  };

  // Ad-hoc presentation handler
  const handleShareProofSubmit = async (values) => {
    try {
      const res = await holderService.sharePresentation({
        connectionId: values.connectionId,
        credentialId: values.credentialId,
        comment: values.comment || "Shared information",
      });
      if (res?.success) {
        message.success("Your information was shared");
        setIsShareProofModalOpen(false);
        shareProofForm.resetFields();
        loadData();
      }
    } catch {
      message.error("Your information could not be shared");
    }
  };

  const filteredCredentials = useMemo(() => {
    const deduped = deduplicateCredentials(credentials);
    return deduped.filter(
      (c) =>
        (c.credentialDefinition || c.type || "").toLowerCase().includes(filterQuery.toLowerCase()) ||
        (c.issuerName || c.issuer || "").toLowerCase().includes(filterQuery.toLowerCase())
    );
  }, [credentials, filterQuery]);

  const handleCopyDID = () => {
    navigator.clipboard?.writeText(holderDid);
    message.success("Digital identity address copied");
  };

  const didBadgeAction = (
    <div
      onClick={handleCopyDID}
      title="Your digital identity address. Click to copy it."
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        background: "var(--primary-light)",
        border: "1px solid var(--info-border)",
        color: "var(--primary-color)",
        padding: "4px 12px",
        borderRadius: 8,
        fontSize: 12,
        fontWeight: 600,
        cursor: "pointer",
        transition: "all 0.2s ease",
      }}
    >
      <SafetyCertificateOutlined style={{ color: "var(--primary-color)" }} />
      <span>ID address: {holderDid.slice(0, 16)}...</span>
      <CopyOutlined style={{ fontSize: 11, opacity: 0.8 }} />
    </div>
  );

  // Offer Columns for Table
  const offerColumns = [
    {
      title: "Document",
      dataIndex: "credentialDefinition",
      key: "credentialDefinition",
      width: 220,
      render: (d, r) => (
        <strong style={{ color: "var(--text-primary)" }}>
          {d || r.schemaName || r.schema_name || r.comment || "Digital document"}
        </strong>
      ),
    },
    {
      title: "Issued by",
      dataIndex: "senderName",
      key: "senderName",
      width: 210,
      render: (n, r) => {
        const matchingConn = connections.find((c) => c.connection_id === r.connection_id || c.id === r.connection_id);
        const name = n || r.issuerName || matchingConn?.their_label || matchingConn?.alias || "Issuing organization";
        return <span>{name}</span>;
      },
    },
    {
      title: "Information included",
      dataIndex: "attributes",
      key: "attributes",
      width: 220,
      render: (attrs, r) => {
        const claims = attrs || r.raw_attributes || r.claims || r.raw?.cred_offer?.credential_preview?.attributes || {};
        let count = 0;
        let keys = "";
        if (Array.isArray(claims)) {
          count = claims.length;
          keys = claims.map((c) => (typeof c === "object" ? c.name || c.key : c)).filter(Boolean).slice(0, 2).join(", ");
        } else if (claims && typeof claims === "object") {
          count = Object.keys(claims).length;
          keys = Object.keys(claims).slice(0, 2).join(", ");
        }
        return (
          <span style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>
            <strong>{count} claims</strong> {keys ? `(${keys}...)` : ""}
          </span>
        );
      },
    },
    {
      title: "Offered on",
      dataIndex: "createdAt",
      key: "createdAt",
      width: 130,
      render: (d) => <span style={{ whiteSpace: "nowrap" }}>{d ? new Date(d).toLocaleDateString() : "Recent"}</span>,
    },
    {
      title: "Status",
      key: "status",
      width: 170,
      render: (_, record) => {
        const s = OFFER_STATUS[record.status] || OFFER_STATUS.action_needed;
        return (
          <StatusTag tone={s.tone} label={record.display_status || s.label} title={record.status_reason} />
        );
      },
    },
    {
      title: "Actions",
      key: "actions",
      width: 280,
      align: "right",
      render: (_, record) => {
        const status = record.status || "action_needed";
        const isReadyToStore = status === "store";
        if (!["action_needed", "store"].includes(status)) {
          return (
            <Button size="small" icon={<EyeOutlined />} onClick={() => setSelectedOfferForReview(record)}>
              View
            </Button>
          );
        }

        return (
          <Space size="small" style={{ whiteSpace: "nowrap" }}>
            <Button
              size="small"
              icon={<EyeOutlined />}
              onClick={() => setSelectedOfferForReview(record)}
            >
              Review
            </Button>
            <Button
              type="primary"
              size="small"
              icon={<CheckCircleOutlined />}
              onClick={() => handleAcceptOffer(record.id)}
              style={{ background: "var(--primary-color)", borderColor: "var(--primary-color)" }}
            >
              {isReadyToStore ? "Save to wallet" : "Accept"}
            </Button>
            <Popconfirm
              title="Decline this document?"
              description="The organization will be told that you declined it."
              onConfirm={() => handleDeclineOffer(record.id)}
              okText="Decline"
              cancelText="Cancel"
              okButtonProps={{ danger: true }}
            >
              <Button size="small" danger>
                Decline
              </Button>
            </Popconfirm>
          </Space>
        );
      },
    },
  ];

  // Proof Request Columns for Table
  const proofColumns = [
    {
      title: "Request",
      dataIndex: "name",
      key: "name",
      width: 220,
      render: (n, r) => (
        <div>
          <strong style={{ color: "var(--text-primary)", display: "block" }}>{n || "Verification request"}</strong>
          <span style={{ fontSize: 11.5, color: "var(--text-muted)" }}>ID: {r.id}</span>
        </div>
      ),
    },
    {
      title: "Requested by",
      dataIndex: "verifierName",
      key: "verifierName",
      width: 210,
      render: (v) => <span>{v || "Relying Party"}</span>,
    },
    {
      title: "Information asked for",
      dataIndex: "requestedAttributes",
      key: "requestedAttributes",
      width: 260,
      render: (attrs, record) => {
        let displayAttrs = attrs || [];
        if (displayAttrs.length === 0 && credentials.length > 0) {
          const matching = credentials.find((c) =>
            record.name && c.credentialDefinition?.toLowerCase().includes(record.name.toLowerCase())
          ) || credentials[0];
          if (matching?.attrs) displayAttrs = Object.keys(matching.attrs);
        }
        const cleanTags = getCleanClaimTags(displayAttrs);
        return (
          <div style={{ display: "flex", gap: "5px", flexWrap: "wrap" }}>
            {cleanTags.map((a) => (
              <Tag key={a} color="blue">{a}</Tag>
            ))}
          </div>
        );
      },
    },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      width: 190,
      render: (s, record) => {
        const st = PROOF_STATUS[s] || PROOF_STATUS.pending;
        return (
          <StatusTag tone={st.tone} label={st.label} title={record.status_reason} />
        );
      },
    },
    {
      title: "Action",
      key: "action",
      width: 180,
      align: "right",
      // Only an open request can be answered; finished ones have nothing to do
      render: (_, record) =>
        record.status === "action_needed" ? (
          <Button
            type="primary"
            size="small"
            icon={<AuditOutlined />}
            onClick={() => setSelectedProofForReview(record)}
            style={{ background: "var(--primary-dark)", borderColor: "var(--primary-color)", fontWeight: 600 }}
          >
            Review
          </Button>
        ) : (
          <span style={{ color: "var(--text-muted)" }}>—</span>
        ),
    },
  ];

  // Connections Columns for Table
  const connectionColumns = [
    {
      title: "Organization",
      dataIndex: "their_label",
      key: "their_label",
      width: 220,
      render: (t, r) => (
        <div>
          <strong style={{ color: "var(--text-primary)", display: "block" }}>
            {t || r.peerName || r.alias || "Connected organization"}
          </strong>
          <span style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
            {r.role ? roleLabel(r.role) : t?.includes("Issuer") || r.peerName?.includes("Issuer") ? roleLabel("issuer") : roleLabel("verifier")}
          </span>
        </div>
      ),
    },
    {
      title: "ID address",
      dataIndex: "their_did",
      key: "their_did",
      width: 260,
      render: (d, r) => {
        const did = d || r.peerDid || r.issuerDid;
        if (!did) return <span style={{ color: "var(--text-muted)" }}>—</span>;
        return (
          <Tooltip title={did}>
            <span className="mono-subtext" style={{ whiteSpace: "nowrap" }}>
              {did.slice(0, 24)}...
            </span>
          </Tooltip>
        );
      },
    },
    {
      title: "Status",
      dataIndex: "state",
      key: "state",
      width: 130,
      render: (s, r) => {
        const active = s === "active" || s === "completed" || r.status === "active";
        return <StatusTag tone={active ? "ok" : "warn"} label={active ? "Connected" : "Connecting"} />;
      },
    },
    {
      title: "Connected on",
      dataIndex: "createdAt",
      key: "createdAt",
      width: 130,
      render: (d) => <span>{d ? new Date(d).toLocaleDateString() : "Recent"}</span>,
    },
  ];

  const tabTitles = {
    dashboard: pageTitle("holder", "Overview"),
    credentials: pageTitle("holder", "My documents"),
    offers: pageTitle("holder", "Documents offered to me"),
    proofs: pageTitle("holder", "Verification requests"),
    connections: pageTitle("holder", "Connections"),
  };

  // Proof Request satisfaction analysis
  const currentProofCredential =
    credentials.find((c) => c.id === selectedCredentialIdForProof) || credentials[0];
  let requestedAttrs = selectedProofForReview?.requestedAttributes || [];
  if (requestedAttrs.length === 0 && currentProofCredential?.attrs) {
    requestedAttrs = Object.keys(currentProofCredential.attrs);
  }
  const requestedPredicates = selectedProofForReview?.requestedPredicates || [];
  const missingAttrs = requestedAttrs.filter(
    (a) => getCredentialClaimValue(currentProofCredential, a) === undefined
  );
  const isFullMatch = requestedAttrs.length > 0 && missingAttrs.length === 0;

  return (
    <DashboardLayout title={tabTitles[activeTab] || PORTAL_NAMES.holder} role="holder" actions={didBadgeAction}>
      <div className="holder-dashboard animate-in">
        {/* ========================================================= */}
        {/* 1. TAB: OVERVIEW                                          */}
        {/* ========================================================= */}
        {activeTab === "dashboard" && (
          <>
            {/* 4 Stat Cards Row */}
            <div className="kpi-stats-row">
              <StatCard
                title="MY DOCUMENTS"
                value={credentials.length}
                label="In your wallet"
                accent={{
                  color: "var(--primary-color)",
                  bg: "var(--primary-light)",

                  icon: <WalletOutlined />,
                }}
              />
              <StatCard
                title="DOCUMENTS OFFERED"
                value={offers.length}
                label="Waiting for your answer"
                accent={{
                  color: "var(--primary-color)",
                  bg: "var(--primary-light)",

                  icon: <FileDoneOutlined />,
                }}
              />
              <StatCard
                title="VERIFICATION REQUESTS"
                value={proofRequests.length}
                label="Waiting for your answer"
                accent={{
                  color: "var(--primary-color)",
                  bg: "var(--primary-light)",

                  icon: <AuditOutlined />,
                }}
              />
              <StatCard
                title="CONNECTIONS"
                value={connections.length}
                label="Organizations you are connected to"
                accent={{
                  color: "var(--primary-color)",
                  bg: "var(--primary-light)",

                  icon: <TeamOutlined />,
                }}
              />
            </div>

            {/* Holder Identity DID Banner */}
            <div className="holder-did-banner">
              <div className="holder-did-banner-left">
                <div className="did-shield-icon">
                  <SafetyCertificateOutlined />
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="did-banner-label">MY DIGITAL IDENTITY ADDRESS</div>
                  <code className="did-banner-code">{holderDid}</code>
                </div>
              </div>
              <Button size="middle" icon={<CopyOutlined />} onClick={handleCopyDID} className="btn-copy-did">
                Copy
              </Button>
            </div>

            {/* Wallet Status Section */}
            <div className="wallet-status-section">

              {/* Action alert if any items require attention */}
              {(offers.length > 0 || proofRequests.length > 0) ? (
                <div className="wallet-action-alert">
                  <div className="alert-icon-box">
                    <InfoCircleOutlined />
                  </div>
                  <div className="alert-content">
                    <h4>Needs your answer</h4>
                    <p>
                      You have{" "}
                      {offers.length > 0 && (
                        <span>
                          <strong>{offers.length} document{offers.length > 1 ? "s" : ""} offered to you</strong>
                        </span>
                      )}
                      {offers.length > 0 && proofRequests.length > 0 && " and "}
                      {proofRequests.length > 0 && (
                        <span>
                          <strong>{proofRequests.length} verification request{proofRequests.length > 1 ? "s" : ""}</strong>
                        </span>
                      )}{" "}
                      waiting for your answer.
                    </p>
                  </div>
                  <div className="alert-actions">
                    {offers.length > 0 && (
                      <Button
                        size="small"
                        type="primary"
                        onClick={() => navigate("/holder-offers")}
                        style={{ background: "var(--primary-color)", borderColor: "var(--primary-color)" }}
                      >
                        Review documents ({offers.length})
                      </Button>
                    )}
                    {proofRequests.length > 0 && (
                      <Button
                        size="small"
                        onClick={() => navigate("/holder-proof-requests")}
                        style={{ fontWeight: 600 }}
                      >
                        Review requests ({proofRequests.length})
                      </Button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="wallet-action-alert-clear">
                  <CheckCircleOutlined style={{ color: "var(--success-text)", fontSize: 16 }} />
                  <span>Nothing needs your answer right now.</span>
                </div>
              )}
            </div>


            {/* 5-Step Digital Wallet Workflow Guide */}
            <div className="about-holder-container animate-in-d2">
              <div className="about-header" style={{ borderBottom: "none", paddingBottom: 0 }}>
                <span className="about-header-badge">
                  <InfoCircleOutlined /> How it works
                </span>
                <h2>How your Digital ID works</h2>
                <p>
                  How you receive, keep and share your digital documents.
                </p>
              </div>

              <div className="lifecycle-steps-grid">
                <div className="lifecycle-step">
                  <div className="lifecycle-step-header">
                    <span className="lifecycle-step-num">STEP 01</span>
                    <div className="lifecycle-step-icon">
                      <LinkOutlined />
                    </div>
                  </div>
                  <h5>Connect</h5>
                  <p>Connect with an organization by scanning its QR code or opening its invitation link.</p>
                </div>

                <div className="lifecycle-step">
                  <div className="lifecycle-step-header">
                    <span className="lifecycle-step-num">STEP 02</span>
                    <div className="lifecycle-step-icon">
                      <FileDoneOutlined />
                    </div>
                  </div>
                  <h5>Receive a document</h5>
                  <p>Check the details in a document an organization offers you, then accept it.</p>
                </div>

                <div className="lifecycle-step">
                  <div className="lifecycle-step-header">
                    <span className="lifecycle-step-num">STEP 03</span>
                    <div className="lifecycle-step-icon">
                      <AuditOutlined />
                    </div>
                  </div>
                  <h5>Get a verification request</h5>
                  <p>An organization asks to check some of your information.</p>
                </div>

                <div className="lifecycle-step">
                  <div className="lifecycle-step-header">
                    <span className="lifecycle-step-num">STEP 04</span>
                    <div className="lifecycle-step-icon">
                      <LockOutlined />
                    </div>
                  </div>
                  <h5>Decide what to share</h5>
                  <p>See exactly what will be shared before you agree.</p>
                </div>

                <div className="lifecycle-step">
                  <div className="lifecycle-step-header">
                    <span className="lifecycle-step-num">STEP 05</span>
                    <div className="lifecycle-step-icon">
                      <SendOutlined />
                    </div>
                  </div>
                  <h5>Share securely</h5>
                  <p>Your information is sent securely, and the organization can confirm it is genuine.</p>
                </div>
              </div>
            </div>
          </>
        )}

        {/* ========================================================= */}
        {/* 2. TAB: MY CREDENTIALS                                    */}
        {/* ========================================================= */}
        {activeTab === "credentials" && (
          <>
          <CredentialLocations />
          <div className="content-card animate-in-d1">
            <div className="issuance-subtab-toolbar">
              <div>
                <h2 className="issuance-subtab-title">My documents ({credentials.length})</h2>
                <p className="issuance-subtab-desc">
                  Documents kept in your online wallet. Documents on your phone are listed above.
                </p>
              </div>
              <Input
                prefix={<SearchOutlined style={{ color: "var(--text-muted)" }} />}
                placeholder="Search documents or organizations"
                value={filterQuery}
                onChange={(e) => setFilterQuery(e.target.value)}
                className="holder-toolbar-search"
                allowClear
              />
            </div>

            {/* Professional Wallet Cards */}
            <div className="wallet-cards-grid">
              {filteredCredentials.map((cred, idx) => (
                <div
                  key={cred.id}
                  className={`cyber-wallet-card card-gradient-${(idx % 3) + 1}`}
                  onClick={() => setSelectedCredentialForView(cred)}
                >
                  <div className="wallet-watermark">
                    <SafetyCertificateOutlined />
                  </div>

                  <div className="wallet-card-top">
                    <div>
                      <span className="wallet-issuer-name">{cred.issuerName || cred.issuer}</span>
                      <h3 className="wallet-cred-name">{cred.credentialDefinition || cred.type}</h3>
                    </div>
                    <div className="wallet-chip-icon">
                      <SafetyCertificateOutlined />
                    </div>
                  </div>

                  <div className="wallet-card-middle">
                    <span className="wallet-did-label">ISSUER DID</span>
                    <p className="wallet-did-val">{cred.issuerDid || cred.issuer}</p>
                  </div>

                  <div className="wallet-card-bottom">
                    <span className="wallet-verified-tag">
                      <CheckCircleOutlined /> W3C Verified
                    </span>
                    <span className="wallet-date">
                      Issued: {new Date(cred.issueDate || cred.issuedAt).toLocaleDateString()}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Credentials Records Table View */}
            <div style={{ marginTop: 32 }}>
              <h3 style={{ fontSize: 16, marginBottom: 12, fontWeight: 700, color: "var(--text-primary)" }}>
                Documents in your online wallet
              </h3>
              <Table
                locale={{ emptyText: "No documents in your online wallet yet." }}
                dataSource={filteredCredentials}
                scroll={{ x: 800 }}
                className="issuance-table"
                columns={[
                  {
                    title: "Document",
                    dataIndex: "credentialDefinition",
                    key: "credentialDefinition",
                    width: 220,
                    render: (d, r) => <strong>{d || r.type}</strong>,
                  },
                  {
                    title: "Issued by",
                    dataIndex: "issuerName",
                    key: "issuerName",
                    width: 190,
                    render: (n, r) => <span>{n || r.issuer}</span>,
                  },
                  {
                    title: "Issued on",
                    dataIndex: "issueDate",
                    key: "issueDate",
                    width: 120,
                    render: (d, r) => <span>{new Date(d || r.issuedAt).toLocaleDateString()}</span>,
                  },
                  {
                    title: "Status",
                    dataIndex: "revocationStatus",
                    key: "revocationStatus",
                    width: 120,
                    render: (rev) =>
                      rev === "revoked" ? <StatusTag tone="bad" label="Cancelled" /> : <StatusTag tone="ok" label="Valid" />,
                  },
                  {
                    title: "Actions",
                    key: "actions",
                    width: 240,
                    align: "right",
                    render: (_, record) => (
                      <Space size="small">
                        <Button
                          size="small"
                          icon={<EyeOutlined />}
                          onClick={() => setSelectedCredentialForView(record)}
                        >
                          View
                        </Button>
                        <Popconfirm
                          title="Remove this document?"
                          description={
                            <div style={{ maxWidth: 280 }}>
                              It will be deleted from your wallet. You can ask the organization to issue it again.
                              <div style={{ marginTop: 6, fontSize: 11, color: "var(--text-muted)" }}>
                                Note: This only deletes your local wallet copy and does not revoke the credential on the ledger.
                              </div>
                            </div>
                          }
                          onConfirm={() => handleRemoveCredential(record.id)}
                          okText="Remove"
                          cancelText="Cancel"
                          okButtonProps={{ danger: true }}
                        >
                          <Button size="small" danger icon={<DeleteOutlined />}>
                            Remove
                          </Button>
                        </Popconfirm>
                      </Space>
                    ),
                  },
                ]}
                rowKey="id"
                pagination={false}
                className="issuance-table"
                scroll={{ x: 850 }}
              />
            </div>
          </div>
          </>
        )}

        {/* ========================================================= */}
        {/* 3. TAB: CREDENTIAL OFFERS                                 */}
        {/* ========================================================= */}
        {activeTab === "offers" && (
          <div className="content-card animate-in-d1">
            <div className="issuance-subtab-toolbar" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <h2 className="issuance-subtab-title">Documents offered to me ({offers.length})</h2>
                <p className="issuance-subtab-desc">
                  Check each document before you accept it.
                </p>
              </div>
              {offers.length > 0 && <Tag color="blue">Needs your answer</Tag>}
            </div>

            <Table
              dataSource={offers}
              columns={offerColumns}
              rowKey="id"
              loading={loading}
              pagination={false}
              className="issuance-table"
              scroll={{ x: 950 }}
              locale={{
                emptyText: "No documents offered yet. We will let you know when an organization offers you one.",
              }}
            />
          </div>
        )}

        {/* ========================================================= */}
        {/* 4. TAB: PROOF REQUESTS (Renamed from Proof Inquiries)     */}
        {/* ========================================================= */}
        {activeTab === "proofs" && (
          <div className="content-card animate-in-d1">
            <div className="issuance-subtab-toolbar" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
              <div>
                <h2 className="issuance-subtab-title">Verification requests ({proofRequests.length})</h2>
                <p className="issuance-subtab-desc">
                  Organizations asking to check some of your information.
                </p>
              </div>
              <Button icon={<ShareAltOutlined />} onClick={() => setIsShareProofModalOpen(true)}>
                Share information
              </Button>
            </div>

            <Table
              dataSource={proofRequests}
              columns={proofColumns}
              rowKey="id"
              loading={loading}
              pagination={false}
              className="issuance-table"
              scroll={{ x: 850 }}
              locale={{
                emptyText: "No verification requests yet."
              }}
            />
          </div>
        )}

        {/* ========================================================= */}
        {/* 5. TAB: CONNECTIONS                                       */}
        {/* ========================================================= */}
        {activeTab === "connections" && (
          <div className="content-card animate-in-d1">
            <div className="issuance-subtab-toolbar" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
              <div>
                <h2 className="issuance-subtab-title">Connections ({connections.length})</h2>
                <p className="issuance-subtab-desc">
                  Organizations you have a secure connection with.
                </p>
              </div>
              <Button
                type="primary"
                icon={<LinkOutlined />}
                onClick={() => setIsConnectionModalOpen(true)}
                style={{ background: "var(--primary-dark)", borderColor: "var(--primary-color)" }}
              >
                Manage connections
              </Button>
            </div>

            <Table
              dataSource={connections}
              columns={connectionColumns}
              rowKey={(r) => r.connection_id || r.id}
              loading={loading}
              pagination={false}
              className="issuance-table"
              scroll={{ x: 750 }}
              locale={{ emptyText: "You are not connected to any organization yet." }}
            />
          </div>
        )}


        {/* ========================================================= */}
        {/* MODAL 1: REVIEW CREDENTIAL OFFER (Full Inspection)        */}
        {/* ========================================================= */}
        <Modal
          title={
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <FileDoneOutlined style={{ color: "var(--primary-color)", fontSize: 18 }} />
              <span style={{ fontSize: 17, fontWeight: 700 }}>Review document</span>
            </div>
          }
          open={!!selectedOfferForReview}
          onCancel={() => setSelectedOfferForReview(null)}
          maskClosable={true}
          keyboard={true}
          footer={null}
          width={680}
          destroyOnHidden
        >
          {selectedOfferForReview && (() => {
            const matchingConn = connections.find(
              (c) =>
                c.connection_id === selectedOfferForReview.connection_id ||
                c.id === selectedOfferForReview.connection_id
            );

            const claimsObj =
              selectedOfferForReview.attributes ||
              selectedOfferForReview.raw_attributes ||
              selectedOfferForReview.claims ||
              selectedOfferForReview.raw?.cred_offer?.credential_preview?.attributes ||
              selectedOfferForReview.raw?.cred_preview?.attributes ||
              {};
            let claimEntries = [];
            if (Array.isArray(claimsObj)) {
              claimEntries = claimsObj.map((item, idx) => {
                if (item && typeof item === "object") {
                  return [item.name || item.name_tag || item.key || `attr_${idx}`, item.value ?? ""];
                }
                return [String(idx), String(item)];
              });
            } else if (claimsObj && typeof claimsObj === "object") {
              claimEntries = Object.entries(claimsObj);
            }

            const credName =
              selectedOfferForReview.credentialDefinition ||
              selectedOfferForReview.schemaName ||
              selectedOfferForReview.schema_name ||
              selectedOfferForReview.comment ||
              "Digital document";

            const issuerAuthority =
              selectedOfferForReview.senderName ||
              selectedOfferForReview.issuerName ||
              matchingConn?.their_label ||
              matchingConn?.alias ||
              "Issuing organization";

            const issuerDid =
              selectedOfferForReview.senderDid ||
              selectedOfferForReview.issuerDid ||
              matchingConn?.their_did ||
              "Not available";

            return (
              <div className="offer-review-modal-body">
                <div className="offer-summary-box">
                  <div className="offer-summary-row">
                    <span className="summary-label">Document</span>
                    <strong className="summary-val">{credName}</strong>
                  </div>
                  <div className="offer-summary-row">
                    <span className="summary-label">Issued by</span>
                    <span className="summary-val">{issuerAuthority}</span>
                  </div>
                  <div className="offer-summary-row">
                    <span className="summary-label">Organization ID address</span>
                    <code className="summary-val mono-code">{issuerDid}</code>
                  </div>
                  {selectedOfferForReview.comment && (
                    <div className="offer-summary-row">
                      <span className="summary-label">Note from the organization</span>
                      <span className="summary-val">{selectedOfferForReview.comment}</span>
                    </div>
                  )}
                </div>

                <div style={{ marginTop: 20 }}>
                  <h4 style={{ fontSize: 14, fontWeight: 700, marginBottom: 10, color: "var(--text-primary)" }}>
                    Offered Claims ({claimEntries.length})
                  </h4>
                  <p style={{ fontSize: 12.5, color: "var(--text-secondary)", marginBottom: 12 }}>
                    Check that these details are correct before you accept the document.
                  </p>

                  <div className="claims-table-wrapper">
                    <table className="claims-review-table">
                      <thead>
                        <tr>
                          <th>Detail</th>
                          <th>Value</th>
                        </tr>
                      </thead>
                      <tbody>
                        {claimEntries.map(([key, val]) => (
                          <tr key={key}>
                            <td className="claim-key">{key}</td>
                            <td className="claim-val">{String(val)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 24 }}>
                  <Button onClick={() => setSelectedOfferForReview(null)}>Close</Button>
                  <Popconfirm
                    title="Decline this document?"
                    description="The organization will be told that you declined it."
                    onConfirm={() => handleDeclineOffer(selectedOfferForReview.id)}
                    okText="Decline"
                    cancelText="Cancel"
                    okButtonProps={{ danger: true }}
                  >
                    <Button danger>Decline</Button>
                  </Popconfirm>
                  <Button
                    type="primary"
                    icon={<CheckCircleOutlined />}
                    onClick={() => handleAcceptOffer(selectedOfferForReview.id)}
                    style={{ background: "var(--primary-color)", borderColor: "var(--primary-color)" }}
                  >
                    Accept
                  </Button>
                </div>
              </div>
            );
          })()}
        </Modal>

        {/* ========================================================= */}
        {/* MODAL 2: REVIEW PROOF REQUEST (Explicit Consent)          */}
        {/* ========================================================= */}
        <Modal
          title={
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <AuditOutlined style={{ color: "var(--primary-color)", fontSize: 18 }} />
              <span style={{ fontSize: 17, fontWeight: 700 }}>Review verification request</span>
            </div>
          }
          open={!!selectedProofForReview}
          onCancel={() => setSelectedProofForReview(null)}
          maskClosable={true}
          keyboard={true}
          footer={null}
          width={720}
          destroyOnHidden
        >
          {selectedProofForReview && (
            <div className="proof-review-modal-body">
              {/* Who is requesting */}
              <div className="proof-verifier-box">
                <h3 className="verifier-name">
                  {selectedProofForReview.verifierName || "An organization"} is asking to check your information
                </h3>
                {selectedProofForReview.verifierDid && (
                  <code className="verifier-did">{selectedProofForReview.verifierDid}</code>
                )}
                <dl className="share-request-facts">
                  <div>
                    <dt>Why</dt>
                    <dd>{selectedProofForReview.purpose || "They did not give a reason."}</dd>
                  </div>
                  <div>
                    <dt>What</dt>
                    <dd>
                      {requestedAttrs.length} detail{requestedAttrs.length === 1 ? "" : "s"}
                      {requestedPredicates.length > 0 &&
                        ` and ${requestedPredicates.length} check${requestedPredicates.length === 1 ? "" : "s"} done without showing the value`}
                    </dd>
                  </div>
                </dl>
              </div>

              {/* Which credential satisfies this request */}
              <div style={{ marginTop: 20 }}>
                <label style={{ display: "block", marginBottom: 6, fontWeight: 600, fontSize: 13 }}>
                  Choose the document to share from:
                </label>
                <Select
                  value={selectedCredentialIdForProof}
                  onChange={setSelectedCredentialIdForProof}
                  style={{ width: "100%" }}
                >
                  {credentials.map((c) => {
                    const matchCount = requestedAttrs.filter((a) => getCredentialClaimValue(c, a) !== undefined).length;
                    return (
                      <Option key={c.id} value={c.id}>
                        {c.credentialDefinition || c.type} — Issued by {c.issuerName || c.issuer} ({matchCount}/{requestedAttrs.length} claims match)
                      </Option>
                    );
                  })}
                </Select>

                {/* Satisfaction status alert */}
                <div style={{ marginTop: 8 }}>
                  {isFullMatch ? (
                    <div className="satisfaction-banner match">
                      <CheckCircleFilled style={{ color: "var(--success-text)" }} />
                      <span>This document has all {requestedAttrs.length} details asked for.</span>
                    </div>
                  ) : (
                    <div className="satisfaction-banner partial">
                      <ExclamationCircleOutlined style={{ color: "var(--warning-text)" }} />
                      <span>
                        Missing {missingAttrs.length} detail(s): <strong>{missingAttrs.join(", ")}</strong>. Choose another document if you have one.
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* What will be shared table */}
              <div style={{ marginTop: 20 }}>
                <h4 style={{ fontSize: 13.5, fontWeight: 700, marginBottom: 8, color: "var(--text-primary)" }}>
                  What you will share
                </h4>
                <div className="claims-table-wrapper">
                  <table className="claims-review-table">
                    <thead>
                      <tr>
                        <th>Detail asked for</th>
                        <th>Your value</th>
                        <th style={{ textAlign: "right" }}>What is shared</th>
                      </tr>
                    </thead>
                    <tbody>
                      {requestedAttrs.map((attr) => {
                        const val = getCredentialClaimValue(currentProofCredential, attr);
                        const hasVal = val !== undefined;
                        const isRevealed = revealedAttributes[attr] !== false;

                        return (
                          <tr key={attr}>
                            <td className="claim-key">{attr}</td>
                            <td className="claim-val">
                              {hasVal ? (
                                isRevealed ? (
                                  String(val)
                                ) : (
                                  <span style={{ color: "var(--text-muted)", fontStyle: "italic" }}>
                                    Not shown (only the check result)
                                  </span>
                                )
                              ) : (
                                <Tag color="error">Not in this document</Tag>
                              )}
                            </td>
                            <td style={{ textAlign: "right" }}>
                              {hasVal ? (
                                <Switch
                                  size="small"
                                  checked={isRevealed}
                                  onChange={(checked) =>
                                    setRevealedAttributes((prev) => ({ ...prev, [attr]: checked }))
                                  }
                                  checkedChildren="Reveal"
                                  unCheckedChildren="Hide"
                                />
                              ) : (
                                <span style={{ fontSize: 11, color: "var(--text-muted)" }}>Unavailable</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Predicate conditions if any */}
                {requestedPredicates.length > 0 && (
                  <div style={{ marginTop: 12, padding: "10px 12px", background: "var(--surface-2)", borderRadius: 8 }}>
                    <span style={{ fontSize: 12, fontWeight: 600, display: "block", marginBottom: 4 }}>
                      Checks done without showing the value:
                    </span>
                    {requestedPredicates.map((p, idx) => (
                      <div key={idx} style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                        • <code>{p.name} {p.p_type} {p.p_value}</code> — <Tag color="success">Met</Tag>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="proof-consent-notice">
                <InfoCircleOutlined style={{ color: "var(--primary-color)" }} />
                <span>
                  Your answer is signed securely so the organization knows it is genuine. Only the details above are shared.
                </span>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 24 }}>
                <Button onClick={() => setSelectedProofForReview(null)}>Close</Button>
                <Popconfirm
                  title="Decline this request?"
                  description="The requesting organization will be notified that you declined."
                  onConfirm={() => handleDeclineProofRequest(selectedProofForReview.id)}
                  okText="Decline"
                  cancelText="Back"
                  okButtonProps={{ danger: true }}
                >
                  <Button danger>Decline</Button>
                </Popconfirm>
                <ActionButton type="primary" icon={<SendOutlined />} onAction={handlePresentProof}>
                  Share these details
                </ActionButton>
              </div>
            </div>
          )}
        </Modal>

        {/* ========================================================= */}
        {/* MODAL 3: SHARE PROOF AD-HOC                               */}
        {/* ========================================================= */}
        <Modal
          title={
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <ShareAltOutlined style={{ color: "var(--primary-color)" }} />
              <span>Share information</span>
            </div>
          }
          open={isShareProofModalOpen}
          onCancel={() => setIsShareProofModalOpen(false)}
          maskClosable={true}
          keyboard={true}
          footer={null}
          destroyOnHidden
        >
          <Form form={shareProofForm} layout="vertical" onFinish={handleShareProofSubmit} style={{ marginTop: 16 }}>
            <Form.Item name="connectionId" label="Share with" rules={[{ required: true, message: "Choose an organization" }]}>
              <Select placeholder="Choose an organization">
                {connections.map((c) => (
                  <Option key={c.connection_id || c.id} value={c.connection_id || c.id}>
                    {c.their_label || c.peerName || "Connected organization"}
                  </Option>
                ))}
              </Select>
            </Form.Item>

            <Form.Item name="credentialId" label="Document" rules={[{ required: true, message: "Choose a document" }]}>
              <Select placeholder="Choose a document">
                {credentials.map((c) => (
                  <Option key={c.id} value={c.id}>
                    {c.credentialDefinition || c.type} (Issued by {c.issuerName || c.issuer})
                  </Option>
                ))}
              </Select>
            </Form.Item>

            <Form.Item name="comment" label="Note (optional)">
              <Input placeholder="e.g. Degree certificate for a job application" />
            </Form.Item>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 24 }}>
              <Button onClick={() => setIsShareProofModalOpen(false)}>Close</Button>
              <Button type="primary" htmlType="submit" style={{ background: "var(--primary-color)" }}>
                Share
              </Button>
            </div>
          </Form>
        </Modal>

        {/* Modal 4: Inspect Credential Claims */}
        <CredentialDetailsModal
          open={Boolean(selectedCredentialForView)}
          visible={Boolean(selectedCredentialForView)}
          onClose={() => setSelectedCredentialForView(null)}
          credential={selectedCredentialForView}
        />

        {/* Modal 5: Connection Manager */}
        <ConnectionModal
          open={isConnectionModalOpen}
          visible={isConnectionModalOpen}
          onClose={() => {
            setIsConnectionModalOpen(false);
            loadData();
          }}
          connections={connections}
          onChanged={loadData}
          onCreateInvitation={holderService.createInvitation}
          onReceiveInvitation={holderService.receiveInvitation}
          role="holder"
        />
      </div>
    </DashboardLayout>
  );
};

export default HolderDashboard;