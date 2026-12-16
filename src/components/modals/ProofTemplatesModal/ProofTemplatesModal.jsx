import { useEffect, useState } from "react";
import {
  Modal,
  Button,
  Form,
  Input,
  Select,
  Tag,
  Space,
  Popconfirm,
  message,
  Tabs,
  Empty,
  Spin,
  Alert,
  Switch,
  InputNumber,
} from "antd";
import {
  FileProtectOutlined,
  PlusOutlined,
  DeleteOutlined,
  SendOutlined,
  SyncOutlined,
  MinusCircleOutlined,
} from "@ant-design/icons";
import { verifierApi } from "../../../services/api/index.js";
import { describeApiError } from "../../../utils/apiErrors";
import "./ProofTemplatesModal.css";

const { Option } = Select;

const PREDICATE_TYPES = [
  { value: ">=", label: "at least" },
  { value: ">", label: "more than" },
  { value: "<=", label: "at most" },
  { value: "<", label: "less than" },
];

const ANY_ISSUER = "__any__";

const attrName = (a) => (typeof a === "string" ? a : a?.name || (Array.isArray(a?.names) ? a.names.join(" + ") : ""));

const schemaLabel = (s) => `${s.schemaName} ${s.version ? `v${s.version}` : ""}`.trim();

export const ProofTemplatesModal = ({
  open,
  visible,
  onClose,
  connections = [],
  onRequestSent,
  catalogSchemas = [],
  catalogLoading = false,
}) => {
  const isControlledOpen = Boolean(open ?? visible);
  const [internalOpen, setInternalOpen] = useState(false);
  const [form] = Form.useForm();
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [activeTab, setActiveTab] = useState("list");

  // Dispatch modal
  const [dispatchModalVisible, setDispatchModalVisible] = useState(false);
  const [selectedTemplateForDispatch, setSelectedTemplateForDispatch] = useState(null);
  const [selectedConnectionId, setSelectedConnectionId] = useState("");
  const [dispatching, setDispatching] = useState(false);
  const [forceOverride, setForceOverride] = useState(false);
  const [inFlightConflict, setInFlightConflict] = useState(null);

  // New template form
  const schemaId = Form.useWatch("schemaId", form);
  const allowUnrestricted = Form.useWatch("allowUnrestricted", form);
  const chosenAttrs = Form.useWatch("attributes", form) || [];

  // One entry per document type; the catalog lists a document type once per issuer
  const documentTypes = [];
  const seenSchemas = new Set();
  catalogSchemas.forEach((s) => {
    if (!s.schemaId || seenSchemas.has(s.schemaId)) return;
    seenSchemas.add(s.schemaId);
    documentTypes.push(s);
  });
  const schemaEntries = catalogSchemas.filter((s) => s.schemaId === schemaId);
  const schemaAttributes = [...new Set(schemaEntries.flatMap((s) => s.attributes || []))];
  const issuerOptions = schemaEntries.flatMap((s) =>
    (s.credentialDefinitions || []).map((cd) => ({
      value: cd.credDefId,
      label: `${s.issuerName || "Issuing organization"}${cd.tag ? ` (${cd.tag})` : ""}`,
    }))
  );
  const schemaNameById = new Map(catalogSchemas.map((s) => [s.schemaId, schemaLabel(s)]));

  useEffect(() => {
    setInternalOpen(isControlledOpen);
    if (!isControlledOpen) {
      setDispatchModalVisible(false);
      setInFlightConflict(null);
    }
  }, [isControlledOpen]);

  const handleClose = (e) => {
    if (e) {
      e?.stopPropagation?.();
      e?.preventDefault?.();
    }
    setDispatchModalVisible(false);
    setInFlightConflict(null);
    setInternalOpen(false);
    if (typeof onClose === "function") {
      onClose();
    }
  };

  const fetchTemplates = async () => {
    setLoading(true);
    try {
      const res = await verifierApi.getProofTemplates();
      const list = res?.data?.results || res?.data?.templates || res?.data || [];
      setTemplates(Array.isArray(list) ? list : []);
    } catch (err) {
      setTemplates([]);
      message.error(describeApiError(err, "Your request templates could not be loaded"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isControlledOpen) {
      fetchTemplates();
    }
  }, [isControlledOpen]);

  const handleCreate = async (values) => {
    const attributes = values.attributes || [];
    const predicates = (values.predicates || [])
      .filter((p) => p && p.name && p.p_value !== undefined && p.p_value !== null)
      .map((p) => ({ name: p.name, p_type: p.p_type || ">=", p_value: Number(p.p_value) }));

    if (attributes.length === 0 && predicates.length === 0) {
      message.warning("Add at least one detail to ask for, or one check");
      return;
    }
    const clash = predicates.find((p) => attributes.includes(p.name));
    if (clash) {
      message.warning(`"${clash.name}" is both shown and checked. Ask for it one way only.`);
      return;
    }

    const payload = {
      name: values.name.trim(),
      description: values.description || "",
      requestedAttributes: attributes,
      predicates,
      allowUnrestricted: Boolean(values.allowUnrestricted),
      manualReview: values.manualReview !== false,
      ...(values.schemaId ? { schemaId: values.schemaId } : {}),
      ...(values.issuer && values.issuer !== ANY_ISSUER ? { credDefId: values.issuer } : {}),
      ...(values.comment ? { comment: values.comment } : {}),
    };

    setCreating(true);
    try {
      await verifierApi.createProofTemplate(payload);
      message.success("Template saved");
      form.resetFields();
      setActiveTab("list");
      fetchTemplates();
    } catch (err) {
      message.error(describeApiError(err, "The template could not be saved"));
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (id) => {
    try {
      await verifierApi.deleteProofTemplate(id);
      message.success("Template deleted");
      fetchTemplates();
    } catch (err) {
      message.error(err?.message || "The template could not be deleted");
    }
  };

  const openDispatch = (template) => {
    setSelectedTemplateForDispatch(template);
    const first = connections.find((c) => !c.is_endorser);
    setSelectedConnectionId(first?.connection_id || first?.id || "");
    setForceOverride(false);
    setInFlightConflict(null);
    setDispatchModalVisible(true);
  };

  const isInFlightConflict = (errOrRes) => {
    if (!errOrRes) return false;
    const raw = errOrRes?.response?.data || errOrRes;
    const msg = String(raw?.message || errOrRes?.message || "").toLowerCase();
    const note = String(raw?.note || errOrRes?.note || "").toLowerCase();
    return (
      errOrRes?.status === 409 ||
      errOrRes?.statusCode === 409 ||
      msg.includes("in-flight") ||
      msg.includes("already in flight") ||
      note.includes("force=true")
    );
  };

  const handleDispatch = async (overrideForce = forceOverride) => {
    if (!selectedConnectionId) {
      message.warning("Choose a person");
      return;
    }

    const useForce = Boolean(overrideForce === true);
    setDispatching(true);
    setInFlightConflict(null);
    try {
      const res = await verifierApi.requestProofFromTemplate(
        selectedTemplateForDispatch.id,
        { connection_id: selectedConnectionId },
        useForce ? { force: true } : {}
      );
      if (res?.success === false && isInFlightConflict(res) && !useForce) {
        setInFlightConflict({ message: res?.message, data: res?.data, note: res?.note });
        message.warning("This person already has a request waiting.");
        return;
      }
      message.success(
        useForce
          ? "Verification request sent. The earlier request was replaced."
          : "Verification request sent"
      );
      setDispatchModalVisible(false);
      setForceOverride(false);
      setInFlightConflict(null);
      if (onRequestSent) onRequestSent();
      if (onClose) onClose();
    } catch (err) {
      const errData = err?.response?.data || err;
      if (isInFlightConflict(err) && !useForce) {
        setInFlightConflict({
          message: errData?.message || err?.message,
          data: errData?.data || err?.data,
          note: errData?.note || err?.note,
        });
        message.warning("This person already has a request waiting.");
      } else {
        message.error(errData?.message || err?.message || "The verification request could not be sent");
      }
    } finally {
      setDispatching(false);
    }
  };

  const modalOpen = Boolean(internalOpen && isControlledOpen);

  return (
    <>
      <Modal
        className="proof-templates-modal"
        title={
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <FileProtectOutlined style={{ color: "var(--primary-color)" }} />
            <span>Request templates</span>
          </div>
        }
        open={modalOpen}
        onCancel={handleClose}
        onOk={handleClose}
        maskClosable={true}
        keyboard={true}
        destroyOnHidden={true}
        destroyOnClose={true}
        footer={[
          <Button
            key="close"
            type="default"
            htmlType="button"
            onClick={handleClose}
            style={{ minWidth: 80, cursor: "pointer" }}
          >
            Close
          </Button>,
        ]}
      >
        <Alert
          message="Save requests you send often"
          description="A template lists the details to ask for, so you can send the same request to many people."
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
        />

        <Tabs
          activeKey={activeTab}
          onChange={setActiveTab}
          items={[
            {
              key: "list",
              label: `Saved templates (${templates.length})`,
              children: (
                <div>
                  <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 12 }}>
                    <Button icon={<SyncOutlined />} size="small" onClick={fetchTemplates}>
                      Refresh
                    </Button>
                  </div>

                  {loading ? (
                    <div style={{ textAlign: "center", padding: 30 }}>
                      <Spin />
                    </div>
                  ) : templates.length === 0 ? (
                    <Empty description="No templates saved yet" />
                  ) : (
                    templates.map((tpl) => (
                      <div key={tpl.id} className="template-card-item">
                        <div className="template-card-header">
                          <div className="template-card-title">{tpl.name}</div>
                          <Space>
                            <Button
                              type="primary"
                              size="small"
                              icon={<SendOutlined />}
                              onClick={() => openDispatch(tpl)}
                            >
                              Send request
                            </Button>
                            <Popconfirm
                              title="Delete this template?"
                              onConfirm={() => handleDelete(tpl.id)}
                              okText="Yes"
                              cancelText="No"
                            >
                              <Button type="text" danger size="small" icon={<DeleteOutlined />} />
                            </Popconfirm>
                          </Space>
                        </div>

                        <div className="template-card-desc">{tpl.description}</div>

                        <div className="template-attributes-list">
                          <div className="template-card-source">
                            {tpl.manualReview ? "You check and verify each answer" : "Answers are verified automatically"}
                          </div>
                          {(tpl.schemaId || tpl.allowUnrestricted) && (
                            <div className="template-card-source">
                              {tpl.schemaId
                                ? `From: ${schemaNameById.get(tpl.schemaId) || tpl.schemaId.split(":")[2] || "document"}${
                                    tpl.credDefId ? ", one issuer only" : ", any issuer"
                                  }`
                                : "From: any document"}
                            </div>
                          )}
                          {(tpl.requestedAttributes || tpl.attributes || []).map((attr, idx) => (
                            <Tag key={idx} color="blue">
                              {attrName(attr)}
                            </Tag>
                          ))}
                          {(Array.isArray(tpl.predicates) ? tpl.predicates : []).map((pred, idx) => (
                            <Tag key={`pred-${idx}`}>
                              Check: {pred.name} {PREDICATE_TYPES.find((t) => t.value === pred.p_type)?.label || pred.p_type}{" "}
                              {pred.p_value}
                            </Tag>
                          ))}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              ),
            },
            {
              key: "create",
              label: "New template",
              children: (
                <Form form={form} layout="vertical" onFinish={handleCreate} style={{ marginTop: 12 }}>
                  <Form.Item
                    name="name"
                    label="Template name"
                    rules={[{ required: true, message: "Enter a template name" }]}
                  >
                    <Input placeholder="e.g. Citizenship check" />
                  </Form.Item>

                  <Form.Item name="description" label="Description">
                    <Input.TextArea rows={2} placeholder="What this request checks" />
                  </Form.Item>

                  <Form.Item
                    name="schemaId"
                    label="Document to check"
                    rules={[{ required: !allowUnrestricted, message: "Choose the document the details must come from" }]}
                    extra={
                      documentTypes.length === 0 && !catalogLoading
                        ? "No document types found yet. An issuer must publish one first."
                        : undefined
                    }
                  >
                    <Select
                      showSearch
                      allowClear
                      loading={catalogLoading}
                      placeholder="Choose a document type"
                      optionFilterProp="label"
                      options={documentTypes.map((s) => ({ value: s.schemaId, label: schemaLabel(s) }))}
                      onChange={() => form.setFieldsValue({ issuer: ANY_ISSUER, attributes: [], predicates: [] })}
                    />
                  </Form.Item>

                  {schemaId && (
                    <Form.Item name="issuer" label="Accept it from" initialValue={ANY_ISSUER}>
                      <Select
                        options={[{ value: ANY_ISSUER, label: "Any organization that issues this document" }, ...issuerOptions]}
                      />
                    </Form.Item>
                  )}

                  <Form.Item
                    name="attributes"
                    label="Details to show"
                    extra={
                      schemaId
                        ? "The person shares these values with you."
                        : "Choose a document first, or type detail names and press Enter."
                    }
                  >
                    <Select
                      mode={schemaAttributes.length > 0 ? "multiple" : "tags"}
                      placeholder="Choose details"
                      options={schemaAttributes.map((a) => ({ value: a, label: a }))}
                    />
                  </Form.Item>

                  <div className="template-form-label">Checks without showing the value (optional)</div>
                  <p className="template-form-hint">
                    For example, check that age is at least 18 without seeing the date of birth. Only number details can be checked.
                  </p>
                  <Form.List name="predicates">
                    {(fields, { add, remove }) => (
                      <>
                        {fields.map(({ key, name }) => (
                          <Space key={key} align="baseline" wrap style={{ display: "flex", marginBottom: 4 }}>
                            <Form.Item name={[name, "name"]} rules={[{ required: true, message: "Choose a detail" }]}>
                              {schemaAttributes.length > 0 ? (
                                <Select
                                  style={{ width: 180 }}
                                  placeholder="Detail"
                                  options={schemaAttributes
                                    .filter((a) => !chosenAttrs.includes(a))
                                    .map((a) => ({ value: a, label: a }))}
                                />
                              ) : (
                                <Input style={{ width: 180 }} placeholder="Detail name" />
                              )}
                            </Form.Item>
                            <Form.Item name={[name, "p_type"]} initialValue=">=">
                              <Select style={{ width: 130 }} options={PREDICATE_TYPES} />
                            </Form.Item>
                            <Form.Item name={[name, "p_value"]} rules={[{ required: true, message: "Enter a number" }]}>
                              <InputNumber style={{ width: 120 }} placeholder="Value" />
                            </Form.Item>
                            <Button
                              type="text"
                              icon={<MinusCircleOutlined />}
                              aria-label="Remove this check"
                              onClick={() => remove(name)}
                            />
                          </Space>
                        ))}
                        <Form.Item>
                          <Button type="dashed" onClick={() => add({ p_type: ">=" })} icon={<PlusOutlined />}>
                            Add a check
                          </Button>
                        </Form.Item>
                      </>
                    )}
                  </Form.List>

                  <Form.Item name="comment" label="Message to the person (optional)">
                    <Input placeholder="e.g. Needed to confirm your enrolment" />
                  </Form.Item>

                  <Form.Item
                    name="manualReview"
                    valuePropName="checked"
                    initialValue={true}
                    label="Check details myself before verifying"
                    extra="On: shared details wait under 'Details received' until you check and verify them. Off: they are verified automatically. This also applies to QR codes and add-ons that use this template."
                  >
                    <Switch />
                  </Form.Item>

                  <Form.Item
                    name="allowUnrestricted"
                    valuePropName="checked"
                    label="Accept details from any document"
                    extra="Not recommended. The details could come from a document nobody checked. Leave this off to accept only the document chosen above."
                  >
                    <Switch />
                  </Form.Item>

                  <Button type="primary" htmlType="submit" icon={<PlusOutlined />} loading={creating}>
                    Save template
                  </Button>
                </Form>
              ),
            },
          ]}
        />
      </Modal>

      {/* 1-Click Dispatch Modal */}
      <Modal
        title={`Request Proof: ${selectedTemplateForDispatch?.name || "Template"}`}
        open={dispatchModalVisible}
        onCancel={(e) => {
          e?.stopPropagation?.();
          e?.preventDefault?.();
          setDispatchModalVisible(false);
          setInFlightConflict(null);
        }}
        maskClosable={true}
        keyboard={true}
        destroyOnHidden={true}
        footer={[
          <Button
            key="cancel"
            type="default"
            htmlType="button"
            onClick={(e) => {
              e?.stopPropagation?.();
              e?.preventDefault?.();
              setDispatchModalVisible(false);
              setInFlightConflict(null);
            }}
            style={{ minWidth: 80, cursor: "pointer" }}
          >
            Close
          </Button>,
          <Button
            key="send"
            type="primary"
            htmlType="button"
            icon={<SendOutlined />}
            loading={dispatching}
            onClick={() => handleDispatch(forceOverride)}
          >
            Send request
          </Button>,
        ]}
      >
        <p style={{ color: "var(--text-muted)" }}>
          Choose who receives this verification request:
        </p>
        <p style={{ color: "var(--text-secondary)", fontSize: 12.5 }}>
          {selectedTemplateForDispatch?.manualReview
            ? "When the person shares, the details wait under 'Details received' for you to check and verify."
            : "When the person shares, the details are verified automatically."}
        </p>
        <Select
          style={{ width: "100%", marginTop: 8 }}
          value={selectedConnectionId}
          onChange={(val) => {
            setSelectedConnectionId(val);
            setInFlightConflict(null);
          }}
          placeholder="Choose a person"
        >
          {connections.filter((c) => !c.is_endorser).map((c) => (
            <Option key={c.connection_id || c.id} value={c.connection_id || c.id}>
              {c.their_label || c.alias || `Conn ${String(c.connection_id || c.id).slice(0, 8)}`} (
              {c.state || "active"})
            </Option>
          ))}
        </Select>

        <div
          style={{
            marginTop: 14,
            padding: "10px 12px",
            borderRadius: 8,
            border: forceOverride ? "1px solid var(--warning-border)" : "1px solid var(--border-color)",
            background: forceOverride ? "var(--warning-bg)" : "var(--surface-2)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 12,
          }}
        >
          <div>
            <div style={{ fontWeight: 600, fontSize: 13 }}>Replace a waiting request</div>
            <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
              Send this even if the person has not answered an earlier request.
            </div>
          </div>
          <Switch
            checked={forceOverride}
            onChange={(checked) => {
              setForceOverride(checked);
              if (checked) setInFlightConflict(null);
            }}
          />
        </div>

        {inFlightConflict && (
          <Alert
            type="warning"
            showIcon
            style={{ marginTop: 14 }}
            message="This person already has a request waiting"
            description={
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <span>{inFlightConflict.message}</span>
                {inFlightConflict.data?.pres_ex_id && (
                  <span style={{ fontSize: 11, fontFamily: "var(--font-mono)", color: "var(--text-muted)" }}>
                    Exchange ID: {inFlightConflict.data.pres_ex_id} ({inFlightConflict.data.state})
                  </span>
                )}
                <div>
                  <Button
                    type="primary"
                    size="small"
                    loading={dispatching}
                    onClick={() => handleDispatch(true)}
                    style={{ background: "var(--warning-color)", borderColor: "var(--warning-color)", marginTop: 4 }}
                  >
                    Override &amp; Send Anyway (?force=true)
                  </Button>
                </div>
              </div>
            }
          />
        )}
      </Modal>
    </>
  );
};

export default ProofTemplatesModal;
