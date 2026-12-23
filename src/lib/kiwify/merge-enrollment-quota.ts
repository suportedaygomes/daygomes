import { normalizeCorrectionQuota } from "@/lib/editais/enrollment-quota";

/**
 * Combina cota já existente na inscrição com a cota do produto Kiwify recém-comprado.
 *
 * - Produto com 0 correções (mentoria só conteúdo): não reduz cota; mantém pacotes já comprados.
 * - Produto com correções: usa o maior valor (upgrade de pacote).
 */
export function mergeKiwifyEnrollmentQuota(
  existingQuota: number | null | undefined,
  purchasedQuota: number,
): number {
  const current = normalizeCorrectionQuota(existingQuota ?? 0);
  const purchased = normalizeCorrectionQuota(purchasedQuota);

  if (purchased === 0) {
    return current;
  }

  return Math.max(current, purchased);
}
