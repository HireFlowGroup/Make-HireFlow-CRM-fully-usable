import type {
  CompanyValidationResult,
  DiscoveryCompanyType,
  DiscoveryUrlCategory,
  DiscoveryUrlInput,
  UrlClassificationResult,
} from "@/features/company-finder/discovery/discovery-quality.types";
import {
  DISCOVERY_TYPE_SCORES,
  URL_CATEGORY_TO_COMPANY_TYPE,
} from "@/features/company-finder/discovery/discovery-quality.types";
import { inferUrlCategoryHeuristic } from "@/features/company-finder/discovery/discovery-heuristics";
import { isOpenAIConfigured } from "@/lib/env";
import { getOpenAIClient } from "@/lib/openai/client";

const AI_DECISION_PROMPT = `Is dit de officiële website van een bedrijf?

Antwoord uitsluitend met:

company
not_company

Confidence: 0-100`;

export async function classifyDiscoveryUrls(
  inputs: DiscoveryUrlInput[],
): Promise<UrlClassificationResult[]> {
  if (inputs.length === 0) return [];

  const decisions = await decideCompanyUrls(inputs);
  return inputs.map((input, index) => {
    const decision = decisions[index]!;
    return {
      url: input.url,
      title: input.title,
      category: decision.verdict === "company" ? "company" : inferUrlCategoryHeuristic(input),
      source: decision.source,
    };
  });
}

/**
 * AI as sole decision maker for company vs not_company + confidence 0–100.
 */
export async function decideCompanyUrls(
  inputs: DiscoveryUrlInput[],
): Promise<CompanyValidationResult[]> {
  if (inputs.length === 0) return [];

  if (!isOpenAIConfigured()) {
    return inputs.map((input) => heuristicCompanyValidation(input));
  }

  try {
    const client = getOpenAIClient();
    const results: CompanyValidationResult[] = [];

    // Batch lightly to keep answers aligned with the exclusive response format.
    const batchSize = 8;
    for (let offset = 0; offset < inputs.length; offset += batchSize) {
      const batch = inputs.slice(offset, offset + batchSize);
      const batchResults = await decideCompanyBatch(client, batch);
      results.push(...batchResults);
    }

    return results;
  } catch {
    return inputs.map((input) => heuristicCompanyValidation(input));
  }
}

async function decideCompanyBatch(
  client: ReturnType<typeof getOpenAIClient>,
  batch: DiscoveryUrlInput[],
): Promise<CompanyValidationResult[]> {
  const payload = batch.map((input, index) => ({
    id: index,
    url: input.url,
    title: input.title,
    description: input.description ?? "",
  }));

  const prompt = `${AI_DECISION_PROMPT}

Beoordeel elke URL hieronder. Antwoord ALLEEN als JSON:
{
  "results": [
    { "id": 0, "verdict": "company", "confidence": 85 }
  ]
}

Regels:
- verdict is exact "company" of "not_company"
- confidence is een geheel getal 0-100
- company = officiële bedrijfswebsite
- not_company = wikipedia, gemeente, blog, nieuws, vacaturebank, directory, forum of andere non-company pagina

Input:
${JSON.stringify(payload, null, 2)}`;

  const response = await client.chat.completions.create({
    model: "gpt-4o-mini",
    messages: [{ role: "user", content: prompt }],
    response_format: { type: "json_object" },
    temperature: 0,
    max_tokens: 1200,
  });

  const content = response.choices[0]?.message?.content;
  if (!content) {
    return batch.map((input) => heuristicCompanyValidation(input));
  }

  const parsed = JSON.parse(content) as {
    results?: Array<{ id: number; verdict?: string; confidence?: number; category?: string }>;
  };

  const byId = new Map((parsed.results ?? []).map((row) => [row.id, row]));

  return batch.map((input, index) => {
    const row = byId.get(index);
    if (!row) return heuristicCompanyValidation(input);
    return mapDecisionRow(row, input);
  });
}

export async function validateCompanyCandidates(
  items: Array<DiscoveryUrlInput & { signalCount?: number; signalSummary?: string }>,
): Promise<CompanyValidationResult[]> {
  return decideCompanyUrls(items);
}

