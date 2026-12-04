import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { DrugReferenceEntry, searchDrugFormulary } from './src/lib/drugFormulary.ts';
import { createAuthRouter, ensureBootstrapAdmin } from './src/server/authApi.ts';
import { createPharmacyRouter } from './src/server/pharmacyApi.ts';
import { connectToMongo } from './src/server/mongo.ts';
import type { DosageForm } from './src/types/pharmacy.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MAP_FORM_TO_DOSAGE: Array<[RegExp, DosageForm]> = [
  [/cap(sule)?/i, 'Capsule'],
  [/tab(let)?|loz|chew/i, 'Tablet'],
  [/susp|syrup|sol(ution)?|oral liq/i, 'Syrup'],
  [/inj|amp|vial|syringe/i, 'Injection'],
  [/cream|oint|gel|lotion|topical/i, 'Cream'],
  [/inhal|aerosol|spray/i, 'Inhaler'],
  [/drop|ophth|otic/i, 'Drops'],
];

function inferDosageForm(text: string): DosageForm {
  for (const [pattern, form] of MAP_FORM_TO_DOSAGE) {
    if (pattern.test(text)) return form;
  }
  return 'Tablet';
}

function buildSkuFromName(name: string, strength: string): string {
  const code = name.replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 3) || 'MED';
  const num = strength.match(/\d+/)?.[0]?.slice(0, 4) || '01';
  return `RX-${code}-${num}`;
}

async function searchRxTermsFallback(queryText: string): Promise<DrugReferenceEntry[]> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);

  try {
    const url = `https://clinicaltables.nlm.nih.gov/api/rxterms/v3/search?terms=${encodeURIComponent(
      queryText
    )}&ef=STRENGTHS_AND_FORMS&maxList=5`;
    const resp = await fetch(url, { signal: controller.signal });
    if (!resp.ok) return [];

    const data = (await resp.json()) as unknown[];
    const extra = (data[2] as { STRENGTHS_AND_FORMS?: string[][] } | undefined)?.STRENGTHS_AND_FORMS;
    const displayList = Array.isArray(data[3]) ? (data[3] as string[][]) : [];

    const results: DrugReferenceEntry[] = [];
    for (let i = 0; i < displayList.length; i += 1) {
      const rawDisplay = String(displayList[i]?.[0] ?? '').trim();
      if (!rawDisplay) continue;

      const cleanName = rawDisplay.replace(/\s*\([^)]*\)\s*$/, '').trim();
      const strengths = Array.isArray(extra?.[i]) ? extra[i] : [];
      const firstStrengthAndForm = String(strengths[0] ?? '').trim();
      const strengthMatch = firstStrengthAndForm.match(/[\d.]+\s*(mg|mcg|g|ml|%|iu)(\s*\/\s*[\d.]*\s*(ml|5ml|g))?/i);
      const strength = strengthMatch ? strengthMatch[0].trim() : 'Standard';
      const dosageForm = inferDosageForm(`${rawDisplay} ${firstStrengthAndForm}`);
      const isSolidPack = dosageForm === 'Tablet' || dosageForm === 'Capsule';

      results.push({
        name: cleanName,
        genericName: cleanName,
        sku: buildSkuFromName(cleanName, strength),
        strength,
        dosageForm,
        category: 'Other',
        productClassification: 'Generic (Rx)',
        manufacturer: 'Standard Generic Supplier',
        storageLocation: 'Bay A-01',
        banigPerBox: isSolidPack ? 10 : 1,
        pcsPerBanig: isSolidPack ? 10 : 1,
        costPrice: isSolidPack ? 6.0 : 120.0,
        sellingPrice: isSolidPack ? 10.0 : 195.0,
        requiresPrescription: true,
        summary: `${firstStrengthAndForm || dosageForm} · Clinical drug reference entry`,
      });
    }

    return results.slice(0, 6);
  } catch {
    return [];
  } finally {
    clearTimeout(timeout);
  }
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  const database = await connectToMongo();
  await ensureBootstrapAdmin(database);
  app.use(express.json({ limit: '2mb' }));
  app.use('/api/auth', createAuthRouter(database));
  app.use('/api/data', createPharmacyRouter(database));

  app.post('/api/search-drugs', async (req: Request, res: Response) => {
    try {
      const rawQuery = req.body?.query;
      if (typeof rawQuery !== 'string' || rawQuery.trim().length < 1) {
        res.status(400).json({ error: 'Enter at least 1 letter to search a medication.' });
        return;
      }
      const queryText = rawQuery.trim().slice(0, 120);

      let results = searchDrugFormulary(queryText);
      if (results.length === 0 && queryText.length >= 2) {
        results = await searchRxTermsFallback(queryText);
      }

      res.json({ results });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to search drug database.';
      res.status(500).json({ error: message });
    }
  });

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
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Veridian Rx server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
