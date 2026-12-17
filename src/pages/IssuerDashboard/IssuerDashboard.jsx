import { useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { selectUser } from "../../store/slices/authSlice";
import {
  Table,
  Modal,
  Button,
  Input,
  Form,
  Tag,
  message,
  Select,
  Switch,
  InputNumber,
  Space,
  Popconfirm,
  Tooltip,
  Tabs,
  Popover,
  Avatar,
  Steps,
  Alert,
  Descriptions,
  Spin,
  Dropdown,
} from "antd";
import {
  AuditOutlined,
  FileTextOutlined,
  KeyOutlined,
  PlusOutlined,
  CopyOutlined,
  TeamOutlined,
  UserOutlined,
  CheckCircleOutlined,
  CheckCircleFilled,
  ClockCircleOutlined,
  SafetyCertificateOutlined,
  SearchOutlined,
  DeleteOutlined,
  CloseCircleOutlined,
  EyeOutlined,
  LinkOutlined,
  InboxOutlined,
  SendOutlined,
  ArrowRightOutlined,
  ArrowLeftOutlined,
  DeploymentUnitOutlined,
  InfoCircleOutlined,
  CommentOutlined,
  ApartmentOutlined,
  GlobalOutlined,
  FieldStringOutlined,
  SyncOutlined,
} from "@ant-design/icons";
import StatusTag from "../../components/status/StatusTag";
import BarChart from "../../components/charts/BarChart";
import countByDay from "../../components/charts/countByDay";
import DashboardLayout from "../../layouts/DashboardLayout/DashboardLayout";
import { describeApiError } from "../../utils/apiErrors";
import StatCard from "../../components/cards/StatCard/StatCard";
import ConnectionModal from "../../components/modals/ConnectionModal/ConnectionModal";
import ViewTemplateModal from "../../components/modals/ViewTemplateModal/ViewTemplateModal";
import CredentialDetailsModal from "../../components/modals/CredentialDetailsModal/CredentialDetailsModal";
import BatchIssueModal from "../../components/modals/BatchIssueModal/BatchIssueModal";
import RevocationManagementModal from "../../components/modals/RevocationManagementModal/RevocationManagementModal";
import { issuerApi, connectionsApi } from "../../services/api/index.js";
import CredentialOfferQr from "../../components/issuer/CredentialOfferQr";
import { websocketClient } from "../../services/websocket";
import { issuerService, buildRequiredHolderAttributes } from "../../services/apiClient";
import "./IssuerDashboard.css";
import "../../components/modals/ViewTemplateModal/ViewTemplateModal.css";
import { pageTitle, PORTAL_NAMES } from "../../copy/terms";

const { Option } = Select;

const IssuerDashboard = ({ activeTab = "dashboard" }) => {
  const navigate = useNavigate();
  const user = useSelector(selectUser);
  const [loading, setLoading] = useState(true);
  const [didInfo, setDidInfo] = useState(null);
  const [dashboardStats, setDashboardStats] = useState({});
  const [schemas, setSchemas] = useState([]);
  const [credDefs, setCredDefs] = useState([]);
  const [connections, setConnections] = useState([]);
  // People a document can go to: every connection except the ledger endorser.
  const recipientConnections = useMemo(() => connections.filter((c) => !c.is_endorser), [connections]);
  const [activities, setActivities] = useState([]);
  const [proposals, setProposals] = useState([]);
  const [searchFilter, setSearchFilter] = useState("");
  const [issuanceSubTab, setIssuanceSubTab] = useState("history");

  // Modals
  const [isIssueModalOpen, setIsIssueModalOpen] = useState(false);
  const [isSchemaModalOpen, setIsSchemaModalOpen] = useState(false);
  const [isCredDefModalOpen, setIsCredDefModalOpen] = useState(false);
  const [isConnectionModalOpen, setIsConnectionModalOpen] = useState(false);
  const [isRevokeModalOpen, setIsRevokeModalOpen] = useState(false);
  const [selectedRecordToRevoke, setSelectedRecordToRevoke] = useState(null);
  const [revokeReason, setRevokeReason] = useState("");

  // Inspection modals
  const [selectedSchemaForView, setSelectedSchemaForView] = useState(null);
  const [selectedCredentialForView, setSelectedCredentialForView] = useState(null);
  const [isBatchModalOpen, setIsBatchModalOpen] = useState(false);
  const [isRevocationModalOpen, setIsRevocationModalOpen] = useState(false);

  // Schema form & wizard state
  const [schemaCreationStep, setSchemaCreationStep] = useState(0);
  const [schemaPreviewData, setSchemaPreviewData] = useState(null);
  const [isPublishingSchema, setIsPublishingSchema] = useState(false);
  const [schemaAttributes, setSchemaAttributes] = useState(["fullName", "email", "role"]);
  const [newAttributeInput, setNewAttributeInput] = useState("");
  const [publishingCredDefSchemaId, setPublishingCredDefSchemaId] = useState(null);

  // Issue dynamic form
  const [selectedCredDefForIssue, setSelectedCredDefForIssue] = useState(null);
  const [loadingIssueAttributes, setLoadingIssueAttributes] = useState(false);
  const [issueForm] = Form.useForm();
  const [schemaForm] = Form.useForm();
  const [credDefForm] = Form.useForm();

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [didRes, schemaRes, defRes, connRes, actRes, propRes, statsRes] = await Promise.all([
        issuerService.getDID().catch(() => ({ success: true, did: null })),
        issuerService.getSchemas().catch(() => ({ success: true, data: [] })),
        issuerService.getCredentialDefinitions().catch(() => ({ success: true, data: [] })),
        issuerService.getConnections().catch(() => ({ success: true, data: [] })),
        issuerService.getIssuanceActivity().catch(() => ({ success: true, data: [] })),
        issuerApi.getCredentialRequests().catch(() => ({ data: [] })),
        issuerService.getDashboardStats ? issuerService.getDashboardStats().catch(() => ({ success: true, data: {} })) : Promise.resolve({ success: true, data: {} }),
      ]);

      if (didRes?.success && didRes.data) setDidInfo(didRes.data);
      if (statsRes?.data) setDashboardStats(statsRes.data);

      const rawSchemas = Array.isArray(schemaRes?.data) ? schemaRes.data : [];
      const rawDefs = Array.isArray(defRes?.data) ? defRes.data : [];

      const currentIssuerDid = (
        didRes?.data?.rawDid ||
        didRes?.data?.did ||
        didInfo?.rawDid ||
        didInfo?.did ||
        user?.rawDid ||
        user?.did ||
        ""
      ).replace(/^did:sov:/, "").trim();

      let schemaToCredDefMap = {};
      try {
        schemaToCredDefMap = JSON.parse(localStorage.getItem("ssi_schema_to_cred_def_map") || "{}");
      } catch {}

      const enrichedDefs = rawDefs.map((def) => {
        const parts = String(def.id || def.cred_def_id || "").split(":");
        const seqNo = def.seqNo || (parts.length >= 4 && !isNaN(Number(parts[3])) ? parts[3] : null);
        const matchingSchema = rawSchemas.find(
          (s) =>
            s.id === def.schemaId ||
            s.schema_id === def.schemaId ||
            schemaToCredDefMap[s.id] === def.id ||
            schemaToCredDefMap[def.id] === s.id ||
            (s.name && schemaToCredDefMap[`name_${s.name.toLowerCase()}`] === def.id) ||
            (seqNo && String(s.seqNo) === String(seqNo)) ||
            (s.seqNo && def.id && def.id.includes(`:${s.seqNo}:`)) ||
            (seqNo && s.id && s.id.includes(`:${seqNo}:`)) ||
            (s.name && def.schemaName && s.name.trim().toLowerCase() === def.schemaName.trim().toLowerCase()) ||
            (s.name && def.tag && (s.name.trim().toLowerCase() === def.tag.trim().toLowerCase() || s.name.trim().toLowerCase().includes(def.tag.trim().toLowerCase()) || def.tag.trim().toLowerCase().includes(s.name.trim().toLowerCase()))) ||
            (s.attributes && def.attributes && s.attributes.length > 0 && def.attributes.length > 0 && (s.attributes.every((a) => def.attributes.includes(a)) || def.attributes.every((a) => s.attributes.includes(a))))
        );
        let finalId = def.id || def.cred_def_id;
        if (!finalId || !finalId.includes(":3:CL:")) {
          const sNo = seqNo || matchingSchema?.seqNo;
          if (sNo && currentIssuerDid) finalId = `${currentIssuerDid}:3:CL:${sNo}:${def.tag || "default"}`;
        }
        return {
          ...def,
          id: finalId,
          cred_def_id: finalId,
          credentialDefinitionId: finalId,
          seqNo: seqNo || matchingSchema?.seqNo,
          schemaName: matchingSchema?.name || matchingSchema?.schemaName || def.schemaName || def.tag || "Document template",
          schemaId: matchingSchema?.id || def.schemaId,
          attributes: def.attributes && def.attributes.length > 0 ? def.attributes : (matchingSchema?.attributes || []),
        };
      });

      // Cross-link schemas and credential definitions so both hold references to each other
      const schemasWithCredDefs = rawSchemas.map((s) => {
        const matchingDef = enrichedDefs.find(
          (d) =>
            d.schemaId === s.id ||
            d.schema_id === s.id ||
            schemaToCredDefMap[s.id] === d.id ||
            schemaToCredDefMap[d.id] === s.id ||
            (s.name && schemaToCredDefMap[`name_${s.name.toLowerCase()}`] === d.id) ||
            (s.seqNo && String(d.seqNo) === String(s.seqNo)) ||
            (d.id && s.seqNo && d.id.includes(`:${s.seqNo}:`)) ||
            (d.seqNo && s.id && s.id.includes(`:${d.seqNo}:`)) ||
            (s.name && d.schemaName && d.schemaName.trim().toLowerCase() === s.name.trim().toLowerCase()) ||
            (d.tag && s.name && (d.tag.trim().toLowerCase() === s.name.trim().toLowerCase() || s.name.trim().toLowerCase().includes(d.tag.trim().toLowerCase()) || d.tag.trim().toLowerCase().includes(s.name.trim().toLowerCase()))) ||
            (s.attributes && d.attributes && s.attributes.length > 0 && d.attributes.length > 0 && (s.attributes.every((a) => d.attributes.includes(a)) || d.attributes.every((a) => s.attributes.includes(a))))
        );
        const resolvedCredDefId =
          s.credentialDefinitionId ||
          s.credDefId ||
          s.cred_def_id ||
          matchingDef?.id ||
          matchingDef?.cred_def_id ||
          matchingDef?.credentialDefinitionId ||
          schemaToCredDefMap[s.id] ||
          schemaToCredDefMap[s.schema_id] ||
          (s.name ? schemaToCredDefMap[`name_${s.name.toLowerCase()}`] : null) ||
          null;
        return {
          ...s,
          credDefId: resolvedCredDefId,
          cred_def_id: resolvedCredDefId,
          credentialDefinitionId: resolvedCredDefId,
          credDefTag: matchingDef?.tag || null,
        };
      });

      // Also enrich defs with matching schema names and attributes
      enrichedDefs.forEach((d) => {
        const matchingSchema = schemasWithCredDefs.find(
          (s) =>
            s.id === d.schemaId ||
            s.schema_id === d.schemaId ||
            (d.seqNo && String(s.seqNo) === String(d.seqNo)) ||
            (s.seqNo && d.id && d.id.includes(`:${s.seqNo}:`)) ||
            (d.seqNo && s.id && s.id.includes(`:${d.seqNo}:`)) ||
            (s.name && d.schemaName && d.schemaName.trim().toLowerCase() === s.name.trim().toLowerCase()) ||
            (d.tag && s.name && (s.name.trim().toLowerCase().includes(d.tag.trim().toLowerCase()) || d.tag.trim().toLowerCase().includes(s.name.trim().toLowerCase()))) ||
            (s.attributes && d.attributes && s.attributes.length > 0 && d.attributes.length > 0 && (s.attributes.every((a) => d.attributes.includes(a)) || d.attributes.every((a) => s.attributes.includes(a))))
        );
        if (matchingSchema) {
          d.schemaName = matchingSchema.name || matchingSchema.schemaName || d.schemaName;
          const sAttrs =
            matchingSchema.attributes && matchingSchema.attributes.length > 0
              ? matchingSchema.attributes
              : matchingSchema.attrNames && matchingSchema.attrNames.length > 0
                ? matchingSchema.attrNames
                : [];
          if ((!d.attributes || d.attributes.length === 0) && sAttrs.length > 0) {
            d.attributes = sAttrs;
          }
          d.schemaId = matchingSchema.id || d.schemaId;
        }
      });

      setSchemas(schemasWithCredDefs);
      setCredDefs(enrichedDefs);

      // Select default cred def owned by current issuer for issuance
      const myDefs = enrichedDefs.filter((d) => {
        const author = ((d.id && d.id.split(":")[0]) || d.authorDid || d.issuerDid || "").replace(/^did:sov:/, "").trim();
        return currentIssuerDid && (author === currentIssuerDid || d.id?.startsWith(currentIssuerDid) || d.isAuthoredByMe);
      });
      if (myDefs.length > 0 && !selectedCredDefForIssue) {
        setSelectedCredDefForIssue(myDefs[0]);
      } else if (myDefs.length === 0) {
        setSelectedCredDefForIssue(null);
      }

      if (connRes?.success) setConnections(Array.isArray(connRes.data) ? connRes.data : []);
      if (actRes?.success) setActivities(Array.isArray(actRes.data) ? actRes.data : []);
      if (propRes?.success) {
        const rows = Array.isArray(propRes.data) ? propRes.data : [];
        setProposals(
          rows
            .filter((r) => String(r.status || "").toUpperCase() === "PENDING_APPROVAL")
            .map((r) => ({
              ...r,
              holderName: r.holder_name || r.holder_username,
              holderDid: r.holder_did,
              schemaName: r.schema_name,
              attributes: { ...(r.enriched_attributes || {}), ...(r.holder_inputs || {}) },
              missing: Array.isArray(r.missing_attributes) ? r.missing_attributes : [],
              createdAt: r.created_at,
            }))
        );
      }
    } catch {
      message.error("Your organization's data could not be loaded. Try again in a moment.");
    } finally {
      setLoading(false);
    }
  }, [selectedCredDefForIssue]);

  useEffect(() => {
    let isMounted = true;
    (async () => {
      await loadData();
      if (!isMounted) return;
    })();
    return () => {
      isMounted = false;
    };
  }, [loadData]);

  const userDid = user?.did || (user?.rawDid ? (user.rawDid.startsWith("did:") ? user.rawDid : `did:sov:${user.rawDid}`) : null);
  const fetchedDid = didInfo?.did || (didInfo?.rawDid ? (didInfo.rawDid.startsWith("did:") ? didInfo.rawDid : `did:sov:${didInfo.rawDid}`) : null);
  const currentIssuerDID = fetchedDid || userDid || null;
  const currentIssuerDidRaw = (currentIssuerDID || "").replace(/^did:sov:/, "").trim();
  const isWalletProvisioned = Boolean(currentIssuerDID || (user?.tenantId && user?.walletId));

  // Scoped schemas: filter schemas authored by current issuer
  const myAuthoredSchemas = useMemo(() => {
    if (!Array.isArray(schemas)) return [];
    const activeDid = currentIssuerDidRaw;
    let localAuthored = [];
    if (activeDid) {
      try {
        localAuthored = JSON.parse(localStorage.getItem(`ssi_authored_schemas_${activeDid}`) || "[]");
      } catch {}
    }
    return schemas.filter((s) => {
      if (!activeDid) return false;
      const sAuthor = (s.authorDid || s.issuerDid || (s.id && s.id.split(":")[0]) || "").replace(/^did:sov:/, "").trim();
      return (
        sAuthor === activeDid ||
        s.isAuthoredByMe ||
        (s.id && s.id.startsWith(`${activeDid}:`)) ||
        localAuthored.includes(s.id) ||
        localAuthored.includes(s.schema_id)
      );
    });
  }, [schemas, currentIssuerDidRaw]);

  // Scoped Credential Definitions: filter cred defs belonging to current issuer
  const myCredDefs = useMemo(() => {
    if (!Array.isArray(credDefs)) return [];
    const activeDid = currentIssuerDidRaw;
    let localCredDefs = [];
    if (activeDid) {
      try {
        localCredDefs = JSON.parse(localStorage.getItem(`ssi_authored_cred_defs_${activeDid}`) || "[]");
      } catch {}
    }
    return credDefs.filter((d) => {
      if (!activeDid) return false;
      const dAuthor = (d.authorDid || d.issuerDid || (d.id && d.id.split(":")[0]) || "").replace(/^did:sov:/, "").trim();
      return (
        dAuthor === activeDid ||
        d.isAuthoredByMe ||
        (d.id && d.id.startsWith(`${activeDid}:`)) ||
        localCredDefs.includes(d.id) ||
        localCredDefs.includes(d.cred_def_id)
      );
    });
  }, [credDefs, currentIssuerDidRaw]);

  const handleCopyDID = () => {
    if (!currentIssuerDID) {
      message.warning("Your organization has no digital identity address yet. An administrator still needs to finish setting up your account.");
      return;
    }
    navigator.clipboard.writeText(currentIssuerDID);
    message.success("Digital identity address copied");
  };

  // Create Schema Wizard Handlers
  const handleOpenCreateSchemaModal = () => {
    setSchemaCreationStep(0);
    setSchemaPreviewData(null);
    setIsSchemaModalOpen(true);
  };

  const handleCloseCreateSchemaModal = () => {
    setIsSchemaModalOpen(false);
    setSchemaCreationStep(0);
    setSchemaPreviewData(null);
  };

  const handleAddAttribute = () => {
    const trimmed = newAttributeInput.trim();
    if (trimmed && !schemaAttributes.includes(trimmed)) {
      setSchemaAttributes([...schemaAttributes, trimmed]);
      setNewAttributeInput("");
    }
  };

  const handleRemoveAttribute = (attr) => {
    setSchemaAttributes(schemaAttributes.filter((a) => a !== attr));
  };

  const applyAttributePreset = (presetName) => {
    if (presetName === "student") {
      schemaForm.setFieldsValue({ name: "Degree Certificate", version: "1.0" });
      setSchemaAttributes(["studentId", "fullName", "degreeName", "major", "graduationDate", "gpa", "institution"]);
    } else if (presetName === "employee") {
      schemaForm.setFieldsValue({ name: "Corporate Employee ID", version: "1.0" });
      setSchemaAttributes(["employeeId", "fullName", "jobTitle", "department", "email", "dateOfJoining", "securityClearance"]);
    } else if (presetName === "citizen") {
      schemaForm.setFieldsValue({ name: "Citizen Identity Card", version: "1.0" });
      setSchemaAttributes(["citizenId", "fullName", "dob", "gender", "address", "state", "issuingAuthority"]);
    }
    message.info(`Added the '${presetName}' details`);
  };

  const handleProceedToPreview = async () => {
    try {
      const values = await schemaForm.validateFields();
      if (schemaAttributes.length === 0) {
        message.warning("Add at least one detail to the template");
        return;
      }
      setSchemaPreviewData({
        name: values.name.trim(),
        version: (values.version || "1.0").trim(),
        tag: (values.tag || "default").trim(),
        supportRevocation: Boolean(values.supportRevocation),
        attributes: [...schemaAttributes],
      });
      setSchemaCreationStep(1);
    } catch {
      // form validation failed
    }
  };

  const handleBackToEditSchema = () => {
    setSchemaCreationStep(0);
  };

  const handleFinalPublishSchema = async () => {
    if (!schemaPreviewData) return;
    setIsPublishingSchema(true);
    try {
      // Use the unified schema & credential definition creation API:
      // POST /api/v1/issuer/credential-definitions
      const name = schemaPreviewData.name.trim();
      const version = (schemaPreviewData.version || "1.0").trim();
      const tag = (schemaPreviewData.tag || "default").trim();
      const supportRevocation = Boolean(schemaPreviewData.supportRevocation);
      const attrs = schemaPreviewData.attributes || [];

      const payload = {
        schemaName: name,
        schemaVersion: version,
        attributes: attrs,
        requiredHolderAttributes: buildRequiredHolderAttributes(attrs),
        issuanceMode: "AUTO_ISSUE",
        tag: tag || "default",
        support_revocation: supportRevocation,
      };

      const res = await issuerService.createSchemaAndCredDef(payload);

      let credDefId =
        res?.credential_definition_id ||
        res?.data?.credential_definition_id ||
        res?.cred_def_id ||
        res?.data?.cred_def_id ||
        res?.credentialDefinitionId ||
        res?.data?.credentialDefinitionId;

      const schemaId =
        res?.schema_id ||
        res?.data?.schema_id ||
        res?.schemaId ||
        res?.data?.schemaId ||
        res?.id ||
        res?.data?.id;

      // Ensure Credential Definition is guaranteed to be anchored on ledger simultaneously
      if (!credDefId && schemaId) {
        try {
          const cdRes = await issuerService.createCredentialDefinition({
            schemaId,
            schemaName: name,
            schemaVersion: version,
            attributes: attrs,
            requiredHolderAttributes: buildRequiredHolderAttributes(attrs),
            issuanceMode: "AUTO_ISSUE",
            tag: tag || "default",
            supportRevocation: false,
            revocationRegistrySize: 1000,
          });
          credDefId =
            cdRes?.credential_definition_id ||
            cdRes?.data?.credential_definition_id ||
            cdRes?.cred_def_id ||
            cdRes?.data?.cred_def_id ||
            cdRes?.id ||
            cdRes?.data?.id;
        } catch (cdErr) {
          console.warn("Secondary cred def creation fallback:", cdErr);
        }
      }

      if (
        res?.success ||
        credDefId ||
        schemaId
      ) {
        if (schemaId && credDefId) {
          try {
            const mapKey = "ssi_schema_to_cred_def_map";
            const map = JSON.parse(localStorage.getItem(mapKey) || "{}");
            map[schemaId] = credDefId;
            map[credDefId] = schemaId;
            map[`name_${name.toLowerCase()}`] = credDefId;
            localStorage.setItem(mapKey, JSON.stringify(map));
          } catch {}
        }

        if (currentIssuerDidRaw) {
          if (schemaId) {
            try {
              const key = `ssi_authored_schemas_${currentIssuerDidRaw}`;
              const list = JSON.parse(localStorage.getItem(key) || "[]");
              if (!list.includes(schemaId)) {
                list.push(schemaId);
                localStorage.setItem(key, JSON.stringify(list));
              }
            } catch {}
          }
          if (credDefId) {
            try {
              const key = `ssi_authored_cred_defs_${currentIssuerDidRaw}`;
              const list = JSON.parse(localStorage.getItem(key) || "[]");
              if (!list.includes(credDefId)) {
                list.push(credDefId);
                localStorage.setItem(key, JSON.stringify(list));
              }
            } catch {}
          }
        }

        // Optimistically update local schemas & credDefs
        const newSchemaObj = {
          id: schemaId,
          schema_id: schemaId,
          name: name,
          version: version,
          attributes: attrs,
          credentialDefinitionId: credDefId,
          credDefId: credDefId,
          cred_def_id: credDefId,
          credDefTag: tag || "default",
          status: "active",
          isAuthoredByMe: true,
        };
        if (credDefId) {
          const newCredDefObj = {
            id: credDefId,
            cred_def_id: credDefId,
            credentialDefinitionId: credDefId,
            schemaId: schemaId,
            schemaName: name,
            tag: tag || "default",
            attributes: attrs,
            isAuthoredByMe: true,
          };
          setCredDefs((prev) => [newCredDefObj, ...(Array.isArray(prev) ? prev.filter((d) => d.id !== credDefId) : [])]);
        }
        setSchemas((prev) => [newSchemaObj, ...(Array.isArray(prev) ? prev.filter((s) => s.id !== schemaId) : [])]);

        message.success(`Document template '${name}' is ready for issuing`);
        setIsSchemaModalOpen(false);
        setSchemaCreationStep(0);
        setSchemaPreviewData(null);
        schemaForm.resetFields();
        setSchemaAttributes(["fullName", "email", "role"]);
        await loadData();
      } else {
        message.error(res?.message || "The document template could not be created");
      }
    } catch (err) {
      message.error(err.message || "The document template could not be created");
    } finally {
      setIsPublishingSchema(false);
    }
  };

  // Publish Credential Definition for an existing schema
  const handlePublishCredDefForSchema = async (schemaRecord) => {
    if (!schemaRecord?.id) return;
    setPublishingCredDefSchemaId(schemaRecord.id);
    try {
      const attrs = schemaRecord.attributes || [];
      const res = await issuerService.createCredentialDefinition({
        schemaId: schemaRecord.id,
        schemaName: schemaRecord.name,
        schemaVersion: schemaRecord.version || "1.0",
        attributes: attrs,
        requiredHolderAttributes: buildRequiredHolderAttributes(attrs),
        issuanceMode: "AUTO_ISSUE",
        tag: "default",
        supportRevocation: false,
        revocationRegistrySize: 1000,
      });
      const credDefId =
        res?.credential_definition_id ||
        res?.data?.credential_definition_id ||
        res?.cred_def_id ||
        res?.data?.cred_def_id ||
        res?.id ||
        res?.data?.id;

      if (res?.success || credDefId) {
        if (credDefId) {
          try {
            const map = JSON.parse(localStorage.getItem("ssi_schema_to_cred_def_map") || "{}");
            map[schemaRecord.id] = credDefId;
            map[credDefId] = schemaRecord.id;
            if (schemaRecord.name) map[`name_${schemaRecord.name.toLowerCase()}`] = credDefId;
            localStorage.setItem("ssi_schema_to_cred_def_map", JSON.stringify(map));
          } catch {}

          if (currentIssuerDidRaw) {
            try {
              const key = `ssi_authored_cred_defs_${currentIssuerDidRaw}`;
              const list = JSON.parse(localStorage.getItem(key) || "[]");
              if (!list.includes(credDefId)) {
                list.push(credDefId);
                localStorage.setItem(key, JSON.stringify(list));
              }
            } catch {}
          }
        }
        message.success(`'${schemaRecord.name}' is ready for issuing`);
        await loadData();
      } else {
        message.error(res?.message || "The issuing setup could not be created");
      }
    } catch (err) {
      message.error(err?.message || "The issuing setup could not be created");
    } finally {
      setPublishingCredDefSchemaId(null);
    }
  };

  // Create Credential Definition from modal
  const handleCreateCredDef = async (values) => {
    try {
      const targetSchema = schemas.find(s => s.id === values.schemaId);
      const attrs = targetSchema?.attributes || [];
      const res = await issuerService.createCredentialDefinition({
        schemaId: values.schemaId,
        schemaName: targetSchema?.name,
        schemaVersion: targetSchema?.version || "1.0",
        attributes: attrs,
        requiredHolderAttributes: buildRequiredHolderAttributes(attrs),
        issuanceMode: "AUTO_ISSUE",
        tag: values.tag || "default",
        supportRevocation: values.supportRevocation || false,
        revocationRegistrySize: values.revocationRegistrySize || 1000,
      });
      if (res?.success) {
        message.success("Issuing setup created");
        setIsCredDefModalOpen(false);
        credDefForm.resetFields();
        await loadData();
      } else {
        message.error(res?.message || "The issuing setup could not be created");
      }
    } catch (err) {
      message.error(err.message || "The issuing setup could not be created");
    }
  };

  // Dynamic Issue Credential
  const handleCredDefChange = async (defId) => {
    const found = credDefs.find((d) => d.id === defId);
    setSelectedCredDefForIssue(found || null);

    // If attributes are missing, dynamically fetch from ledger definition and schema
    if (found && (!found.attributes || found.attributes.length === 0)) {
      setLoadingIssueAttributes(true);
      try {
        const parts = String(found.id || "").split(":");
        const seqNo = found.seqNo || (parts.length >= 4 && !isNaN(Number(parts[3])) ? parts[3] : null);

        // 1. Check if matching schema exists in schemas
        const schemaList = Array.isArray(schemas) ? schemas : [];
        let matching = schemaList.find(
          (s) =>
            s.id === found.schemaId ||
            s.schema_id === found.schemaId ||
            (seqNo && String(s.seqNo) === String(seqNo)) ||
            (seqNo && s.id && s.id.includes(`:${seqNo}:`)) ||
            (s.name && found.schemaName && s.name.toLowerCase() === found.schemaName.toLowerCase()) ||
            (s.name && found.tag && s.name.toLowerCase() === found.tag.toLowerCase()) ||
            (s.name && found.tag && (s.name.toLowerCase().includes(found.tag.toLowerCase()) || found.tag.toLowerCase().includes(s.name.toLowerCase())))
        );

        const matchingAttrs =
          matching?.attributes && matching.attributes.length > 0
            ? matching.attributes
            : matching?.attrNames && matching.attrNames.length > 0
              ? matching.attrNames
              : [];

        if (matchingAttrs.length > 0) {
          found.attributes = matchingAttrs;
          found.schemaName = matching.name || matching.schemaName || found.schemaName;
          found.schemaId = matching.id || matching.schema_id;
          setSelectedCredDefForIssue({ ...found });
          setLoadingIssueAttributes(false);
          return;
        }

        // 2. Query Cred Def details from ledger
        let attrs = [];
        try {
          const cdRes = await issuerApi.getCredDef(found.id);
          const cd = cdRes?.data?.credential_definition || cdRes?.credential_definition || cdRes?.data || cdRes;
          const schemaIdFromCd = cd?.schemaId || cd?.schema_id || seqNo;

          // The schema holds the exact attribute names; the cred def's key list
          // (value.primary.r) is lower-cased, so it is only used when the schema is unreadable.
          if (schemaIdFromCd) {
            try {
              const sRes = await issuerApi.getSchema(schemaIdFromCd);
              const sData = sRes?.data?.schema || sRes?.schema || sRes?.data;
              const fetched = sData?.attrNames || sData?.attributes || sData?.attr_names || [];
              if (Array.isArray(fetched) && fetched.length > 0) {
                attrs = fetched;
              }
              if (sData?.name) {
                found.schemaName = sData.name;
              }
              found.schemaId = sData?.id || schemaIdFromCd;
            } catch {
              // ignore
            }
          }

          if (attrs.length === 0 && cd?.value?.primary?.r) {
            attrs = Object.keys(cd.value.primary.r).filter((k) => k !== "master_secret");
          }
        } catch {
          // ignore
        }

        if (attrs.length > 0) {
          found.attributes = attrs;
          setSelectedCredDefForIssue({ ...found });
        }
      } catch (err) {
        console.warn("Could not dynamically load cred def attributes:", err);
      } finally {
        setLoadingIssueAttributes(false);
      }
    }
  };

  const handleOpenIssueModal = () => {
    if (credDefs.length > 0) {
      const def = selectedCredDefForIssue || credDefs[0];
      setSelectedCredDefForIssue(def);
      issueForm.setFieldsValue({
        credentialDefinitionId: def.id,
        holderDid: recipientConnections[0]?.connection_id || recipientConnections[0]?.their_did || "",
      });
      if (def?.id) {
        handleCredDefChange(def.id);
      }
    }
    setIsIssueModalOpen(true);
  };

  const handleIssueCredential = async (values) => {
    try {
      if (!values.credentialDefinitionId) {
        message.warning("Choose a document template");
        return;
      }
      if (!values.holderDid) {
        message.warning("Choose who receives the document");
        return;
      }

      // 1. Resolve true AnonCreds Credential Definition ID
      const selectedDef =
        myCredDefs.find((d) => d.id === values.credentialDefinitionId || d.cred_def_id === values.credentialDefinitionId) ||
        credDefs.find((d) => d.id === values.credentialDefinitionId || d.cred_def_id === values.credentialDefinitionId) ||
        selectedCredDefForIssue ||
        myCredDefs[0];

      let effectiveCredDefId = selectedDef?.cred_def_id || selectedDef?.id || values.credentialDefinitionId;

      const targetSchema =
        schemas.find(
          (s) =>
            s.id === selectedDef?.schemaId ||
            s.schema_id === selectedDef?.schemaId ||
            (selectedDef?.seqNo && String(s.seqNo) === String(selectedDef.seqNo))
        ) ||
        schemas.find((s) => effectiveCredDefId && s.seqNo && effectiveCredDefId.includes(`:${s.seqNo}:`));

      const parts = String(effectiveCredDefId || "").split(":");
      const seqNo =
        selectedDef?.seqNo ||
        targetSchema?.seqNo ||
        (parts.length >= 4 && !isNaN(Number(parts[3])) ? parts[3] : null);

      const issuerDid = (
        didInfo?.rawDid ||
        didInfo?.did ||
        user?.rawDid ||
        user?.did ||
        parts[0] ||
        ""
      ).replace(/^did:sov:/, "").trim();

      if (!effectiveCredDefId || !effectiveCredDefId.includes(":3:CL:")) {
        if (seqNo && issuerDid) {
          effectiveCredDefId = `${issuerDid}:3:CL:${seqNo}:${selectedDef?.tag || "default"}`;
        }
      }

      // 2. Resolve recipient connection ID (UUID)
      const targetConn = connections.find(
        (c) =>
          c.connection_id === values.holderDid ||
          c.id === values.holderDid ||
          c.their_did === values.holderDid
      );
      const effectiveConnectionId = targetConn?.connection_id || targetConn?.id || values.holderDid;

      const schemaAttrs =
        selectedDef?.attributes && selectedDef.attributes.length > 0
          ? selectedDef.attributes
          : targetSchema?.attributes && targetSchema.attributes.length > 0
            ? targetSchema.attributes
            : activeCredDefSchema?.attributes && activeCredDefSchema.attributes.length > 0
              ? activeCredDefSchema.attributes
              : [];

      if (schemaAttrs.length === 0) {
        message.warning("Wait for the template's details to load, or choose another template.");
        return;
      }

      // 3. Build flat key-value attributes object strictly matching Swagger schema:
      // ex: { "student_name": "rahul Batham" }
      const attributesObject = {};

      schemaAttrs.forEach((attrName) => {
        // Case-insensitive lookup in form values so ledger schema match always succeeds
        const foundKey = Object.keys(values).find(
          (k) => k.toLowerCase() === attrName.toLowerCase()
        );
        const val = foundKey !== undefined && values[foundKey] !== undefined ? String(values[foundKey]) : "";
        attributesObject[attrName] = val;
      });

      // Fallback: if schemaAttrs didn't catch any, map all non-system values
      if (Object.keys(attributesObject).length === 0) {
        Object.entries(values).forEach(([k, v]) => {
          if (k !== "credentialDefinitionId" && k !== "holderDid" && v !== undefined && v !== null) {
            attributesObject[k] = String(v);
          }
        });
      }

      const schemaDetails = {
        seqNo,
        tag: selectedDef?.tag || "default",
        comment: "Direct student identity credential issuance",
      };

      const res = await issuerService.issueCredential(
        effectiveCredDefId,
        effectiveConnectionId,
        attributesObject,
        schemaDetails
      );
      if (res?.success) {
        message.success("Document offered. The person can now accept it.");
        setIsIssueModalOpen(false);
        issueForm.resetFields();
        await loadData();
      } else {
        message.error(describeApiError(res, "The document could not be issued"));
      }
    } catch (err) {
      message.error(describeApiError(err, "The document could not be issued"));
    }
  };

  // Revocation
  const handleOpenRevokeModal = (record) => {
    setSelectedRecordToRevoke(record);
    setRevokeReason("Administrative policy update");
    setIsRevokeModalOpen(true);
  };

  const handleConfirmRevoke = async () => {
    if (!selectedRecordToRevoke) return;
    try {
      const res = await issuerService.revokeCredential(selectedRecordToRevoke, revokeReason);
      if (res?.success) {
        message.success("Document cancelled. It will no longer pass verification.");
        setIsRevokeModalOpen(false);
        setSelectedRecordToRevoke(null);
        loadData();
      }
    } catch (err) {
      message.error(describeApiError(err, "The document could not be cancelled"));
    }
  };

  // Delete activity record
  const handleDeleteActivity = async (recordId) => {
    try {
      await issuerService.deleteActivityRecord(recordId);
      message.success("Record deleted");
      loadData();
    } catch {
      message.error("The record could not be deleted");
    }
  };

  // Accept Proposal
  // Credential requests from holders (issuer approval queue)
  const [approvingRequest, setApprovingRequest] = useState(null);
  const [rejectingRequest, setRejectingRequest] = useState(null);
  const [requestBusy, setRequestBusy] = useState(false);
  const [busyRequestId, setBusyRequestId] = useState(null);
  const [approveForm] = Form.useForm();
  const [rejectForm] = Form.useForm();

  const approveRequest = async (record, extraAttributes = {}) => {
    const res = await issuerApi.approveCredentialRequest(record.id, { extra_attributes: extraAttributes });
    return res?.success !== false;
  };

  const handleAcceptProposal = async (record) => {
    if (record.missing?.length) {
      approveForm.resetFields();
      setApprovingRequest(record);
      return;
    }
    try {
      setBusyRequestId(record.id);
      if (await approveRequest(record)) message.success("Approved. The document was offered to the person.");
      loadData();
    } catch (err) {
      message.error(describeApiError(err, "Could not approve the request"));
    } finally {
      setBusyRequestId(null);
    }
  };

  const submitApproval = async (values) => {
    try {
      setRequestBusy(true);
      if (await approveRequest(approvingRequest, values)) message.success("Approved. The document was offered to the person.");
      setApprovingRequest(null);
      loadData();
    } catch (err) {
      message.error(describeApiError(err, "Could not approve the request"));
    } finally {
      setRequestBusy(false);
    }
  };

  const submitRejection = async ({ reason }) => {
    try {
      setRequestBusy(true);
      await issuerApi.rejectCredentialRequest(rejectingRequest.id, reason);
      message.info("Request rejected. The person has been told.");
      setRejectingRequest(null);
      loadData();
    } catch (err) {
      message.error(describeApiError(err, "Could not reject the request"));
    } finally {
      setRequestBusy(false);
    }
  };

  const handleRejectProposal = (record) => {
    rejectForm.resetFields();
    setRejectingRequest(record);
  };

  const handleDeleteRequest = async (record) => {
    try {
      await issuerApi.deleteCredentialRequest(record.id);
      message.success("Request removed");
      loadData();
    } catch (err) {
      message.error(describeApiError(err, "Could not remove the request"));
    }
  };

  const readyRequests = proposals.filter((p) => !p.missing?.length);

  const handleAcceptAllProposals = async () => {
    setRequestBusy(true);
    let done = 0;
    for (const record of readyRequests) {
      try {
        if (await approveRequest(record)) done += 1;
      } catch {
        // counted below
      }
    }
    setRequestBusy(false);
    if (done === readyRequests.length) message.success(`Approved ${done} request${done === 1 ? "" : "s"}.`);
    else message.warning(`Approved ${done} of ${readyRequests.length}. Open the rest one at a time to see why.`);
    loadData();
  };

  // Live events (new requests, connections, accepted credentials) reload this page
  useEffect(
    () =>
      websocketClient.on("refresh", ({ kinds = [] } = {}) => {
        if (kinds.includes("credential") || kinds.includes("connection")) loadData();
      }),
    [loadData]
  );

  // Connections waiting for a manual accept
  const isPendingConnection = (c) =>
    ["request", "request-received"].includes(String(c?.state || c?.rfc23_state || "").toLowerCase());

  const handleConnectionDecision = async (record, accept) => {
    const connId = record.connection_id || record.id;
    try {
      if (accept) await connectionsApi.acceptRequest(connId);
      else await connectionsApi.rejectRequest(connId);
      message.success(accept ? "Connection accepted" : "Connection request declined");
      loadData();
    } catch (err) {
      message.error(describeApiError(err, accept ? "Could not accept the connection" : "Could not decline the connection"));
    }
  };

  const handleRemoveConnection = async (record) => {
    try {
      await connectionsApi.deleteConnection(record.connection_id || record.id);
      message.success("Connection removed");
      loadData();
    } catch (err) {
      message.error(describeApiError(err, "Could not remove the connection"));
    }
  };

  // Exchanges that stopped half-way
  const [problemExchange, setProblemExchange] = useState(null);
  const [problemForm] = Form.useForm();

  const runExchangeAction = async (key, record) => {
    const credExId = record.cred_ex_id || record.id;
    try {
      if (key === "issue") {
        await issuerApi.issueCredentialRecord(credExId, {});
        message.success("Document issued");
        loadData();
      } else if (key === "offer") {
        await issuerApi.sendCredentialOffer(credExId, {});
        message.success("Document offered to the person");
        loadData();
      } else if (key === "status") {
        const res = await issuerApi.getCredentialRecordRevocationStatus(credExId);
        const d = res?.data || {};
        Modal.info({
          title: "Document status",
          content: (
            <div>
              <p style={{ margin: "8px 0 4px" }}>{d.is_revoked ? "Cancelled" : "Valid"}</p>
              {d.revoked_at && (
                <p style={{ margin: 0, color: "var(--text-secondary)" }}>Cancelled on {new Date(d.revoked_at).toLocaleString()}</p>
              )}
              {!d.revocation_id && <p style={{ margin: 0, color: "var(--text-secondary)" }}>This document cannot be cancelled.</p>}
            </div>
          ),
        });
      } else if (key === "problem") {
        problemForm.resetFields();
        setProblemExchange(record);
      }
    } catch (err) {
      message.error(describeApiError(err, "The action failed"));
    }
  };

  const submitProblem = async ({ description }) => {
    try {
      await issuerApi.reportCredentialProblem(problemExchange.cred_ex_id || problemExchange.id, description);
      message.success("Problem reported. This issuing attempt is closed.");
      setProblemExchange(null);
      loadData();
    } catch (err) {
      message.error(describeApiError(err, "Could not report the problem"));
    }
  };

  // Credential definitions
  const showCredDefStatus = async (credDefId) => {
    try {
      const res = await issuerApi.getCredDefRevocationStatus(credDefId);
      const d = res?.data || {};
      Modal.info({
        title: "Issuing setup",
        content: (
          <Descriptions column={1} size="small" style={{ marginTop: 8 }}>
            <Descriptions.Item label="Documents can be cancelled">{d.support_revocation ? "Yes" : "No"}</Descriptions.Item>
            <Descriptions.Item label="Issued">{d.current_issued_count ?? 0}</Descriptions.Item>
            <Descriptions.Item label="Cancelled">{d.current_revoked_count ?? 0}</Descriptions.Item>
            {d.support_revocation && <Descriptions.Item label="Maximum documents">{d.max_credentials}</Descriptions.Item>}
            {d.is_deprecated && <Descriptions.Item label="Retired">Yes</Descriptions.Item>}
          </Descriptions>
        ),
      });
    } catch (err) {
      message.error(describeApiError(err, "Could not load the status"));
    }
  };

  const retireCredDef = async (credDefId) => {
    try {
      await issuerApi.deprecateCredDef(credDefId);
      message.success("Template retired");
      loadData();
    } catch (err) {
      message.error(describeApiError(err, "The template could not be retired"));
    }
  };

  const proposalColumns = [
    {
      title: "Requested by",
      dataIndex: "holderName",
      key: "holderName",
      width: 220,
      render: (name, record) => {
        const initials = (name || "ID")
          .split(" ")
          .map((n) => n[0])
          .slice(0, 2)
          .join("")
          .toUpperCase();
        return (
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <Avatar style={{ backgroundColor: "var(--primary-light)", color: "var(--primary-color)", fontWeight: 750, fontSize: 11.5, border: "1px solid var(--info-border)", flexShrink: 0 }}>
              {initials}
            </Avatar>
            <div style={{ minWidth: 0 }}>
              <strong style={{ color: "var(--text-primary)", display: "block", fontSize: 13, lineHeight: 1.3 }}>
                {name || "Person"}
              </strong>
              <Tooltip title={record.holderDid}>
                <span style={{ fontSize: 11, color: "var(--text-muted)", fontFamily: "var(--font-mono)", display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 140 }}>
                  {record.holderDid || "—"}
                </span>
              </Tooltip>
            </div>
          </div>
        );
      },
    },
    {
      title: "Document",
      dataIndex: "schemaName",
      key: "schemaName",
      width: 200,
      render: (schema) => (
        <span className="schema-pill-tag">
          <SafetyCertificateOutlined style={{ marginRight: 6, color: "var(--primary-color)" }} />
          {schema || "Digital document"}
        </span>
      ),
    },
    {
      title: "Details provided",
      dataIndex: "attributes",
      key: "attributes",
      width: 270,
      render: (attrs) => {
        const entries = Object.entries(attrs || {});
        if (entries.length === 0) {
          return <span style={{ color: "var(--text-muted)", fontSize: 12 }}>No details provided</span>;
        }
        const [firstKey, firstVal] = entries[0];
        const remainingCount = entries.length - 1;

        const popoverContent = (
          <div style={{ minWidth: 260, maxWidth: 360 }}>
            <div style={{ paddingBottom: 8, marginBottom: 8, borderBottom: "1px solid var(--border-color)", display: "flex", alignItems: "center", gap: 6 }}>
              <FileTextOutlined style={{ color: "var(--primary-color)" }} />
              <strong style={{ fontSize: 13, color: "var(--text-primary)" }}>Proposed Claims Payload ({entries.length})</strong>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {entries.map(([k, v]) => (
                <div key={k} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12, padding: "3px 0", borderBottom: "1px dashed var(--border-color)" }}>
                  <span style={{ color: "var(--text-muted)", fontWeight: 500 }}>{k}</span>
                  <span style={{ fontWeight: 600, color: "var(--text-primary)", fontFamily: "var(--font-mono)" }}>{String(v)}</span>
                </div>
              ))}
            </div>
          </div>
        );

        return (
          <div className="claims-compact-cell">
            <Popover content={popoverContent} trigger="hover" placement="right">
              <span className="claims-preview-pill" title="Hover to see all details">
                <span className="claims-preview-key">{firstKey}:</span>
                <span className="claims-preview-val">{String(firstVal)}</span>
                {remainingCount > 0 && (
                  <span className="claims-more-counter">+{remainingCount} more</span>
                )}
              </span>
            </Popover>
          </div>
        );
      },
    },
    {
      title: "Status",
      key: "missing",
      width: 240,
      render: (_, record) => {
        const text = record.missing?.length ? `You must fill in: ${record.missing.join(", ")}` : "Ready to issue";
        return (
          <Tooltip title={text}>
            <div className="proposal-comment-cell">
              <CommentOutlined style={{ color: "var(--text-muted)", marginRight: 6, flexShrink: 0 }} />
              <span className="proposal-comment-text">{text}</span>
            </div>
          </Tooltip>
        );
      },
    },
    {
      title: "Received",
      dataIndex: "createdAt",
      key: "createdAt",
      width: 110,
      render: (date, record) => {
        const d = date || record.created_at;
        return (
          <span style={{ fontSize: 12, color: "var(--text-secondary)", fontWeight: 500 }}>
            {d ? new Date(d).toLocaleDateString() : "Recent"}
          </span>
        );
      },
    },
    {
      title: "Actions",
      key: "actions",
      width: 280,
      align: "right",
      render: (_, record) => (
        <Space size="small">
          <Button
            size="small"
            type="primary"
            icon={<CheckCircleOutlined />}
            className="btn-accept-proposal"
            loading={busyRequestId === record.id}
            onClick={() => handleAcceptProposal(record)}
          >
            {record.missing?.length ? "Fill in & approve" : "Approve"}
          </Button>
          <Button size="small" className="btn-reject-proposal" onClick={() => handleRejectProposal(record)}>
            Reject
          </Button>
          <Popconfirm
            title="Remove this request?"
            description="The person is not told. Use Reject to tell them."
            okText="Remove"
            okButtonProps={{ danger: true }}
            onConfirm={() => handleDeleteRequest(record)}
          >
            <Button size="small" type="text" danger icon={<DeleteOutlined />} aria-label="Remove request" />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  const safeActivities = Array.isArray(activities) ? activities : [];
  const safeSchemas = Array.isArray(schemas) ? schemas : [];

  // Search every column a person can read: reference, document, who it went to, status.
  // (It used to check only the first of DID / name, so names never matched.)
  const searchText = searchFilter.trim().toLowerCase();
  const filteredActivities = searchText
    ? safeActivities.filter((a) =>
        [
          a?.id, a?.cred_ex_id, a?.credExId,
          a?.credentialDefinition, a?.credentialDefinitionId, a?.raw?.schema_name, a?.raw?.display_title,
          a?.holderName, a?.holderDid, a?.raw?.holder_name, a?.raw?.holder_username, a?.raw?.holder_did,
          a?.displayStatus,
        ]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(searchText))
      )
    : safeActivities;

  const activeCredDefSchema = safeSchemas.find(
    (s) =>
      s?.id === selectedCredDefForIssue?.schemaId ||
      s?.schema_id === selectedCredDefForIssue?.schemaId ||
      (selectedCredDefForIssue?.seqNo && String(s?.seqNo) === String(selectedCredDefForIssue.seqNo)) ||
      (selectedCredDefForIssue?.id && s?.seqNo && selectedCredDefForIssue.id.includes(`:${s.seqNo}:`))
  );
  const currentAttributesForIssue =
    selectedCredDefForIssue?.attributes && selectedCredDefForIssue.attributes.length > 0
      ? selectedCredDefForIssue.attributes
      : activeCredDefSchema?.attributes && activeCredDefSchema.attributes.length > 0
        ? activeCredDefSchema.attributes
        : [];

  // Activity columns
  const activityColumns = [
    {
      title: "Reference",
      dataIndex: "id",
      key: "id",
      width: 170,
      render: (text) => (
        <span className="mono-badge" style={{ whiteSpace: "nowrap", display: "inline-block" }}>
          {text}
        </span>
      ),
    },
    {
      title: "Document",
      dataIndex: "credentialDefinitionId",
      key: "credentialDefinitionId",
      width: 240,
      render: (id, record) => {
        const found = credDefs.find(
          (d) =>
            d.id === id ||
            d.cred_def_id === id ||
            (record?.schemaName && d.schemaName?.toLowerCase() === record.schemaName?.toLowerCase()) ||
            (record?.schemaId && (d.schemaId === record.schemaId || d.id?.includes(`:${record.schemaId}:`)))
        );
        const schemaName =
          found?.schemaName ||
          (record?.schemaName && record.schemaName !== "Verifiable Credential" ? record.schemaName : null) ||
          (record?.schema_name && record.schema_name !== "Verifiable Credential" ? record.schema_name : null) ||
          found?.tag ||
          (id && id !== "N/A" ? id : "Digital document");

        const displayDefId = (id && id !== "N/A" ? id : found?.id) || "";

        return (
          <div style={{ maxWidth: 240 }}>
            <span style={{ fontWeight: 600, color: "var(--text-primary)", display: "block", wordBreak: "break-word" }}>
              {schemaName}
            </span>
            {displayDefId && displayDefId !== schemaName && (
              <span className="mono-subtext" style={{ fontSize: 11, display: "block" }}>
                {displayDefId.length > 28 ? `${displayDefId.slice(0, 16)}...${displayDefId.slice(-8)}` : displayDefId}
              </span>
            )}
          </div>
        );
      },
    },
    {
      title: "Issued to",
      dataIndex: "holderDid",
      key: "holderDid",
      width: 200,
      render: (didField, record) => {
        // Records come in camelCase or snake_case. Compare only real values: comparing two missing
        // ids (undefined === undefined) matched the first connection, the ledger endorser ("cdac").
        const did = didField || record?.holder_did || null;
        const recConnId = record?.connection_id || record?.connectionId || null;
        const matchingConn = connections.find((c) => {
          if (c.is_endorser) return false;
          const cId = c.connection_id || c.id;
          if (recConnId) return Boolean(cId) && cId === recConnId;
          return Boolean(did) && c.their_did === did;
        });
        // The backend already names the holder (their profile name); the connection label is a fallback.
        const label =
          record?.holderName || record?.holder_name || record?.display_name ||
          matchingConn?.their_label || matchingConn?.alias;
        return (
          <div>
            {label && label !== "Connected Holder" && label !== "Edge Holder" && (
              <span style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)", display: "block" }}>
                {label}
              </span>
            )}
            <Tooltip title={did}>
              <span className="mono-subtext" style={{ whiteSpace: "nowrap" }}>
                {did ? `${did.slice(0, 16)}...${did.slice(-4)}` : "—"}
              </span>
            </Tooltip>
          </div>
        );
      },
    },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      width: 140,
      render: (status, record) => {
        const rawState = String(
          record?.raw?.state ||
          record?.state ||
          record?.raw?.display_status ||
          record?.displayStatus ||
          status ||
          ""
        ).toLowerCase().replace(/_/g, "-");

        const errorMsg =
          record?.errorMsg ||
          record?.error_msg ||
          record?.raw?.error_msg ||
          record?.raw?.cred_ex_record?.error_msg;

        const isRevoked =
          record?.revocationStatus === "revoked" ||
          record?.revoked ||
          rawState === "deleted" ||
          rawState === "revoked";

        const isRejected =
          status === "rejected" ||
          status === "abandoned" ||
          rawState === "abandoned" ||
          rawState === "rejected" ||
          rawState === "declined" ||
          rawState === "cancelled" ||
          rawState === "canceled" ||
          rawState === "failed" ||
          rawState.includes("abandon") ||
          rawState.includes("reject") ||
          Boolean(errorMsg);

        const isAccepted =
          status === "accepted" ||
          status === "issued" ||
          [
            "credential-acked",
            "credential-issued",
            "credential-received",
            "done",
            "issued",
            "stored",
            "accepted",
          ].includes(rawState);

        if (isRevoked) {
          return <StatusTag tone="bad" label="Cancelled" />;
        }

        if (isRejected) {
          const reasonText = errorMsg
            ? errorMsg.replace(/^issuance-abandoned:\s*/i, "")
            : "The person declined the document";
          return (
            <StatusTag tone="neutral" label="Declined" title={`Declined: ${reasonText}`} />
          );
        }

        if (isAccepted) {
          return <StatusTag tone="ok" label="Issued" />;
        }

        return <StatusTag tone="warn" label="Waiting for the person" />;
      },
    },
    {
      title: "Issued on",
      dataIndex: "issuedAt",
      key: "issuedAt",
      width: 120,
      render: (val) => (
        <span style={{ whiteSpace: "nowrap" }}>
          {val ? new Date(val).toLocaleDateString() : "—"}
        </span>
      ),
    },
    {
      title: "Actions",
      key: "actions",
      width: 190,
      align: "right",
      render: (_, record) => {
        const rawState = String(
          record?.raw?.state ||
          record?.state ||
          record?.raw?.display_status ||
          record?.displayStatus ||
          record?.status ||
          ""
        ).toLowerCase().replace(/_/g, "-");

        const errorMsg =
          record?.errorMsg ||
          record?.error_msg ||
          record?.raw?.error_msg ||
          record?.raw?.cred_ex_record?.error_msg;

        const isRevoked =
          record?.revocationStatus === "revoked" ||
          record?.revoked ||
          rawState === "deleted" ||
          rawState === "revoked";

        const isRejected =
          record?.status === "rejected" ||
          record?.status === "abandoned" ||
          rawState === "abandoned" ||
          rawState === "rejected" ||
          rawState === "declined" ||
          rawState.includes("abandon") ||
          rawState.includes("reject") ||
          Boolean(errorMsg);

        const isAccepted =
          record?.status === "accepted" ||
          record?.status === "issued" ||
          [
            "credential-acked",
            "credential-issued",
            "credential-received",
            "done",
            "issued",
            "stored",
            "accepted",
          ].includes(rawState);

        return (
          <Space size="small" style={{ whiteSpace: "nowrap" }}>
            <Button
              size="small"
              icon={<EyeOutlined />}
              onClick={() => setSelectedCredentialForView(record)}
            >
              Details
            </Button>
            {!isRevoked && !isRejected && isAccepted && (
              <Button
                size="small"
                danger
                icon={<CloseCircleOutlined />}
                onClick={() => handleOpenRevokeModal(record)}
              >
                Cancel document
              </Button>
            )}
            {(() => {
              const items = [
                rawState === "request-received" && { key: "issue", label: "Issue now" },
                rawState === "proposal-received" && { key: "offer", label: "Send offer" },
                isAccepted && !isRejected && { key: "status", label: "Check status" },
                !isAccepted &&
                  !isRevoked &&
                  !isRejected &&
                  !["abandoned", "declined", "deleted"].includes(rawState) && {
                    key: "problem",
                    label: "Stop and report a problem",
                    danger: true,
                  },
              ].filter(Boolean);
              return (
                items.length > 0 && (
                  <Dropdown menu={{ items, onClick: ({ key }) => runExchangeAction(key, record) }} trigger={["click"]}>
                    <Button size="small">More</Button>
                  </Dropdown>
                )
              );
            })()}
            <Popconfirm
              title="Delete this record?"
              description="This only removes it from your list. A document already issued stays valid."
              onConfirm={() => handleDeleteActivity(record.id)}
              okText="Delete"
              cancelText="No"
            >
              <Button size="small" type="text" danger icon={<DeleteOutlined />} />
            </Popconfirm>
          </Space>
        );
      },
    },
  ];

  const schemaColumns = [
    { title: "Name", dataIndex: "name", key: "name", render: (text) => <strong>{text}</strong> },
    { title: "Version", dataIndex: "version", key: "version", render: (v) => <Tag color="blue">{v || "1.0"}</Tag> },
    {
      title: "Details",
      dataIndex: "attributes",
      key: "attributes",
      render: (attrs) => (
        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
          {attrs?.map((a) => (
            <Tag key={a}>{a}</Tag>
          ))}
        </div>
      ),
    },
    {
      title: "Issuing setup",
      dataIndex: "credentialDefinitionId",
      key: "credentialDefinitionId",
      render: (val, record) => {
        let schemaToCredDefMap = {};
        try {
          schemaToCredDefMap = JSON.parse(localStorage.getItem("ssi_schema_to_cred_def_map") || "{}");
        } catch {}

        const myMatching = myCredDefs.find(
          (cd) =>
            cd.schemaId === record.id ||
            cd.schema_id === record.id ||
            schemaToCredDefMap[record.id] === cd.id ||
            schemaToCredDefMap[cd.id] === record.id ||
            (record.seqNo && String(cd.seqNo) === String(record.seqNo)) ||
            (cd.id && record.seqNo && cd.id.includes(`:${record.seqNo}:`)) ||
            (record.name && cd.schemaName && cd.schemaName.toLowerCase() === record.name.toLowerCase()) ||
            (record.attributes && cd.attributes && record.attributes.length > 0 && cd.attributes.length > 0 && record.attributes.every((a) => cd.attributes.includes(a)))
        );

        const cdId =
          val ||
          record.credentialDefinitionId ||
          record.credDefId ||
          record.cred_def_id ||
          schemaToCredDefMap[record.id] ||
          schemaToCredDefMap[record.schema_id] ||
          (record.name ? schemaToCredDefMap[`name_${record.name.toLowerCase()}`] : null) ||
          myMatching?.credentialDefinitionId ||
          myMatching?.id ||
          myMatching?.cred_def_id;

        if (cdId) {
          return (
            <Tooltip title={cdId}>
              <Tag style={{ fontFamily: "var(--font-mono)", maxWidth: 180, overflow: "hidden", textOverflow: "ellipsis" }}>
                {cdId}
              </Tag>
            </Tooltip>
          );
        }
        return (
          <Button
            size="small"
            type="primary"
            ghost
            loading={publishingCredDefSchemaId === record.id}
            onClick={() => handlePublishCredDefForSchema(record)}
            style={{ fontSize: 11 }}
          >
            Set up issuing
          </Button>
        );
      },
    },
    {
      title: "Action",
      key: "action",
      render: (_, record) => {
        let schemaToCredDefMap = {};
        try {
          schemaToCredDefMap = JSON.parse(localStorage.getItem("ssi_schema_to_cred_def_map") || "{}");
        } catch {}

        const myMatching = myCredDefs.find(
          (cd) =>
            cd.schemaId === record.id ||
            cd.schema_id === record.id ||
            schemaToCredDefMap[record.id] === cd.id ||
            schemaToCredDefMap[cd.id] === record.id ||
            (record.seqNo && String(cd.seqNo) === String(record.seqNo)) ||
            (cd.id && record.seqNo && cd.id.includes(`:${record.seqNo}:`)) ||
            (record.name && cd.schemaName && cd.schemaName.toLowerCase() === record.name.toLowerCase()) ||
            (record.attributes && cd.attributes && record.attributes.length > 0 && cd.attributes.length > 0 && record.attributes.every((a) => cd.attributes.includes(a)))
        );

        const cdId =
          record.credentialDefinitionId ||
          record.credDefId ||
          record.cred_def_id ||
          schemaToCredDefMap[record.id] ||
          schemaToCredDefMap[record.schema_id] ||
          (record.name ? schemaToCredDefMap[`name_${record.name.toLowerCase()}`] : null) ||
          myMatching?.credentialDefinitionId ||
          myMatching?.id ||
          myMatching?.cred_def_id;

        const hasCredDef = Boolean(cdId);

        return (
          <Space>
            <Button size="small" icon={<EyeOutlined />} onClick={() => setSelectedSchemaForView(record)}>
              View
            </Button>
            {!hasCredDef && (
              <Button
                size="small"
                type="primary"
                loading={publishingCredDefSchemaId === record.id}
                onClick={() => handlePublishCredDefForSchema(record)}
              >
                Set up issuing
              </Button>
            )}
            {hasCredDef && (
              <Dropdown
                trigger={["click"]}
                menu={{
                  items: [
                    { key: "status", label: "Issuing status" },
                    { key: "retire", label: "Retire template", danger: true },
                  ],
                  onClick: ({ key }) => {
                    if (key === "status") showCredDefStatus(cdId);
                    else
                      Modal.confirm({
                        title: "Retire this template?",
                        content:
                          "It can no longer be used for new requests or QR codes. Documents already issued stay valid. This cannot be undone here.",
                        okText: "Retire",
                        okButtonProps: { danger: true },
                        onOk: () => retireCredDef(cdId),
                      });
                  },
                }}
              >
                <Button size="small">More</Button>
              </Dropdown>
            )}
          </Space>
        );
      },
    },
  ];

  const connectionColumns = [
    {
      title: "Name",
      dataIndex: "their_label",
      key: "their_label",
      render: (t, r) => (
        <Space size={6} wrap>
          <strong>{t || r.holderName || "Connected person"}</strong>
          {r.is_endorser && (
            <Tooltip title="Your connection to the ledger endorser. Document templates and revocation lists are published through it.">
              <Tag color="blue">Ledger endorser · Default</Tag>
            </Tooltip>
          )}
        </Space>
      ),
    },
    {
      title: "ID address",
      dataIndex: "their_did",
      key: "their_did",
      render: (d, r) => (
        <Tooltip title={d || r.holderDid}>
          <span className="mono-subtext">
            {(d || r.holderDid) ? `${(d || r.holderDid).slice(0, 20)}...` : "—"}
          </span>
        </Tooltip>
      ),
    },
    {
      title: "Status",
      dataIndex: "state",
      key: "state",
      render: (s) => (
        <Tag color={s === "active" || s === "completed" ? "green" : "gold"}>
          {(s || "active").toUpperCase()}
        </Tag>
      ),
    },
    {
      title: "",
      key: "actions",
      align: "right",
      width: 220,
      render: (_, record) => record.is_endorser ? (
        // The endorser connection is needed for every ledger write; the backend refuses to remove it.
        <Tooltip title="This connection is needed to publish to the ledger, so it cannot be removed.">
          <Tag>Can't be removed</Tag>
        </Tooltip>
      ) : (
        <Space size="small">
          {isPendingConnection(record) && (
            <>
              <Button size="small" type="primary" onClick={() => handleConnectionDecision(record, true)}>
                Accept
              </Button>
              <Popconfirm
                title="Decline this connection request?"
                okText="Decline"
                okButtonProps={{ danger: true }}
                onConfirm={() => handleConnectionDecision(record, false)}
              >
                <Button size="small">Decline</Button>
              </Popconfirm>
            </>
          )}
          <Popconfirm
            title="Remove this connection?"
            description="You cannot issue to this person again until they reconnect."
            okText="Remove"
            okButtonProps={{ danger: true }}
            onConfirm={() => handleRemoveConnection(record)}
          >
            <Button size="small" type="text" danger icon={<DeleteOutlined />} aria-label="Remove connection" />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  const tabTitles = {
    dashboard: pageTitle("issuer", "Overview"),
    schemas: pageTitle("issuer", "Document templates"),
    connections: pageTitle("issuer", "Connections"),
    issuance: pageTitle("issuer", "Issued documents"),
  };

  const didBadgeAction = (
    <div
      onClick={handleCopyDID}
      title={currentIssuerDID ? `Your organization's digital identity address (${currentIssuerDID}). Click to copy it.` : "Your organization gets a digital identity address once an administrator approves it."}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        padding: "4px 12px",
        borderRadius: 8,
        background: currentIssuerDID ? "var(--surface-2)" : "var(--warning-bg)",
        border: currentIssuerDID ? "1px solid var(--border-color)" : "1px solid #F59E0B",
        fontSize: 12,
        fontWeight: 600,
        color: currentIssuerDID ? "var(--text-primary)" : "var(--warning-color)",
        cursor: currentIssuerDID ? "pointer" : "default",
        transition: "all 0.2s ease",
      }}
    >
      <SafetyCertificateOutlined style={{ color: currentIssuerDID ? "var(--primary-color)" : "var(--warning-color)" }} />
      <span>
        {currentIssuerDID
          ? `ID address: ${currentIssuerDID.length > 22 ? `${currentIssuerDID.slice(0, 19)}...` : currentIssuerDID}`
          : "ID address: waiting for approval"}
      </span>
      {currentIssuerDID && <CopyOutlined style={{ fontSize: 11, color: "var(--text-muted)" }} />}
    </div>
  );

  return (
    <DashboardLayout title={tabTitles[activeTab] || PORTAL_NAMES.issuer} role="issuer" actions={didBadgeAction}>
      <div className="issuer-dashboard animate-in">
        {/* ========================================================= */}
        {/* TAB: OVERVIEW (Dashboard Overview)                        */}
        {/* ========================================================= */}
        {activeTab === "dashboard" && (
          <>
            {/* 4 Stat Cards Row (Overview Only) */}
            <div className="kpi-stats-row">
              <StatCard
                title="DOCUMENTS ISSUED"
                value={
                  dashboardStats?.totalIssuances ??
                  dashboardStats?.total_issuances ??
                  activities.length
                }
                label="All time"
                accent={{
                  color: "var(--primary-color)",
                  bg: "var(--primary-light)",

                  icon: <AuditOutlined />,
                }}
              />
              <StatCard
                title="DOCUMENT TEMPLATES"
                value={myAuthoredSchemas.length}
                label="Ready to use"
                accent={{
                  color: "var(--primary-color)",
                  bg: "var(--primary-light)",

                  icon: <FileTextOutlined />,
                }}
              />
              <StatCard
                title="VALID DOCUMENTS"
                value={
                  dashboardStats?.activeCredentials ??
                  dashboardStats?.active_credentials ??
                  activities.filter((a) => !a.revoked && a.revocationStatus !== "revoked").length
                }
                label="Not cancelled"
                accent={{
                  color: "var(--primary-color)",
                  bg: "var(--primary-light)",

                  icon: <CheckCircleOutlined />,
                }}
              />
              <StatCard
                title="CONNECTED PEOPLE"
                value={
                  dashboardStats?.connectedHolders ??
                  dashboardStats?.connected_holders ??
                  connections.length
                }
                label="Active connections"
                accent={{
                  color: "var(--primary-color)",
                  bg: "var(--primary-light)",

                  icon: <TeamOutlined />,
                }}
              />
            </div>

            {/* Unprovisioned Tenant Sub-Wallet Alert */}
            {!isWalletProvisioned && (
              <div
                style={{
                  background: "var(--warning-bg)",
                  border: "1px solid var(--warning-border)",
                  borderRadius: 8,
                  padding: "16px 20px",
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 14,
                }}
              >
                <InfoCircleOutlined style={{ color: "var(--warning-text)", fontSize: 22, marginTop: 2 }} />
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 700, fontSize: 14, color: "var(--warning-text)", marginBottom: 4 }}>
                    Your account is still being set up
                  </div>
                  <div style={{ fontSize: 13, color: "var(--warning-color)", lineHeight: 1.6 }}>
                    Your organization does not have a digital identity address yet, so it cannot issue documents.
                    An administrator needs to finish setting up your account. Contact your administrator if this takes long.
                  </div>
                </div>
              </div>
            )}

            {/* Issuer Identity Bar */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "12px 18px",
                background: "var(--surface-1)",
                border: "1px solid var(--border-color)",
                borderRadius: 8,
                fontSize: 13,
                flexWrap: "wrap",
                gap: 10,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <SafetyCertificateOutlined style={{ color: currentIssuerDID ? "var(--primary-color)" : "var(--warning-color)", fontSize: 18 }} />
                <div>
                  <span style={{ fontSize: 11, textTransform: "uppercase", fontWeight: 700, color: "var(--text-muted)", letterSpacing: "0.5px" }}>
                    Organization ID address:
                  </span>{" "}
                  {currentIssuerDID ? (
                    <code style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)" }}>{currentIssuerDID}</code>
                  ) : (
                    <Tag color="warning" style={{ fontWeight: 700 }}>Waiting for setup</Tag>
                  )}
                </div>
              </div>
              <Button size="small" icon={<CopyOutlined />} onClick={handleCopyDID} disabled={!currentIssuerDID}>
                Copy
              </Button>
            </div>

            {/* Issuing activity over the last 14 days, from your own records */}
            <div className="content-card">
              <div className="chart-card-head">
                <h3>Documents issued, last 14 days</h3>
                <span>{activities.length} recent records</span>
              </div>
              <BarChart
                data={countByDay(activities, 14, ["issuedAt", "created_at", "createdAt", "updated_at"])}
                height={190}
                label="Documents issued per day"
                valueLabel="documents"
                emptyText="No documents issued in the last 14 days."
              />
            </div>

            {/* Recent Issuances */}
            <div className="content-card animate-in-d2">
              <div className="issuance-subtab-toolbar" style={{ borderBottom: "none", paddingBottom: 0, marginBottom: 16 }}>
                <div>
                  <h2 className="issuance-subtab-title" style={{ fontSize: 18 }}>Recently issued</h2>
                  <p className="issuance-subtab-desc">
                    The latest documents your organization issued
                  </p>
                </div>
                <Button type="link" onClick={() => navigate("/issuer-issuance")} style={{ fontWeight: 600, color: "var(--primary-color)" }}>
                  View Full History & Audit Log <ArrowRightOutlined />
                </Button>
              </div>
              <Table
                dataSource={safeActivities.slice(0, 3)}
                columns={activityColumns}
                rowKey="id"
                loading={loading}
                pagination={false}
                className="issuance-table"
                scroll={{ x: 1050 }}
              />
            </div>

            {/* 5-Step Verifiable Credential Lifecycle */}
            <div className="about-issuer-container animate-in-d2">
              <div className="about-header" style={{ borderBottom: "none", paddingBottom: 0 }}>
                <span className="about-header-badge">
                  <InfoCircleOutlined /> Workflow Guide
                </span>
                <h2>How issuing works</h2>
                <p>
                  The five steps from creating a document to managing it.
                </p>
              </div>

              <div className="lifecycle-steps-grid">
                <div className="lifecycle-step">
                  <div className="lifecycle-step-header">
                    <span className="lifecycle-step-num">STEP 01</span>
                    <div className="lifecycle-step-icon">
                      <FileTextOutlined />
                    </div>
                  </div>
                  <h5>Create a template</h5>
                  <p>Choose the details the document will hold, such as name, ID number or course.</p>
                </div>

                <div className="lifecycle-step">
                  <div className="lifecycle-step-header">
                    <span className="lifecycle-step-num">STEP 02</span>
                    <div className="lifecycle-step-icon">
                      <KeyOutlined />
                    </div>
                  </div>
                  <h5>Set up issuing</h5>
                  <p>Create the keys used to sign documents, and choose whether they can be cancelled.</p>
                </div>

                <div className="lifecycle-step">
                  <div className="lifecycle-step-header">
                    <span className="lifecycle-step-num">STEP 03</span>
                    <div className="lifecycle-step-icon">
                      <LinkOutlined />
                    </div>
                  </div>
                  <h5>Connect with the person</h5>
                  <p>The person scans your QR code with their digital identity wallet.</p>
                </div>

                <div className="lifecycle-step">
                  <div className="lifecycle-step-header">
                    <span className="lifecycle-step-num">STEP 04</span>
                    <div className="lifecycle-step-icon">
                      <SendOutlined />
                    </div>
                  </div>
                  <h5>Issue the document</h5>
                  <p>Fill in the details and send the signed document to the person.</p>
                </div>

                <div className="lifecycle-step">
                  <div className="lifecycle-step-header">
                    <span className="lifecycle-step-num">STEP 05</span>
                    <div className="lifecycle-step-icon">
                      <SafetyCertificateOutlined />
                    </div>
                  </div>
                  <h5>Manage documents</h5>
                  <p>See what you issued and cancel a document if it is no longer valid.</p>
                </div>
              </div>
            </div>
          </>
        )}

        {/* ========================================================= */}
        {/* 2. TAB: SCHEMAS & TEMPLATES                              */}
        {/* ========================================================= */}
        {activeTab === "schemas" && (
          <div className="content-card animate-in-d1">
            <div className="issuance-subtab-toolbar">
              <div>
                <h2 className="issuance-subtab-title" style={{ fontSize: 18 }}>Document templates</h2>
                <p className="issuance-subtab-desc">
                  The kinds of documents your organization can issue
                </p>
              </div>
              <Button type="primary" icon={<PlusOutlined />} onClick={handleOpenCreateSchemaModal} style={{ background: "var(--primary-dark)", borderColor: "var(--primary-color)", borderRadius: 8, fontWeight: 600 }}>
                New template
              </Button>
            </div>

            {myAuthoredSchemas.length === 0 ? (
              <div style={{
                textAlign: "center",
                padding: "48px 24px",
                background: "var(--surface-hover)",
                borderRadius: 8,
                border: "1px dashed var(--border-hover)",
                margin: "12px 0 20px",
              }}>
                <SafetyCertificateOutlined style={{ fontSize: 48, color: "var(--text-muted)", marginBottom: 14 }} />
                <h3 style={{ fontSize: 17, fontWeight: 700, color: "var(--text-primary)", marginBottom: 6 }}>
                  No templates yet
                </h3>
                <p style={{ color: "var(--text-muted)", maxWidth: 520, margin: "0 auto 20px", fontSize: 13.5, lineHeight: 1.6 }}>
                  Create a template for each kind of document you issue, such as a degree certificate or employee ID.
                </p>
                <Button
                  type="primary"
                  icon={<PlusOutlined />}
                  onClick={handleOpenCreateSchemaModal}
                  size="middle"
                  style={{ background: "var(--primary-color)", borderColor: "var(--primary-color)", fontWeight: 600, borderRadius: 8 }}
                >
                  Create your first template
                </Button>
              </div>
            ) : (
              <Table
                dataSource={myAuthoredSchemas}
                columns={schemaColumns}
                rowKey="id"
                loading={loading}
                pagination={false}
                className="issuance-table"
                scroll={{ x: 900 }}
              />
            )}
          </div>
        )}

        {/* ========================================================= */}
        {/* 6. TAB: CONNECTIONS                                       */}
        {/* ========================================================= */}
        {activeTab === "connections" && (
          <div className="content-card animate-in-d1">
            <div className="issuance-subtab-toolbar">
              <div>
                <h2 className="issuance-subtab-title" style={{ fontSize: 18 }}>Connected people</h2>
                <p className="issuance-subtab-desc">
                  People who connected their digital identity wallet to your organization
                </p>
              </div>
              <Button type="primary" icon={<LinkOutlined />} onClick={() => setIsConnectionModalOpen(true)} style={{ background: "var(--primary-dark)", borderColor: "var(--primary-color)", borderRadius: 8, fontWeight: 600 }}>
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
            />
            <CredentialOfferQr credDefs={myCredDefs} schemas={schemas} />
          </div>
        )}

        {/* ========================================================= */}
        {/* 4. TAB: ISSUANCE HISTORY & CREDENTIAL REQUESTS QUEUE      */}
        {/* ========================================================= */}
        {activeTab === "issuance" && (
          <div className="content-card issuance-card animate-in-d1">
            <Tabs
              activeKey={issuanceSubTab}
              onChange={setIssuanceSubTab}
              className="issuance-tabs"
              items={[
                {
                  key: "history",
                  label: (
                    <span className="issuance-tab-label">
                      <ClockCircleOutlined style={{ color: issuanceSubTab === "history" ? "var(--primary-color)" : undefined }} />
                      <span>Issued documents</span>
                      <span className="tab-counter-badge audit-badge">
                        {activities.length}
                      </span>
                    </span>
                  ),
                  children: (
                    <div className="issuance-tab-content">
                      <div className="issuance-subtab-toolbar">
                        <div>
                          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                            <h3 className="issuance-subtab-title">Issued documents</h3>
                            <span className="tab-counter-badge audit-badge">{activities.length} Records</span>
                          </div>
                          <p className="issuance-subtab-desc">
                            Every document your organization issued, and whether it is still valid
                          </p>
                        </div>
                        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                          <Input
                            prefix={<SearchOutlined style={{ color: "var(--text-muted)" }} />}
                            placeholder="Search by reference, document or person"
                            value={searchFilter}
                            onChange={(e) => setSearchFilter(e.target.value)}
                            style={{ width: 250, borderRadius: 8 }}
                            allowClear
                          />
                          {/* Off until the batch form collects each person's details: it sent empty
                              ones in a shape the backend ignores, so nothing was ever issued. */}
                          <Tooltip title="Coming soon. Issue one at a time for now.">
                            <Button icon={<DeploymentUnitOutlined />} disabled>
                              Issue to many
                            </Button>
                          </Tooltip>
                          <Button
                            icon={<SafetyCertificateOutlined />}
                            onClick={() => setIsRevocationModalOpen(true)}
                          >
                            Cancellation lists
                          </Button>
                          <Button
                            type="primary"
                            icon={<PlusOutlined />}
                            onClick={handleOpenIssueModal}
                            style={{ background: "var(--primary-dark)", borderColor: "var(--primary-color)", borderRadius: 8, fontWeight: 600 }}
                          >
                            Issue document
                          </Button>
                        </div>
                      </div>
                      <Table
                        dataSource={filteredActivities}
                        columns={activityColumns}
                        rowKey="id"
                        loading={loading}
                        pagination={{ pageSize: 8, showSizeChanger: true }}
                        className="issuance-table"
                        scroll={{ x: 1050 }}
                      />
                    </div>
                  ),
                },
                {
                  key: "requests",
                  label: (
                    <span className="issuance-tab-label">
                      <InboxOutlined style={{ color: proposals.length > 0 ? "var(--warning-color)" : "inherit" }} />
                      <span>Requests</span>
                      {proposals.length > 0 ? (
                        <span className="tab-counter-badge queue-badge">{proposals.length}</span>
                      ) : (
                        <span className="tab-counter-badge empty-badge">0</span>
                      )}
                    </span>
                  ),
                  children: (
                    <div className="issuance-tab-content">
                      <div className="issuance-subtab-toolbar">
                        <div>
                          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                            <h3 className="issuance-subtab-title">Document requests</h3>
                            {proposals.length > 0 && (
                              <span className="tab-counter-badge queue-badge">{proposals.length} Pending</span>
                            )}
                          </div>
                          <p className="issuance-subtab-desc">
                            People asking for a document. Each one waits for your approval.
                          </p>
                        </div>
                        {readyRequests.length > 1 && (
                          <Popconfirm
                            title={`Approve ${readyRequests.length} requests?`}
                            description="Each person is offered their document. Requests with missing details are left for you to fill in."
                            okText="Approve all"
                            onConfirm={handleAcceptAllProposals}
                          >
                            <Button type="primary" icon={<CheckCircleFilled />} className="btn-accept-all" loading={requestBusy}>
                              Approve all ready ({readyRequests.length})
                            </Button>
                          </Popconfirm>
                        )}
                      </div>
                      {proposals.length === 0 ? (
                        <div style={{ textAlign: "center", padding: "48px 20px" }}>
                          <InboxOutlined style={{ fontSize: 44, color: "var(--text-muted)", marginBottom: 12 }} />
                          <h4 style={{ margin: "0 0 6px", color: "var(--text-primary)" }}>No requests waiting</h4>
                          <p style={{ color: "var(--text-secondary)", fontSize: 13, margin: 0 }}>
                            New requests appear here as they arrive.
                          </p>
                        </div>
                      ) : (
                        <Table
                          dataSource={proposals}
                          columns={proposalColumns}
                          rowKey="id"
                          pagination={{ pageSize: 6, showSizeChanger: true }}
                          className="issuance-table"
                          scroll={{ x: 1150 }}
                        />
                      )}
                    </div>
                  ),
                },
              ]}
            />
          </div>
        )}

        {/* ========================================================= */}
        {/* MODALS (Available across the portal)                     */}
        {/* ========================================================= */}

        {/* Dynamic Issue Credential Modal */}
        <Modal
          title={
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <SendOutlined style={{ color: "var(--primary-color)" }} />
              <span>Issue a document</span>
            </div>
          }
          open={isIssueModalOpen}
          onCancel={() => setIsIssueModalOpen(false)}
          maskClosable={true}
          keyboard={true}
          footer={null}
          width={650}
          destroyOnHidden
        >
          {credDefs.length === 0 && (
            <Alert
              type="warning"
              showIcon
              message="No template is ready for issuing"
              description={
                <span>
                  Before you can issue, set up issuing for a template on the{" "}
                  <a
                    onClick={() => {
                      setIsIssueModalOpen(false);
                      navigate("/issuer-schemas");
                    }}
                    style={{ fontWeight: 600, textDecoration: "underline" }}
                  >
                    Document templates page
                  </a>{" "}
                  using <strong>Set up issuing</strong>.
                </span>
              }
              style={{ marginBottom: 16 }}
            />
          )}

          {connections.length === 0 && (
            <Alert
              type="info"
              showIcon
              message="No one is connected yet"
              description="Someone needs to connect their digital identity wallet before you can issue to them. Share a QR code from the Connections page."
              style={{ marginBottom: 16 }}
            />
          )}

          {myCredDefs.length === 0 && (
            <Alert
              type="warning"
              showIcon
              message="No template is ready for issuing"
              description={
                <span>
                  Create a template and set up issuing first.{" "}
                  <a
                    onClick={() => {
                      setIsIssueModalOpen(false);
                      handleOpenCreateSchemaModal();
                    }}
                    style={{ fontWeight: 600, textDecoration: "underline", color: "var(--primary-color)" }}
                  >
                    Create a template now
                  </a>
                </span>
              }
              style={{ marginBottom: 16 }}
            />
          )}

          <Form
            form={issueForm}
            layout="vertical"
            onFinish={handleIssueCredential}
            initialValues={{
              credentialDefinitionId: selectedCredDefForIssue?.id || myCredDefs[0]?.id || "",
              holderDid: recipientConnections[0]?.connection_id || recipientConnections[0]?.their_did || "",
            }}
            style={{ marginTop: 16 }}
          >
            <Form.Item
              name="credentialDefinitionId"
              label="Document template"
              rules={[{ required: true, message: "Choose a document template" }]}
            >
              <Select
                onChange={handleCredDefChange}
                placeholder={myCredDefs.length === 0 ? "No templates are ready for issuing" : "Choose a document template"}
                disabled={myCredDefs.length === 0}
              >
                {myCredDefs.map((def) => {
                  const displayName =
                    def.schemaName && def.schemaName !== "Document template"
                      ? def.schemaName
                      : (def.tag || def.id);
                  const tagSuffix =
                    def.tag && def.tag !== displayName && def.tag !== "default"
                      ? ` (${def.tag})`
                      : def.tag === "default" && def.schemaName && def.schemaName !== "default"
                        ? " (default)"
                        : "";
                  const label = `${displayName}${tagSuffix}`;
                  return (
                    <Option key={def.id} value={def.id}>
                      {label}
                    </Option>
                  );
                })}
              </Select>
            </Form.Item>

            <Form.Item
              name="holderDid"
              label="Issue to"
              rules={[{ required: true, message: "Choose who receives the document" }]}
            >
              <Select placeholder="Choose a person">
                {recipientConnections.map((conn) => (
                  <Option key={conn.connection_id || conn.id} value={conn.connection_id || conn.id || conn.their_did}>
                    {conn.their_label || conn.holderName || "Connected person"} {conn.their_did ? `(${conn.their_did.slice(0, 16)}...)` : `[${conn.connection_id?.slice(0, 8)}...]`}
                  </Option>
                ))}
              </Select>
            </Form.Item>

            <div style={{ marginTop: 16, marginBottom: 8 }}>
              <strong style={{ fontSize: 13, color: "var(--text-primary)" }}>
                Details for '{activeCredDefSchema?.name || selectedCredDefForIssue?.schemaName || "this template"}':
              </strong>
            </div>

            <div style={{ background: "rgba(0,0,0,0.02)", padding: 12, borderRadius: 8, marginBottom: 16 }}>
              {loadingIssueAttributes ? (
                <div style={{ textAlign: "center", padding: "16px 8px" }}>
                  <Spin indicator={<SyncOutlined spin style={{ fontSize: 20, color: "var(--primary-color)" }} />} />
                  <div style={{ marginTop: 8, fontSize: 13, color: "var(--text-muted)" }}>
                    Loading the template's details...
                  </div>
                </div>
              ) : currentAttributesForIssue.length === 0 ? (
                <div style={{ color: "var(--text-muted)", fontSize: 13, padding: 8 }}>
                  This template has no details to fill in. Choose another template.
                </div>
              ) : (
                currentAttributesForIssue.map((attr) => (
                  <Form.Item
                    key={attr}
                    name={attr}
                    label={attr.charAt(0).toUpperCase() + attr.slice(1)}
                    rules={[{ required: true, message: `Please enter ${attr}` }]}
                    style={{ marginBottom: 10 }}
                  >
                    <Input placeholder={`Enter value for ${attr}`} />
                  </Form.Item>
                ))
              )}
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 20 }}>
              <Button onClick={() => setIsIssueModalOpen(false)}>Close</Button>
              <Button
                type="primary"
                htmlType="submit"
                disabled={
                  credDefs.length === 0 ||
                  connections.length === 0 ||
                  loadingIssueAttributes ||
                  currentAttributesForIssue.length === 0
                }
              >
                Issue document
              </Button>
            </div>
          </Form>
        </Modal>

        {/* Create Schema Modal with Preview Step */}
        <Modal
          title={
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <FileTextOutlined style={{ color: "var(--primary-color)", fontSize: 20 }} />
              <div>
                <div style={{ fontWeight: 700, fontSize: 16 }}>
                  {schemaCreationStep === 0 ? "New document template" : "Check the template"}
                </div>
                <div style={{ fontSize: 12, color: "var(--text-muted)", fontWeight: 400 }}>
                  {schemaCreationStep === 0
                    ? "Name the template and add the details it holds"
                    : "It cannot be changed after it is created"}
                </div>
              </div>
            </div>
          }
          open={isSchemaModalOpen}
          onCancel={handleCloseCreateSchemaModal}
          maskClosable={true}
          keyboard={true}
          footer={null}
          width={720}
          centered
          className="schema-details-modal"
          destroyOnHidden
        >
          <div className="schema-modal-scrollable-body">
            <Steps
              current={schemaCreationStep}
              size="small"
              style={{ marginBottom: 20, marginTop: 8 }}
              items={[
                {
                  title: "1. Details",
                  description: "What the document holds",
                },
                {
                  title: "2. Check and create",
                  description: "Review before saving",
                },
              ]}
            />

            <div style={{ display: schemaCreationStep === 0 ? "block" : "none" }}>
              <Form form={schemaForm} layout="vertical" onFinish={handleProceedToPreview} style={{ marginTop: 12 }}>
                <div style={{ marginBottom: 16, background: "var(--surface-hover)", padding: "10px 14px", borderRadius: 8, border: "1px solid var(--border-color)" }}>
                  <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 6 }}>
                    Start from an example:
                  </div>
                  <Space wrap size="small">
                    <Button size="small" onClick={() => applyAttributePreset("student")}>
                      Degree / Education
                    </Button>
                    <Button size="small" onClick={() => applyAttributePreset("employee")}>
                      Corporate Employee
                    </Button>
                    <Button size="small" onClick={() => applyAttributePreset("citizen")}>
                      Citizen ID
                    </Button>
                  </Space>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 12 }}>
                  <Form.Item
                    name="name"
                    label="Template name"
                    rules={[{ required: true, message: "Enter a template name" }]}
                  >
                    <Input placeholder="e.g. Employee ID, Degree Certificate" />
                  </Form.Item>

                  <Form.Item
                    name="version"
                    label="Version"
                    initialValue="1.0"
                    rules={[{ required: true, message: "Enter a version" }]}
                  >
                    <Input placeholder="1.0" />
                  </Form.Item>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 12, marginBottom: 8 }}>
                  <Form.Item
                    name="tag"
                    label="Issuing setup name"
                    initialValue="default"
                    rules={[{ required: true, message: "Enter a name for the issuing setup" }]}
                  >
                    <Input placeholder="e.g. default" />
                  </Form.Item>

                  <Form.Item
                    name="supportRevocation"
                    label="Documents can be cancelled"
                    valuePropName="checked"
                    initialValue={false}
                  >
                    <Switch checkedChildren="Enabled" unCheckedChildren="Disabled" />
                  </Form.Item>
                </div>

                <div style={{ marginBottom: 16 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                    <label style={{ fontWeight: 600, fontSize: 13, color: "var(--text-primary)" }}>
                      Credential Attributes ({schemaAttributes.length})
                    </label>
                    <span style={{ fontSize: 12, color: "var(--text-muted)" }}>Press Enter or click Add</span>
                  </div>
                  <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
                    <Input
                      placeholder="Add a detail, e.g. employeeId, department, gpa"
                      value={newAttributeInput}
                      onChange={(e) => setNewAttributeInput(e.target.value)}
                      onPressEnter={(e) => {
                        e.preventDefault();
                        handleAddAttribute();
                      }}
                    />
                    <Button type="dashed" onClick={handleAddAttribute} icon={<PlusOutlined />}>
                      Add detail
                    </Button>
                  </div>

                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      gap: 8,
                      padding: 12,
                      background: "var(--surface-2)",
                      borderRadius: 8,
                      border: "1px dashed var(--border-hover)",
                      minHeight: 52,
                      alignItems: "center",
                    }}
                  >
                    {schemaAttributes.length === 0 ? (
                      <span style={{ fontSize: 12, color: "var(--text-muted)" }}>No details yet. Add at least one.</span>
                    ) : (
                      schemaAttributes.map((attr) => (
                        <Tag
                          key={attr}
                          closable
                          onClose={() => handleRemoveAttribute(attr)}
                          color="blue"
                          style={{ fontSize: 13, padding: "4px 10px", borderRadius: 6, fontWeight: 500 }}
                        >
                          {attr}
                        </Tag>
                      ))
                    )}
                  </div>
                </div>

                <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 24 }}>
                  <Button onClick={handleCloseCreateSchemaModal}>Cancel</Button>
                  <Button type="primary" htmlType="submit" icon={<ArrowRightOutlined />} style={{ background: "var(--primary-color)", borderColor: "var(--primary-color)" }}>
                    Next: check and create
                  </Button>
                </div>
              </Form>
            </div>

            <div style={{ display: schemaCreationStep === 1 ? "block" : "none" }}>
              <div style={{ marginTop: 12 }}>
                {/* SECTION 1: BASIC INFORMATION PREVIEW */}
                <div className="schema-section-card">
                  <div className="schema-section-header">
                    <span className="schema-section-title">
                      <ApartmentOutlined style={{ color: "var(--primary-color)" }} />
                      1. Basic Information
                    </span>
                    <Tag color="processing" icon={<ClockCircleOutlined />} style={{ borderRadius: 8, fontWeight: 600 }}>
                      READY TO CREATE
                    </Tag>
                  </div>
                  <div className="schema-section-content">
                    <div className="schema-basic-grid">
                      <div className="schema-info-item">
                        <span className="schema-info-label">Template name</span>
                        <span className="schema-info-value" style={{ fontSize: 15, color: "var(--primary-color)" }}>
                          {schemaPreviewData?.name}
                        </span>
                      </div>

                      <div className="schema-info-item">
                        <span className="schema-info-label">Version</span>
                        <span className="schema-info-value">
                          <Tag color="blue" style={{ borderRadius: 6, fontWeight: 600, fontSize: 12 }}>
                            v{schemaPreviewData?.version}
                          </Tag>
                        </span>
                      </div>

                      <div className="schema-info-item">
                        <span className="schema-info-label">Issuing setup name</span>
                        <span className="schema-info-value">
                          <Tag style={{ borderRadius: 6, fontWeight: 600, fontSize: 12 }}>
                            {schemaPreviewData?.tag || "default"}
                          </Tag>
                        </span>
                      </div>

                      <div className="schema-info-item">
                        <span className="schema-info-label">Documents can be cancelled</span>
                        <span className="schema-info-value">
                          <Tag color={schemaPreviewData?.supportRevocation ? "green" : "default"} style={{ borderRadius: 6, fontWeight: 600, fontSize: 12 }}>
                            {schemaPreviewData?.supportRevocation ? "Enabled (Accumulator)" : "Disabled"}
                          </Tag>
                        </span>
                      </div>

                      <div className="schema-info-item" style={{ gridColumn: "1 / -1" }}>
                        <span className="schema-info-label">Your organization ID address</span>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 2 }}>
                          <code style={{ fontSize: 12, color: "#0369a1", background: "var(--primary-light)", padding: "2px 8px", borderRadius: 4 }}>
                            {currentIssuerDID || "did:sov:JuGgR7FBWxcAPhPG6kgZbU"}
                          </code>
                          <Tag style={{ fontSize: 11, borderRadius: 8 }}>
                            Your organization
                          </Tag>
                        </div>
                      </div>

                      <div className="schema-info-item" style={{ gridColumn: "1 / -1" }}>
                        <span className="schema-info-label">Network</span>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 2 }}>
                          <span style={{ fontSize: 13, color: "var(--text-primary)", fontWeight: 600 }}>
                            <GlobalOutlined style={{ color: "var(--primary-color)", marginRight: 6 }} />
                            C-DAC SSI network
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* SECTION 2: CREDENTIAL ATTRIBUTES (PROMINENT!) */}
                <div className="schema-section-card attributes-prominent-card">
                  <div className="schema-section-header attributes-prominent-header">
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <FieldStringOutlined style={{ color: "var(--primary-color)", fontSize: 17 }} />
                      <span className="schema-section-title attributes-prominent-title">
                        2. Credential Attributes
                      </span>
                      <span className="attributes-badge-counter">
                        {schemaPreviewData?.attributes?.length || 0} Defined Claims
                      </span>
                    </div>
                  </div>

                  <div className="schema-section-content">
                    <div className="attributes-grid-container">
                      {schemaPreviewData?.attributes?.map((attr, idx) => (
                        <div key={idx} className="attribute-item-card">
                          <div className="attribute-pill-left">
                            <span className="attribute-index-tag">#{idx + 1}</span>
                            <span className="attribute-name-text">{attr}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* IMMUTABLE LEDGER NOTICE */}
                <Alert
                  message="Check before you create it"
                  description="After it is created, the template's name and details cannot be changed or deleted."
                  type="warning"
                  showIcon
                  style={{ borderRadius: 8, marginBottom: 20 }}
                />

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <Button icon={<ArrowLeftOutlined />} onClick={handleBackToEditSchema}>
                    Back
                  </Button>
                  <Space>
                    <Button onClick={handleCloseCreateSchemaModal}>Cancel</Button>
                    <Button
                      type="primary"
                      loading={isPublishingSchema}
                      onClick={handleFinalPublishSchema}
                      icon={<SafetyCertificateOutlined />}
                      style={{ background: "var(--primary-color)", borderColor: "var(--primary-color)", fontWeight: 600, padding: "0 20px" }}
                    >
                      Create template
                    </Button>
                  </Space>
                </div>
              </div>
            </div>
          </div>
        </Modal>

        {/* Create Credential Definition Modal */}
        <Modal
          title={
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <KeyOutlined style={{ color: "var(--primary-color)" }} />
              <span>Set up issuing</span>
            </div>
          }
          open={isCredDefModalOpen}
          onCancel={() => setIsCredDefModalOpen(false)}
          maskClosable={true}
          keyboard={true}
          footer={null}
          destroyOnHidden
        >
          <Form
            form={credDefForm}
            layout="vertical"
            onFinish={handleCreateCredDef}
            initialValues={{ tag: "template-1", supportRevocation: true, revocationRegistrySize: 100 }}
            style={{ marginTop: 16 }}
          >
            <Form.Item name="schemaId" label="Template" rules={[{ required: true, message: "Choose a template" }]}>
              <Select placeholder="Choose a template">
                {schemas.map((s) => (
                  <Option key={s.id} value={s.id}>
                    {s.name} (v{s.version || "1.0"})
                  </Option>
                ))}
              </Select>
            </Form.Item>

            <Form.Item name="tag" label="Name" rules={[{ required: true }]}>
              <Input placeholder="e.g. default, 2026" />
            </Form.Item>

            <Form.Item name="supportRevocation" label="Documents can be cancelled" valuePropName="checked">
              <Switch checkedChildren="Yes" unCheckedChildren="No" />
            </Form.Item>

            <Form.Item name="revocationRegistrySize" label="Maximum documents">
              <InputNumber min={10} max={1000} style={{ width: "100%" }} />
            </Form.Item>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 24 }}>
              <Button onClick={() => setIsCredDefModalOpen(false)}>Close</Button>
              <Button type="primary" htmlType="submit">
                Set up issuing
              </Button>
            </div>
          </Form>
        </Modal>

        {/* Revocation Modal */}
        <Modal
          title={
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <CloseCircleOutlined style={{ color: "var(--danger-text)" }} />
              <span>Cancel document</span>
            </div>
          }
          open={isRevokeModalOpen}
          onCancel={() => setIsRevokeModalOpen(false)}
          onOk={handleConfirmRevoke}
          okText="Cancel document"
          cancelText="Close"
          maskClosable={true}
          keyboard={true}
          okButtonProps={{ danger: true }}
          destroyOnHidden
        >
          <p>
            Cancel document <strong>{selectedRecordToRevoke?.id}</strong>? It will stop passing verification.
            This cannot be undone.
          </p>
          <div style={{ marginTop: 12 }}>
            <label style={{ display: "block", marginBottom: 6, fontWeight: 500 }}>Reason:</label>
            <Input.TextArea
              rows={3}
              value={revokeReason}
              onChange={(e) => setRevokeReason(e.target.value)}
              placeholder="e.g. Employee left, document expired"
            />
          </div>
        </Modal>

        {/* Connection Manager Modal */}
        <ConnectionModal
          open={isConnectionModalOpen}
          visible={isConnectionModalOpen}
          onClose={() => {
            setIsConnectionModalOpen(false);
            loadData();
          }}
          connections={connections}
          onChanged={loadData}
          onCreateInvitation={issuerService.createInvitation}
          onReceiveInvitation={issuerService.receiveInvitation}
          role="issuer"
        />

        {/* View Template Modal */}
        <ViewTemplateModal
          open={Boolean(selectedSchemaForView)}
          visible={Boolean(selectedSchemaForView)}
          onClose={() => setSelectedSchemaForView(null)}
          schema={selectedSchemaForView}
          credDef={
            (selectedSchemaForView?.credDefId || selectedSchemaForView?.cred_def_id || selectedSchemaForView?.credentialDefinitionId)
              ? (credDefs.find(cd => cd.id === (selectedSchemaForView.credDefId || selectedSchemaForView.cred_def_id || selectedSchemaForView.credentialDefinitionId)) || { id: selectedSchemaForView.credDefId || selectedSchemaForView.cred_def_id || selectedSchemaForView.credentialDefinitionId })
              : (credDefs.find(
                (cd) =>
                  cd.schemaId === selectedSchemaForView?.id ||
                  cd.schema_id === selectedSchemaForView?.id ||
                  (selectedSchemaForView?.seqNo && String(cd.seqNo) === String(selectedSchemaForView.seqNo)) ||
                  (cd.id && selectedSchemaForView?.seqNo && cd.id.includes(`:${selectedSchemaForView.seqNo}:`)) ||
                  (cd.seqNo && selectedSchemaForView?.id && selectedSchemaForView.id.includes(`:${cd.seqNo}:`)) ||
                  (selectedSchemaForView?.name &&
                    cd.schemaName &&
                    cd.schemaName.toLowerCase() === selectedSchemaForView.name.toLowerCase()) ||
                  (selectedSchemaForView?.name &&
                    cd.tag &&
                    (cd.tag.toLowerCase() === selectedSchemaForView.name.toLowerCase() || selectedSchemaForView.name.toLowerCase().includes(cd.tag.toLowerCase()))) ||
                  (selectedSchemaForView?.attributes && cd.attributes && selectedSchemaForView.attributes.length > 0 && cd.attributes.length > 0 && selectedSchemaForView.attributes.every(a => cd.attributes.includes(a)))
              ) || null)
          }
          credDefs={credDefs}
        />

        {/* View Credential Modal */}
        <CredentialDetailsModal
          open={Boolean(selectedCredentialForView)}
          visible={Boolean(selectedCredentialForView)}
          onClose={() => setSelectedCredentialForView(null)}
          credential={selectedCredentialForView}
        />

        {/* Credential request: fill in the fields the holder left empty, then approve */}
        <Modal
          title="Fill in and approve"
          open={Boolean(approvingRequest)}
          onCancel={() => setApprovingRequest(null)}
          onOk={() => approveForm.submit()}
          okText="Approve"
          confirmLoading={requestBusy}
          destroyOnHidden
        >
          <p style={{ color: "var(--text-secondary)", marginTop: 0 }}>
            {approvingRequest?.holderName || "The person"} asked for {approvingRequest?.schemaName || "a document"} and left
            these fields empty.
          </p>
          <Form form={approveForm} layout="vertical" onFinish={submitApproval}>
            {(approvingRequest?.missing || []).map((attr) => (
              <Form.Item key={attr} name={attr} label={attr} rules={[{ required: true, message: `Enter ${attr}` }]}>
                <Input />
              </Form.Item>
            ))}
          </Form>
        </Modal>

        <Modal
          title="Reject document request"
          open={Boolean(rejectingRequest)}
          onCancel={() => setRejectingRequest(null)}
          onOk={() => rejectForm.submit()}
          okText="Reject"
          okButtonProps={{ danger: true }}
          confirmLoading={requestBusy}
          destroyOnHidden
        >
          <Form form={rejectForm} layout="vertical" onFinish={submitRejection}>
            <Form.Item name="reason" label="Reason shown to the person" rules={[{ required: true, message: "Give a reason" }]}>
              <Input.TextArea rows={3} maxLength={500} showCount />
            </Form.Item>
          </Form>
        </Modal>

        <Modal
          title="Stop and report a problem"
          open={Boolean(problemExchange)}
          onCancel={() => setProblemExchange(null)}
          onOk={() => problemForm.submit()}
          okText="Send report"
          okButtonProps={{ danger: true }}
          destroyOnHidden
        >
          <p style={{ color: "var(--text-secondary)", marginTop: 0 }}>
            The person is told and this issuing attempt stops. Start again to issue.
          </p>
          <Form form={problemForm} layout="vertical" onFinish={submitProblem}>
            <Form.Item name="description" label="What went wrong" rules={[{ required: true, message: "Describe the problem" }]}>
              <Input.TextArea rows={3} maxLength={500} showCount />
            </Form.Item>
          </Form>
        </Modal>

        {/* Batch Issuance & Revocation Management */}
        <BatchIssueModal
          open={isBatchModalOpen}
          visible={isBatchModalOpen}
          onClose={() => setIsBatchModalOpen(false)}
          credDefs={credDefs}
          connections={connections}
          onSuccess={loadData}
        />

        <RevocationManagementModal
          open={isRevocationModalOpen}
          visible={isRevocationModalOpen}
          onClose={() => setIsRevocationModalOpen(false)}
          credDefs={credDefs}
          issued={activities}
        />
      </div>
    </DashboardLayout>
  );
};

export default IssuerDashboard;