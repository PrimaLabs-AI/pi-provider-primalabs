import type { RefreshModelsContext } from "@earendil-works/pi-ai";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

// PRIMALABS_BASE_URL overrides the endpoint (a models.json baseUrl does not apply to extension providers).
const BASE_URL = (process.env.PRIMALABS_BASE_URL || "https://api.primalabs.ai/v1").replace(/\/+$/, "");
const DEFAULT_CONTEXT = 1048576;

// Prices change often, so the package reports no cost rather than a figure that may be stale.
const NO_COST = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
// The endpoint takes a top-level reasoning_effort; the accepted values come from GET /v1/models.
const COMPAT = { thinkingFormat: "openai" as const, supportsReasoningEffort: true };
const PI_LEVELS = ["minimal", "low", "medium", "high", "xhigh", "max"] as const;

/** The fields of a GET /v1/models entry this extension reads. */
interface CatalogModel {
	id: string;
	mode?: string | null;
	context_length?: number | null;
	max_output_tokens?: number | null;
	input_modalities?: string[];
	supports_reasoning?: boolean;
	supports_function_calling?: boolean;
	reasoning_effort_accepted?: Record<string, string[]>;
}

type ThinkingLevelMap = Partial<Record<"off" | (typeof PI_LEVELS)[number], string | null>>;

const ALL_EFFORTS = ["none", "minimal", "low", "medium", "high", "xhigh", "max"];
const KIMI_EFFORTS = ["none", "low", "high", "max"];

function snapshot(id: string, maxOutput: number, image: boolean, efforts: string[]): CatalogModel {
	return {
		id: `primalabs-ai/${id}`,
		max_output_tokens: maxOutput,
		input_modalities: image ? ["text", "image"] : ["text"],
		supports_reasoning: true,
		reasoning_effort_accepted: { "/v1/chat/completions": efforts },
	};
}

// Snapshot of GET /v1/models (2026-12-17). Pi fetches the live catalog only in interactive
// sessions and on `pi update`, so print mode and --list-models use this list.
const SNAPSHOT: CatalogModel[] = [
	snapshot("Kimi-K3.1-Pro", 1048576, true, KIMI_EFFORTS),
	snapshot("Kimi-K3.1-Pro-fast", 32768, true, KIMI_EFFORTS),
	snapshot("DeepSeek-V4.1-Flash-1017", 1048576, true, ALL_EFFORTS),
	snapshot("MiMo-V2.6-Pro", 1048576, true, ALL_EFFORTS),
	snapshot("Nemotron-3.5-Super-VL-NVFP4", 1048576, true, ALL_EFFORTS),
	snapshot("Nemotron-3.5-Lightning-NVFP4", 1048576, false, ALL_EFFORTS),
	snapshot("Ergo", 1048576, false, ALL_EFFORTS),
];

/** Offer each pi thinking level only when the model accepts that reasoning_effort value. */
function thinkingLevels(accepted: string[] | undefined): ThinkingLevelMap | undefined {
	if (!accepted?.length) return undefined;
	const map: ThinkingLevelMap = { off: accepted.includes("none") ? "none" : null };
	for (const level of PI_LEVELS) map[level] = accepted.includes(level) ? level : null;
	return map;
}

function toPiModel(m: CatalogModel) {
	const reasoning = m.supports_reasoning === true;
	return {
		id: m.id,
		name: m.id.replace(/^primalabs-ai\//, "").replace(/-/g, " "),
		reasoning,
		thinkingLevelMap: reasoning ? thinkingLevels(m.reasoning_effort_accepted?.["/v1/chat/completions"]) : undefined,
		input: m.input_modalities?.includes("image") ? ["text" as const, "image" as const] : ["text" as const],
		cost: NO_COST,
		// Every PrimaLabs model serves a 1M window; some do not report it yet.
		contextWindow: m.context_length ?? DEFAULT_CONTEXT,
		maxTokens: m.max_output_tokens ?? 32768,
		compat: COMPAT,
	};
}

const FALLBACK_MODELS = SNAPSHOT.map(toPiModel);

function apiKey(context: RefreshModelsContext): string | undefined {
	const key = context.credential?.type === "api_key" ? context.credential.key : undefined;
	return key && !key.startsWith("$") ? key : process.env.PRIMALABS_API_KEY;
}

export default function (pi: ExtensionAPI) {
	pi.registerProvider("primalabs", {
		name: "PrimaLabs",
		baseUrl: BASE_URL,
		api: "openai-completions",
		apiKey: "$PRIMALABS_API_KEY",
		models: FALLBACK_MODELS,
		async refreshModels(context) {
			const key = apiKey(context);
			if (!context.allowNetwork || !key) return FALLBACK_MODELS;
			const response = await fetch(`${context.baseUrl ?? BASE_URL}/models`, {
				headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
				signal: context.signal,
			});
			if (!response.ok) throw new Error(`PrimaLabs GET /models returned HTTP ${response.status}`);
			const body = (await response.json()) as { data?: CatalogModel[] };
			const models = (body.data ?? [])
				.filter((m) => m.supports_function_calling !== false && (m.mode ?? "chat") === "chat")
				.map(toPiModel);
			return models.length ? models : FALLBACK_MODELS;
		},
	});
}
