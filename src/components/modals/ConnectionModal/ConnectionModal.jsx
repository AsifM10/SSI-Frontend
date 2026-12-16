import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Modal, Tabs, Table, Tag, Input, Button, message, Space, Card, Typography, Tooltip, QRCode, Popconfirm, Radio } from "antd";
import {
  LinkOutlined,
  CopyOutlined,
  PlusOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  DeleteOutlined,
  SendOutlined,
  UsergroupAddOutlined,
  ReloadOutlined,
  MessageOutlined,
} from "@ant-design/icons";
import { connectionsApi } from "../../../services/api/index.js";
import { describeApiError } from "../../../utils/apiErrors";

const { Text } = Typography;

const HANDSHAKE = ["https://didcomm.org/didexchange/1.0"];

const connId = (c) => c?.connection_id || c?.id;
const lower = (v) => String(v || "").toLowerCase();

const isActiveConnection = (c) =>
  ["active", "completed"].includes(lower(c.state)) || lower(c.rfc23_state) === "completed";

/** Where a connection that is not yet active stands, seen from this agent. */
const pendingStage = (c) => {
  const rfc = lower(c.rfc23_state);
  const state = lower(c.state);
  if (["abandoned", "error"].includes(state) || rfc === "abandoned") return "failed";
  if (rfc === "invitation-sent" || (state === "invitation" && lower(c.their_role) !== "inviter")) return "invitation-sent";
  if (rfc === "invitation-received" || (state === "invitation" && lower(c.their_role) === "inviter")) return "invitation-received";
  if (rfc === "request-received" || (state === "request" && lower(c.their_role) === "invitee")) return "request-received";
  return "in-progress";
};

const STAGE_LABEL = {
  "invitation-sent": { text: "Waiting for them to scan", color: "warning" },
  "invitation-received": { text: "Invitation received", color: "processing" },
  "request-received": { text: "Waiting for your OK", color: "processing" },
  "in-progress": { text: "Connecting", color: "default" },
  failed: { text: "Failed", color: "error" },
};

