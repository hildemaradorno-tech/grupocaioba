-- Livro Razão 2025 (MicroWork): quando a descrição da conta começa com número ("13 SALARIO"), os dígitos dela grudavam
-- no código: 5.1.1.1.06 + 000116 (reduzido) + "13 SALARIO" virou 5.1.1.1.0600. O leitor (livroRazao.js) foi corrigido;
-- aqui acerta o que já estava gravado (Caiobá Transportes, 12 meses de 2025).
update ctb_realizado
   set conta_codigo = '5.1.1.1.06', conta_digitos = '511106'
 where conta_codigo = '5.1.1.1.0600'
   and empresa_id = (select id from dim_empresas where empresa_fantasia = 'CAIOBÁ TRANSPORTES');
