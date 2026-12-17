import { useEffect, useState } from "react";
import { Alert, Button, Card, Empty, Table, Tag, Tooltip } from "antd";
import { ReloadOutlined } from "@ant-design/icons";
import { holderApi } from "../../services/api/index.js";
import { describeApiError } from "../../utils/apiErrors";

// The server sees where a credential was issued to, not what is on the phone now.
const LOCATIONS = {
  current_phone: { label: "Issued to your phone", color: "green" },
  previous_phone: {
    label: "Issued to a previous phone",
    color: "orange",
    hint: "Issued to a phone that is no longer registered. Request it again to have it on your current phone.",
  },
  server: { label: "In your online wallet", color: "blue" },
};

const formatDate = (value) => (value ? new Date(value).toLocaleDateString() : "—");

const CredentialLocations = () => {
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState([]);
  const [serverWalletAvailable, setServerWalletAvailable] = useState(true);
  const [error, setError] = useState(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await holderApi.getCredentialLocations();
      setRows(Array.isArray(res?.data) ? res.data : []);
      setServerWalletAvailable(res?.serverWalletAvailable !== false);
    } catch (err) {
      setError(describeApiError(err, "Couldn't load where your credentials are."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const columns = [
    {
      title: "Document",
      key: "schemaName",
      render: (_, r) => (
        <span>
          {r.schemaName || "Digital document"}
          {r.schemaVersion ? <span style={{ opacity: 0.6 }}> v{r.schemaVersion}</span> : null}
        </span>
      ),
    },
    { title: "Issued by", dataIndex: "issuerName", key: "issuerName", render: (v) => v || "Unknown organization" },
    {
      title: "Where",
      dataIndex: "location",
      key: "location",
      render: (v) => {
        const loc = LOCATIONS[v] || { label: v || "Unknown", color: "default" };
        const tag = <Tag color={loc.color}>{loc.label}</Tag>;
        return loc.hint ? <Tooltip title={loc.hint}>{tag}</Tooltip> : tag;
      },
    },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      render: (v) =>
        v === "revoked" ? <Tag color="red">Cancelled</Tag> : v === "issued" ? <Tag color="green">Issued</Tag> : <Tag>—</Tag>,
    },
    { title: "Issued", dataIndex: "issuedAt", key: "issuedAt", render: formatDate },
  ];

  return (
    <Card
      title="Where my documents are"
      style={{ marginBottom: 16 }}
      extra={
        <Button icon={<ReloadOutlined />} onClick={load} loading={loading} size="small">
          Refresh
        </Button>
      }
    >
      {error && <Alert type="error" showIcon title={error} style={{ marginBottom: 12 }} />}
      {!serverWalletAvailable && !error && (
        <Alert
          type="warning"
          showIcon
          title="Your online wallet couldn't be read, so some documents may be missing from this list."
          style={{ marginBottom: 12 }}
        />
      )}
      <Table
        rowKey={(r) => `${r.location}-${r.id}`}
        columns={columns}
        dataSource={rows}
        loading={loading}
        size="small"
        pagination={{ pageSize: 10, hideOnSinglePage: true }}
        locale={{ emptyText: <Empty description="No documents have been issued to you yet" /> }}
      />
    </Card>
  );
};

export default CredentialLocations;
