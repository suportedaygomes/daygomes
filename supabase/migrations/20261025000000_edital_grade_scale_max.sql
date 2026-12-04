alter table public.editais
  add column if not exists grade_scale_max smallint not null default 1000;

alter table public.editais
  drop constraint if exists editais_grade_scale_max_check;

alter table public.editais
  add constraint editais_grade_scale_max_check
  check (grade_scale_max in (10, 100, 1000));

comment on column public.editais.grade_scale_max is
  'Nota final máxima exibida e validada para membros/corretores neste edital (10, 100 ou 1000).';