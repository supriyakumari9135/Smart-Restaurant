# Infrastructure & Deployment Security

## Production Hardening Checklist

1. **Secrets & Environment Management**:
   - Keep `.env` files excluded from Git (`.gitignore` excludes `**/.env`, `**/.env.local`, `**/.env.*.local`).
   - `backend/src/config/env.ts` enforces minimum 32-char `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `COOKIE_SECRET`, and `MONGODB_URI` on startup when `NODE_ENV=production`.
   - Never place database URIs, JWT secrets, Cloudinary API secrets, or payment secrets inside `NEXT_PUBLIC_*` frontend environment variables.

2. **MongoDB Atlas & Process Supervision**:
   - Restrict MongoDB Atlas IP Access List to application egress IPs / VPC peering, use dedicated least-privilege database user (`readWrite` on application DB only), and keep TLS (`mongodb+srv://`) enabled.
   - Run Node processes under a non-root OS user via PM2/systemd with graceful `SIGINT`/`SIGTERM` shutdown (`backend/src/server.ts` closes Socket.IO, HTTP server, and Mongoose connection cleanly within 10s).

3. **Recommended Production Nginx Reverse Proxy Template**:
   ```nginx
   server {
     listen 443 ssl http2;
     server_name app.yourdomain.com;

     # Enforce strong TLS 1.2/1.3 ciphers & HSTS (configured by Certbot/ACM)
     add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
     client_max_body_size 6m;

     location /api/ {
       proxy_pass http://127.0.0.1:5000;
       proxy_http_version 1.1;
       proxy_set_header Host $host;
       proxy_set_header X-Real-IP $remote_addr;
       proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
       proxy_set_header X-Forwarded-Proto $scheme;
       proxy_read_timeout 35s;
     }

     location /socket.io/ {
       proxy_pass http://127.0.0.1:5000;
       proxy_http_version 1.1;
       proxy_set_header Upgrade $http_upgrade;
       proxy_set_header Connection "upgrade";
       proxy_set_header Host $host;
       proxy_set_header X-Real-IP $remote_addr;
       proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
       proxy_read_timeout 65s;
     }

     location / {
       proxy_pass http://127.0.0.1:3000;
       proxy_set_header Host $host;
       proxy_set_header X-Forwarded-Proto $scheme;
     }
   }
   ```
   - Restrict host firewall (UFW/Security Group) to ports `80` (HTTP->HTTPS redirect), `443` (HTTPS), and restricted-IP `22` (SSH key-only); never expose port `5000` or MongoDB directly to the public internet.
