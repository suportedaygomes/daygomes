-- Vincula cada tema (fase) a um critério avaliativo do catálogo do edital.

alter table public.edital_phases
  add column if not exists evaluation_rubric_id text;

comment on column public.edital_phases.evaluation_rubric_id is
  'ID do bloco de critérios em editais.evaluation_rubric (catálogo v2).';