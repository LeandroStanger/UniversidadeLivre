const fs = require('node:fs');
const path = require('node:path');

const studyScenarios = [
    'revisar as anotações de uma aula',
    'preparar-se para uma avaliação de fundamentos',
    'aprender uma função DAX nova',
    'retomar os tópicos de Power Query',
    'praticar relações entre tabelas',
    'estudar visualizações de dados',
    'rever os erros de um exercício'
].flatMap(activity => [
    'modelagem de dados',
    'DAX',
    'Power Query',
    'relatórios e visuais'
].map(subject => `${activity} sobre ${subject}`));

const typingScenarios = [
    'transcrever um parágrafo de uma aula',
    'digitar nomes de colunas e medidas',
    'escrever uma expressão DAX',
    'corrigir um texto com erros de digitação',
    'preencher uma tabela de observações',
    'registrar anotações durante uma videoaula',
    'praticar palavras com acentos e símbolos'
].flatMap(task => [
    'em uma sessão curta de treino no teclado',
    'ao trabalhar com dados de vendas',
    'durante a revisão de uma aula de Power BI',
    'em um exercício de precisão e ritmo'
].map(context => `${task} ${context}`));

const analysisScenarios = [
    'preparar uma tabela de vendas por região',
    'acompanhar pedidos e produtos',
    'analisar custos por centro de custo',
    'comparar resultados realizados e metas',
    'investigar chamados de atendimento',
    'revisar o estoque por depósito',
    'acompanhar prazos de entrega'
].flatMap(analysis => [
    'em um relatório mensal',
    'para uma equipe financeira',
    'em um modelo compartilhado',
    'durante a validação de um painel executivo'
].map(context => `${analysis} ${context}`));

const questionFrames = [
    (scenario, topic) => `Ao trabalhar com ${scenario}, qual decisão aplica corretamente ${topic}?`,
    (scenario, topic) => `No cenário de ${scenario}, qual afirmação sobre ${topic} está correta?`,
    (scenario, topic) => `Durante a revisão de ${scenario}, qual ação está alinhada com ${topic}?`,
    (scenario, topic) => `Considerando ${scenario}, como se deve aplicar ${topic}?`,
    (scenario, topic) => `Se a equipe analisar ${scenario}, qual prática demonstra domínio de ${topic}?`,
    (scenario, topic) => `Para evitar erros ao tratar ${scenario}, qual princípio de ${topic} deve ser seguido?`,
    (scenario, topic) => `Em uma validação de ${scenario}, qual escolha é adequada para ${topic}?`
];

