import "server-only";

import type { CompanySearchCriteria, ExternalCompanyCandidate } from "@/features/lead-intelligence/domain";
import { createEmptyCandidate } from "@/features/lead-intelligence/providers/types";
import {
  cleanCompanyTitle,
  extractDomain,
  normalizeCompanyName,
} from "@/features/lead-intelligence/services/recruitment-normalize";
import { decideCompanyUrls } from "@/features/company-finder/discovery/discovery-ai-classifier";
import {
  applyDiscoveryHeuristics,
  rejectionReasonFromHeuristic,
} from "@/features/company-finder/discovery/discovery-heuristics";
import { evaluateDiscoveryDecision } from "@/features/company-finder/discovery/discovery-decision";
import {
  fetchHomepageSignals,
  formatCompanyAcceptanceSignals,
  formatHomepageSignals,
} from "@/features/company-finder/discovery/homepage-signals";
import type {
  DiscoveryQualityReport,
  DiscoveryUrlCategory,
  QualifiedDiscoveryCandidate,
  RejectedDiscoveryUrl,
} from "@/features/company-finder/discovery/discovery-quality.types";
import { DISCOVERY_REVIEW_CONFIDENCE_MIN } from "@/features/company-finder/discovery/discovery-quality.types";
import { getLeadIntelligenceConfig } from "@/features/lead-intelligence/config/providers.config";
import { runWithConcurrencySettled } from "@/lib/async/run-with-concurrency-settled";
import { logDiscoveryRejection, logPipelinePhase } from "@/lib/company-finder/pipeline-logger";

export type TavilyDiscoveryResult = {
  title: string;
  url: string;
  description?: string | null;
};

export type DiscoveryQualityGateResult = {
  qualified: QualifiedDiscoveryCandidate[];
  rejected: RejectedDiscoveryUrl[];
  report: DiscoveryQualityReport;
};

function emptyReport(totalUrls = 0): DiscoveryQualityReport {
  return {
    totalUrls,
    rejected: 0,
    blogs: 0,
    directories: 0,
    listings: 0,
    news: 0,
    government: 0,
    social: 0,
    jobboards: 0,
    forums: 0,
    unknown: 0,
    realCompanies: 0,
    review: 0,
    saved: 0,
    rejectedByHeuristics: 0,
    rejectedByAiCategory: 0,
    rejectedByHomepageSignals: 0,
    rejectedByAiValidation: 0,
    rejectedByScore: 0,
    rejectedByDuplicate: 0,
    rejectedByLowConfidence: 0,
  };
}

function incrementCategory(report: DiscoveryQualityReport, category: DiscoveryUrlCategory) {
  switch (category) {
    case "blog":
      report.blogs += 1;
      break;
    case "directory":
      report.directories += 1;
      break;
    case "listing":
      report.listings += 1;
      break;
    case "news":
      report.news += 1;
      break;
    case "government":
      report.government += 1;
      break;
    case "social":
      report.social += 1;
      break;
    case "jobboard":
      report.jobboards += 1;
      break;
    case "forum":
      report.forums += 1;
      break;
    case "unknown":
      report.unknown += 1;
      break;
    default:
      break;
  }
}

function reject(
  report: DiscoveryQualityReport,
  rejected: RejectedDiscoveryUrl[],
  entry: RejectedDiscoveryUrl,
  jobId?: string,
) {
  report.rejected += 1;
  incrementCategory(report, entry.category);
  rejected.push(entry);
  logDiscoveryRejection({
    url: entry.url,
    title: entry.title,
    reason: entry.reason,
    detail: entry.detail,
    score: entry.score,
    jobId,
  });
}

