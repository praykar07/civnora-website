//server info
import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { z } from 'zod';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const app = express();

app.use(express.json({ limit: '10mb' }));

// Lightweight in-memory rate limiter for AI endpoints
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 20;

function checkRateLimit(req: express.Request, res: express.Response, next: express.NextFunction) {
  const key = (req.headers['x-forwarded-for']?.toString().split(',')[0] || req.ip || 'unknown').trim();
  const now = Date.now();
  const bucket = rateBuckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    rateBuckets.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return next();
  }
  if (bucket.count >= RATE_LIMIT_MAX) {
    return res.status(429).json({ error: 'Too many AI analysis requests. Please wait a minute and try again.' });
  }
  bucket.count += 1;
  return next();
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

const AnalyzeIssueSchema = z.object({
  title: z.string().max(140).optional().default(''),
  description: z.string().max(2000).optional().default(''),
  city: z.string().max(80).optional().default(''),
  language: z.enum(['en', 'hi', 'mr', 'es', 'fr', 'ta']).optional().default('en'),
  imageBase64: z.string().max(6_000_000).optional(),
  imageMimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']).optional(),
  nearbyIssues: z.array(z.object({
    issueId: z.string().max(128),
    title: z.string().max(140),
    category: z.string().max(40),
    distanceMeters: z.number().min(0).max(50000),
    description: z.string().max(400),
  })).max(10).optional().default([]),
});

const AnalyticsRequestSchema = z.object({
  language: z.enum(['en', 'hi', 'mr', 'es', 'fr', 'ta']).optional().default('en'),
  city: z.string().max(80).optional().default('All Cities'),
  issues: z.array(z.object({
    category: z.string().max(40),
    severity: z.string().max(20),
    status: z.string().max(40),
    address: z.string().max(160),
    city: z.string().max(80),
    likeCount: z.number().min(0),
    isRecurring: z.boolean().optional(),
  })).max(80),
});

const LANG_NAMES: Record<string, string> = {
  en: 'English',
  hi: 'Hindi',
  mr: 'Marathi',
  es: 'Spanish',
  fr: 'French',
  ta: 'Tamil',
};

