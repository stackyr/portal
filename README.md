# portal

STACKYR Master Operating System — Multi-Division Operating Portal (`STACKYR Web` + `STACKYR Apps`).

## Repository Structure

- `frontend/` — React 19 + Vite 6 + Tailwind CSS v4 Liquid Glass Operating System (Vercel-ready SPA)
- `backend/` — Reserved for Phase 2 Node.js/Express + MongoDB API implementation
- `BACKEND_IMPLEMENTATION_PLAN.md` — Full Phase 2 backend database schemas, RBAC matrix, and REST API specification

## Deploy Frontend on Vercel

1. Import `stackyr/portal` into Vercel.
2. Set **Root Directory** to `frontend`.
3. Vercel automatically uses `frontend/vercel.json`:
   - **Framework Preset**: `Vite`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
   - **SPA Rewrite**: All routes rewrite to `/index.html`
4. Optional Environment Variables (defaults run standalone in Phase 1 sandbox mode):
   - `VITE_USE_MOCK_API=true`
   - `VITE_API_BASE_URL=https://your-backend-url/api/v1`

## Local Frontend Development

```bash
cd frontend
npm install
npm run dev
```