const domains = [
    {
        name: 'Como estudar do jeito certo',
        slug: 'como-estudar',
        scenarios: studyScenarios,
        distractors: [
            'Reler o material repetidamente sem tentar recuperar as ideias.',
            'Concentrar todo o estudo na véspera da avaliação.',
            'Copiar as anotações sem verificar se o conteúdo foi compreendido.',
            'Ignorar os erros para evitar rever assuntos difíceis.',
            'Estudar por longos períodos sem pausas nem planejamento.',
            'Trocar de método a cada sessão sem avaliar os resultados.',
            'Consultar a resposta antes de tentar resolver a questão.',
            'Marcar um tópico como aprendido sem conseguir explicá-lo.'
        ],
        facts: [
            ['Recuperação ativa', 'Tentar lembrar a informação antes de consultar as anotações.', 'A recuperação ativa fortalece a lembrança e revela lacunas de compreensão.'],
            ['Revisão espaçada', 'Revisitar o conteúdo em sessões distribuídas ao longo do tempo.', 'Intervalos entre revisões ajudam a consolidar a aprendizagem.'],
            ['Intercalação de tópicos', 'Alternar tópicos relacionados depois de compreender seus fundamentos.', 'Intercalar assuntos estimula a escolha da estratégia adequada para cada problema.'],
            ['Elaboração', 'Explicar com as próprias palavras por que uma ideia funciona e como se relaciona a outras.', 'Elaborar cria conexões e aprofunda a compreensão além da memorização literal.'],
            ['Metas específicas', 'Definir uma tarefa observável e limitada, como resolver três exercícios de medidas.', 'Metas concretas tornam o estudo executável e permitem verificar o progresso.'],
            ['Planejamento realista', 'Reservar blocos de estudo compatíveis com o tempo disponível e priorizar os objetivos.', 'Um plano realista favorece a consistência e reduz o acúmulo de conteúdo.'],
            ['Foco e distrações', 'Silenciar notificações e manter aberto apenas o material necessário à tarefa.', 'Reduzir interrupções ajuda a sustentar a atenção e a memória de trabalho.'],
            ['Anotações úteis', 'Organizar ideias principais, exemplos e dúvidas usando palavras próprias.', 'Anotações elaboradas apoiam a revisão sem substituir a compreensão.'],
            ['Autoavaliação', 'Responder a perguntas sem consultar o material e depois conferir a precisão.', 'A autoavaliação mostra o que já pode ser recuperado e o que exige nova revisão.'],
            ['Análise de erros', 'Identificar a causa do erro e praticar uma questão semelhante após corrigir o raciocínio.', 'Erros analisados fornecem informação sobre lacunas e orientam o próximo estudo.'],
            ['Uso de feedback', 'Comparar o feedback com a própria solução e aplicar a correção em uma nova tentativa.', 'O feedback é mais útil quando orienta uma ação concreta de melhoria.'],
            ['Sono e aprendizagem', 'Manter uma rotina de sono adequada após estudar e antes de uma avaliação.', 'O sono participa da consolidação da memória e sustenta a atenção.'],
            ['Pausas', 'Fazer pausas breves entre blocos de concentração e retomar com um objetivo definido.', 'Pausas planejadas ajudam a preservar a atenção em sessões prolongadas.'],
            ['Consistência', 'Estudar em sessões regulares, mesmo que curtas, em vez de depender de maratonas ocasionais.', 'A prática distribuída favorece a retenção e cria uma rotina sustentável.'],
            ['Monitoramento da compreensão', 'Verificar se consegue explicar ou aplicar a ideia, não apenas se ela parece familiar.', 'Familiaridade durante a leitura não garante que o conteúdo possa ser usado sem apoio.'],
            ['Exemplos resolvidos', 'Estudar o raciocínio de um exemplo e depois resolver um problema semelhante sem copiar os passos.', 'Exemplos ajudam a formar um modelo mental que deve ser transferido para novas situações.'],
            ['Divisão do conteúdo', 'Separar um assunto amplo em etapas menores e estudar uma etapa por vez.', 'Dividir o conteúdo reduz a sobrecarga e facilita acompanhar o progresso.'],
            ['Prática para avaliações', 'Resolver questões em condições próximas às da avaliação e revisar as respostas depois.', 'A prática de recuperação com revisão prepara para aplicar o conhecimento sob avaliação.']
        ]
    },
    {
        name: 'Treino de digitação',
        slug: 'treino-digitacao',
        scenarios: typingScenarios,
        distractors: [
            'Olhar para as teclas a cada caractere digitado.',
            'Priorizar velocidade mesmo quando a quantidade de erros aumenta.',
            'Manter punhos e ombros tensionados durante todo o exercício.',
            'Pressionar as teclas com força maior do que a necessária.',
            'Usar um único dedo para alcançar todas as teclas.',
            'Continuar praticando sem pausas apesar de desconforto.',
            'Afastar o teclado e inclinar o corpo para alcançá-lo.',
            'Ignorar os erros porque apenas a velocidade importa.'
        ],
        facts: [
            ['Posição inicial dos dedos', 'Posicionar os dedos na linha-base do teclado antes de começar a digitar.', 'A linha-base fornece uma referência para alcançar outras teclas com consistência.'],
            ['Digitação por toque', 'Praticar o reconhecimento das teclas pelo tato sem olhar continuamente para o teclado.', 'A digitação por toque desenvolve memória motora e libera a atenção para o texto.'],
            ['Precisão antes da velocidade', 'Priorizar a digitação correta e aumentar o ritmo gradualmente.', 'A velocidade útil depende de precisão; erros frequentes exigem correções e reduzem o ritmo efetivo.'],
            ['Ritmo constante', 'Manter um ritmo confortável e regular, sem acelerar em trechos fáceis e perder controle.', 'Um ritmo controlado ajuda a reduzir erros e a construir velocidade sustentável.'],
            ['Postura', 'Sentar-se com apoio estável, ombros relaxados e corpo voltado para o teclado.', 'Uma postura equilibrada reduz tensão desnecessária durante a prática.'],
            ['Punhos neutros', 'Manter os punhos alinhados e relaxados, evitando dobrá-los por longos períodos.', 'O alinhamento neutro reduz a tensão durante a digitação.'],
            ['Olhar para o texto', 'Manter a atenção no texto ou na tela enquanto os dedos localizam as teclas.', 'Olhar para a tela ajuda a identificar erros sem interromper o fluxo visual.'],
            ['Uso dos dedos', 'Usar os dedos designados para as regiões do teclado e retornar à posição de referência.', 'Distribuir as teclas entre os dedos reduz deslocamentos desnecessários.'],
            ['Ajuste do teclado', 'Posicionar o teclado perto o bastante para digitar com os ombros relaxados.', 'Uma distância adequada evita estender os braços e criar tensão.'],
            ['Ajuste da tela', 'Colocar a tela em posição confortável para ler sem inclinar continuamente o pescoço.', 'Uma tela bem posicionada favorece uma postura estável durante o treino.'],
            ['Correção de erros', 'Perceber o erro, corrigi-lo e retomar o texto sem apressar os movimentos.', 'Corrigir os erros melhora a precisão e evita repetir padrões incorretos.'],
            ['Prática gradual', 'Aumentar a dificuldade e a duração dos exercícios de forma progressiva.', 'A progressão gradual permite desenvolver coordenação sem sacrificar a técnica.'],
            ['Pausas no treino', 'Fazer pausas curtas em sessões longas e retomar quando mãos e ombros estiverem relaxados.', 'Pausas ajudam a evitar fadiga e a manter a qualidade da prática.'],
            ['Movimento econômico', 'Mover os dedos com leveza e usar apenas o deslocamento necessário para alcançar cada tecla.', 'Movimentos econômicos reduzem esforço e favorecem a consistência.'],
            ['Acompanhamento do progresso', 'Comparar velocidade e precisão ao longo de exercícios equivalentes.', 'Medidas consistentes mostram progresso sem confundir rapidez com qualidade.'],
            ['Teclas especiais', 'Aprender gradualmente a posição de números, pontuação e símbolos usados nos textos.', 'A familiaridade com diferentes regiões do teclado amplia a precisão em tarefas reais.'],
            ['Respiração e relaxamento', 'Manter a respiração regular e relaxar mãos e ombros durante o exercício.', 'Relaxamento reduz tensão e ajuda a sustentar a coordenação motora.'],
            ['Regularidade', 'Praticar em sessões curtas e frequentes, acompanhando os erros para orientar o próximo exercício.', 'Prática frequente reforça a memória motora e permite corrigir dificuldades específicas.']
        ]
    },
    {
        name: 'Fundamentos do Power BI',
        slug: 'fundamentos-power-bi',
        scenarios: analysisScenarios,
        distractors: [
            'Ignorar a validação dos dados e publicar imediatamente qualquer resultado.',
            'Usar a formatação do visual para substituir a preparação e a modelagem dos dados.',
            'Tratar o relatório como se ele alterasse diretamente os dados na fonte original.',
            'Compartilhar o arquivo sem verificar quem terá acesso às informações.',
            'Criar todos os cálculos no visual sem considerar o modelo semântico.',
            'Presumir que conexão à fonte garante que os números estejam corretos.',
            'Confundir a edição do relatório com a administração das permissões do serviço.',
            'Ignorar as necessidades de atualização após a publicação.'
        ],
        facts: [
            ['Finalidade do Power BI', 'Conectar, transformar, modelar e visualizar dados para apoiar a análise e a comunicação de informações.', 'O Power BI integra etapas de análise para transformar dados em informações úteis.'],
            ['Power BI Desktop', 'Usar o Desktop para conectar dados, preparar modelos e criar relatórios interativos.', 'O Desktop é o ambiente principal de autoria de modelos e relatórios.'],
            ['Power BI Service', 'Usar o Service para publicar, compartilhar e administrar conteúdo na nuvem.', 'O Service complementa a autoria com distribuição e colaboração.'],
            ['Relatório', 'Entender um relatório como uma coleção de páginas com visuais ligados a um modelo semântico.', 'Relatórios permitem explorar dados por páginas e interações.'],
            ['Painel do serviço', 'Entender um painel como uma página de monitoramento do Service que reúne blocos fixados.', 'Painéis agregam blocos de diferentes relatórios no Power BI Service.'],
            ['Modelo semântico', 'Organizar tabelas, relações, medidas e metadados para oferecer uma base coerente aos relatórios.', 'O modelo semântico centraliza a estrutura analítica reutilizável.'],
            ['Conexão a fontes', 'Escolher um conector apropriado e verificar credenciais e permissões da origem.', 'Conectores permitem acessar fontes distintas, mas a conexão precisa ser autorizada.'],
            ['Modo Import', 'Usar Import quando os dados podem ser carregados no modelo e atualizados conforme uma agenda.', 'O modo Import oferece dados carregados no modelo e requer atualização para refletir mudanças.'],
            ['Modo DirectQuery', 'Considerar DirectQuery quando a consulta precisa permanecer ligada à fonte, avaliando desempenho e limitações.', 'DirectQuery consulta a fonte e exige atenção à latência, capacidade e suporte da origem.'],
            ['Power Query', 'Usar Power Query para conectar, limpar e transformar dados antes de carregá-los no modelo.', 'Power Query organiza etapas de preparação e integração de dados.'],
            ['DAX', 'Usar DAX para criar medidas e cálculos analíticos sobre o modelo de dados.', 'DAX expressa cálculos que respondem ao contexto de filtros do relatório.'],
            ['Visualização de dados', 'Selecionar visuais que representem com clareza a comparação, tendência ou composição que se deseja analisar.', 'A escolha do visual deve refletir a pergunta analítica.'],
            ['Medida', 'Criar uma medida para calcular resultados dinamicamente conforme filtros e contexto do relatório.', 'Medidas são avaliadas no contexto de consulta e podem responder às interações.'],
            ['Coluna calculada', 'Usar uma coluna calculada quando o resultado precisa ser armazenado por linha no modelo.', 'Colunas calculadas produzem valores por linha e ocupam espaço no modelo.'],
            ['Atualização de dados', 'Configurar e monitorar a atualização para que o modelo reflita as alterações da fonte.', 'A atualização sincroniza o modelo importado com dados mais recentes da fonte.'],
            ['Gateway', 'Configurar um gateway quando o Service precisa acessar fontes locais protegidas pela rede da organização.', 'O gateway fornece uma ponte segura entre o Service e fontes locais.'],
            ['Espaço de trabalho', 'Organizar relatórios e modelos em um espaço de trabalho com papéis de acesso apropriados.', 'Espaços de trabalho apoiam colaboração e administração de conteúdo no Service.'],
            ['Validação de resultados', 'Comparar totais e amostras do relatório com a fonte e com regras de negócio conhecidas.', 'A validação detecta problemas de preparação, relacionamento e cálculo antes da distribuição.']
        ]
    },
    {
        name: 'Obtenção e Power Query',
        slug: 'power-query',
        scenarios: analysisScenarios,
        distractors: [
            'Carregar os dados sem verificar tipos, valores nulos ou erros de conversão.',
            'Excluir etapas de transformação sem conferir o efeito sobre as consultas dependentes.',
            'Aplicar filtros e remover campos apenas depois de carregar todo o volume desnecessário.',
            'Ignorar credenciais e níveis de privacidade das fontes conectadas.',
            'Usar a mesma transformação manual em cada atualização em vez de registrar etapas reproduzíveis.',
            'Tratar anexar consultas como se fosse combinar linhas por uma chave.',
            'Aceitar qualquer valor como texto para evitar validar os dados.',
            'Desativar a atualização sem informar que o conjunto ficará desatualizado.'
        ],
        facts: [
            ['ETL no Power Query', 'Usar Power Query para extrair dados, transformá-los e carregá-los no modelo.', 'O fluxo ETL organiza obtenção, transformação e carregamento de dados.'],
            ['Conectores', 'Escolher o conector correspondente à fonte e autenticar com as credenciais autorizadas.', 'Conectores adequados facilitam a leitura da origem e a configuração de acesso.'],
            ['Tipos de dados', 'Definir tipos compatíveis com os valores, como data, número decimal ou texto.', 'Tipos corretos evitam erros de ordenação, cálculo e interpretação.'],
            ['Remoção de colunas', 'Remover campos que não serão usados na análise ou no modelo.', 'Reduzir colunas desnecessárias diminui volume e simplifica a consulta.'],
            ['Filtragem de linhas', 'Aplicar filtros para manter apenas os registros relevantes à análise.', 'Filtros removem registros sem interesse e podem reduzir dados processados.'],
            ['Divisão de colunas', 'Dividir uma coluna quando seus componentes representam atributos distintos.', 'Separar componentes melhora a qualidade e o uso analítico dos campos.'],
            ['Mesclar consultas', 'Mesclar consultas para combinar colunas relacionadas usando uma ou mais chaves.', 'A mesclagem relaciona linhas de consultas diferentes por valores correspondentes.'],
            ['Anexar consultas', 'Anexar consultas para empilhar linhas de tabelas com estruturas compatíveis.', 'O anexo amplia uma tabela adicionando linhas de outras consultas.'],
            ['Anular dinamização', 'Anular dinamização de colunas quando cabeçalhos representam categorias que devem virar valores de linha.', 'A estrutura tabular normalizada facilita análise por categoria e período.'],
            ['Remoção de duplicatas', 'Identificar a chave adequada e remover duplicatas somente quando repetição não representa eventos legítimos.', 'A remoção indiscriminada pode apagar ocorrências válidas; a chave define o que é duplicado.'],
            ['Valores nulos', 'Investigar por que um valor está ausente e escolher uma regra coerente antes de substituí-lo.', 'Nulos podem indicar dado desconhecido, não aplicável ou falha na origem.'],
            ['Localidade', 'Definir a localidade correta ao interpretar datas e números com formatos regionais.', 'A localidade determina como valores como datas e separadores decimais são convertidos.'],
            ['Etapas aplicadas', 'Revisar a sequência de etapas e seus nomes para compreender e manter a transformação.', 'Etapas registram operações e permitem reproduzir a preparação.'],
            ['Query folding', 'Preservar query folding quando as operações puderem ser executadas pela fonte e isso trouxer benefício.', 'O folding pode delegar transformações à origem e reduzir dados transferidos.'],
            ['Parâmetros', 'Usar parâmetros para controlar valores reutilizáveis, como caminho, servidor ou intervalo.', 'Parâmetros facilitam manutenção e adaptação de consultas.'],
            ['Privacidade de fontes', 'Configurar níveis de privacidade conforme a sensibilidade e a política das fontes combinadas.', 'Níveis de privacidade ajudam a controlar combinações e fluxos de dados.'],
            ['Perfil de dados', 'Usar qualidade, distribuição e perfil de coluna para detectar erros, ausências e valores inesperados.', 'O perfil ajuda a entender a qualidade e a distribuição dos dados antes do carregamento.'],
            ['Atualização de consultas', 'Testar as transformações com uma atualização e verificar erros e resultados antes de distribuir.', 'Uma consulta precisa continuar executando corretamente quando os dados são atualizados.']
        ]
    },
    {
        name: 'Modelagem de Dados',
        slug: 'modelagem-dados',
        scenarios: analysisScenarios,
        distractors: [
            'Usar chaves duplicadas em uma dimensão que deveria identificar cada entidade.',
            'Criar relacionamentos bidirecionais entre todas as tabelas sem analisar a propagação de filtros.',
            'Armazenar fatos e todos os atributos de dimensão em uma única tabela sem avaliar o modelo.',
            'Definir a granularidade depois de criar medidas que dependem do nível de detalhe.',
            'Relacionar tabelas por rótulos descritivos instáveis em vez de chaves confiáveis.',
            'Ignorar caminhos de filtro ambíguos ao adicionar novos relacionamentos.',
            'Somar valores de uma dimensão como se fossem medidas aditivas.',
            'Usar relações muitos-para-muitos como padrão sem investigar uma estrutura alternativa.'
        ],
        facts: [
            ['Tabela fato', 'Armazenar na tabela fato eventos ou medições no nível de detalhe definido para a análise.', 'A tabela fato registra ocorrências e medidas que serão agregadas.'],
            ['Tabela dimensão', 'Usar dimensões para descrever entidades e fornecer atributos de filtragem e agrupamento.', 'Dimensões oferecem contexto descritivo para analisar fatos.'],
            ['Esquema estrela', 'Organizar uma fato central ligada a dimensões por relacionamentos claros.', 'O esquema estrela facilita compreensão e costuma favorecer consultas analíticas.'],
            ['Granularidade', 'Definir o que cada linha da fato representa antes de criar medidas e relacionamentos.', 'A granularidade determina o nível de detalhe e a interpretação das agregações.'],
            ['Relação um-para-muitos', 'Relacionar uma chave única da dimensão às várias linhas correspondentes da fato.', 'Uma dimensão costuma filtrar vários registros de fato por meio de uma chave.'],
            ['Chave única da dimensão', 'Garantir que a coluna do lado um contenha valores únicos e não nulos.', 'A unicidade mantém a cardinalidade e a propagação de filtros previsíveis.'],
            ['Direção de filtro', 'Preferir propagação de filtro simples da dimensão para a fato, salvo necessidade justificada.', 'Direção simples reduz ambiguidades e torna o comportamento do modelo mais claro.'],
            ['Dimensão calendário', 'Criar uma tabela de datas contínua e relacioná-la aos campos de data relevantes.', 'Uma dimensão calendário consistente apoia filtros e cálculos temporais.'],
            ['Relacionamento ativo', 'Manter ativo o relacionamento que representa o caminho de filtro padrão esperado.', 'O relacionamento ativo define como os filtros se propagam por padrão.'],
            ['Relacionamento inativo', 'Ativar explicitamente um relacionamento inativo em medidas que precisam de outro papel de data.', 'Relacionamentos inativos permitem caminhos alternativos sem ambiguidade permanente.'],
            ['Dimensão com papéis', 'Reutilizar uma dimensão com papéis claros ou criar cópias de função quando necessário para interações simultâneas.', 'Papéis distintos, como data de pedido e data de entrega, exigem caminhos compreensíveis.'],
            ['Relação muitos-para-muitos', 'Avaliar uma tabela ponte ou uma modelagem explícita antes de usar muitos-para-muitos.', 'Uma tabela ponte pode esclarecer a associação entre conjuntos com múltiplos vínculos.'],
            ['Chave substituta', 'Usar uma chave estável para identificar registros de dimensão quando a chave natural não é confiável.', 'Chaves substitutas separam a identidade interna de códigos de negócio que podem mudar.'],
            ['Normalização analítica', 'Manter atributos descritivos nas dimensões e medidas de eventos na fato.', 'A separação favorece consistência e facilita a navegação no modelo.'],
            ['Hierarquias', 'Criar hierarquias com níveis relacionados e ordem lógica, como ano, trimestre, mês e dia.', 'Hierarquias apoiam exploração gradual em níveis de detalhe.'],
            ['Agregação de medidas', 'Somar ou agregar somente medidas cuja definição e granularidade permitam essa operação.', 'A agregação correta depende do significado e do nível de detalhe do valor.'],
            ['Tipos de chave', 'Alinhar o tipo de dados das colunas usadas em relacionamentos.', 'Tipos compatíveis evitam conversões e falhas na correspondência entre chaves.'],
            ['Ambiguidade no modelo', 'Revisar caminhos de relacionamento quando vários percursos de filtro ligam as mesmas tabelas.', 'Caminhos ambíguos podem produzir resultados inesperados e precisam de modelagem explícita.']
        ]
    },
    {
        name: 'DAX',
        slug: 'dax',
        scenarios: analysisScenarios,
        distractors: [
            'Criar uma coluna calculada para todo cálculo que precisa responder dinamicamente a filtros.',
            'Remover o contexto de filtro de todas as medidas, mesmo quando ele define a pergunta.',
            'Usar uma divisão sem tratamento de denominador zero em qualquer situação.',
            'Substituir iterações necessárias por uma agregação simples sem conferir a granularidade.',
            'Ignorar a tabela calendário ao calcular períodos e comparações temporais.',
            'Repetir expressões complexas sem variáveis nem necessidade de legibilidade.',
            'Assumir que uma medida é armazenada previamente para cada linha da tabela.',
            'Usar funções de relacionamento sem conferir a direção e a cardinalidade do modelo.'
        ],
        facts: [
            ['Medidas DAX', 'Criar medidas para cálculos avaliados dinamicamente no contexto da consulta.', 'Medidas respondem a filtros e agrupamentos aplicados no relatório.'],
            ['Colunas calculadas', 'Usar uma coluna calculada quando o resultado precisa existir por linha no modelo.', 'Uma coluna calculada é avaliada para as linhas durante o processamento do modelo.'],
            ['Contexto de linha', 'Entender o contexto de linha como a linha atual avaliada por uma expressão ou iterador.', 'O contexto de linha permite referenciar valores da linha corrente.'],
            ['Contexto de filtro', 'Entender o contexto de filtro como o conjunto de filtros que restringe os dados avaliados.', 'O contexto de filtro vem de visuais, segmentações e expressões DAX.'],
            ['CALCULATE', 'Usar CALCULATE para avaliar uma expressão sob contexto de filtro modificado.', 'CALCULATE altera ou acrescenta filtros para a avaliação da expressão.'],
            ['SUM e SUMX', 'Usar SUMX quando for necessário avaliar uma expressão linha a linha e depois agregar os resultados.', 'SUMX itera uma tabela e agrega o resultado de uma expressão por linha.'],
            ['DIVIDE', 'Usar DIVIDE para tratar com segurança uma divisão cujo denominador pode ser zero ou vazio.', 'DIVIDE permite especificar um resultado alternativo para divisões inválidas.'],
            ['DISTINCTCOUNT', 'Usar DISTINCTCOUNT para contar valores únicos de uma coluna.', 'DISTINCTCOUNT conta entidades distintas no contexto de filtro atual.'],
            ['FILTER', 'Usar FILTER para retornar as linhas de uma tabela que atendem a uma condição.', 'FILTER avalia uma condição para cada linha da tabela informada.'],
            ['ALL', 'Usar ALL quando a medida precisa remover filtros de uma tabela ou coluna específica.', 'ALL remove filtros do escopo indicado e pode servir como base para percentuais do total.'],
            ['Variáveis DAX', 'Usar VAR e RETURN para nomear resultados intermediários e reutilizá-los na expressão.', 'Variáveis melhoram legibilidade e evitam repetir cálculos idênticos na medida.'],
            ['Inteligência de tempo', 'Usar uma tabela calendário contínua e relacionada para cálculos de períodos.', 'Funções temporais dependem de uma estrutura de datas consistente.'],
            ['Tabela calendário', 'Marcar e configurar uma tabela de datas adequada para análises temporais.', 'A tabela calendário fornece datas contínuas e uma referência para funções de tempo.'],
            ['SELECTEDVALUE', 'Usar SELECTEDVALUE para obter um único valor selecionado e definir alternativa para zero ou múltiplos valores.', 'SELECTEDVALUE simplifica medidas que dependem de uma seleção singular.'],
            ['RELATED', 'Usar RELATED para obter um valor da tabela relacionada quando o relacionamento e o contexto de linha permitem.', 'RELATED navega pelo relacionamento para buscar um valor correspondente.'],
            ['Transição de contexto', 'Reconhecer que CALCULATE pode transformar contexto de linha em contexto de filtro.', 'A transição de contexto explica como uma expressão passa a filtrar dados a partir da linha atual.'],
            ['Valores BLANK', 'Tratar BLANK de acordo com o significado do dado, sem substituir ausências automaticamente por zero.', 'BLANK representa ausência e pode ter comportamento distinto de zero em cálculos.'],
            ['Desempenho de medidas', 'Preferir expressões claras e simples e investigar gargalos antes de otimizar uma medida.', 'A estrutura do modelo e a expressão DAX influenciam o custo de avaliação.']
        ]
    },
    {
        name: 'Relatórios e Visualizações',
        slug: 'relatorios-visuais',
        scenarios: analysisScenarios,
        distractors: [
            'Colocar todos os campos disponíveis em um único visual, mesmo sem uma pergunta analítica.',
            'Usar cores semelhantes sem contraste para diferenciar valores importantes.',
            'Alterar a escala de um eixo sem deixar isso claro para quem interpreta o gráfico.',
            'Usar cor como único meio de transmitir uma distinção essencial.',
            'Adicionar segmentações e filtros sem explicar o que está sendo filtrado.',
            'Preencher a página com elementos decorativos que competem com os dados.',
            'Usar o mesmo tipo de visual para qualquer pergunta sem considerar a comparação desejada.',
            'Ignorar títulos, rótulos e descrições que ajudam a interpretar o resultado.'
        ],
        facts: [
            ['Gráfico de barras', 'Usar barras para comparar valores entre categorias com rótulos claros.', 'Barras facilitam comparar magnitudes de categorias distintas.'],
            ['Gráfico de linhas', 'Usar linhas para mostrar tendências ao longo de uma sequência temporal ordenada.', 'Linhas evidenciam mudanças e padrões ao longo do tempo.'],
            ['Gráfico de setores', 'Usar setores com moderação para mostrar partes de um total com poucas categorias.', 'Muitas categorias dificultam comparar ângulos e proporções em um gráfico de setores.'],
            ['Cartão de indicador', 'Usar um cartão para destacar um valor principal acompanhado de contexto, período ou meta.', 'Um valor destacado precisa de contexto para ser interpretado corretamente.'],
            ['Segmentação de dados', 'Adicionar uma segmentação quando o leitor precisa filtrar o relatório por um atributo relevante.', 'Segmentações tornam filtros importantes visíveis e interativos.'],
            ['Drill-through', 'Configurar drill-through para permitir abrir uma página de detalhe filtrada pelo contexto selecionado.', 'Drill-through conduz da visão resumida a informações relacionadas mais detalhadas.'],
            ['Dicas de ferramenta', 'Usar dicas de ferramenta para oferecer contexto adicional sem sobrecarregar o visual principal.', 'Tooltips enriquecem a leitura ao revelar detalhes sob demanda.'],
            ['Indicadores e favoritos', 'Usar bookmarks para registrar estados de visualização ou apoiar uma navegação planejada.', 'Bookmarks armazenam estados de relatório, como filtros e visibilidade de elementos.'],
            ['Acessibilidade', 'Fornecer contraste, rótulos e alternativas que permitam compreender os visuais por diferentes meios.', 'Acessibilidade amplia a compreensão além da percepção de cor ou do mouse.'],
            ['Layout', 'Organizar elementos por importância e manter alinhamento e espaçamento consistentes.', 'Uma hierarquia visual clara orienta a leitura e reduz esforço cognitivo.'],
            ['Interações entre visuais', 'Configurar e testar como a seleção em um visual filtra ou realça os demais.', 'Interações coerentes ajudam a explorar relações sem surpreender o leitor.'],
            ['Filtros', 'Distinguir filtros de visual, página e relatório e aplicar cada um no escopo necessário.', 'Os escopos de filtro determinam onde uma restrição afeta os dados.'],
            ['Redução de ruído', 'Remover elementos sem contribuição analítica e destacar a informação necessária à decisão.', 'Menos ruído visual melhora foco e interpretação.'],
            ['Escalas e eixos', 'Usar escalas proporcionais e informar claramente limites que possam alterar a percepção.', 'Eixos consistentes evitam comparações visuais enganosas.'],
            ['Layout para dispositivos móveis', 'Adaptar a página para telas menores e testar a leitura dos elementos essenciais.', 'Um layout móvel próprio mantém a informação útil em espaço reduzido.'],
            ['Títulos e rótulos', 'Escrever títulos que indiquem medida, população e período representados.', 'Títulos informativos reduzem ambiguidades sobre o significado do visual.'],
            ['Uso de cores', 'Usar cores com significado consistente, contraste suficiente e uma paleta limitada.', 'Consistência e contraste ajudam a distinguir séries sem distrair.'],
            ['Narrativa de dados', 'Ordenar visuais para conduzir da pergunta ao achado e ao contexto que sustenta a conclusão.', 'Uma sequência narrativa ajuda o público a interpretar evidências e implicações.']
        ]
    },
    {
        name: 'Publicação e Compartilhamento',
        slug: 'publicacao-compartilhamento',
        scenarios: analysisScenarios,
        distractors: [
            'Conceder papel de administrador a todos para evitar dúvidas de acesso.',
            'Publicar dados sensíveis sem conferir políticas, permissões e finalidade.',
            'Presumir que a publicação configurou automaticamente a atualização da fonte.',
            'Compartilhar um link sem testar a experiência e as permissões do destinatário.',
            'Ignorar a necessidade de gateway para fontes locais protegidas.',
            'Usar credenciais pessoais de outra pessoa como solução permanente de atualização.',
            'Desativar RLS para simplificar o compartilhamento com públicos diferentes.',
            'Manter usuários antigos com acesso mesmo depois que a necessidade termina.'
        ],
        facts: [
            ['Publicação no Service', 'Publicar do Desktop para o espaço de trabalho apropriado e conferir o conteúdo no Service.', 'A publicação envia conteúdo ao Service, onde ainda é preciso configurar e validar seu uso.'],
            ['Papéis do espaço de trabalho', 'Atribuir o papel mínimo necessário para cada pessoa colaborar ou consumir conteúdo.', 'Papéis distintos limitam operações conforme a responsabilidade do usuário.'],
            ['Aplicativo do Power BI', 'Distribuir conteúdo curado por meio de um aplicativo quando um público precisa de acesso organizado.', 'Aplicativos oferecem uma experiência de distribuição controlada a consumidores.'],
            ['Segurança em nível de linha', 'Configurar e testar RLS com contas que representem cada perfil de usuário.', 'RLS restringe as linhas visíveis e deve ser validada na experiência do consumidor.'],
            ['Atualização agendada', 'Configurar horários e monitorar resultados de atualização no Service.', 'A atualização agendada mantém dados importados atualizados e evidencia falhas.'],
            ['Gateway de dados', 'Manter um gateway configurado e disponível quando a origem local precisa ser atualizada no Service.', 'O gateway conecta o Service a fontes locais de forma controlada.'],
            ['Credenciais da fonte', 'Configurar credenciais apropriadas e mantidas por responsáveis autorizados.', 'Credenciais válidas são necessárias para que o Service acesse a origem durante a atualização.'],
            ['Compartilhamento seguro', 'Compartilhar com destinatários específicos e revisar permissões antes de distribuir.', 'O acesso deve corresponder ao público e à sensibilidade do conteúdo.'],
            ['Licenciamento', 'Verificar os requisitos de licença e capacidade do publicador e dos consumidores.', 'Licenças e capacidades afetam quem pode consumir conteúdo compartilhado.'],
            ['Privacidade', 'Avaliar a classificação e a finalidade dos dados antes de publicar ou exportar.', 'A publicação precisa respeitar políticas de privacidade e tratamento de dados.'],
            ['Rótulos de sensibilidade', 'Aplicar rótulos de sensibilidade definidos pela organização ao conteúdo correspondente.', 'Rótulos comunicam e ajudam a proteger a classificação das informações.'],
            ['Pipelines de implantação', 'Promover conteúdo entre ambientes de desenvolvimento, teste e produção com validações.', 'Pipelines apoiam uma implantação controlada entre estágios.'],
            ['Endosso de conteúdo', 'Certificar ou promover conteúdo conforme os critérios e a governança da organização.', 'Endosso ajuda usuários a identificar conteúdo confiável e recomendado.'],
            ['Exportação de dados', 'Controlar opções de exportação de acordo com a sensibilidade e as permissões necessárias.', 'A exportação pode expor dados fora do relatório e deve ser governada.'],
            ['Assinaturas', 'Configurar assinaturas para destinatários e horários pertinentes, respeitando o acesso ao conteúdo.', 'Assinaturas enviam notificações ou capturas e não substituem a governança de acesso.'],
            ['Teste de permissões', 'Testar o acesso como um usuário representativo antes de anunciar a distribuição.', 'O teste confirma que cada público vê somente o conteúdo pretendido.'],
            ['Auditoria', 'Revisar registros e atividades relevantes para acompanhar uso e alterações no conteúdo.', 'A auditoria apoia investigação e governança do ambiente.'],
            ['Revisão de acessos', 'Remover ou ajustar acessos que deixaram de ser necessários.', 'A revisão periódica reduz permissões excessivas e acessos obsoletos.']
        ]
    }
];

