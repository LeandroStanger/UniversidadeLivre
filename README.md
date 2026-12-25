---
license: gpl-3.0
title: UniversidadeLivre
sdk: static
emoji: 📚
colorFrom: green
colorTo: blue
---
[![Header](https://github.com/LeandroStanger/UniversidadeLivre/blob/main/base/logo-da-universidade-livre.png)](https://universidadelivre.freedev.app)

<div align="center">   

[![GitHub Pages](https://img.shields.io/badge/Universidade_Livre-30a539?style=for-the-badge&Color=30a539&logo=googlescholar&logoColor=30a539&labelColor=000000)](https://universidadelivre.freedev.app/)
[![Universidade Livre Launcher](https://img.shields.io/badge/Universidade_Livre_Launcher-04dda0?style=for-the-badge&logo=codementor&logoColor=04dda0&labelColor=000000)](https://github.com/LeandroStanger/UniversidadeLivre/releases)
[![GitHub Pages](https://img.shields.io/badge/Universidade_Livre-FFD21E?style=for-the-badge&Color=30a539&logo=huggingface&logoColor=FFD21E&labelColor=000000)](https://huggingface.co/spaces/LeandroStanger/UniversidadeLivre)
</div>

Plataforma institucional da Universidade Livre, oferecendo informações sobre cursos de graduação (com ênfase em Matemática), programas de pós-graduação, corpo docente, pesquisa e extensão. Desenvolvido com design responsivo para desktop e dispositivos móveis.

## Acesso Online

O acesso principal é o servidor PHP hospedado em:

[https://universidadelivre.freedev.app/](https://universidadelivre.freedev.app/)

Nesse endereço estão disponíveis os recursos PHP da versão web. Não é necessário instalação para visualização.

## Descrição

O site Universidade Livre foi concebido como um ambiente de divulgação acadêmica de acesso livre. Apresenta a estrutura da universidade, os cursos de graduação (com destaque para o curso de Matemática – Licenciatura e Bacharelado), os programas de pós-graduação (mestrado e doutorado em Matemática Aplicada, Ensino de Matemática e áreas correlatas), além de notícias, eventos e formulário de contato.

O site é majoritariamente estático, construído com tecnologias web padrão, e serve como base para portfólios educacionais ou para evolução para sistemas mais complexos. A busca sem chave das descrições do YouTube no Auditório é um recurso opcional da versão web servida por PHP.

## Treino de digitação integrado

A trilha Microsoft Excel inclui um treino de digitação integrado ao fluxo de estudo. A implementação é feita em JavaScript e funciona tanto na versão web quanto no aplicativo desktop, com teclado visual, lições progressivas, precisão, PPM e progresso local. Os exercícios e layouts foram importados dos cursos de português (Brasil), português (Portugal), inglês e espanhol do [Teclas](https://github.com/nacho/teclas), sob GPLv3. Quando o endpoint PHP `api/typing-progress.php` está disponível, o progresso também pode ser sincronizado no servidor; sem PHP, o navegador mantém o progresso em `localStorage`.

## Tecnologias Utilizadas

- HTML5
- CSS3 (layout responsivo com Flexbox e Grid)
- JavaScript (ES6+)
- PHP 8+ (recursos opcionais da versão web em um servidor compatível)
- JSON (para dados de cursos e docentes, quando aplicável)

## Funcionalidades

Com base na proposta do projeto, as funcionalidades implementadas são:

- Página institucional com missão, visão e valores.
- Catálogo de cursos de graduação, com detalhes do **Curso de Matemática** (disciplinas, carga horária, perfil do egresso).
- Seção de **pós-graduação** (mestrado e doutorado) com linhas de pesquisa e corpo docente.
- Listagem de professores e suas áreas de atuação.
- Agenda de eventos e calendário acadêmico.
- Formulário de contato (front-end, com validação básica).
- Design responsivo – adapta-se a celulares, tablets e desktops.
- Navegação intuitiva via menu suspenso ou hambúrguer em telas pequenas.

## Universidade Livre Launcher

A Universidade Livre também pode ser executada como aplicativo desktop em Windows, Linux e macOS. O aplicativo inclui o conteúdo do site e o serve localmente em uma origem persistente para preservar o login, o progresso e outros dados entre aberturas do aplicativo. O perfil e a autenticação ficam armazenados localmente neste dispositivo; eles não são sincronizados com o navegador ou com a versão online. O aplicativo desktop compila localmente o player Video.js 10.8.0, incluindo os adaptadores YouTube e Google Cast; isso evita buscar os módulos do player no CDN. O botão de transmissão permite enviar fontes compatíveis para dispositivos Chromecast. O bundle desktop é criado pelo script `npm run build:desktop-player`. O player fornece os controles para aulas do YouTube e arquivos de vídeo. As legendas disponíveis podem ser selecionadas nos controles do player, e as legendas WebVTT são centralizadas. A reprodução do YouTube, o Google Cast, as fontes e outros serviços de terceiros continuam dependendo de conexão com a internet.

A versão desktop também oferece suporte local aos recursos PHP necessários, sem exigir configuração do PHP no sistema.

### Aplicativo Android

No Android, o botão **Sobre** abre as informações do projeto e os downloads exibem progresso enquanto são gravados. Os arquivos ficam em `Documentos/Universidade Livre`: aulas em `Cursos/<idioma>/<categoria>/<curso>/<etapa>/<disciplina>`, vídeos do Auditório em `Auditório`, livros em `Biblioteca/Livros` e audiolivros em `Biblioteca/Áudio`. Aulas e vídeos do Auditório hospedados no YouTube ou em links HTTPS diretos MP4/WebM podem ser baixados para reprodução offline dentro do aplicativo. Downloads em lote de videoaulas processam até três vídeos simultaneamente; livros e audiolivros são gerenciados pelo serviço de downloads do Android. O botão Voltar navega entre aula, disciplina e curso; na página inicial, dois toques rápidos são necessários para sair. Ao manter pressionado o ícone do aplicativo, o usuário também pode abrir atalhos para Biblioteca, Auditório, Notas, Comunidade e Perfil/Entrar.

Na versão web, o player e o adaptador do YouTube são carregados com estes módulos:

```html
<script type="module" src="https://cdn.jsdelivr.net/npm/@videojs/cdn@10.1.0/video.js"></script>
<script type="module" src="https://cdn.jsdelivr.net/npm/@videojs/cdn@10.1.0/media/youtube-video.js"></script>
```

No aplicativo desktop, cada etapa oferece o download das videoaulas autorizadas do YouTube e de arquivos MP4/WebM hospedados em URLs HTTPS diretas. Os downloads do YouTube usam até oito fragmentos simultâneos, novas tentativas com espera progressiva para fragmentos interrompidos e limitam a resolução máxima a Full HD (1080p), sem baixar versões 4K. Durante o download, uma janela mostra a aula atual, o progresso da etapa e uma estimativa do tempo restante; ela pode ser ocultada enquanto o processo continua. Se nem todas as aulas forem salvas, o botão permite continuar baixando apenas as que faltam; quando todas estiverem salvas, ele permite apagar os downloads da etapa. Os vídeos são salvos em `Documentos/Universidade Livre/<idioma>/<categoria>/<curso>/<etapa>/<disciplina>` e podem ser reproduzidos offline pelo player local. Downloads antigos são migrados para essa estrutura quando a etapa correspondente é verificada. O `yt-dlp` e o runtime JavaScript Deno são baixados em fluxo de releases oficiais com verificação SHA-256 durante a preparação e empacotados no instalador; a primeira execução a partir do código-fonte e a geração do pacote exigem conexão com a internet. As licenças dos binários empacotados são incluídas com eles.

Para adicionar videoaulas MP4/WebM próprias ou autorizadas a uma disciplina, cadastre os links no campo `videoUrls` do JSON do curso (uma URL por aula). O download de links do YouTube usa os endereços de vídeos que já são fornecidos por `videoIds`.

Para vídeos do YouTube, o aplicativo também baixa a legenda disponível no idioma principal do curso (português, inglês ou espanhol), incluindo legendas automáticas quando necessário. A faixa fica salva como WebVTT junto ao vídeo e só aparece na reprodução quando o usuário ativa as legendas.

### Executar a partir do código-fonte

É necessário ter Node.js 22.12 ou superior e npm instalados:

```bash
npm ci
npm start
```

### Gerar instaladores

Execute o comando na plataforma de destino:

```bash
npm run dist
```

Os arquivos são gerados na pasta `release/`. Para a versão 1.7.3:

- **Windows:** instalador `.exe` (NSIS).
- **Linux:** `.AppImage`, `.pacman`, `.deb`, `.rpm` e bundle `.flatpak`, para x86_64 e ARM64.
- **macOS:** `.dmg` e `.zip`, para Intel e Apple Silicon.

O fluxo de integração contínua gera todos esses pacotes, incluindo instaladores Windows x86_64 e ARM64. O build Linux ARM64 é cruzado em um runner x86_64 com QEMU e o sysroot ARM64. Os aplicativos para macOS não são assinados; a distribuição fora do desenvolvimento pode exigir assinatura e notarização para evitar avisos do Gatekeeper. Para gerar somente o AppImage e o pacote Pacman no Linux, execute `npm run dist -- --linux`.

### Gerar o bundle Flatpak localmente

Instale `flatpak` e `flatpak-builder` e adicione o Flathub para obter o runtime Freedesktop 26.08:

```bash
npm run prepare:php
flatpak remote-add --user --if-not-exists flathub https://flathub.org/repo/flathub.flatpakrepo
flatpak-builder --user --install-deps-from=flathub --force-clean \
  --repo=flatpak-repo build-dir \
  packaging/flatpak/io.github.leandrostanger.universidadelivre.yml
flatpak build-bundle flatpak-repo \
  release/io.github.leandrostanger.universidadelivre.flatpak \
  io.github.leandrostanger.universidadelivre stable
```

O manifest usa uma revisão pública do código-fonte e arquivos do checkout. O runtime Freedesktop e a integração do Electron são fornecidos pelo Flathub; o build não instala dependências npm nem usa `electron-builder`. O runtime Electron é obtido da distribuição oficial, com checksum fixado para cada arquitetura suportada. Instale o bundle com `flatpak install --user release/io.github.leandrostanger.universidadelivre.flatpak`. Para atualizar a versão empacotada, atualize a revisão e o checksum da fonte no manifest; ao atualizar o Electron, atualize também as URLs e os checksums para x86_64 e aarch64. Para gerar apenas o RPM, execute `npm run dist -- --linux rpm` em Linux.

O pacote Flatpak oferece builds x86_64 e AArch64 para distribuições Linux desktop e móveis compatíveis com Flatpak. A interface adapta os controles para telas sensíveis ao toque e o tamanho inicial da janela acompanha a área disponível em shells móveis. As palavras-chave `mobile`, `tablet`, `touchscreen`, `ARM64` e `AArch64` auxiliam a descoberta; isso não torna o Flatpak instalável no Android.

## Como Executar o Site Localmente

Caso deseje baixar o código-fonte e executar em seu próprio ambiente, siga os passos abaixo.

### Pré-requisitos

- Navegador web moderno (Google Chrome, Mozilla Firefox, Microsoft Edge, Safari).
- Git (opcional, para clonar o repositório).
- Editor de código (recomendado: Visual Studio Code).

### Passo a Passo

1. **Obtenha o código**  
   - Clone o repositório:
     ```bash
     git clone https://github.com/LeandroStanger/UniversidadeLivre.git
     ```
   - Ou baixe o arquivo ZIP diretamente do GitHub e extraia em uma pasta.

2. **Acesse a pasta do projeto**:
   ```bash
   cd UniversidadeLivre
   ```

3. **Execute o site**  
   - Método simples: abra o arquivo `index.html` com o navegador (duplo clique ou arrastar para a janela).  
   - Método recomendado (evita problemas com CORS ao carregar arquivos JSON): utilize um servidor HTTP local.

   **Com Python 3**:
   ```bash
   python -m http.server 8000
   ```
   **Com Node.js (npx)**:
   ```bash
   npx http-server
   ```
   Para testar também o endpoint PHP de descrições do Auditório, use PHP 8+ com a extensão cURL:
   ```bash
   php -S 127.0.0.1:8000
   ```
   Acesse `http://localhost:8000` no navegador. Os servidores estáticos de Python, Node.js e GitHub Pages não executam o endpoint PHP.

4. **Navegue normalmente** pelo site utilizando o menu de navegação.

### Recursos PHP da versão web

No servidor publicado em [https://universidadelivre.freedev.app/](https://universidadelivre.freedev.app/) estão disponíveis:

- `api/youtube-description.php`: consulta a descrição pública completa de um vídeo do YouTube no Auditório, sem exigir chave da API do YouTube.
- `api/typing-progress.php`: sincroniza o progresso do treino de digitação no servidor. Quando o endpoint não está disponível, o navegador continua usando `localStorage`.

Requer PHP 8+ com a extensão cURL. Em hospedagens compartilhadas ou provedores de PHP, envie os arquivos do projeto para o servidor e mantenha a pasta `api/` acessível. Servidores estáticos, incluindo GitHub Pages, não executam PHP; nesses ambientes, os recursos PHP ficam indisponíveis e o restante do site continua funcionando.

### Personalização

- Para alterar textos institucionais, edite os arquivos `.html` diretamente.
- Modifique `css/style.css` para ajustar cores, fontes e layout.
- Se houver arquivo `dados/cursos.json`, atualize-o para refletir novos cursos ou professores.
- Para modificar o comportamento do formulário de contato, edite `js/script.js`.

## Configurações Importantes

- O site não requer banco de dados. Os recursos PHP opcionais da versão web usam PHP com cURL: `api/youtube-description.php` lê a descrição completa da página pública do YouTube sem chave de API, e `api/typing-progress.php` permite sincronizar o progresso do treino de digitação. Como a integração do YouTube depende da estrutura da página pública, ela pode precisar de ajustes se a plataforma mudar. Esses recursos não estão disponíveis em hospedagem estática, como o GitHub Pages.
- O formulário de contato, como implementado apenas com HTML/CSS/JS, **não envia e-mails reais** em ambiente local. Para funcionar em produção, é necessário integrar com um serviço como Formspree, EmailJS ou criar um back-end simples.
- Recomenda-se testar a responsividade usando as ferramentas de desenvolvedor do navegador (F12) com diferentes tamanhos de tela.

### xsukax JS CAPTCHA

O CAPTCHA visual da [xsukax JS CAPTCHA](https://github.com/xsukax/xsukax-JS-CAPTCHA) é carregado sob demanda pelo [adaptador local](./base/reCaptcha/xsukax-captcha.js) nos fluxos de cadastro, importação do arquivo de progresso usada para login e confirmação de idade do PES 6. A integração usa a API pública `window.xsukaxCAPTCHA.isVerified()` e `getInstance()`; o script remoto está fixado em um commit do projeto.

A interface do CAPTCHA é localizada para português brasileiro, inglês e espanhol conforme o idioma selecionado no site.

A biblioteca é licenciada sob GPL-3.0 e executa a verificação inteiramente no navegador. Ela não oferece validação de resposta em servidor; portanto, essa proteção é apenas uma barreira básica de interface e pode ser contornada por alguém que controle o navegador. Para proteção efetiva de operações importantes, é necessário validar as requisições e aplicar rate limiting em um back-end.

## Contagem local de páginas e eventos

`base/analytics.js` mantém contagens agregadas de páginas e eventos no armazenamento local do navegador (`ulivre_analytics_local_counts`). Nenhuma telemetria é enviada a serviços externos; os dados permanecem neste dispositivo e não são sincronizados entre usuários ou navegadores.

A integração central oferece métodos específicos para cursos, disciplinas, aulas, mídia, navegação e busca:

```js
UniversidadeLivreAnalytics.pageview('/pagina-exemplo', 'Página de exemplo');
UniversidadeLivreAnalytics.event('curso', 'material-baixado', { course: 'matematica' });
UniversidadeLivreAnalytics.event(
    'curso',
    'clique-repetido',
    { course: 'matematica' },
    { noSession: true, referrer: 'menu do curso' }
);
```

As opções `noSession` e `referrer` são aceitas por compatibilidade, mas não alteram as contagens locais. `UniversidadeLivreAnalytics.bindEvents()` também permanece disponível por compatibilidade e não registra listeners de terceiros.

## Autor

**Leandro Stanger**  
- GitHub: [LeandroStanger](https://github.com/LeandroStanger)  
- Projeto: Universidade Livre  
- Demonstração online: [https://universidadelivre.freedev.app/](https://universidadelivre.freedev.app/)
