-- Envio: aluno inscrito no edital do tema (sem exigir member_phase_access; temas novos após sync).

drop policy if exists phase_submissions_member_insert on public.phase_submissions;
drop policy if exists submissions_member_insert on public.phase_submissions;
drop policy if exists phase_submissions_insert_member on public.phase_submissions;

create policy phase_submissions_member_insert on public.phase_submissions
  for insert
  to authenticated
  with check (
    member_id = auth.uid()
    and exists (
      select 1
      from public.member_edital_enrollments e
      join public.edital_phases ph on ph.id = phase_submissions.phase_id
      join public.edital_cargos c on c.id = ph.cargo_id
      where e.id = phase_submissions.enrollment_id
        and e.member_id = auth.uid()
        and e.edital_id = c.edital_id
        and coalesce(e.hidden_from_member, false) = false
    )
  );