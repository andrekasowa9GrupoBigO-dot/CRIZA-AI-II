# C4 — Laboratório de Anatomia 3D e integração Z-Anatomy

**Estado:** implementação em branch para revisão e validação CI.  
**Base:** frontend Vanilla JS + Vite, Three.js e modelos Z-Anatomy em GLB.

## Inventário integrado

O repositório contém 12 módulos GLB distribuídos por cinco grupos de exportação, índice TA2 com 4.025 estruturas e 300 marcadores anatómicos. O modelo completo é opcional; a aplicação deve continuar funcional com os módulos GLB quando o modelo monolítico não estiver publicado.

## Sistemas funcionais apresentados

1. Esquelético
2. Inserções musculares e tecido conjuntivo
3. Articulações
4. Muscular
5. Cardiovascular
6. Linfático e imunitário
7. Nervoso
8. Visceral / estruturas complementares não classificadas
9. Regiões anatómicas
10. Digestivo
11. Respiratório
12. Urinário
13. Reprodutor
14. Endócrino
15. Sensorial e tegumentar

A classificação de estruturas usa os nomes preservados nos GLB e os metadados TA2. A classificação específica tem prioridade sobre o grupo de exportação: pulmões, rins e cólon deixam de ser apresentados como um único grupo visceral; gânglios linfáticos deixam de ser confundidos com vasos cardiovasculares.

## Funcionalidades mantidas

- Visualização Three.js com GLTFLoader e Draco.
- Carregamento modular sob demanda, com fallback quando o GLB completo não existe.
- Outliner por sistema, contagem de malhas, pesquisa anatómica e associação ao índice TA2.
- Seleção e foco de malhas, inspeção contextual e integração do chat/voz com a estrutura selecionada.
- Visibilidade por sistema, isolamento, raio-X, transparência, corte axial/sagital/coronal e reposição da vista.
- Colorização semântica por sistema, mantendo diferenciação de artérias e veias.
- Regras de classificação isoladas em módulo testável e cobertas por testes automatizados.

## Paleta de sistemas

| Sistema | Cor |
|---|---|
| Esquelético | #e8dec8 |
| Inserções / tecido conjuntivo | #f4c7a1 |
| Articulações | #7dd3fc |
| Muscular | #f87171 |
| Cardiovascular | artérias #c1121f, veias #1d4ed8 |
| Linfático | #a78bfa |
| Nervoso | #facc15 |
| Digestivo | #e9a36b |
| Respiratório | #f28b9b |
| Urinário | #c084fc |
| Reprodutor | #ec8ac4 |
| Endócrino | #fbbf24 |
| Sensorial / tegumentar | #67c7d4 |
| Regiões anatómicas | #38bdf8 |

## Limites e requisitos para declarar produção

- Os GLB atuais são exports modulares. Não se deve afirmar cobertura anatómica de 100% de todos os conteúdos do ficheiro Blender original sem comparar a árvore de origem com todos os exports e validar cada malha.
- A existência de 4.025 entradas TA2 no índice não significa que existam 4.025 meshes exportadas ou que todos os nomes estejam mapeados sem ambiguidade.
- O modelo completo z-anatomy-complete.glb só será usado quando estiver publicado e validado; não é requisito para o modo modular.
- O desempenho real depende do GPU, memória, navegador e resolução do dispositivo. O CI valida build e testes, não substitui ensaios WebGL em dispositivos móveis reais.
- OCR, DICOM e animações biomecânicas não fazem parte desta entrega.
- A atribuição e as licenças dos componentes de terceiros devem ser preservadas. A documentação do Z-Anatomy identifica componentes com licenças CC BY-NC-SA 4.0 e CC BY-NC 4.0; esses componentes não podem ser tratados como se estivessem todos abrangidos pela licença CC BY-SA 4.0. A distribuição deve respeitar os termos específicos documentados em resources/z-anatomy/extracted/License.txt e resources/z-anatomy/documentation/LICENSE_CRIZA_LAB.md.

## Verificações

- Testes unitários de classificação por sistema.
- npm test e npm run build no frontend.
- CI de backend preservado para garantir que a fase não introduz alterações no FastAPI.
- Testes visuais manuais em desktop e mobile ainda são necessários antes de certificar funcionamento integral em produção.