function createQuestions(domain) {
    const questions = [];
    domain.facts.forEach(([topic, answer, explanation], factIndex) => {
        domain.scenarios.forEach((scenario, scenarioIndex) => {
            const frame = questionFrames[(factIndex + scenarioIndex) % questionFrames.length];
            const correctIndex = (factIndex + scenarioIndex) % 4;
            const distractors = Array.from({ length: 3 }, (_, index) =>
                domain.distractors[(factIndex + scenarioIndex + index) % domain.distractors.length]
            );
            const options = [...distractors];
            options.splice(correctIndex, 0, answer);
            const questionNumber = questions.length + 1;
            questions.push({
                id: `${domain.slug}-${String(questionNumber).padStart(3, '0')}`,
                discipline: domain.name,
                topic,
                question: frame(scenario, topic),
                options,
                correctIndex,
                correctAnswer: answer,
                explanation
            });
        });
    });
    return questions;
}

const bank = domains.map(domain => ({
    name: domain.name,
    questions: createQuestions(domain)
}));

for (const item of bank) {
    const questionTexts = new Set(item.questions.map(question => question.question));
    const questionIds = new Set(item.questions.map(question => question.id));
    if (
        item.questions.length < 501
        || questionTexts.size !== item.questions.length
        || questionIds.size !== item.questions.length
        || item.questions.some(question =>
            question.options.length !== 4
            || new Set(question.options).size !== 4
            || question.options[question.correctIndex] !== question.correctAnswer
        )
    ) {
        throw new Error(`Banco de questões inválido para ${item.name}.`);
    }
}

const outputPath = path.join(__dirname, 'power-bi-quiz.json');
fs.writeFileSync(outputPath, `${JSON.stringify(bank, null, 2)}\n`);
console.log(`Arquivo gerado: ${outputPath}`);
for (const item of bank) console.log(`${item.name}: ${item.questions.length} questões únicas`);
