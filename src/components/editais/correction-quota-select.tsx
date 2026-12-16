import { MAX_CORRECTION_QUOTA, MIN_KIWIFY_CORRECTION_QUOTA } from "@/lib/editais/enrollment-quota";

type CorrectionQuotaSelectProps = {
  value: number;
  onChange: (value: number) => void;
  id?: string;
  /** Texto do campo no formulário de edital vs mapeamento Kiwify */
  variant: "edital-default" | "kiwify-product";
};

function clampQuota(value: number, min: number, max: number) {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

export function CorrectionQuotaSelect({
  value,
  onChange,
  id,
  variant,
}: CorrectionQuotaSelectProps) {
  const min =
    variant === "edital-default" ? MIN_KIWIFY_CORRECTION_QUOTA : MIN_KIWIFY_CORRECTION_QUOTA;

  const label =
    variant === "edital-default"
      ? "Correções na compra principal (Kiwify)"
      : "Correções incluídas nesta compra";

  const hint =
    variant === "edital-default"
      ? `Quantidade de envios corrigidos na compra principal desta mentoria (0 = só conteúdo; 1 a ${MAX_CORRECTION_QUOTA} = com correções).`
      : `Use 0 se o produto for só acesso. Pacotes e compra principal: de 1 a ${MAX_CORRECTION_QUOTA}.`;

  return (
    <div className="flex flex-col gap-2 text-sm font-medium">
      <label className="flex flex-col gap-2" htmlFor={id}>
        {label}
        <input
          id={id}
          type="number"
          className="field-input max-w-xs tabular-nums"
          min={min}
          max={MAX_CORRECTION_QUOTA}
          step={1}
          value={value}
          onChange={(event) => {
            const raw = event.target.value;
            if (raw === "") return;
            onChange(clampQuota(Number(raw), min, MAX_CORRECTION_QUOTA));
          }}
          onBlur={() => {
            onChange(clampQuota(value, min, MAX_CORRECTION_QUOTA));
          }}
        />
      </label>
      <p className="text-xs font-normal text-muted">{hint}</p>
    </div>
  );
}

export function formatEditalDefaultCorrectionQuota(quota: number): string {
  if (quota === 0) return "0 (só conteúdo)";
  return `${quota} correção(ões) na compra principal`;
}

export { MIN_KIWIFY_CORRECTION_QUOTA, MAX_CORRECTION_QUOTA };