export default function ConnectionModal({
  open,
  visible,
  onClose,
  onChanged,
  connections = [],
  onCreateInvitation,
  onReceiveInvitation,
  role = "agent",
}) {
  const navigate = useNavigate();
  const isControlledOpen = Boolean(open ?? visible);
  const [internalOpen, setInternalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("active");
  const [invitationAlias, setInvitationAlias] = useState("");
  const [multiUse, setMultiUse] = useState(false);
  const [generatedInvitation, setGeneratedInvitation] = useState(null);
  const [receiveInput, setReceiveInput] = useState("");
  const [receiveAlias, setReceiveAlias] = useState("");
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState(null);
  // Connections removed here disappear at once, before the parent reloads its list
  const [hiddenIds, setHiddenIds] = useState(() => new Set());

  useEffect(() => {
    setInternalOpen(isControlledOpen);
    if (!isControlledOpen) {
      setGeneratedInvitation(null);
      setReceiveInput("");
      setReceiveAlias("");
      setHiddenIds(new Set());
    }
  }, [isControlledOpen]);

  const handleClose = (e) => {
    if (e) {
      e?.stopPropagation?.();
      e?.preventDefault?.();
    }
    setInternalOpen(false);
    if (typeof onClose === "function") {
      onClose();
    }
  };

  const visibleConnections = connections.filter((c) => !hiddenIds.has(connId(c)));
  const activeConnections = visibleConnections.filter(isActiveConnection);
  const pendingConnections = visibleConnections.filter((c) => !isActiveConnection(c));

  const changed = () => {
    if (typeof onChanged === "function") onChanged();
  };

  const createInvitation = async () => {
    const alias = invitationAlias.trim() || `${role.charAt(0).toUpperCase()}${role.slice(1)} invitation`;
    const res = await onCreateInvitation({ alias, handshake_protocols: HANDSHAKE, multi_use: multiUse });
    if (!(res?.success && res.data)) throw new Error("The invitation could not be created");
    setGeneratedInvitation(res.data);
    return res.data;
  };

  const handleCreate = async () => {
    if (!onCreateInvitation) return;
    setLoading(true);
    try {
      await createInvitation();
      message.success("Invitation created");
      changed();
    } catch (err) {
      message.error(describeApiError(err, "Could not create the invitation"));
    } finally {
      setLoading(false);
    }
  };

  // Replaces an invitation: removes the old one so it can no longer be used
  const replaceInvitation = async (oldId) => {
    if (!onCreateInvitation) return;
    setLoading(true);
    try {
      if (oldId) {
        await connectionsApi.deleteConnection(oldId);
        setHiddenIds((prev) => new Set(prev).add(oldId));
      }
      await createInvitation();
      setActiveTab("create");
      message.success(oldId ? "New invitation created. The old one no longer works." : "New invitation created. Cancel the old one under Pending.");
      changed();
    } catch (err) {
      message.error(describeApiError(err, "Could not create a new invitation"));
    } finally {
      setLoading(false);
    }
  };

  const runAction = async (record, action) => {
    const id = connId(record);
    setBusyId(id);
    try {
      if (action === "accept-request") {
        await connectionsApi.acceptRequest(id);
        message.success("Connection accepted");
      } else if (action === "decline") {
        await connectionsApi.rejectRequest(id);
        setHiddenIds((prev) => new Set(prev).add(id));
        message.success("Connection request declined");
      } else if (action === "accept-invitation") {
        await connectionsApi.acceptInvitation(id);
        message.success("Invitation accepted");
      } else if (action === "remove") {
        await connectionsApi.deleteConnection(id);
        setHiddenIds((prev) => new Set(prev).add(id));
        message.success("Connection removed");
      }
      changed();
    } catch (err) {
      message.error(describeApiError(err, "The action failed"));
    } finally {
      setBusyId(null);
    }
  };

  const handleReceive = async () => {
    if (!onReceiveInvitation) return;
    if (!receiveInput.trim()) {
      message.warning("Paste an invitation link first");
      return;
    }
    setLoading(true);
    try {
      const res = await onReceiveInvitation({
        invitation_url: receiveInput.trim(),
        alias: receiveAlias.trim() || "Connected organization",
      });
      if (res?.success) {
        message.success("Invitation accepted");
        setReceiveInput("");
        setReceiveAlias("");
        setActiveTab("pending");
        changed();
      } else {
        message.error("Could not accept the invitation");
      }
    } catch (err) {
      message.error(describeApiError(err, "Could not accept the invitation"));
    } finally {
      setLoading(false);
    }
  };

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text);
    message.success("Copied");
  };

  const removeButton = (record, { title, description, label } = {}) => record?.is_endorser ? (
    // The ledger endorser connection is the organization's default and can't be removed.
    <Tooltip title="This connection is needed to publish to the ledger, so it cannot be removed.">
      <Tag>Can't be removed</Tag>
    </Tooltip>
  ) : (
    <Popconfirm
      title={title || "Remove this connection?"}
      description={description}
      okText="Remove"
      okButtonProps={{ danger: true }}
      onConfirm={() => runAction(record, "remove")}
    >
      <Button size="small" type="text" danger icon={<DeleteOutlined />} loading={busyId === connId(record)} aria-label={label || "Remove connection"}>
        {label}
      </Button>
    </Popconfirm>
  );

  const columnsActive = [
    {
      title: "Name",
      dataIndex: "their_label",
      key: "their_label",
      render: (text, record) => (
        <Space size={6} wrap>
          <Text strong style={{ color: "var(--text-primary)" }}>{text || record.alias || "Unnamed peer"}</Text>
          {record.is_endorser && <Tag color="blue">Ledger endorser · Default</Tag>}
        </Space>
      ),
    },
    {
      title: "ID address",
      dataIndex: "their_did",
      key: "their_did",
      render: (did) => (
        <Tooltip title={did}>
          <Text code style={{ fontSize: "12px" }}>
            {did ? `${did.slice(0, 16)}...${did.slice(-4)}` : "—"}
          </Text>
        </Tooltip>
      ),
    },
    {
      title: "Status",
      dataIndex: "state",
      key: "state",
      render: () => (
        <Tag color="success" icon={<CheckCircleOutlined />}>
          Active
        </Tag>
      ),
    },
    {
      title: "Connected on",
      dataIndex: "created_at",
      key: "created_at",
      render: (date) => (
        <Text type="secondary" style={{ fontSize: "12px" }}>
          {date ? new Date(date).toLocaleDateString() : "—"}
        </Text>
      ),
    },
    {
      title: "",
      key: "actions",
      align: "right",
      render: (_, record) => (
        <Space size="small">
          <Button
            size="small"
            icon={<MessageOutlined />}
            onClick={() => {
              handleClose();
              navigate("/messages");
            }}
          >
            Message
          </Button>
          {removeButton(record, { description: "You will need a new invitation to connect again." })}
        </Space>
      ),
    },
  ];

  const columnsPending = [
    {
      title: "Name",
      dataIndex: "their_label",
      key: "their_label",
      render: (text, record) => <Text strong>{text || record.alias || "Not known yet"}</Text>,
    },
    {
      title: "Created",
      dataIndex: "created_at",
      key: "created_at",
      render: (date) => (
        <Text type="secondary" style={{ fontSize: "12px" }}>
          {date ? new Date(date).toLocaleString() : "—"}
        </Text>
      ),
    },
    {
      title: "Status",
      key: "state",
      render: (_, record) => {
        const s = STAGE_LABEL[pendingStage(record)];
        return (
          <Tag color={s.color} icon={<ClockCircleOutlined />}>
            {s.text}
          </Tag>
        );
      },
    },
    {
      title: "",
      key: "actions",
      align: "right",
      render: (_, record) => {
        const stage = pendingStage(record);
        const busy = busyId === connId(record);
        if (stage === "request-received") {
          return (
            <Space size="small">
              <Button size="small" type="primary" loading={busy} onClick={() => runAction(record, "accept-request")}>
                Accept
              </Button>
              <Popconfirm title="Decline this connection request?" okText="Decline" okButtonProps={{ danger: true }} onConfirm={() => runAction(record, "decline")}>
                <Button size="small">Decline</Button>
              </Popconfirm>
            </Space>
          );
        }
        if (stage === "invitation-received") {
          return (
            <Space size="small">
              <Button size="small" type="primary" loading={busy} onClick={() => runAction(record, "accept-invitation")}>
                Accept
              </Button>
              {removeButton(record, { title: "Ignore this invitation?" })}
            </Space>
          );
        }
        if (stage === "invitation-sent") {
          return (
            <Space size="small">
              <Popconfirm
                title="Replace this invitation?"
                description="The old QR code stops working and a new one is shown."
                okText="New invitation"
                onConfirm={() => replaceInvitation(connId(record))}
              >
                <Button size="small" icon={<ReloadOutlined />} loading={loading}>
                  New invitation
                </Button>
              </Popconfirm>
              {removeButton(record, { title: "Cancel this invitation?", description: "Its QR code stops working.", label: "Cancel" })}
            </Space>
          );
        }
        return removeButton(record, stage === "failed" ? {} : { title: "Stop this connection attempt?" });
      },
    },
  ];

  const tabItems = [
    {
      key: "active",
      label: (
        <span>
          <UsergroupAddOutlined /> Active ({activeConnections.length})
        </span>
      ),
      children: (
        <div style={{ marginTop: 12 }}>
          <Table
            dataSource={activeConnections}
            columns={columnsActive}
            rowKey={(r) => connId(r)}
            pagination={{ pageSize: 5 }}
            size="small"
            scroll={{ x: 640 }}
            locale={{ emptyText: "No active connections yet. Create or accept an invitation to connect." }}
          />
        </div>
      ),
    },
    {
      key: "pending",
      label: (
        <span>
          <ClockCircleOutlined /> Pending ({pendingConnections.length})
        </span>
      ),
      children: (
        <div style={{ marginTop: 12 }}>
          <Table
            dataSource={pendingConnections}
            columns={columnsPending}
            rowKey={(r) => connId(r)}
            pagination={{ pageSize: 5 }}
            size="small"
            scroll={{ x: 640 }}
            locale={{ emptyText: "Nothing pending." }}
          />
        </div>
      ),
    },
    {
      key: "create",
      label: (
        <span>
          <PlusOutlined /> Invite
        </span>
      ),
      children: (
        <div style={{ marginTop: 12, padding: "8px 0" }}>
          <div style={{ marginBottom: 16 }}>
            <label style={{ display: "block", marginBottom: 6, fontWeight: 500, fontSize: "13px" }}>
              Name for this invitation (only you see it)
            </label>
            <Input
              placeholder="e.g. Front desk, Alice"
              value={invitationAlias}
              onChange={(e) => setInvitationAlias(e.target.value)}
              style={{ borderRadius: 8 }}
            />
          </div>

          <div style={{ marginBottom: 16 }}>
            <Radio.Group value={multiUse} onChange={(e) => setMultiUse(e.target.value)}>
              <Radio value={false}>One person</Radio>
              <Radio value={true}>Several people</Radio>
            </Radio.Group>
          </div>

          <Space style={{ marginBottom: 20 }}>
            <Button type="primary" icon={<SendOutlined />} loading={loading} onClick={handleCreate}>
              {generatedInvitation ? "Create another" : "Create invitation"}
            </Button>
            {generatedInvitation && (
              <Popconfirm
                title="Replace this invitation?"
                description="This QR code stops working and a new one is shown."
                okText="New invitation"
                onConfirm={() => replaceInvitation(generatedInvitation.connection_id)}
              >
                <Button icon={<ReloadOutlined />} loading={loading}>
                  New invitation
                </Button>
              </Popconfirm>
            )}
          </Space>

          {generatedInvitation && (
            <Card
              style={{
                background: "var(--surface-2, transparent)",
                border: "1px solid var(--border-color)",
                borderRadius: 8,
              }}
            >
              <div style={{ display: "flex", gap: 20, alignItems: "center", flexWrap: "wrap" }}>
                {generatedInvitation.invitation_url ? (
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
                    {/* Dark on white whatever the theme: phone cameras read that best */}
                    <QRCode
                      value={generatedInvitation.invitation_url}
                      size={240}
                      errorLevel="L"
                      color="#000000"
                      bgColor="#ffffff"
                      aria-label="Connection invitation QR code"
                    />
                    <Text type="secondary" style={{ fontSize: 11 }}>
                      Scan with the Digital ID wallet app
                    </Text>
                  </div>
                ) : (
                  <Text type="danger">No invitation link came back. Create the invitation again.</Text>
                )}

                <div style={{ flex: 1, minWidth: 220 }}>
                  <Text strong style={{ fontSize: 14, color: "var(--text-primary)", display: "block", marginBottom: 4 }}>
                    {multiUse ? "Invitation for several people" : "Invitation for one person"}
                  </Text>
                  <Text type="secondary" style={{ fontSize: 12, display: "block", marginBottom: 12 }}>
                    Ask them to scan the QR code, or send them the link. It shows under Pending until they connect.
                  </Text>

                  <div style={{ display: "flex", gap: 8 }}>
                    <Input readOnly value={generatedInvitation.invitation_url || ""} style={{ fontSize: 12, fontFamily: "var(--font-mono)" }} />
                    <Button
                      icon={<CopyOutlined />}
                      disabled={!generatedInvitation.invitation_url}
                      onClick={() => copyToClipboard(generatedInvitation.invitation_url || "")}
                    >
                      Copy
                    </Button>
                  </div>
                </div>
              </div>
            </Card>
          )}
        </div>
      ),
    },
    {
      key: "receive",
      label: (
        <span>
          <LinkOutlined /> Use an invitation
        </span>
      ),
      children: (
        <div style={{ marginTop: 12, padding: "8px 0" }}>
          <div style={{ marginBottom: 16 }}>
            <label style={{ display: "block", marginBottom: 6, fontWeight: 500, fontSize: "13px" }}>
              Name for this organization (optional)
            </label>
            <Input
              placeholder="e.g. Acme Corporation"
              value={receiveAlias}
              onChange={(e) => setReceiveAlias(e.target.value)}
              style={{ borderRadius: 8 }}
            />
          </div>

          <div style={{ marginBottom: 16 }}>
            <label style={{ display: "block", marginBottom: 6, fontWeight: 500, fontSize: "13px" }}>
              Invitation link
            </label>
            <Input.TextArea
              rows={4}
              placeholder="Paste the invitation link here"
              value={receiveInput}
              onChange={(e) => setReceiveInput(e.target.value)}
              style={{ borderRadius: 8, fontFamily: "var(--font-mono)", fontSize: 12 }}
            />
          </div>

          <Button type="primary" icon={<LinkOutlined />} loading={loading} onClick={handleReceive}>
            Accept and connect
          </Button>
        </div>
      ),
    },
  ];

  return (
    <Modal
      title={
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <LinkOutlined style={{ color: "var(--primary-color)" }} />
          <span>Connections</span>
        </div>
      }
      open={Boolean(internalOpen && isControlledOpen)}
      onCancel={handleClose}
      onOk={handleClose}
      maskClosable={true}
      keyboard={true}
      footer={[
        <Button key="close" htmlType="button" onClick={handleClose} style={{ borderRadius: 8 }}>
          Close
        </Button>,
      ]}
      width={820}
      destroyOnHidden
    >
      <Tabs activeKey={activeTab} onChange={setActiveTab} items={tabItems} />
    </Modal>
  );
}
