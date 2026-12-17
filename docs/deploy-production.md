# Deploying SSI-Frontend to production (nginx)

The Vite dev server (`npm run dev`, port 3000) is for development only. In production, nginx
serves the built app and forwards the backend paths, so the browser sees a single HTTPS origin.

Files: `deploy/nginx/ssi-frontend.conf` (site) and `deploy/nginx/snippets/*.conf` (included by it).

## Why one HTTPS origin is required

- The backend's session cookie is `HttpOnly; Secure; SameSite=Strict` when `NODE_ENV=production`
  (`ssi-backend/src/utils/sessionCookie.js`). Browsers drop a `Secure` cookie on plain HTTP, so
  login only works over HTTPS.
- The app calls `/api/v1`, `/ws` and `/uploads/avatars` on its own origin. It never calls the
  backend's address directly.
- The backend's CSRF check accepts same-origin browser requests (`Sec-Fetch-Site`/`Origin` against
  `Host`). The proxy keeps `Host`, so these pass.

## 1. Backend settings (ssi-backend `.env`)

| Setting | Value | Why |
|---|---|---|
| `NODE_ENV` | `production` | Secure cookie; no localhost CORS allowance |
| `CORS_ORIGIN` | `https://ssi.example.org` | In production `*` is ignored, so without this browser POSTs and the WebSocket are refused (`src/utils/originPolicy.js`) |
| `PORT` | `5000`, bound so only nginx can reach it (firewall or localhost) | Users must not bypass nginx |

The backend already runs with `app.set('trust proxy', 1)`: exactly one proxy (this nginx) in
front of it. If you add another layer (a load balancer), raise that number.

## 2. Build

```powershell
cd R:\ssi-usecase\SSI-Frontend
npm ci
npm run build
```

`.env` must keep `VITE_API_BASE_URL=/api/v1` (relative). `VITE_LEDGER_EXPLORER_URL` is the
explorer link in the admin portal; set it to an address users can reach, preferably HTTPS.
`dist/` has no source maps; do not turn them on for production.

## 3. Install on the server

```sh
sudo mkdir -p /var/www/ssi-frontend
sudo rsync -a --delete dist/ /var/www/ssi-frontend/
sudo cp deploy/nginx/snippets/ssi-*.conf /etc/nginx/snippets/
sudo cp deploy/nginx/ssi-frontend.conf /etc/nginx/sites-available/ssi-frontend.conf
sudo ln -s /etc/nginx/sites-available/ssi-frontend.conf /etc/nginx/sites-enabled/
# edit the host name, certificate paths, web root and backend address (marked at the top)
sudo nginx -t && sudo systemctl reload nginx
```

Certificates: with Let's Encrypt, port 80 already serves `/.well-known/acme-challenge/` from
`/var/www/certbot`: `sudo certbot certonly --webroot -w /var/www/certbot -d ssi.example.org`.

Needs nginx 1.25.1 or later (`http2 on;`). On older nginx, remove that line and write
`listen 443 ssl http2;` instead.

## 4. Check after deploying

```sh
curl -sI https://ssi.example.org/ | grep -iE 'strict-transport|content-security|x-frame'
curl -s  https://ssi.example.org/api/v1/server/status/live
curl -sI https://ssi.example.org/issuer-dashboard        # 200, index.html (SPA route)
curl -sI https://ssi.example.org/.env                    # 403
curl -sI http://ssi.example.org/                         # 301 to https
```

Then in a browser, check each of these:
- Sign in to each portal and sign out again.
- The bell receives live notifications; DevTools → Network → `ws` shows `wss://…/ws` with status 101.
- A profile photo uploads and shows.
- A QR code renders.
- No CSP errors appear in the console.

## Content-Security-Policy

The policy is set in `$csp` in the site file. `style-src` allows `'unsafe-inline'` because antd
writes styles at runtime; scripts are limited to the site itself. If a page breaks after deploy,
look for "Refused to …" in the console. To test without blocking, change the header name in
`snippets/ssi-security-headers.conf` to `Content-Security-Policy-Report-Only` for a while.

## DIDComm relay (optional)

Phones reach the agents through the backend's `/didcomm/<role>` relay. A commented
`location /didcomm/` block is in the site file. Enable it only if the agents' advertised
endpoints point at this host.
