import { useEffect, useState } from "react";
import { Alert, Button, Spin, Typography } from "antd";
import SwaggerUI from "swagger-ui-react";
import "swagger-ui-react/swagger-ui.css";
import { verifierApi } from "../../services/api/index.js";
import { describeApiError } from "../../utils/apiErrors";
import "./ApiDocs.css";

/**
 * The verifier's API reference (Swagger UI), loaded from GET /verifier/api-docs, which needs the
 * verifier's session and works in production. "Try it out" sends real requests to this server
 * with the signed-in session, or with an API key entered under Authorize.
 */
const ApiDocs = () => {
  const [spec, setSpec] = useState(null);
  const [error, setError] = useState("");

  const load = async () => {
    setError("");
    try {
      const data = await verifierApi.getApiDocs();
      // Calls go to this site; its /api path reaches the backend
      setSpec({ ...data, servers: [{ url: window.location.origin, description: "This server" }] });
    } catch (err) {
      setError(describeApiError(err, "The API reference could not be loaded."));
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (error) {
    return <Alert type="error" showIcon title={error} action={<Button size="small" onClick={load}>Retry</Button>} />;
  }
  if (!spec) {
    return (
      <div style={{ textAlign: "center", padding: 40 }}>
        <Spin />
      </div>
    );
  }

  return (
    <div>
      <Alert
        type="warning"
        showIcon
        style={{ marginBottom: 16 }}
        title="Try it out sends real requests"
        description="Calls run on this server: a proof request made here really goes to the person. Use Authorize with your API key (Profile > API key) to try a call the way your own server will make it; without a key, calls use your signed-in session."
      />
      <Typography.Paragraph type="secondary">
        Every verifier endpoint, with its fields and example answers. An add-on key can call only the routes for
        templates, QR codes and verification results.
      </Typography.Paragraph>
      <div className="verifier-api-docs">
        <SwaggerUI
          spec={spec}
          docExpansion="list"
          defaultModelsExpandDepth={-1}
          displayRequestDuration
          filter
          tryItOutEnabled={false}
          requestInterceptor={(req) => {
            const hasKey = Object.keys(req.headers || {}).some((h) => h.toLowerCase() === "x-api-key");
            if (hasKey) {
              // The backend reads the session cookie before the key: leave the cookie off so the
              // call really runs with the API key entered under Authorize
              req.credentials = "omit";
            } else {
              // No key: run as the signed-in verifier. The backend's CSRF check wants this header.
              req.credentials = "same-origin";
              req.headers = { ...req.headers, "X-Requested-With": "XMLHttpRequest" };
            }
            return req;
          }}
        />
      </div>
    </div>
  );
};

export default ApiDocs;
