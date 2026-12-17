import { Alert, Tag, Typography } from "antd";

/**
 * Proof results from the backend carry `claims_by_credential` (one entry per credential the holder
 * used) and `duplicate_claims` (names that came from more than one credential). `revealed_claims`
 * keeps one value per name, so a proof built from several credentials must be read from here.
 */
export const getClaimsByCredential = (record) => {
  const sources = [record, record?.result, record?.raw, record?.raw?.result];
  for (const s of sources) {
    if (Array.isArray(s?.claims_by_credential)) return s.claims_by_credential;
  }
  return [];
};

export const getDuplicateClaims = (record) => {
  const sources = [record, record?.result, record?.raw, record?.raw?.result];
  for (const s of sources) {
    if (Array.isArray(s?.duplicate_claims)) return s.duplicate_claims;
  }
  return [];
};

/** Worth showing per credential when more than one was used or a name repeats. */
export const hasSeveralCredentials = (record) =>
  getClaimsByCredential(record).length > 1 || getDuplicateClaims(record).length > 0;

const credentialTitle = (c) => {
  const [, , name, version] = String(c.schema_id || "").split(":");
  if (name) return `${name.replace(/_/g, " ")}${version ? ` v${version}` : ""}`;
  return "Credential";
};

const rowStyle = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  padding: "6px 12px",
  background: "var(--surface-2, var(--surface-hover))",
  borderRadius: 6,
  border: "1px solid var(--border-color, var(--border-color))",
};

const ClaimsByCredential = ({ record }) => {
  const credentials = getClaimsByCredential(record);
  const duplicates = new Set(getDuplicateClaims(record));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {duplicates.size > 0 && (
        <Alert
          type="info"
          showIcon
          title={`Shared by more than one credential: ${[...duplicates].join(", ")}. Each value is shown under its credential.`}
        />
      )}
      {credentials.map((c, idx) => {
        const revealed = Object.entries(c.revealed_claims || {});
        const hidden = c.unrevealed_attributes || [];
        const predicates = Object.entries(c.satisfied_predicates || {});
        return (
          <div key={`${c.cred_def_id || "cred"}-${idx}`}>
            <div style={{ marginBottom: 6 }}>
              <Typography.Text strong>{credentialTitle(c)}</Typography.Text>
              {c.issuer_did && (
                <Typography.Text type="secondary" style={{ marginLeft: 8, fontSize: 12 }}>
                  issued by {c.issuer_did}
                </Typography.Text>
              )}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {revealed.map(([name, value]) => (
                <div key={name} style={rowStyle}>
                  <span style={{ fontWeight: 600, fontSize: 13 }}>
                    {name}
                    {duplicates.has(name) && (
                      <Tag color="orange" style={{ marginLeft: 6 }}>
                        also in another credential
                      </Tag>
                    )}
                  </span>
                  <Tag style={{ margin: 0 }}>
                    {String(value)}
                  </Tag>
                </div>
              ))}
              {hidden.map((name) => (
                <div key={`hidden-${name}`} style={rowStyle}>
                  <span style={{ fontWeight: 600, fontSize: 13 }}>{name}</span>
                  <Tag style={{ margin: 0 }}>Proved, not shown</Tag>
                </div>
              ))}
              {predicates.map(([label, ok]) => (
                <div key={`pred-${label}`} style={rowStyle}>
                  <span style={{ fontWeight: 600, fontSize: 13 }}>{label}</span>
                  <Tag color={ok ? "green" : "default"} style={{ margin: 0 }}>
                    {ok ? "Satisfied" : "Not confirmed"}
                  </Tag>
                </div>
              ))}
              {!revealed.length && !hidden.length && !predicates.length && (
                <Typography.Text type="secondary">Nothing shown from this document.</Typography.Text>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default ClaimsByCredential;
