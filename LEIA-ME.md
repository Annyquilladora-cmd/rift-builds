# Rift Builds

Calculadora de builds do RiftStream, feita por fã. É um site estático: não precisa de servidor nem banco de dados.

## Arquivos
- `index.html`: página e estilos
- `app.js`: interface
- `calc.js`: cálculos do Rift Builds (otimizador de gemas, ranking de conjuntos, atributos, plano de ouro)
- `exemplo.js`: perfil de exemplo carregado na primeira visita
- `engine/`: fórmulas do riftinfos (github.com/Nandosts/riftinfos, licença ISC), sem alterações

## Testar no computador
Na pasta `rift-builds`, rode:

    python -m http.server 8000

e abra http://localhost:8000. (Abrir o `index.html` com dois cliques não funciona, porque o navegador bloqueia módulos JavaScript vindos de arquivo local.)

## Hospedar de graça no Cloudflare Pages
1. Crie uma conta em pages.cloudflare.com.
2. Workers & Pages → Create → Pages → "Upload assets" (envio direto).
3. Dê o nome `riftbuilds` e arraste a pasta `rift-builds` inteira.
4. O site fica em `https://riftbuilds.pages.dev`. Para atualizar, envie a pasta de novo.

No site hospedado, o botão "Importar" busca o perfil direto na API pública do RiftStream.

## Hospedar no GitHub Pages
1. Crie um repositório `riftbuilds` e envie os arquivos desta pasta.
2. Settings → Pages → Source: "Deploy from a branch", branch `main`, pasta `/ (root)`.
3. O site fica em `https://SEU-USUARIO.github.io/riftbuilds`.

## O que é estimativa
- Atributos de peças marcadas "estimado" usam as curvas do riftinfos. As importadas usam os valores reais.
- Custo de atributo: 159,61 × 1,07^nível, ajustado a dois valores reais do jogo. Dá para calibrar na página.
