-- Livro Razão MicroWork de 2025: o código reduzido (6 dígitos) veio grudado no último nível da conta
-- (3.1.1.01.001000301 → 3.1.1.01.001). Sem isso o realizado de 2025 não casa com o Plano de Contas.
-- O leitor (backend/services/livroRazao.js) já corta na leitura; aqui corrige o que já estava gravado.
update ctb_realizado
set conta_codigo  = regexp_replace(conta_codigo, '\.(\d+)\d{6}$', '.\1'),
    conta_digitos = regexp_replace(regexp_replace(conta_codigo, '\.(\d+)\d{6}$', '.\1'), '\D', '', 'g')
where conta_codigo ~ '\.\d{7,}$';