// POST /api/ai/analyze-issue — Multimodal civic issue detection, categorization, severity & duplicate check
app.post('/api/ai/analyze-issue', checkRateLimit, async (req, res) => {
  const parsed = AnalyzeIssueSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid analysis request payload.', details: parsed.error.flatten() });
  }

  const { title, description, city, language, imageBase64, imageMimeType, nearbyIssues } = parsed.data;
  if (!description.trim() && !title.trim() && !imageBase64) {
    return res.status(400).json({ error: 'Provide an image, title, or description to analyze.' });
  }

  try {
    const ai = getGeminiClient();
    const targetLang = LANG_NAMES[language] || 'English';

    const nearbyContext = nearbyIssues.length > 0
      ? nearbyIssues.map((n) => `- ID: ${n.issueId} | Category: ${n.category} | Distance: ${Math.round(n.distanceMeters)}m | Title: "${n.title}" | Summary: "${n.description}"`).join('\n')
      : 'None provided.';

    const promptText = [
      `Analyze this civic infrastructure report${city ? ` from ${city}` : ''}.`,
      `Citizen title: "${title || '(empty)'}"`,
      `Citizen description: "${description || '(empty)'}"`,
      `Nearby existing complaints:\n${nearbyContext}`,
      `Respond in ${targetLang} for human-readable text fields (suggestedTitle, descriptionSummary, severityReasoning, safetyImpact, duplicateReason).`,
      `Choose suggestedCategory strictly from: roads, garbage, streetlight, water, drainage, property, traffic, trees, other.`,
      `Choose severity strictly from: Low, Medium, High, Critical.`,
      `Choose recommendedDepartment strictly from: road-maintenance, sanitation, electrical-maintenance, water-supply, drainage, public-works.`,
      `If one of the nearby complaints clearly describes the same problem in the same category and proximity, return its ID in possibleDuplicateId; otherwise return empty string "".`,
      `If an image is attached, inspect the image carefully for potholes, overflowing waste, damaged streetlights, leaking water pipes, clogged storm drains, fallen trees, broken traffic signals, or damaged public infrastructure.`,
    ].join('\n\n');

    const inputBlocks: Array<{ type: 'text'; text: string } | { type: 'image'; mime_type: string; data: string }> = [];
    if (imageBase64 && imageMimeType) {
      const cleaned = imageBase64.replace(/^data:image\/[a-zA-Z+]+;base64,/, '');
      inputBlocks.push({
        type: 'image',
        mime_type: imageMimeType,
        data: cleaned,
      });
    }
    inputBlocks.push({ type: 'text', text: promptText });

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: 'You are a municipal civic infrastructure triage specialist. Be accurate, conservative with Critical severity (reserve for real safety hazards), and concise.',
      input: inputBlocks,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            suggestedTitle: { type: 'string', description: 'Short clear issue title under 100 chars.' },
            suggestedCategory: {
              type: 'string',
              enum: ['roads', 'garbage', 'streetlight', 'water', 'drainage', 'property', 'traffic', 'trees', 'other'],
            },
            descriptionSummary: { type: 'string', description: 'Concise factual summary under 260 chars.' },
            severity: { type: 'string', enum: ['Low', 'Medium', 'High', 'Critical'] },
            severityReasoning: { type: 'string', description: 'Brief explanation of assigned severity level.' },
            safetyImpact: { type: 'string', description: 'Public safety impact assessment.' },
            recommendedDepartment: {
              type: 'string',
              enum: ['road-maintenance', 'sanitation', 'electrical-maintenance', 'water-supply', 'drainage', 'public-works'],
            },
            possibleDuplicateId: { type: 'string', description: 'Matching nearby issueId or empty string.' },
            duplicateReason: { type: 'string', description: 'Why it may be a duplicate or empty string.' },
            detectedElements: {
              type: 'array',
              items: { type: 'string' },
              description: 'Key visible civic infrastructure defects identified.',
            },
          },
          required: [
            'suggestedTitle',
            'suggestedCategory',
            'descriptionSummary',
            'severity',
            'severityReasoning',
            'safetyImpact',
            'recommendedDepartment',
            'possibleDuplicateId',
            'duplicateReason',
            'detectedElements',
          ],
        },
      },
    });

    const raw = interaction.output_text?.trim();
    if (!raw) {
      return res.status(502).json({ error: 'The analysis service returned an empty response.' });
    }
    const result = JSON.parse(raw);
    return res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to analyze issue right now.';
    console.error('[AI analyze-issue error]', message);
    return res.status(502).json({ error: message });
  }
});

// POST /api/ai/analytics — Generate actionable civic infrastructure insights
app.post('/api/ai/analytics', checkRateLimit, async (req, res) => {
  const parsed = AnalyticsRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid analytics payload.' });
  }

  const { issues, city, language } = parsed.data;
  if (issues.length === 0) {
    return res.status(400).json({ error: 'No complaints available to analyze yet.' });
  }

  try {
    const ai = getGeminiClient();
    const targetLang = LANG_NAMES[language] || 'English';

    const compact = issues
      .map((i) => `${i.category} | ${i.severity} | ${i.status} | likes:${i.likeCount} | ${i.isRecurring ? 'RECURRING' : 'SINGLE'} | ${i.address} (${i.city})`)
      .join('\n');

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: 'You are a smart city municipal operations analyst. Ground every insight strictly in the provided complaint data. Do not invent numbers.',
      input: `Analyze these ${issues.length} civic complaints for ${city} and output concise operational insights in ${targetLang}:\n\n${compact}`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            executiveSummary: { type: 'string' },
            hotspots: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  area: { type: 'string' },
                  category: { type: 'string' },
                  pattern: { type: 'string' },
                  priority: { type: 'string', enum: ['Low', 'Medium', 'High', 'Critical'] },
                },
                required: ['area', 'category', 'pattern', 'priority'],
              },
            },
            departmentAdvice: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  department: { type: 'string' },
                  recommendation: { type: 'string' },
                },
                required: ['department', 'recommendation'],
              },
            },
            emergingRisks: {
              type: 'array',
              items: { type: 'string' },
            },
          },
          required: ['executiveSummary', 'hotspots', 'departmentAdvice', 'emergingRisks'],
        },
      },
    });

    const raw = interaction.output_text?.trim();
    if (!raw) {
      return res.status(502).json({ error: 'Empty analytics response.' });
    }
    return res.json(JSON.parse(raw));
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to generate analytics right now.';
    console.error('[AI analytics error]', message);
    return res.status(502).json({ error: message });
  }
});

