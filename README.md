# BillEase — Offline-First Billing & Shop Management App

**Live Application:** [https://onrender.com](https://onrender.com)  

---

## 1. Project Overview
**BillEase** is an offline-first billing, inventory, GST invoicing, dynamic UPI QR payment, and Khata management web application built for Kirana and grocery shops (supporting English & Telugu).

This project demonstrates containerizing a full-stack TypeScript application with **Docker**, automating build verification with **GitHub Actions (CI)**, and deploying continuously to **Render Cloud (CD)**.

---

## 2. Tech Stack & DevOps Tools

### Application Stack
* **Frontend:** React, TypeScript, Tailwind CSS, Vite
* **Backend:** Node.js, Express (`server.ts`), TypeScript (`tsx`)
* **AI Integration:** Google Gemini API
* **Database & Auth:** IndexedDB, Firebase Authentication, Drizzle ORM

### DevOps & Deployment Stack
* **Version Control:** Git & GitHub (`main` branch)
* **Containerization:** Docker (`Dockerfile` & `.dockerignore`)
* **CI Pipeline:** GitHub Actions (`.github/workflows/ci.yml`)
* **CD & Cloud Hosting:** Render Cloud Platform

---

## 3. CI/CD & Deployment Architecture

```text
VS Code (Local Code + Dockerfile)
           │
           │  git add / commit / push
           ▼
GitHub Repository (main branch)
           │
           ├──────────────────────────────────┐
           ▼                                  ▼
GitHub Actions (CI)                 Render Cloud (CD & Hosting)
  ├─ Checkout code                    ├─ Pulls latest main branch
  ├─ Setup Node.js v20                ├─ Builds Docker image (Dockerfile)
  ├─ npm install --legacy-peer-deps   ├─ Injects environment secrets
  └─ npm run build (Verify build)     └─ Runs live server on Port 3000
```

---

## 4. What Was Implemented

1. **Containerization (`Dockerfile` & `.dockerignore`):**
   * Created a `Dockerfile` using `node:20-alpine` to install dependencies, build the production frontend (`npm run build`), and start the Express server on port `3000` (`NODE_ENV=production`).
   * Added `.dockerignore` to exclude `node_modules`, `dist`, `.env`, and `.git` from the Docker image.
2. **Continuous Integration (`.github/workflows/ci.yml`):**
   * Configured an automated GitHub Actions workflow on `ubuntu-latest` triggered on every push to `main` to verify dependency installation and production builds.
3. **Continuous Deployment & Hosting (Render):**
   * Connected the GitHub repository to Render using the Docker runtime on the free tier.
   * Configured runtime environment variables (`GEMINI_API_KEY`, `APP_URL`, `NODE_ENV`) and deployed the live HTTPS service at `https://onrender.com`.

---

## 5. Issues Resolved During Setup

* **Git Repository Sync:** Initialized Git in the project root folder, authenticated via Git Credential Manager, and synced local changes with the remote `main` branch.
* **Peer Dependency Conflict (`ERESOLVE`):** Fixed an `esbuild` version conflict between `vite` and `drizzle-kit` during CI/Docker builds by updating `npm install` to `npm install --legacy-peer-deps`.
* **YAML Indentation Fix:** Corrected step indentation in `.github/workflows/ci.yml` so the GitHub Actions workflow executes cleanly.
