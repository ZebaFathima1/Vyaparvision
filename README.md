# VyaparVision AI

> **Your Shop. Your Language. Your AI Business Partner.**  
> Multilingual, multimodal business management platform built for Indian kirana stores, small retailers, wholesalers, and micro-businesses. Developed for **Gemini 4 Sprints – Hyderabad Edition**.

## Key Capabilities
- **SEE** — Multimodal invoice scanning (`/scanner`) via server-side Gemini Interactions API (JPG, PNG, PDF), deterministic backend recalculation, duplicate invoice detection, and weighted-average cost tracking.
- **SPEAK** — Smart AI Counter (`/counter`) supporting voice and natural language commands in **English, Telugu, and Hindi**, conversational draft corrections, Smart Mistake Detection, and a Customer Display mode hiding purchase costs and margins.
- **UNDERSTAND** — Business Dashboard (`/dashboard`), Analytics (`/analytics`), Daybook (`/daybook`), Operating Expenses (`/expenses`), and Reports (`/reports`) powered by integer-paise math with zero double counting.
- **ACT** — Smart Restocking Agent & Purchase Orders (`/orders`) and Vyapar Assistant (`/assistant`) with real Gemini function calling and confirmation before every ledger write.
- **Admin Console** — Dedicated `/admin/*` console with strict access denial for non-admin accounts and zero hardcoded credentials.

## Quick Start & Testing
```bash
npm install
npm test        # Runs 10 deterministic unit tests (node:test via tsx)
npm run lint    # TypeScript check
npm run build   # Production Vite build
npm run dev     # Starts Express + Vite full-stack server on port 3000
```

## Environment Configuration
Copy `.env.example` or configure these variables in Google AI Studio **Settings → Secrets**:
- `SUPABASE_URL` — Supabase project URL
- `SUPABASE_PUBLISHABLE_KEY` — Supabase public anon/publishable key
- `SUPABASE_SECRET_KEY` — Supabase service role key (server-side ONLY)
- `GEMINI_API_KEY` — Google Gemini API key (server-side ONLY)
- `GEMINI_MODEL` — Optional model override (default: `gemini-helium`)

See [`supabase/README.md`](./supabase/README.md) for SQL migrations, Row Level Security setup, and the one-time SQL procedure to grant the first Platform Administrator role.

## Google Cloud Run Deployment
1. Build frontend assets with `npm run build`.
2. Ensure all environment variables above are configured in Cloud Run Secrets / Env Vars.
3. Run the server with `npm start` (listening on `0.0.0.0:$PORT`, default `3000`).