const ChatRequestSchema = z.object({
  language: z.enum(['en', 'hi', 'mr', 'es', 'fr', 'ta']).optional().default('en'),
  messages: z.array(z.object({
    role: z.enum(['user', 'assistant']),
    content: z.string().trim().min(1).max(1500),
  })).min(1).max(16),
  citySummary: z.object({
    totalActive: z.number().int().min(0).max(100000).optional().default(0),
    resolvedCount: z.number().int().min(0).max(100000).optional().default(0),
    criticalCount: z.number().int().min(0).max(100000).optional().default(0),
    topCategories: z.array(z.string().max(60)).max(6).optional().default([]),
    urgentHighlights: z.array(z.string().max(180)).max(5).optional().default([]),
  }).optional(),
});

// POST /api/ai/chat — Conversational CivNora civic assistant (stateless multi-turn)
app.post('/api/ai/chat', checkRateLimit, async (req, res) => {
  const parsed = ChatRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid chat message payload.' });
  }

  const { language, messages, citySummary } = parsed.data;
  const targetLang = LANG_NAMES[language] || 'English';

  const summaryBlock = citySummary
    ? [
        `Current live snapshot in CivNora:`,
        `- Active issues: ${citySummary.totalActive}`,
        `- Resolved issues: ${citySummary.resolvedCount}`,
        `- Critical/emergency open issues: ${citySummary.criticalCount}`,
        citySummary.topCategories.length > 0 ? `- Top categories: ${citySummary.topCategories.join(', ')}` : '',
        citySummary.urgentHighlights.length > 0
          ? `- Urgent open highlights:\n${citySummary.urgentHighlights.map((h) => `  • ${h}`).join('\n')}`
          : '',
      ].filter(Boolean).join('\n')
    : 'No live city snapshot attached.';

  const systemInstruction = [
    `You are the CivNora Assistant, the helpful civic-issue support chatbot for the CivNora platform (Report • Track • Resolve).`,
    `Always reply in ${targetLang}. Keep answers clear, concise, practical, and easy to scan (2-4 short sentences or up to 4 short bullet points; avoid heavy formatting).`,
    `Help citizens with:`,
    `1) Reporting civic problems in the "Report Issue" page (photos, live GPS or searchable Google Map, category, description, and AI triage suggestions).`,
    `2) Understanding priority ranking (Smart Score combines community support 35%, severity 40%, recency 15%, affected citizens 10%) and red urgent cards (serious active issues with high support).`,
    `3) Tracking, supporting (one like per user), following for notifications, commenting, confirming resolution, or reopening unresolved complaints.`,
    `4) Sharing platform suggestions, ratings, or bug reports via the "Feedback" page in the sidebar.`,
    `Strict rules: Ground any city statistics or urgent issue references strictly in the snapshot below. Never invent numbers, issue IDs, officer contact details, or promise exact repair dates. Do not mention internal system architecture, API keys, or admin-only portals.`,
    summaryBlock,
  ].join('\n\n');

  try {
    const ai = getGeminiClient();

    const conversationInput = messages.map((m) =>
      m.role === 'user'
        ? { type: 'user_input' as const, content: [{ type: 'text' as const, text: m.content }] }
        : { type: 'model_output' as const, content: [{ type: 'text' as const, text: m.content }] },
    );

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: systemInstruction,
      input: conversationInput,
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    const reply = interaction.output_text?.trim();
    if (!reply) {
      return res.status(502).json({ error: 'The assistant returned an empty response. Please try again.' });
    }
    return res.json({ reply });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to reach the assistant right now.';
    console.error('[AI chat error]', message);
    return res.status(502).json({ error: message });
  }
});

const MonthlyReportSchema = z.object({
  language: z.enum(['en', 'hi', 'mr', 'es', 'fr', 'ta']).optional().default('en'),
  periodLabel: z.string().max(60).optional().default('Current Month'),
  stats: z.object({
    totalCitizens: z.number().min(0),
    totalComplaints: z.number().min(0),
    pendingCount: z.number().min(0),
    inProgressCount: z.number().min(0),
    resolvedCount: z.number().min(0),
    rejectedCount: z.number().min(0),
    overdueCount: z.number().min(0),
    avgResolutionHours: z.number().min(0),
    activeEmergencies: z.number().min(0),
    totalBudgetAllocated: z.number().min(0),
    totalBudgetSpent: z.number().min(0),
    feedbackCount: z.number().min(0),
    avgRating: z.number().min(0).max(5),
  }),
  departments: z.array(z.object({
    name: z.string().max(80),
    assigned: z.number().min(0),
    resolved: z.number().min(0),
    overdue: z.number().min(0),
  })).max(20).optional().default([]),
  topCategories: z.array(z.object({
    category: z.string().max(40),
    count: z.number().min(0),
  })).max(12).optional().default([]),
});

