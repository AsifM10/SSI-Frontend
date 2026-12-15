import { useCallback, useEffect, useState } from "react";
import { Button, Form, Input, InputNumber, Modal, Popconfirm, Select, Space, Switch, Table, Tag, message } from "antd";
import { QrcodeOutlined, ReloadOutlined } from "@ant-design/icons";
import { issuerApi } from "../../services/api/index.js";
import { describeApiError } from "../../utils/apiErrors";

const campaignState = (c) => {
  const data = c.request_data || {};
  if (c.is_active === false) return { label: "Switched off", color: "default" };
  if (data.expires_at && new Date(data.expires_at) < new Date()) return { label: "Expired", color: "default" };
  if (data.max_uses && (c.scan_count || 0) >= data.max_uses) return { label: "Used up", color: "default" };
  return { label: "Active", color: "green" };
};

/**
 * Credential-offer QR codes: a holder scans one, connects and receives the offer.
 * Also lists this issuer's QR codes so a code can be switched off.
 */
const CredentialOfferQr = ({ credDefs = [], schemas = [] }) => {
  const [form] = Form.useForm();
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState(null);
  const [campaigns, setCampaigns] = useState([]);
  const [loading, setLoading] = useState(false);
  const credDefId = Form.useWatch("credDefId", form);

  const defId = (d) => d.credentialDefinitionId || d.id;
  const selectedDef = credDefs.find((d) => defId(d) === credDefId);
  const schema = schemas.find((s) => s.id === selectedDef?.schemaId || s.schema_id === selectedDef?.schemaId);
  const attributes = (selectedDef?.attributes?.length ? selectedDef.attributes : schema?.attributes) || [];

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await issuerApi.getQrRecords();
      setCampaigns(Array.isArray(res?.data) ? res.data : []);
    } catch {
      setCampaigns([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const close = () => {
    setOpen(false);
    setCreated(null);
    form.resetFields();
  };

  const create = async (values) => {
    setCreating(true);
    try {
      const { credDefId: id, title, multiUse, expiresInMinutes, maxUses, attr } = values;
      const def = credDefs.find((d) => defId(d) === id);
      const res = await issuerApi.createCredentialOfferQr({
        credDefId: id,
        schemaId: def?.schemaId,
        title: title || def?.schemaName || "Document offer",
        attributes: Object.fromEntries(Object.entries(attr || {}).filter(([, v]) => v !== undefined && v !== "")),
        multiUse: Boolean(multiUse),
        ...(expiresInMinutes ? { expiresInMinutes } : {}),
        ...(maxUses ? { maxUses } : {}),
      });
      setCreated(res?.data || null);
      load();
    } catch (err) {
      message.error(describeApiError(err, "Could not create the QR code"));
    } finally {
      setCreating(false);
    }
  };

  const switchOff = async (record) => {
    try {
      await issuerApi.deleteQrRecord(record.invi_msg_id);
      message.success("QR code switched off");
      load();
    } catch (err) {
      message.error(describeApiError(err, "Could not switch off the QR code"));
    }
  };

  const columns = [
    { title: "Title", dataIndex: "title", key: "title" },
    {
      title: "Type",
      dataIndex: "type",
      key: "type",
      render: (t) => (t === "credential_offer" ? "Credential offer" : "Connection"),
    },
    { title: "Scans", dataIndex: "scan_count", key: "scan_count", width: 80, render: (n) => n || 0 },
    {
      title: "Status",
      key: "status",
      width: 120,
      render: (_, r) => {
        const s = campaignState(r);
        return <Tag color={s.color}>{s.label}</Tag>;
      },
    },
    {
      title: "Created",
      dataIndex: "created_at",
      key: "created_at",
      width: 120,
      render: (d) => (d ? new Date(d).toLocaleDateString() : "—"),
    },
    {
      title: "",
      key: "actions",
      width: 120,
      align: "right",
      render: (_, r) =>
        r.is_active !== false && (
          <Popconfirm
            title="Switch off this QR code?"
            description="Anyone who scans it afterwards gets nothing."
            okText="Switch off"
            okButtonProps={{ danger: true }}
            onConfirm={() => switchOff(r)}
          >
            <Button size="small" danger>
              Switch off
            </Button>
          </Popconfirm>
        ),
    },
  ];

  return (
    <div style={{ marginTop: 24 }}>
      <div className="issuance-subtab-toolbar">
        <div>
          <h3 className="issuance-subtab-title">QR codes</h3>
          <p className="issuance-subtab-desc">
            A person scans one of these QR codes to connect and receive a document.
          </p>
        </div>
        <Space>
          <Button icon={<ReloadOutlined />} onClick={load}>
            Refresh
          </Button>
          <Button type="primary" icon={<QrcodeOutlined />} onClick={() => setOpen(true)} disabled={credDefs.length === 0}>
            New document QR code
          </Button>
        </Space>
      </div>
      <Table
        dataSource={campaigns}
        columns={columns}
        rowKey={(r) => r.id || r.invi_msg_id}
        loading={loading}
        pagination={{ pageSize: 5 }}
        className="issuance-table"
        scroll={{ x: 700 }}
        locale={{ emptyText: "No QR codes yet" }}
      />

      <Modal
        title={created ? "Document QR code" : "New document QR code"}
        open={open}
        onCancel={close}
        destroyOnHidden
        footer={
          created
            ? [
                <Button key="done" type="primary" onClick={close}>
                  Done
                </Button>,
              ]
            : undefined
        }
        onOk={() => form.submit()}
        okText="Create QR code"
        confirmLoading={creating}
      >
        {created ? (
          <div style={{ textAlign: "center" }}>
            {created.qr_code_data_url && (
              <img src={created.qr_code_data_url} alt="Document QR code" style={{ width: 240, height: 240 }} />
            )}
            <p style={{ fontWeight: 600, margin: "12px 0 4px" }}>{created.title}</p>
            <p style={{ fontSize: 12, color: "var(--text-secondary)", margin: 0 }}>
              {created.multi_use ? "Several people can scan it." : "Works for one person."}
              {created.expires_at ? ` Expires ${new Date(created.expires_at).toLocaleString()}.` : ""}
            </p>
            {created.invitation_url && (
              <Button
                style={{ marginTop: 12 }}
                onClick={() =>
                  navigator.clipboard?.writeText(created.invitation_url).then(() => message.success("Link copied"))
                }
              >
                Copy invitation link
              </Button>
            )}
          </div>
        ) : (
          <Form form={form} layout="vertical" onFinish={create} initialValues={{ multiUse: false }}>
            <Form.Item
              name="credDefId"
              label="Document template"
              rules={[{ required: true, message: "Choose a document template" }]}
            >
              <Select
                placeholder="Choose one"
                options={credDefs.map((d) => ({
                  value: defId(d),
                  label: `${d.schemaName || "Document"} (${d.tag || "default"})`,
                }))}
              />
            </Form.Item>
            <Form.Item name="title" label="Title in your QR list">
              <Input placeholder={selectedDef?.schemaName || "Document offer"} />
            </Form.Item>
            {attributes.length > 0 && (
              <>
                <p style={{ fontSize: 12, color: "var(--text-secondary)", margin: "0 0 8px" }}>
                  Values put in every document issued from this code. Leave a field empty when the person fills it in.
                </p>
                {attributes.map((a) => (
                  <Form.Item key={a} name={["attr", a]} label={a} style={{ marginBottom: 10 }}>
                    <Input />
                  </Form.Item>
                ))}
              </>
            )}
            <Space size="large" wrap>
              <Form.Item name="multiUse" label="Several people" valuePropName="checked">
                <Switch />
              </Form.Item>
              <Form.Item name="expiresInMinutes" label="Expires after (minutes)">
                <InputNumber min={1} placeholder="Never" />
              </Form.Item>
              <Form.Item name="maxUses" label="Most scans">
                <InputNumber min={1} placeholder="No limit" />
              </Form.Item>
            </Space>
          </Form>
        )}
      </Modal>
    </div>
  );
};

export default CredentialOfferQr;