function heuristicCompanyValidation(item: DiscoveryUrlInput): CompanyValidationResult {
  const urlCategory = inferUrlCategoryHeuristic(item);

  if (urlCategory !== "company") {
    const companyType = URL_CATEGORY_TO_COMPANY_TYPE[urlCategory] ?? "spam";
    return {
      verdict: "not_company",
      confidence: 20,
      companyType,
      score: DISCOVERY_TYPE_SCORES[companyType],
      source: "heuristic",
    };
  }

  return {
    verdict: "company",
    confidence: 65,
    companyType: "company_website",
    score: 65,
    source: "heuristic",
  };
}

function mapDecisionRow(
  row: { verdict?: string; confidence?: number; category?: string },
  input: DiscoveryUrlInput,
): CompanyValidationResult {
  const parsed = parseExclusiveAiAnswer(row);
  const verdict = parsed.verdict;
  const confidence = clampConfidence(parsed.confidence);

  if (verdict === "company") {
    return {
      verdict: "company",
      confidence,
      companyType: confidence >= 80 ? "company_website" : confidence >= 70 ? "holding" : "agency",
      score: confidence,
      source: "ai",
    };
  }

  const companyType =
    URL_CATEGORY_TO_COMPANY_TYPE[inferUrlCategoryHeuristic(input)] ?? "spam";

  return {
    verdict: "not_company",
    confidence,
    companyType,
    score: confidence,
    source: "ai",
  };
}

function parseExclusiveAiAnswer(row: {
  verdict?: string;
  confidence?: number;
  category?: string;
}): { verdict: "company" | "not_company"; confidence: number } {
  const rawVerdict = (row.verdict ?? row.category ?? "").toLowerCase().trim();
  const verdict: "company" | "not_company" =
    rawVerdict === "company" || rawVerdict.startsWith("company")
      ? "company"
      : "not_company";

  const confidence =
    typeof row.confidence === "number" && Number.isFinite(row.confidence)
      ? row.confidence
      : verdict === "company"
        ? 60
        : 20;

  return { verdict, confidence };
}

/** Parse free-text AI answers shaped like the exclusive prompt. */
export function parseAiDecisionText(text: string): {
  verdict: "company" | "not_company";
  confidence: number;
} {
  const lower = text.toLowerCase();
  const verdict: "company" | "not_company" = /\bnot_company\b/.test(lower)
    ? "not_company"
    : /\bcompany\b/.test(lower)
      ? "company"
      : "not_company";

  const confidenceMatch = text.match(/confidence\s*[:=]?\s*(\d{1,3})/i);
  const confidence = confidenceMatch ? Number(confidenceMatch[1]) : verdict === "company" ? 60 : 20;

  return { verdict, confidence: clampConfidence(confidence) };
}

function clampConfidence(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

function normalizeCategory(value: string): DiscoveryUrlCategory {
  const allowed: DiscoveryUrlCategory[] = [
    "company",
    "directory",
    "blog",
    "news",
    "government",
    "listing",
    "jobboard",
    "social",
    "forum",
    "unknown",
  ];

  const normalized = value.toLowerCase().trim() as DiscoveryUrlCategory;
  return allowed.includes(normalized) ? normalized : "unknown";
}

function normalizeCompanyType(
  value: string | undefined,
  verdict: "company" | "not_company",
): DiscoveryCompanyType {
  const allowed: DiscoveryCompanyType[] = [
    "company_website",
    "holding",
    "agency",
    "directory",
    "news",
    "government",
    "spam",
  ];

  const normalized = (value ?? "").toLowerCase().trim() as DiscoveryCompanyType;
  if (allowed.includes(normalized)) return normalized;

  return verdict === "company" ? "company_website" : "spam";
}

/** Single-URL AI validation. */
export async function validateSingleCompany(
  input: DiscoveryUrlInput & { signalCount?: number; signalSummary?: string },
): Promise<CompanyValidationResult> {
  const [result] = await decideCompanyUrls([input]);
  return result ?? heuristicCompanyValidation(input);
}

export { AI_DECISION_PROMPT, normalizeCategory, normalizeCompanyType };