// POST /api/ai/monthly-report — Generate structured executive monthly civic report (AI recommendations only)
app.post('/api/ai/monthly-report', checkRateLimit, async (req, res) => {
  const parsed = MonthlyReportSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid monthly report request payload.' });
  }

  const { language, periodLabel, stats, departments, topCategories } = parsed.data;
  const targetLang = LANG_NAMES[language] || 'English';

  try {
    const ai = getGeminiClient();
    const prompt = [
      `Draft a concise executive monthly municipal operations report for CivNora (${periodLabel}) in ${targetLang}.`,
      `Ground every number strictly in the real telemetry below. Never invent statistics.`,
      `Platform Stats: ${JSON.stringify(stats)}`,
      `Department Performance: ${JSON.stringify(departments)}`,
      `Top Complaint Categories: ${JSON.stringify(topCategories)}`,
      `Include a clear disclaimer that AI-generated recommendations require human administrative review before policy execution.`,
    ].join('\n\n');

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: 'You are a municipal performance auditor preparing data-grounded executive reports for city administrators. Always emphasize human review for recommendations.',
      input: prompt,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            reportTitle: { type: 'string' },
            periodLabel: { type: 'string' },
            executiveSummary: { type: 'string' },
            kpiNarrative: { type: 'string' },
            departmentPerformance: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  department: { type: 'string' },
                  assessment: { type: 'string' },
                  recommendedAction: { type: 'string' },
                },
                required: ['department', 'assessment', 'recommendedAction'],
              },
            },
            riskAreas: { type: 'array', items: { type: 'string' } },
            budgetObservations: { type: 'array', items: { type: 'string' } },
            nextMonthPriorities: { type: 'array', items: { type: 'string' } },
            disclaimer: { type: 'string' },
          },
          required: [
            'reportTitle',
            'periodLabel',
            'executiveSummary',
            'kpiNarrative',
            'departmentPerformance',
            'riskAreas',
            'budgetObservations',
            'nextMonthPriorities',
            'disclaimer',
          ],
        },
      },
    });

    const raw = interaction.output_text?.trim();
    if (!raw) {
      return res.status(502).json({ error: 'The report generator returned an empty response.' });
    }
    return res.json(JSON.parse(raw));
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to generate monthly report right now.';
    console.error('[AI monthly-report error]', message);
    return res.status(502).json({ error: message });
  }
});

const ReverseGeocodeSchema = z.object({
  lat: z.coerce.number().finite().min(-90).max(90),
  lng: z.coerce.number().finite().min(-180).max(180),
});

interface GeocodeAddressComponent {
  long_name: string;
  short_name: string;
  types: string[];
}

