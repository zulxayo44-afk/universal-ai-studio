export class ApiError extends Error {
  constructor(message: string, public status: number, public code?: string) {
    super(message);
  }
}

export async function api<T = unknown>(url: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {};
  const res = await fetch(url, {
    ...rest,
    headers: json !== undefined ? { "Content-Type": "application/json", ...(rest.headers ?? {}) } : rest.headers,
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const issues = (data as { issues?: { path: string; message: string }[] }).issues;
    const msg = issues?.length ? issues.map((i) => `${i.path}: ${i.message}`).join("; ") : (data as { error?: string }).error;
    throw new ApiError(msg || `Request failed (${res.status})`, res.status, (data as { code?: string }).code);
  }
  return data as T;
}

export type Output = { path: string; mime: string; url?: string | null };
export type Gen = {
  id: string;
  kind: "image" | "video" | "audio" | "text";
  operation: string;
  provider: string;
  model: string | null;
  prompt: string | null;
  status: "queued" | "processing" | "finalizing" | "succeeded" | "failed" | "cancelled";
  progress: number | null;
  outputs: Output[];
  result_text?: unknown;
  error: string | null;
  cost_credits: number;
  credit_state: string;
  saved: boolean;
  created_at: string;
  completed_at: string | null;
};

export const isTerminal = (s: Gen["status"]) => s === "succeeded" || s === "failed" || s === "cancelled";
