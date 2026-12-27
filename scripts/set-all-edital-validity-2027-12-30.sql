-- Validação de envio única por mentoria até 30/12/2027 (fim do dia, horário de Brasília na app).
update public.editais
set submission_valid_until = date '2027-12-30'
where submission_valid_until is distinct from date '2027-12-30';