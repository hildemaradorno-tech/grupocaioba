-- Manual "Liberar Pasta SharePoint no Azure": a integração é somente leitura (18/12/2026)
BEGIN;
UPDATE sup_manual_passos SET texto = replace(texto, 'como leitura ou gravação', 'somente como leitura')
 WHERE id = '067dbb42-4ea2-44bc-bf1b-05b3f2d8ec88';
UPDATE sup_manual_passos SET texto = regexp_replace(texto, 'Em roles, use:.*$',
  'Em roles, use sempre read (somente leitura). Não use write, owner nem fullcontrol: eles permitem alterar e excluir arquivos.')
 WHERE id = '9190021e-2555-4001-a32a-e2dfd96aac3a';
UPDATE sup_manual_passos SET texto = replace(texto, '(leitura / leitura e gravação)', 'somente leitura')
 WHERE id = '3ea7fb9e-c605-4e31-a9e4-062c7632fcbb';
COMMIT;
