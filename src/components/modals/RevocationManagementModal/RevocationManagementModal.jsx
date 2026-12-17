import { useEffect, useState } from "react";
import { Modal, Table, Button, Tag, Popconfirm, message, Alert, Tooltip } from "antd";
import { SyncOutlined, CloudUploadOutlined, RetweetOutlined } from "@ant-design/icons";
import { issuerApi } from "../../../services/api/index.js";
import { describeApiError } from "../../../utils/apiErrors";

/**
 * Cancellation lists (AnonCreds revocation registries). Each template that allows cancelling
 * has a list on the ledger; every document issued from it takes one slot. A template keeps a
 * spare list ready so issuing can continue when the one in use is full.
 *
 * The backend lists only ids ({ rev_reg_ids: [...] }); details and the list in use are fetched
 * per list and per template.
 */

const payload = (res) => res?.data?.result || res?.result || res?.data || res || {};
const credDefOf = (d) => d.cred_def_id || d.id.split(":4:")[1]?.split(":CL_ACCUM")[0] || null;

export const RevocationManagementModal = ({ open, visible, onClose, credDefs = [], issued = [] }) => {
  const isControlledOpen = Boolean(open ?? visible);
  const [internalOpen, setInternalOpen] = useState(false);
  const [registries, setRegistries] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [publishing, setPublishing] = useState(false);
  const [rotatingId, setRotatingId] = useState(null);

  useEffect(() => {
    setInternalOpen(isControlledOpen);
  }, [isControlledOpen]);

  const handleClose = (e) => {
    e?.stopPropagation?.();
    e?.preventDefault?.();
    setInternalOpen(false);
    if (typeof onClose === "function") onClose();
  };

  const templateName = (credDefId) => {
    const cd = credDefs.find((d) => (d.id || d.credDefId) === credDefId);
    return cd?.schemaName || cd?.tag || "Document template";
  };

  const usedSlots = (revRegId) =>
    (Array.isArray(issued) ? issued : []).filter(
      (a) => (a.rev_reg_id || a.revRegId || a.raw?.rev_reg_id || a.raw?.revoc_reg_id) === revRegId
    ).length;

  const fetchRegistries = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await issuerApi.getRevocationRegistries();
      const data = res?.data ?? res;
      const ids = Array.isArray(data?.rev_reg_ids)
        ? data.rev_reg_ids
        : (Array.isArray(data) ? data : data?.results || []).map((r) => (typeof r === "string" ? r : r?.revoc_reg_id || r?.id));

      const details = await Promise.all(
        ids.filter(Boolean).map((id) =>
          issuerApi
            .getRevocationRegistry(id)
            .then((r) => ({ ...payload(r), id }))
            .catch(() => ({ id }))
        )
      );

      // Which list each template is issuing into right now.
      const activeByCredDef = {};
      await Promise.all(
        [...new Set(details.map(credDefOf).filter(Boolean))].map((cdId) =>
          issuerApi
            .getActiveRevocationRegistry(cdId)
            .then((r) => {
              activeByCredDef[cdId] = payload(r)?.revoc_reg_id || null;
            })
            .catch(() => {})
        )
      );

      setRegistries(
        details
          .map((d) => {
            const credDefId = credDefOf(d);
            return {
              id: d.id,
              credDefId,
              max: d.max_cred_num || null,
              pending: Array.isArray(d.pending_pub) ? d.pending_pub.length : 0,
              inUse: Boolean(credDefId && activeByCredDef[credDefId] === d.id),
            };
          })
          .sort((a, b) => String(a.credDefId).localeCompare(String(b.credDefId)) || Number(b.inUse) - Number(a.inUse))
      );
    } catch (err) {
      setRegistries([]);
      setLoadError(describeApiError(err, "The cancellation lists could not be loaded."));
    } finally {
      setLoading(false);
    }
  };

  const handlePublish = async () => {
    setPublishing(true);
    try {
      await issuerApi.publishRevocations();
      message.success("Cancellations published to the ledger.");
      fetchRegistries();
    } catch (err) {
      message.error(describeApiError(err, "Could not publish the cancellations"));
    } finally {
      setPublishing(false);
    }
  };

  const handleRotate = async (credDefId) => {
    setRotatingId(credDefId);
    try {
      await issuerApi.rotateRevocationRegistry(credDefId);
      message.success("A new cancellation list is now in use for this template.");
      fetchRegistries();
    } catch (err) {
      message.error(describeApiError(err, "Could not start a new list"));
    } finally {
      setRotatingId(null);
    }
  };

  useEffect(() => {
    if (isControlledOpen) fetchRegistries();
  }, [isControlledOpen]);

  const totalPending = registries.reduce((n, r) => n + r.pending, 0);

  const columns = [
    {
      title: "Document template",
      key: "template",
      render: (_, r) => (
        <div>
          <span style={{ fontWeight: 600 }}>{templateName(r.credDefId)}</span>
          <Tooltip title={r.id}>
            <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
              List {r.id.split(":").pop()} · {r.id.slice(0, 10)}…{r.id.slice(-14)}
            </div>
          </Tooltip>
        </div>
      ),
    },
    {
      title: "Slots used",
      key: "used",
      width: 110,
      render: (_, r) => `${usedSlots(r.id)} / ${r.max ?? "—"}`,
    },
    {
      title: "Status",
      key: "status",
      width: 180,
      render: (_, r) => (
        <>
          {r.inUse ? (
            <Tag color="green">In use</Tag>
          ) : usedSlots(r.id) > 0 ? (
            <Tooltip title="No longer used for new documents. Documents issued into it can still be cancelled.">
              <Tag color="default">Earlier list</Tag>
            </Tooltip>
          ) : (
            <Tooltip title="Prepared on the ledger, ready to take over.">
              <Tag>Spare</Tag>
            </Tooltip>
          )}
          {r.pending > 0 && (
            <Tooltip title="Cancelled documents not yet published to the ledger">
              <Tag color="orange">{r.pending} to publish</Tag>
            </Tooltip>
          )}
        </>
      ),
    },
    {
      title: "",
      key: "actions",
      width: 120,
      render: (_, r) =>
        r.inUse && r.credDefId ? (
          <Popconfirm
            title="Switch this template to a new list?"
            description="New documents go into the next list prepared on the ledger. Documents already issued keep their slots and can still be cancelled."
            onConfirm={() => handleRotate(r.credDefId)}
            okText="Switch list"
            cancelText="Cancel"
          >
            <Button size="small" icon={<RetweetOutlined />} loading={rotatingId === r.credDefId}>
              New list
            </Button>
          </Popconfirm>
        ) : null,
    },
  ];

  return (
    <Modal
      title="Cancellation lists"
      open={Boolean(internalOpen && isControlledOpen)}
      onCancel={handleClose}
      onOk={handleClose}
      maskClosable
      keyboard
      destroyOnHidden
      width={780}
      footer={[
        <Button key="close" htmlType="button" onClick={handleClose}>
          Close
        </Button>,
        <Button key="publish" type="primary" icon={<CloudUploadOutlined />} loading={publishing} onClick={handlePublish}>
          {totalPending > 0
            ? `Publish ${totalPending} cancellation${totalPending === 1 ? "" : "s"}`
            : "Publish cancellations"}
        </Button>,
      ]}
    >
      <Alert
        message="How cancelling works"
        description="Each template that allows cancelling has a list on the ledger, and every document issued from it takes one slot. When you cancel a document its slot is marked and published, so verifiers see it is no longer valid. Holders prove their document is not cancelled without revealing who they are or where they use it."
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
      />

      {loadError && <Alert type="error" showIcon message={loadError} style={{ marginBottom: 12 }} />}

      <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 12 }}>
        <Button icon={<SyncOutlined />} onClick={fetchRegistries} size="small">
          Refresh
        </Button>
      </div>

      <Table
        columns={columns}
        dataSource={registries}
        rowKey="id"
        loading={loading}
        pagination={{ pageSize: 6 }}
        locale={{ emptyText: loading ? " " : "No cancellation lists yet. One is created with each template that allows cancelling." }}
      />
    </Modal>
  );
};

export default RevocationManagementModal;
