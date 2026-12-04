# Dang Valley College Virtual Assistant

Interactive virtual assistant for **Dang Valley Secondary School & Dang Valley College** (Bharatpur, Ghorahi-15, Dang, Nepal), grounded in institutional data from [dangvalley.edu.np](https://www.dangvalley.edu.np/).

## Project Structure

- `src/` — React + Tailwind CSS frontend (`App.tsx`, `ChatPanel.tsx`, `MarkdownRenderer.tsx`, `collegeData.ts`)
- `api/` — Vercel Serverless Functions (`/api/chat`, `/api/college-info`, `/api/health`)
- `lib/collegeAssistant.ts` — Shared website sync, system prompt, and Gemini streaming client
- `server.ts` — Local development & standalone Node server
- `vercel.json` — Vercel build, API duration, and SPA rewrite configuration

## Deploying via GitHub & Vercel

1. **Get a Gemini API key**: Create an API key from [Google AI Studio](https://aistudio.google.com/apikey).
2. **Push to GitHub**:
   - Ensure `.env` is never committed (`.gitignore` already ignores `.env*` and keeps `.env.example`).
   - Push this repository to a new GitHub repository.
3. **Import in Vercel**:
   - Go to [vercel.com/new](https://vercel.com/new) and import your GitHub repository.
   - Framework Preset is automatically detected as **Vite** (`npm run build` -> `dist`).
4. **Add Environment Variable in Vercel**:
   - Under **Settings -> Environment Variables**, add:
     - `GEMINI_API_KEY` = your Gemini API key
5. **Deploy**: Click **Deploy**. Your frontend and `/api/chat` serverless endpoint will go live together.

## Local Development

```bash
npm install
cp .env.example .env
# Add your GEMINI_API_KEY to .env
npm run dev
```
