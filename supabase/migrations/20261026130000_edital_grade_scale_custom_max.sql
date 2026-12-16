-- Permite nota máxima personalizada (ex.: 30), não só 10 / 100 / 1000.

alter table public.editais
  drop constraint if exists editais_grade_scale_max_check;

alter table public.editais
  add constraint editais_grade_scale_max_check
  check (grade_scale_max between 1 and 1000);

comment on column public.editais.grade_scale_max is
  'Nota final máxima neste edital (1–1000; comuns: 10, 100, 1000 ou ex.: 30).';