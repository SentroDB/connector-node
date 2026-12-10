# Connector release notes

## 1.0.12 · Local release candidate

- Check current membership, billing, data permissions and IP restrictions before each protected request. SQL, custom actions and configuration require Owner or Admin access.
- Install the matching backend first. The connector expects capabilities, management access and allowed IPs from `POST /client/access`. An unavailable or incompatible response returns HTTP 503.
- Allow outbound HTTPS to the access API. Set `SENTRO_ACCESS_API_URL` for a custom backend. Configure `SENTRO_TRUSTED_PROXIES` with the comma-separated IP addresses of trusted forwarding proxies.