function toCandidate(
  result: TavilyDiscoveryResult,
  criteria: CompanySearchCriteria,
  provider: string,
): ExternalCompanyCandidate | null {
  const name = cleanCompanyTitle(result.title);
  if (!name || name.length < 2) return null;

  const domain = extractDomain(result.url);

  return createEmptyCandidate({
    externalId: `${provider}:${domain ?? normalizeCompanyName(name)}`,
    name,
    normalizedName: normalizeCompanyName(name),
    website: result.url.startsWith("http") ? result.url : null,
    domain,
    city: criteria.city ?? null,
    region: criteria.region ?? null,
    province: criteria.region ?? null,
    sector: criteria.sector ?? null,
    source: provider,
    sourceUrl: result.url,
    description: result.description ?? null,
    confidence: 0.65,
    vacancyCount: 0,
  });
}

/**
 * Discovery quality gate:
 * 1. Dedup → duplicate
 * 2. High-confidence heuristics only (wikipedia/gemeente/blog/nieuws/vacaturebank/directory/forum)
 * 3. Homepage company signals (contact/phone/email/linkedin/address/kvk/over ons)
 * 4. AI decision maker (company/not_company + confidence)
 * 5. confidence > 70 → always accept (Companies)
 * 6. confidence 50–70 → Review (requires ≥1 company signal)
 */
