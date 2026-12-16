-- Permite até 99 correções por mentoria (edital padrão e mapeamento Kiwify).

alter table public.editais
  drop constraint if exists editais_default_correction_quota_check;

alter table public.editais
  add constraint editais_default_correction_quota_check
  check (default_correction_quota between 0 and 99);

alter table public.kiwify_product_mappings
  drop constraint if exists kiwify_product_mappings_correction_quota_check;

alter table public.kiwify_product_mappings
  add constraint kiwify_product_mappings_correction_quota_check
  check (correction_quota between 0 and 99);

comment on column public.editais.default_correction_quota is
  'Correções na compra principal (Kiwify) para esta mentoria (0–99).';

comment on column public.kiwify_product_mappings.correction_quota is
  '0 = só acesso; 1–99 = correções incluídas neste produto.';