// GET /api/maps/reverse-geocode — Server-side Google Maps Geocoding API proxy (avoids browser CORS trap)
app.get('/api/maps/reverse-geocode', checkRateLimit, async (req, res) => {
  const parsed = ReverseGeocodeSchema.safeParse({
    lat: req.query.lat,
    lng: req.query.lng,
  });
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid latitude or longitude.' });
  }

  const mapsKey = process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY;
  if (!mapsKey) {
    return res.status(503).json({ error: 'Google Maps API key is not configured on the server.' });
  }

  const { lat, lng } = parsed.data;
  try {
    const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${encodeURIComponent(String(lat))},${encodeURIComponent(String(lng))}&key=${encodeURIComponent(mapsKey)}`;
    const resp = await fetch(url);
    if (resp.status === 429) {
      return res.status(429).json({ error: 'Google Maps quota exceeded.', status: 'OVER_QUERY_LIMIT' });
    }
    const data = await resp.json() as {
      status?: string;
      error_message?: string;
      results?: Array<{
        formatted_address?: string;
        place_id?: string;
        address_components?: GeocodeAddressComponent[];
      }>;
    };

    if (data.status === 'OVER_QUERY_LIMIT' || data.status === 'RESOURCE_EXHAUSTED') {
      return res.status(429).json({ error: 'Google Maps quota exceeded.', status: data.status });
    }
    if (data.status === 'ZERO_RESULTS' || !data.results || data.results.length === 0) {
      return res.json({ formattedAddress: '', city: '', state: '', pinCode: '', placeId: '' });
    }
    if (data.status !== 'OK') {
      return res.status(502).json({ error: data.error_message || `Geocoding failed (${data.status}).` });
    }

    const best = data.results[0];
    const comps = best.address_components || [];
    const pick = (types: string[]) => comps.find((c) => types.some((t) => c.types.includes(t)))?.long_name || '';

    const city =
      pick(['locality']) ||
      pick(['sublocality_level_1', 'sublocality']) ||
      pick(['administrative_area_level_2']);
    const state = pick(['administrative_area_level_1']);
    const pinCode = pick(['postal_code']);

    return res.json({
      formattedAddress: best.formatted_address || '',
      city,
      state,
      pinCode,
      placeId: best.place_id || '',
    });
  } catch (err) {
    console.error('[Reverse geocode error]', err instanceof Error ? err.message : err);
    return res.status(502).json({ error: 'Unable to resolve street address.' });
  }
});

const SearchLocationSchema = z.object({
  q: z.string().trim().min(2).max(200),
});

// GET /api/maps/search-location — Server-side Google Maps Geocoding search proxy (avoids browser CORS trap)
app.get('/api/maps/search-location', checkRateLimit, async (req, res) => {
  const parsed = SearchLocationSchema.safeParse({ q: req.query.q });
  if (!parsed.success) {
    return res.status(400).json({ error: 'Enter at least 2 characters to search a location.' });
  }

  const mapsKey = process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY;
  if (!mapsKey) {
    return res.status(503).json({ error: 'Google Maps API key is not configured on the server.' });
  }

  try {
    const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(parsed.data.q)}&key=${encodeURIComponent(mapsKey)}`;
    const resp = await fetch(url);
    if (resp.status === 429) {
      return res.status(429).json({ error: 'Google Maps quota exceeded.', status: 'OVER_QUERY_LIMIT' });
    }
    const data = await resp.json() as {
      status?: string;
      error_message?: string;
      results?: Array<{
        formatted_address?: string;
        place_id?: string;
        geometry?: { location?: { lat?: number; lng?: number } };
        address_components?: GeocodeAddressComponent[];
      }>;
    };

    if (data.status === 'OVER_QUERY_LIMIT' || data.status === 'RESOURCE_EXHAUSTED') {
      return res.status(429).json({ error: 'Google Maps quota exceeded.', status: data.status });
    }
    if (data.status === 'ZERO_RESULTS' || !data.results) {
      return res.json({ results: [] });
    }
    if (data.status !== 'OK') {
      return res.status(502).json({ error: data.error_message || `Location search failed (${data.status}).` });
    }

    const mapped = data.results
      .filter((r) => typeof r.geometry?.location?.lat === 'number' && typeof r.geometry?.location?.lng === 'number')
      .slice(0, 5)
      .map((r) => {
        const comps = r.address_components || [];
        const pick = (types: string[]) => comps.find((c) => types.some((t) => c.types.includes(t)))?.long_name || '';
        const city =
          pick(['locality']) ||
          pick(['sublocality_level_1', 'sublocality']) ||
          pick(['administrative_area_level_2']);
        const state = pick(['administrative_area_level_1']);
        const pinCode = pick(['postal_code']);
        return {
          placeId: r.place_id || '',
          formattedAddress: r.formatted_address || '',
          city,
          state,
          pinCode,
          lat: Number((r.geometry!.location!.lat as number).toFixed(6)),
          lng: Number((r.geometry!.location!.lng as number).toFixed(6)),
        };
      });

    return res.json({ results: mapped });
  } catch (err) {
    console.error('[Search location error]', err instanceof Error ? err.message : err);
    return res.status(502).json({ error: 'Unable to search locations right now.' });
  }
});

// Health endpoint
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'civnora' });
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        return res.status(404).json({ error: 'Not found' });
      }
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        return res.sendFile(indexHtml);
      }
      return res.status(404).send('Build output not found.');
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CivNora server listening on http://localhost:${PORT}`);
  });
}

startServer();
