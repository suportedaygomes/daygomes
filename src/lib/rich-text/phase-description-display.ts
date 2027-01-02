import {
  looksLikePhaseDescriptionHtml,
} from "@/lib/rich-text/phase-description-plain";
import { stripDangerousPhaseDescriptionHtml } from "@/lib/rich-text/strip-dangerous-html";

/** Sem isomorphic-dompurify — seguro em SSR/Vercel (só exibição). */
export function normalizePhaseDescriptionForDisplay(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (looksLikePhaseDescriptionHtml(trimmed)) {
    return stripDangerousPhaseDescriptionHtml(trimmed);
  }
  const escaped = trimmed
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  return `<p style="white-space: pre-wrap">${escaped}</p>`;
}