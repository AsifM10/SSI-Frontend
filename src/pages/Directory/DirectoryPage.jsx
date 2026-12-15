import { useEffect, useState } from "react";
import { Card, Input, Button, Tag, Avatar, message, Modal, List, Spin, Empty } from "antd";
import {
  BankOutlined,
  SearchOutlined,
  LinkOutlined,
  FileTextOutlined,
  CheckCircleOutlined,
  SyncOutlined,
  WalletOutlined,
  SafetyCertificateOutlined,
} from "@ant-design/icons";
import DashboardLayout from "../../layouts/DashboardLayout/DashboardLayout";
import { useAuth } from "../../context/AuthContext";
import { directoryApi } from "../../services/api/index.js";
import { describeApiError } from "../../utils/apiErrors";
import "./DirectoryPage.css";

export const DirectoryPage = () => {
  const { user } = useAuth();
  const isVerifier = user?.role === "verifier";

  const [issuers, setIssuers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [connectingId, setConnectingId] = useState(null);

  // Schema list modal
  const [selectedIssuer, setSelectedIssuer] = useState(null);
  const [schemasModalVisible, setSchemasModalVisible] = useState(false);
  const [issuerSchemas, setIssuerSchemas] = useState([]);
  const [loadingSchemas, setLoadingSchemas] = useState(false);

  const fetchIssuers = async () => {
    setLoading(true);
    try {
      const res = await directoryApi.getIssuers();
      const list = res?.data?.results || res?.data?.issuers || res?.data || [];
      // The API sends organization_name; keep one display name per organization
      setIssuers(
        (Array.isArray(list) ? list : []).map((i) => ({
          ...i,
          name: i.organization_name || i.organizationName || i.name || i.username || "",
          sector: i.sector || "",
        }))
      );
    } catch (err) {
      setIssuers([]);
      message.error(describeApiError(err, "The list of issuing organizations could not be loaded"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchIssuers();
  }, []);

  const handleConnect = async (issuer) => {
    setConnectingId(issuer.id);
    try {
      await directoryApi.connectToIssuer(issuer.id, {
        alias: `Connection to ${issuer.name || issuer.organization || "Issuer"}`,
      });
      message.success(`Connection request sent to ${issuer.name || "the organization"}`);
    } catch (err) {
      message.error(err?.message || "The connection request could not be sent");
    } finally {
      setConnectingId(null);
    }
  };

  const handleViewSchemas = async (issuer) => {
    setSelectedIssuer(issuer);
    setSchemasModalVisible(true);
    setLoadingSchemas(true);
    try {
      const res = await directoryApi.getIssuerSchemas(issuer.id);
      const list = res?.data?.results || res?.data?.schemas || res?.data || [];
      setIssuerSchemas(Array.isArray(list) ? list : issuer.schemas || []);
    } catch (err) {
      console.warn("Could not fetch specific issuer schemas, showing issuer default:", err);
      setIssuerSchemas(issuer.schemas || []);
    } finally {
      setLoadingSchemas(false);
    }
  };

  const filteredIssuers = issuers.filter((item) => {
    const q = searchTerm.toLowerCase();
    return (
      (item.name || "").toLowerCase().includes(q) ||
      (item.organization || "").toLowerCase().includes(q) ||
      (item.did || "").toLowerCase().includes(q) ||
      (item.schemas && item.schemas.some((s) => s.toLowerCase().includes(q)))
    );
  });

  return (
    <DashboardLayout title="Issuing organizations">
      <div className="directory-page-container">
        <div className="directory-header">
          <div className="directory-header-meta">
            <div className="directory-header-title-row">
              <h2>Issuing organizations</h2>
              <Tag color={isVerifier ? "cyan" : "blue"} className="directory-role-badge">
                {isVerifier ? "Verifying organization" : "My Digital ID"}
              </Tag>
            </div>
            <p className="directory-header-description">
              {isVerifier
                ? "See which organizations issue documents, and the kinds of documents they issue."
                : "Find organizations that issue digital documents, such as universities and government offices. Connect to one to ask for a document."}
            </p>
          </div>

          <div className="directory-controls">
            <Input
              className="directory-search-bar"
              prefix={<SearchOutlined style={{ color: "var(--text-muted)" }} />}
              placeholder="Search by organization or document"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              allowClear
            />
            <Button
              icon={<SyncOutlined />}
              onClick={fetchIssuers}
              className="directory-refresh-btn"
            >
              Refresh
            </Button>
          </div>
        </div>

        {loading ? (
          <div className="directory-loading-wrapper">
            <Spin size="large" />
          </div>
        ) : filteredIssuers.length === 0 ? (
          <div className="directory-empty-wrapper">
            <Empty
              description={
                searchTerm
                  ? `No organizations match "${searchTerm}"`
                  : "No organizations are listed yet."
              }
            />
          </div>
        ) : (
          <div className="directory-cards-grid">
            {filteredIssuers.map((issuer) => (
              <Card
                key={issuer.id}
                className="directory-issuer-card"
                actions={[
                  <Button
                    key="schemas"
                    type="link"
                    icon={<FileTextOutlined />}
                    onClick={() => handleViewSchemas(issuer)}
                    className="directory-action-btn"
                  >
                    {isVerifier
                      ? `Inspect Schemas (${(issuer.schemas || []).length})`
                      : `Apply / View Schemas (${(issuer.schemas || []).length})`}
                  </Button>,
                  <Button
                    key="connect"
                    type="primary"
                    icon={isVerifier ? <SafetyCertificateOutlined /> : <WalletOutlined />}
                    loading={connectingId === issuer.id}
                    onClick={() => handleConnect(issuer)}
                    className="directory-action-btn directory-action-primary"
                  >
                    Connect
                  </Button>,
                ]}
              >
                <div className="directory-card-header">
                  <Avatar
                    size={40}
                    shape="square"
                    icon={<BankOutlined />}
                    className="directory-card-avatar"
                  />
                  <div className="directory-card-info">
                    <div className="directory-card-title">
                      {issuer.name || "Issuing organization"}
                    </div>
                    <div className="directory-card-badges">
                      {issuer.isAccredited && (
                        <Tag color="success" icon={<CheckCircleOutlined />}>
                          Accredited
                        </Tag>
                      )}
                      {issuer.sector && <span className="directory-card-org">{issuer.sector}</span>}
                    </div>
                  </div>
                </div>

                <div className="directory-card-did" title={issuer.did || ""}>
                  <span className="did-label">DID:</span> {issuer.did || "Not published yet"}
                </div>

                <div className="directory-schemas-list">
                  <div className="directory-schemas-heading">
                    Documents offered:
                  </div>
                  <div className="directory-schemas-tags">
                    {(issuer.schemas || []).map((schema, idx) => (
                      <Tag key={idx} color="blue" className="directory-schema-item">
                        {typeof schema === "string" ? schema.split(":")[0] : schema.name || "Schema"}
                      </Tag>
                    ))}
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}

        {/* Schemas Detail Modal */}
        <Modal
          title={`Documents from ${selectedIssuer?.name || "this organization"}`}
          open={schemasModalVisible}
          onCancel={() => setSchemasModalVisible(false)}
          maskClosable={true}
          keyboard={true}
          destroyOnHidden
          width={640}
          style={{ maxWidth: "95vw" }}
          footer={[
            <Button
              key="close"
              htmlType="button"
              onClick={(e) => {
                e?.stopPropagation?.();
                e?.preventDefault?.();
                setSchemasModalVisible(false);
              }}
            >
              Close
            </Button>,
            <Button
              key="connectModal"
              type="primary"
              icon={isVerifier ? <SafetyCertificateOutlined /> : <LinkOutlined />}
              onClick={() => {
                setSchemasModalVisible(false);
                if (selectedIssuer) handleConnect(selectedIssuer);
              }}
            >
              Connect
            </Button>,
          ]}
        >
          {loadingSchemas ? (
            <div style={{ textAlign: "center", padding: 30 }}>
              <Spin />
            </div>
          ) : (
            <List
              dataSource={issuerSchemas}
              renderItem={(item) => (
                <List.Item>
                  <List.Item.Meta
                    avatar={<FileTextOutlined style={{ fontSize: 20, color: "var(--primary-color)" }} />}
                    title={typeof item === "string" ? item : item.name || item.schema_id}
                    description={
                      typeof item === "object" && item.attributes
                        ? `Details: ${item.attributes.join(", ")}`
                        : "Available to issue"
                    }
                  />
                </List.Item>
              )}
            />
          )}
        </Modal>
      </div>
    </DashboardLayout>
  );
};

export default DirectoryPage;
