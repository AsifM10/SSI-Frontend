import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Empty,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
  Typography,
  message,
} from "antd";
import { CopyOutlined, KeyOutlined, PlusOutlined, ReloadOutlined } from "@ant-design/icons";
import DashboardLayout from "../../layouts/DashboardLayout/DashboardLayout";
import { verifierApi } from "../../services/api/index.js";
import { describeApiError } from "../../utils/apiErrors";
import { pageTitle } from "../../copy/terms";
// Swagger UI is large: load it only when the docs tab opens
const ApiDocs = lazy(() => import("./ApiDocs"));

const DEFAULT_KEY_DAYS = 90;
const MAX_KEY_DAYS = 365;

const formatDate = (value) => (value ? new Date(value).toLocaleString() : "—");

/**
 * Plugins let another web app ask for proofs with its own limited key. A key is returned only
 * when it is made; it lives in this component's state until the window is closed, and is never
 * stored or logged.
 */
const VerifierPlugins = () => {
  const [loading, setLoading] = useState(true);
  const [plugins, setPlugins] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [loadError, setLoadError] = useState(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [rekeying, setRekeying] = useState(null);
  const [revokeOldNow, setRevokeOldNow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [shownKey, setShownKey] = useState(null);

  const [createForm] = Form.useForm();
  const [editForm] = Form.useForm();
  const [keyForm] = Form.useForm();

  const load = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [pluginRes, templateRes] = await Promise.all([
        verifierApi.listPlugins(),
        verifierApi.getProofTemplates(),
      ]);
      setPlugins(Array.isArray(pluginRes?.data) ? pluginRes.data : []);
      setTemplates(Array.isArray(templateRes?.data) ? templateRes.data : []);
    } catch (err) {
      setLoadError(describeApiError(err, "Couldn't load your add-ons."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const templateNames = useMemo(
    () => new Map(templates.map((t) => [t.id, t.name || t.id])),
    [templates]
  );
  const templateOptions = templates.map((t) => ({ value: t.id, label: t.name || t.id }));

  const handleCreate = async (values) => {
    setSaving(true);
    try {
      const res = await verifierApi.createPlugin({
        name: values.name,
        template_ids: values.template_ids,
        expires_in_days: values.expires_in_days,
      });
      setCreateOpen(false);
      createForm.resetFields();
      setShownKey({ pluginName: res?.data?.name || values.name, key: rawKeyOf(res?.data?.key) });
      load();
    } catch (err) {
      message.error(describeApiError(err, "Couldn't create the add-on."));
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = async (values) => {
    setSaving(true);
    try {
      await verifierApi.updatePlugin(editing.id, { name: values.name, template_ids: values.template_ids });
      message.success("Add-on updated");
      setEditing(null);
      load();
    } catch (err) {
      message.error(describeApiError(err, "Couldn't update the add-on."));
    } finally {
      setSaving(false);
    }
  };

  const handleNewKey = async (values) => {
    setSaving(true);
    try {
      const res = await verifierApi.replacePluginKey(rekeying.id, {
        expires_in_days: values.expires_in_days,
        revoke_old_now: revokeOldNow,
      });
      const pluginName = rekeying.name;
      setRekeying(null);
      setShownKey({
        pluginName,
        key: rawKeyOf(res?.data?.key),
        oldKeysStopAt: res?.data?.old_keys_stop_at || res?.data?.oldKeysStopAt,
      });
      load();
    } catch (err) {
      message.error(describeApiError(err, "Couldn't make a new access key."));
    } finally {
      setSaving(false);
    }
  };

  const handleStop = async (plugin) => {
    try {
      await verifierApi.stopPlugin(plugin.id);
      message.success(`Add-on "${plugin.name}" stopped. Its access keys no longer work.`);
      load();
    } catch (err) {
      message.error(describeApiError(err, "Couldn't stop the add-on."));
    }
  };

  const copyKey = async () => {
    try {
      await navigator.clipboard.writeText(shownKey.key);
      message.success("Access key copied");
    } catch {
      message.warning("Copy failed. Select the access key and copy it by hand.");
    }
  };

  const columns = [
    { title: "Name", dataIndex: "name", key: "name" },
    {
      title: "Request templates",
      dataIndex: "templateIds",
      key: "templateIds",
      render: (ids = []) => (
        <Space size={[4, 4]} wrap>
          {ids.map((id) => (
            <Tag key={id}>{templateNames.get(id) || "Deleted template"}</Tag>
          ))}
        </Space>
      ),
    },
    {
      title: "Status",
      key: "status",
      render: (_, p) =>
        p.isActive ? <Tag color="green">Active</Tag> : <Tag color="default">Stopped {formatDate(p.stoppedAt)}</Tag>,
    },
    {
      title: "Access keys",
      key: "keys",
      render: (_, p) => {
        const keys = (p.keys || []).filter((k) => k.isActive);
        if (!keys.length) return <Typography.Text type="secondary">No working access key</Typography.Text>;
        return (
          <Space orientation="vertical" size={2}>
            {keys.map((k) => (
              <span key={k.id}>
                <Typography.Text code>{k.keyPrefix}…</Typography.Text>{" "}
                <Typography.Text type="secondary">
                  expires {formatDate(k.expiresAt)}
                  {k.lastUsedAt ? `, last used ${formatDate(k.lastUsedAt)}` : ", never used"}
                </Typography.Text>
              </span>
            ))}
          </Space>
        );
      },
    },
    {
      title: "Actions",
      key: "actions",
      render: (_, p) =>
        p.isActive ? (
          <Space>
            <Button
              size="small"
              onClick={() => {
                setEditing(p);
                editForm.setFieldsValue({ name: p.name, template_ids: p.templateIds });
              }}
            >
              Edit
            </Button>
            <Button
              size="small"
              icon={<KeyOutlined />}
              onClick={() => {
                setRekeying(p);
                setRevokeOldNow(false);
                keyForm.setFieldsValue({ expires_in_days: DEFAULT_KEY_DAYS });
              }}
            >
              New access key
            </Button>
            <Popconfirm
              title="Stop this add-on?"
              description="Its access keys stop working and its open QR codes close. Its results stay with you."
              okText="Stop add-on"
              okButtonProps={{ danger: true }}
              onConfirm={() => handleStop(p)}
            >
              <Button size="small" danger>
                Stop
              </Button>
            </Popconfirm>
          </Space>
        ) : null,
    },
  ];

  const templatesField = (
    <Form.Item
      name="template_ids"
      label="Request templates it may use"
      rules={[{ required: true, message: "Choose at least one request template" }]}
      extra={templates.length ? null : "Create a request template first."}
    >
      <Select mode="multiple" options={templateOptions} placeholder="Choose templates" />
    </Form.Item>
  );

  const lifetimeField = (
    <Form.Item
      name="expires_in_days"
      label="Access key lasts (days)"
      rules={[{ required: true, type: "integer", min: 1, max: MAX_KEY_DAYS, message: `1 to ${MAX_KEY_DAYS} days` }]}
    >
      <InputNumber min={1} max={MAX_KEY_DAYS} precision={0} style={{ width: 160 }} />
    </Form.Item>
  );

  return (
    <DashboardLayout title={pageTitle("verifier", "Add-ons")} role="verifier">
      <Tabs
        defaultActiveKey="addons"
        destroyOnHidden
        items={[
          {
            key: "addons",
            label: "Add-ons",
            children: (
      <Card
        title="Add-ons"
        extra={
          <Space>
            <Button icon={<ReloadOutlined />} onClick={load} loading={loading}>
              Refresh
            </Button>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => {
                createForm.setFieldsValue({ expires_in_days: DEFAULT_KEY_DAYS });
                setCreateOpen(true);
              }}
            >
              New add-on
            </Button>
          </Space>
        }
      >
        <Typography.Paragraph type="secondary">
          An add-on lets another app, such as a library gate, send verification requests with its own access key.
          It can only use the request templates you choose here and sees only its own results. Keep the access key
          on that app's server, never in a web page.
        </Typography.Paragraph>
        {loadError && <Alert type="error" showIcon title={loadError} style={{ marginBottom: 12 }} />}
        <Table
          rowKey="id"
          columns={columns}
          dataSource={plugins}
          loading={loading}
          pagination={{ pageSize: 10, hideOnSinglePage: true }}
          locale={{ emptyText: <Empty description="No add-ons yet" /> }}
          scroll={{ x: 900 }}
        />
      </Card>
            ),
          },
          {
            key: "api-docs",
            label: "API documentation",
            children: (
              <Card title="Verifier API documentation">
                <Suspense fallback={<div style={{ padding: 40, textAlign: "center" }}>Loading…</div>}>
                  <ApiDocs />
                </Suspense>
              </Card>
            ),
          },
        ]}
      />

      <Modal
        title="New add-on"
        open={createOpen}
        onCancel={() => setCreateOpen(false)}
        onOk={() => createForm.submit()}
        okText="Create add-on"
        confirmLoading={saving}
        destroyOnHidden
      >
        <Form form={createForm} layout="vertical" onFinish={handleCreate}>
          <Form.Item
            name="name"
            label="Name"
            rules={[{ required: true, whitespace: true, max: 100, message: "1 to 100 characters" }]}
          >
            <Input placeholder="For example: Library gate" maxLength={100} />
          </Form.Item>
          {templatesField}
          {lifetimeField}
        </Form>
      </Modal>

      <Modal
        title={`Edit "${editing?.name || ""}"`}
        open={!!editing}
        onCancel={() => setEditing(null)}
        onOk={() => editForm.submit()}
        okText="Save"
        confirmLoading={saving}
        destroyOnHidden
      >
        <Form form={editForm} layout="vertical" onFinish={handleEdit}>
          <Form.Item
            name="name"
            label="Name"
            rules={[{ required: true, whitespace: true, max: 100, message: "1 to 100 characters" }]}
          >
            <Input maxLength={100} />
          </Form.Item>
          {templatesField}
        </Form>
      </Modal>

      <Modal
        title={`New key for "${rekeying?.name || ""}"`}
        open={!!rekeying}
        onCancel={() => setRekeying(null)}
        onOk={() => keyForm.submit()}
        okText="Make new access key"
        confirmLoading={saving}
        destroyOnHidden
      >
        <Form form={keyForm} layout="vertical" onFinish={handleNewKey}>
          {lifetimeField}
          <Checkbox checked={revokeOldNow} onChange={(e) => setRevokeOldNow(e.target.checked)}>
            Stop the old access key now
          </Checkbox>
          <Typography.Paragraph type="secondary" style={{ marginTop: 8 }}>
            Otherwise the old access key keeps working for one more day, so the app can switch over.
          </Typography.Paragraph>
        </Form>
      </Modal>

      <Modal
        title={`Key for "${shownKey?.pluginName || ""}"`}
        open={!!shownKey}
        closable={false}
        maskClosable={false}
        keyboard={false}
        destroyOnHidden
        footer={[
          <Button key="copy" icon={<CopyOutlined />} onClick={copyKey}>
            Copy access key
          </Button>,
          <Button key="done" type="primary" onClick={() => setShownKey(null)}>
            I've saved it
          </Button>,
        ]}
      >
        <Alert
          type="warning"
          showIcon
          title="Copy this access key now. It will not be shown again."
          description="Keep it on your app's server. Anyone with this access key can send verification requests using your templates."
          style={{ marginBottom: 12 }}
        />
        <Input.TextArea value={shownKey?.key || ""} readOnly autoSize style={{ fontFamily: "var(--font-mono)" }} />
        {shownKey?.oldKeysStopAt && (
          <Typography.Paragraph type="secondary" style={{ marginTop: 8 }}>
            The old key stops working at {formatDate(shownKey.oldKeysStopAt)}.
          </Typography.Paragraph>
        )}
      </Modal>
    </DashboardLayout>
  );
};

/** The API returns the new key as { raw_key, key_prefix, expires_at }; only raw_key is the key. */
const rawKeyOf = (key) => (typeof key === "string" ? key : key?.raw_key || key?.rawKey || "");

export default VerifierPlugins;
