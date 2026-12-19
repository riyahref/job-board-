# Base Image Security Audit — Phase 3.3

**Date:** 2026-12-19

| Service | Previous Base | New Base | Rationale |
|---|---|---|---|
| Backend (`Dockerfile`) | `node:20-alpine` | `node:22-alpine` | Active LTS release with patched OS/OpenSSL/zlib packages; eliminated 5C/29H+ from base image without moving to bleeding-edge Node 26. |
| AI Service (`ai-service/Dockerfile`) | `python:3.12-slim` | `python:3.12-alpine` | Eliminated Debian OS CVEs (`2C, 3H` → `0C, 1H`); installs `libxml2-dev`/`libxslt-dev` for `lxml`/`python-docx` and purges `gcc`/`musl-dev` build tools after install. |
| Frontend (`frontend/Dockerfile`) | `node:20-alpine` → `nginx:1.27-alpine` | `node:22-alpine` → `nginx:1-alpine-slim` | Minimal Nginx runtime without unnecessary image/xslt/geoip/njs modules; reduced CVEs from `18C/69H` to `1C/3H`. |