export async function runDiscoveryQualityGate(input: {
  results: TavilyDiscoveryResult[];
  criteria: CompanySearchCriteria;
  provider?: string;
  jobId?: string;
}): Promise<DiscoveryQualityGateResult> {
  const config = getLeadIntelligenceConfig();
  const provider = input.provider ?? "tavily";
  const report = emptyReport(input.results.length);
  const rejected: RejectedDiscoveryUrl[] = [];
  const qualified: QualifiedDiscoveryCandidate[] = [];

  logPipelinePhase({
    phase: "DISCOVERY",
    provider,
    status: "started",
    resultCount: input.results.length,
    jobId: input.jobId,
  });

  const seen = new Set<string>();
  const heuristicPassed: Array<{
    result: TavilyDiscoveryResult;
    candidate: ExternalCompanyCandidate;
  }> = [];

  for (const result of input.results) {
    const dedupeKey = extractDomain(result.url) ?? normalizeCompanyName(cleanCompanyTitle(result.title));
    if (seen.has(dedupeKey)) {
      report.rejectedByDuplicate += 1;
      reject(
        report,
        rejected,
        {
          url: result.url,
          title: result.title,
          category: "unknown",
          reason: "duplicate",
          detail: `Duplicate domein/naam: ${dedupeKey}`,
        },
        input.jobId,
      );
      continue;
    }
    seen.add(dedupeKey);

    const heuristic = applyDiscoveryHeuristics({
      url: result.url,
      title: result.title,
      description: result.description,
    });

    if (heuristic.rejected && heuristic.highConfidence !== false) {
      const category = heuristic.category ?? "unknown";
      const reason = rejectionReasonFromHeuristic(heuristic);
      report.rejectedByHeuristics += 1;
      reject(
        report,
        rejected,
        {
          url: result.url,
          title: result.title,
          category,
          reason,
          detail: heuristic.detail ?? "Heuristische afwijzing (hoge zekerheid)",
        },
        input.jobId,
      );
      continue;
    }

    const candidate = toCandidate(result, input.criteria, provider);
    if (!candidate?.website) {
      report.rejectedByHeuristics += 1;
      reject(
        report,
        rejected,
        {
          url: result.url,
          title: result.title,
          category: "unknown",
          reason: "missing_website",
          detail: "Geen bruikbare website",
        },
        input.jobId,
      );
      continue;
    }

    heuristicPassed.push({ result, candidate });
  }

  if (heuristicPassed.length === 0) {
    logPipelinePhase({
      phase: "DISCOVERY",
      provider,
      status: "completed",
      resultCount: 0,
      jobId: input.jobId,
    });
    return { qualified, rejected, report };
  }

  const homepageResults = await runWithConcurrencySettled(
    heuristicPassed.map(({ result, candidate }) => async () => {
      const homepage = await fetchHomepageSignals(result.url, config.crawlerTimeoutMs);
      return { result, candidate, homepage };
    }),
    config.companyProcessingConcurrency,
  );

  const signalReady: Array<{
    result: TavilyDiscoveryResult;
    candidate: ExternalCompanyCandidate;
    signalCount: number;
    companySignalCount: number;
    hasCompanyAcceptanceSignal: boolean;
    signalSummary: string;
    companySignalSummary: string;
  }> = [];

  for (const settled of homepageResults) {
    if (settled.status === "rejected") continue;
    const { result, candidate, homepage } = settled.value;
    signalReady.push({
      result,
      candidate,
      signalCount: homepage.signalCount,
      companySignalCount: homepage.companySignalCount,
      hasCompanyAcceptanceSignal: homepage.hasCompanyAcceptanceSignal,
      signalSummary: formatHomepageSignals(homepage.signals),
      companySignalSummary: formatCompanyAcceptanceSignals(homepage.signals),
    });
  }

  const decisions = await decideCompanyUrls(
    signalReady.map(({ result }) => ({
      url: result.url,
      title: result.title,
      description: result.description,
    })),
  );

  for (let index = 0; index < signalReady.length; index += 1) {
    const entry = signalReady[index]!;
    const decision = decisions[index]!;
    const confidence = decision.confidence;
    const outcome = evaluateDiscoveryDecision({
      verdict: decision.verdict,
      confidence,
      hasCompanyAcceptanceSignal: entry.hasCompanyAcceptanceSignal,
    });

    if (outcome.action === "reject") {
      if (outcome.reason === "missing_company_signals") {
        report.rejectedByHomepageSignals += 1;
      } else {
        report.rejectedByAiValidation += 1;
        report.rejectedByLowConfidence += 1;
        if (outcome.reason === "low_confidence" && confidence < DISCOVERY_REVIEW_CONFIDENCE_MIN) {
          report.rejectedByScore += 1;
        }
      }

      reject(
        report,
        rejected,
        {
          url: entry.result.url,
          title: entry.result.title,
          category:
            outcome.reason === "blog"
              ? "blog"
              : outcome.reason === "directory"
                ? "directory"
                : outcome.reason === "government"
                  ? "government"
                  : decision.verdict === "company"
                    ? "company"
                    : "unknown",
          reason: outcome.reason,
          detail: outcome.detail,
          score: outcome.confidence,
        },
        input.jobId,
      );
      continue;
    }

    if (outcome.saveStatus === "review") {
      report.review += 1;
    }
    report.realCompanies += 1;
    qualified.push(
      buildQualified(entry, decision.companyType, outcome.confidence, outcome.saveStatus, provider),
    );
  }

  logPipelinePhase({
    phase: "DISCOVERY",
    provider,
    status: "completed",
    resultCount: qualified.length,
    jobId: input.jobId,
  });

  return { qualified, rejected, report };
}

function buildQualified(
  entry: {
    result: TavilyDiscoveryResult;
    candidate: ExternalCompanyCandidate;
    signalCount: number;
    companySignalCount: number;
    companySignalSummary: string;
    signalSummary: string;
  },
  companyType: QualifiedDiscoveryCandidate["companyType"],
  confidence: number,
  saveStatus: QualifiedDiscoveryCandidate["saveStatus"],
  provider: string,
): QualifiedDiscoveryCandidate {
  const discoveryReason = [
    `ai:company`,
    `confidence:${confidence}`,
    `save:${saveStatus}`,
    `company_signals:${entry.companySignalCount}`,
    entry.companySignalSummary || entry.signalSummary || "geen",
  ].join(" | ");

  return {
    candidate: {
      ...entry.candidate,
      confidence: confidence / 100,
      description: entry.candidate.description,
    },
    companyType,
    companyConfidence: confidence,
    discoveryReason,
    discoveryProvider: provider,
    urlCategory: "company",
    homepageSignalCount: entry.signalCount,
    saveStatus,
  };
}

export { countHomepageSignals } from "@/features/company-finder/discovery/homepage-signals";
