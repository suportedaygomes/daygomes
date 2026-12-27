-- Validade única do edital: alunos inscritos podem enviar correções até esta data (inclusive).

alter table public.editais
  add column if not exists submission_valid_until date;

comment on column public.editais.submission_valid_until is
  'Último dia (calendário Brasil) para o membro enviar atividades nesta mentoria após a inscrição.';