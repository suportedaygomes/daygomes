alter table public.member_edital_enrollments
  add column if not exists hidden_from_member boolean not null default false;

comment on column public.member_edital_enrollments.hidden_from_member is
  'Quando true, a mentoria não aparece na área do aluno (ex.: troca de edital). Envios antigos permanecem para a equipe.';

create index if not exists member_edital_enrollments_member_visible_idx
  on public.member_edital_enrollments (member_id)
  where hidden_from_member = false;