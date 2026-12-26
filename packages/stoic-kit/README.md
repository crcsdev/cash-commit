# stoic-kit

Kit reutilizável da conta STOIC para os aplicativos do Caio (Expo /
React Native): login por arquivo de chave (Ed25519, sem senha), amigos,
perfil, feedback, chat entre amigos, sync JSON genérico e o tema
monospace branco/preto —
tudo igual em todos
os apps, sem copiar e colar telas.

A conta mora no servidor do STOIC (`https://stoic.crcs.pro/api`): a
mesma chave, os mesmos amigos e o mesmo perfil aparecem em qualquer app
que use o kit.

## Uso em 5 linhas

```tsx
import { StoicAccount, StoicProvider } from "stoic-kit";

export function ContaStoic() {
  return (
    <StoicProvider config={{ appId: "hidrate-se" }}>
      <StoicAccount />
    </StoicProvider>
  );
}
```

Isso já mostra: criar conta com chave, entrar importando o arquivo de
chave, sair, e as abas Amigos / Perfil / Feedback (feedback também
funciona sem login, anônimo).

Containers arredondados: por padrão o kit é quadrado (identidade do
STOIC). Um app com identidade arredondada passa a escala dele no
provider e os containers do kit (botões, campos, abas, cards, avatares)
acompanham: `themeRadius={{ md: 20, lg: 24, pill: 9999 }}` no
`<StoicProvider>`.

Foto de perfil: o kit aceita qualquer foto e redimensiona/comprime
automaticamente ate caber no teto do servidor (256 KB). Para isso o
app precisa ter `expo-image-manipulator` instalado (peer dependency).

## Instalar num app (Expo)

Os repos ficam lado a lado em `~/projects` no S10e, então a dependência
é por caminho local. No `package.json` do app:

```json
"dependencies": {
  "stoic-kit": "file:../STOIC/packages/stoic-kit"
}
```

(ajuste o caminho relativo: no app STOIC, que mora dentro do repo, é
`file:../packages/stoic-kit`.)

Como o kit fica fora da pasta do app, o Metro precisa enxergá-lo.
Crie `metro.config.js` na raiz do app:

```js
const { getDefaultConfig } = require("expo/metro-config");
const path = require("path");

const projectRoot = __dirname;
const kitRoot = path.resolve(projectRoot, "../STOIC/packages/stoic-kit");

const config = getDefaultConfig(projectRoot);
config.watchFolders = [kitRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, "node_modules"),
  path.resolve(kitRoot, "node_modules"),
];

module.exports = config;
```

E no `tsconfig.json` do app, dentro de `compilerOptions`:

```json
"preserveSymlinks": true
```

(sem isso o TypeScript segue o link até a pasta do kit e não acha
`react`, `react-native` etc. a partir de lá.)

Rode `npm install` no app. Pré-requisitos que o app já precisa ter
(são *peer dependencies*, módulos nativos ficam no app):

```bash
npx expo install @react-native-async-storage/async-storage expo-file-system expo-sharing
npm install tweetnacl
```

O `tweetnacl` (criptografia da chave) também fica no app: como o kit
é ligado por caminho local (`file:`), o npm não instala as
dependências dele, então tudo que o kit usa é *peer dependency*.

> Por que não dependência git? O repo do STOIC é privado e o npm não
> sabe instalar um pacote que mora numa subpasta de repo git
> (`packages/stoic-kit`). Caminho local funciona hoje no S10e, onde os
> repos são vizinhos. Para CI/deploy (ex.: GitHub Actions do
> HIDRATE.SE), antes de mergear para `main` é preciso uma destas:
> fazer checkout do repo STOIC como pasta vizinha no workflow (com um
> token de acesso ao repo privado) ou publicar o kit (npm privado /
> tarball). Ver "Pendências" no fim.

## Configuração

`config` do `StoicProvider` (e do `createStoicClient`):

| Campo | Padrão | Para quê |
| --- | --- | --- |
| `appId` | — (obrigatório) | Identificador do app no servidor, ex.: `"hidrate-se"`. Vai no feedback e identifica o app. |
| `apiUrl` | `https://stoic.crcs.pro/api` | Endereço da API. |
| `storageKeys.token` | `@stoic/auth_token` | Chave do AsyncStorage com o token da sessão. |
| `storageKeys.username` | `@stoic/username` | Chave com o username logado. |
| `storageKeys.themePreference` | `@stoic/theme_preference` | Chave da preferência de tema (`system`/`light`/`dark`). |

App que já tinha login STOIC antes do kit deve passar as **mesmas
chaves** que já usava, para ninguém ser deslogado na troca. Exemplo
real, o HIDRATE.SE:

```ts
export const stoicConfig = {
  apiUrl: "https://stoic.crcs.pro/api",
  appId: "hidrate-se",
  storageKeys: {
    token: "@hidrate/stoic_token",
    username: "@hidrate/stoic_username",
    themePreference: "@hidrate/stoic_theme_preference",
  },
};
```

## Ganchos do app: `onSignIn` / `onSignOut`

O `StoicProvider` aceita `onSignIn(user)` e `onSignOut()`, chamados
depois de criar conta / entrar / sair. É onde o app pluga o que é só
dele — no HIDRATE.SE, zerar o cursor do sync e sincronizar os
registros de água:

```tsx
<StoicProvider
  config={stoicConfig}
  onSignIn={handleStoicSignIn}   // cursor = 0 + syncNow()
  onSignOut={handleStoicSignOut} // apaga o cursor
>
  <StoicAccount onSyncNow={syncNow} description="..." />
</StoicProvider>
```

`onSyncNow` no `StoicAccount` mostra o botão "Sincronizar agora"
(devolva `true` se sincronizou). `description` é um texto do app na
aba Conta. `sections` escolhe as abas:
`["conta", "amigos", "perfil", "feedback"]` (padrão: todas).
`initialSection` abre direto numa aba (ex.: botão "Amigos" do menu do
app monta `<StoicAccount initialSection="amigos" />`); deslogado,
"amigos"/"perfil" caem no login e pulam para a aba ao entrar, e
"feedback" abre direto (aceita anônimo).

## Componentes e hooks

- `StoicAccount` — tela completa com abas (conta/amigos/perfil/feedback).
- `StoicFriends`, `StoicProfile`, `StoicFeedback` — cada aba sozinha,
  para montar a tela do seu jeito (sempre dentro do `StoicProvider`).
- `StoicChat` — chat com amigos aceitos (lista de conversas + conversa),
  ver seção própria abaixo. `useStoicChatUnread()` devolve o total de
  não lidas para badge no menu do app, sem montar o chat.
- `StoicButton`, `StoicTextField` — peças do tema, se precisar.
- `useStoic()` — sessão: `username`, `signedIn`, `ready`,
  `registerWithKey`, `loginWithKey`, `logout`, `refreshSession` e o
  `client` (abaixo). Também expõe o perfil da conta para o app
  refletir nome/foto fora da tela da conta: `profile`
  (`displayName`, `hasAvatar`), `avatarUri` (foto como data URI,
  pronta para `<Image>`) e `refreshProfile()` (recarrega do servidor;
  chamado sozinho ao abrir o app, ao entrar e ao abrir o
  `StoicAccount` — chame também ao abrir o menu do app, se quiser).
  Para isso o `StoicProvider` deve envolver o app inteiro, não só a
  tela da conta.
- `useStoicTheme()` — tema monospace branco/preto: a preferência é
  claro, escuro ou aparelho (`preference`/`setPreference()`); aparelho
  segue o sistema na hora, manual vence e fica salvo só neste aparelho
  (nunca sincroniza). `StoicThemeSelector` é o seletor das 3 opções
  (textos nos 7 idiomas); ele aparece no `StoicAccount`, salvo quando o
  app hospedeiro passa `hideThemeToggle` porque já manda no tema.
  (`useTheme`/`ThemeProvider` são apelidos, nomes antigos do app STOIC.)

## Chat entre amigos: `StoicChat`

Mesma conta/chave/amigos em qualquer app: só amigos aceitos conversam,
o histórico mora no servidor (`/api/messages/*`, ver `docs/MENSAGENS.md`
no repo STOIC) e abrir uma conversa marca as recebidas como lidas.
A tela veio do app stoic-chat (chat.crcs.pro), adaptada ao tema do kit:
cores, fonte e radius são os do app hospedeiro, via
`themeColors`/`themeRadius`/`themeFontFamily` do `StoicProvider`.

```tsx
import { StoicAccount, StoicChat, useStoicChatUnread } from "stoic-kit";

// Dentro do StoicProvider que já envolve o app, numa área com altura
// definida (o chat usa flex: 1 — ex.: a página/popup do menu "Chat"):
<StoicChat
  language={language}                 // "pt" (padrão) | "en"
  signedOutContent={<StoicAccount />} // deslogado: login do próprio kit
  onUnreadChange={setChatUnread}      // total de não lidas (badge)
/>

// Badge no menu sem montar o chat (polling de 5s enquanto logado):
const unread = useStoicChatUnread();
```

Props do `StoicChat`:

| Prop | Padrão | Para quê |
| --- | --- | --- |
| `language` | `"pt"` | Textos do chat em PT ou EN (os outros componentes do kit são só PT; o app passa o idioma dele). |
| `initialUsername` | — | Abre direto na conversa com esse username (ex.: toque num amigo fora do chat). Só na montagem; voltar não reabre sozinho. |
| `pollIntervalMs` | `5000` | Polling de conversas e da conversa aberta (não há websocket). `0` desliga. |
| `onUnreadChange` | — | Chamado quando o total de não lidas muda. |
| `onConversationChange` | — | Chamado ao abrir uma conversa (username) e ao voltar (`null`). |
| `signedOutContent` | aviso p/ entrar | O que mostrar deslogado (ex.: `<StoicAccount />`). |
| `style` | — | Estilo do container (ele já é `flex: 1`). |

Comportamento: lista de conversas com foto/inicial, última mensagem,
horário e badge de não lidas; conversa com balões (minhas na cor
`primary` do tema, do amigo em `surfaceSecondary`), horário em cada
mensagem, campo multilinha de até 2000 caracteres (limite do servidor)
e botão enviar. Histórico de 100 em 100: rolar até o topo carrega as
antigas. Com o teclado aberto, só o conteúdo do chat acompanha
(`KeyboardAvoidingView` no iOS; `visualViewport` na web/PWA) e o campo
fica visível — o resto do app não se mexe. Feedback de clique simples
(opacidade momentânea, sem ripple, sem ficar pressionado), igual aos
outros componentes.

Sem tela, os mesmos dados estão no client: `client.listConversations()`,
`client.listMessages(username, before?)` (devolve `{ friend, messages }`
e marca lidas) e `client.sendMessage(username, text)`. Tipos:
`StoicConversation`, `StoicMessage`, `StoicChatFriend`.

## Sync JSON genérico: `useStoicData` / `stoic.save` / `stoic.load`

O app entrega um objeto qualquer (ex.: o backup inteiro) e o kit guarda
**um** `data.json` na conta, na pasta do app
(`users/<id>/<app>/data.json` no servidor), pela API de arquivos
existente — conta na cota como qualquer arquivo. Envelope gravado:
`{ version: 1, updatedAt, deviceId, data }`.

```tsx
const backup = useStoicData<MeuBackup>({
  debounceMs: 7000,               // padrão 8s
  getData: () => montarBackup(),  // chamado na hora de subir
});
backup.save();          // a cada alteração: marca pendente, sobe no debounce
await backup.load();    // confere o servidor (não aplica nada sozinho)
backup.status;          // "synced" | "saving" | "pending" | "conflict" | ...
backup.conflict;        // servidor mais novo, de outro aparelho
await backup.resolveConflict("remote"); // devolve os dados p/ o app aplicar
await backup.resolveConflict("local");  // sobe os locais por cima
```

Sem componente (ex.: módulo de sync do app), o mesmo motor:

```ts
import { createStoicData } from "stoic-kit";
export const stoicData = createStoicData<MeuBackup>(client, {
  debounceMs: 7000,
  getData: montarBackup,
});
stoicData.save();            // ou save(dados) sem getData
await stoicData.check();     // ao abrir / logar / voltar ao app
// ou: const stoicData = client.data<MeuBackup>({ getData: montarBackup });
```

Regras: mais novo (`updatedAt`) vence; servidor mais novo que a base
local vindo de outro aparelho **nunca** é aplicado nem sobrescrito em
silêncio — vira `conflict` e o app pergunta ao usuário
("Há dados mais novos de outro aparelho. Carregar?"). Exceção:
conteúdo **idêntico** ao local não é conflito nem gera novo upload
(o kit adota a versão do servidor como base) — sem isso, carregar
num aparelho e subir o mesmo JSON fazia o outro acusar "versão mais
nova" para sempre (apps sem assets; com assets o conteúdo pode
diferir nos arquivos). Sem login,
`save()` é no-op de rede: fica pendente e sobe ao logar (o hook confere
sozinho ao logar; no módulo, chame `check()`/`flush()` no `onSignIn`).
Pendente há um dia com o app aberto, tenta subir de novo (garantia
1x/dia). Não há cache local dos dados no kit: o app guarda os dados
dele do jeito dele; o kit guarda só metadados de sync (base, última
sincronização, pendente desde) e o `deviceId` do aparelho. O
`data.json` aparece na lista de arquivos do STOIC; apagar lá só faz o
próximo `save()` recriar. Estado para a tela: `useStoicDataState(instância)`
quando a instância vive fora de componente.


### Arquivos referenciados pelo JSON (assets)

O `data.json` pode ser só o **índice**: conteúdo grande/binário e
arquivos de preferência sobem como arquivos separados na mesma pasta
do app (`users/<id>/<app>/asset-<chave>-<hash>.<ext>`, contam na
cota) e o envelope guarda a referência. Exemplo real (HIDRATE.SE):
wallpaper e preferências de tema.

```ts
const stoicData = createStoicData<Backup>(client, {
  getData: montarIndice, // JSON sem o wallpaper dentro, só a referência
  assetKeys: ["wallpaper", "theme"],
  getAssets: async () => ({
    wallpaper: { mime: "image/jpeg", base64 }, // ou null = removido
    theme: { mime: "application/json", text: JSON.stringify({ darkTheme, language }) },
  }),
  applyAssets: async (assets) => {
    // assets.wallpaper?.dataUri / assets.theme?.text; null = removido lá
  },
});
```

Regras: arquivos sobem antes do índice (índice nunca aponta para
arquivo que não subiu); conteúdo igual não sobe de novo (hash no
nome); arquivo substituído/removido é apagado depois do índice novo.
Ao baixar de outro aparelho, `resolveConflict("remote")` baixa e
aplica os arquivos **antes** de devolver os dados — se falhar, o
conflito continua aberto. `downloadAssets(envelope)` baixa avulso.

### Cópia local da conta (nome, foto e amigos na hora)

O provider guarda uma cópia local da conta no aparelho
(`@stoic/account-cache/<appId>`): nome de exibição, foto de perfil
(data URI), amigos e pedidos. Ao abrir o app, `profile`/`avatarUri`/
`friends`/`friendRequests` do `useStoic()` já vêm da cópia (exibidos
na hora, mesmo offline) e são atualizados quando o servidor
responder (`refreshProfile()`/`refreshFriends()` também atualizam a
cópia). Sair da conta apaga a cópia; outra conta nunca vê a anterior.
`StoicFriends`/`StoicProfile` já usam a cópia sem spinner por cima.

### Carteira LSSRT no cliente

`client.getWallet()`, `client.earnWallet(app)` (+1/dia validado no
servidor; repetir lança erro com `code: "already_earned"`) e
`client.spendWallet(item)` (preço do catálogo do servidor; códigos
`insufficient_balance`/`already_owned`/`unknown_item`). Erros da API
trazem `code`/`status` estáveis (`StoicApiError`). Ver `docs/LSSRT.md`
no repo STOIC.

## Cliente sem tela: `createStoicClient`

Para código fora de componente (ex.: o sync do HIDRATE.SE):

```ts
import { createStoicClient } from "stoic-kit";

const client = createStoicClient(stoicConfig);
const token = await client.getToken();
await client.request("/sync/hidrate/drinks", { method: "POST", body }, true);
```

Métodos: `request` (cru, com token), `getToken`, `getUsername`,
`authHeaders`, `me`, `registerWithKey`, `loginWithKey`, `logout`,
`getProfile`, `updateProfile`, `avatarUrl`, `getAvatarDataUri`,
`userAvatarUrl`,
`getStorage`, `sendFeedback`, `listFriends`, `listFriendRequests`,
`requestFriend`, `acceptFriend`, `rejectFriend`, `removeFriend`,
`searchUsers`, `listConversations`, `listMessages`, `sendMessage`,
`getWallet`, `earnWallet`, `spendWallet`.

Também exportados: `generateKeyFile`, `parseKeyFile`, `saveKeyFile`,
`pickKeyFile`, `pickImageFile`, `isValidUsername` e os tipos
(`StoicUser`, `StoicKeyFile`, `Friend`, `FeedbackItem` etc.).

## A chave é a conta

Sem senha e sem e-mail: criar conta gera um par de chaves Ed25519 no
aparelho, só a pública vai ao servidor, e entrar é assinar um desafio
de uso único. A chave privada nunca sai do aparelho. **Perder o
arquivo de chave (`stoic-key-<username>.json`) é perder a conta** —
por isso a tela insiste para guardar o arquivo logo após criar.
Conta sem acesso por 1 ano é excluída. Projeto pessoal, sem garantia:
não guarde arquivos sensíveis.

## Estrutura

```
packages/stoic-kit/
  package.json        nome "stoic-kit" e peer dependencies
  README.md           este arquivo
  src/
    index.ts          tudo que o kit exporta
    config.ts         apiUrl, appId, chaves do AsyncStorage
    client.ts         sessão por chave + chamadas à API
    keyFile.ts        guardar/importar arquivo de chave e foto
    provider.tsx      StoicProvider + useStoic + useStoicData (sessão/sync)
    data.ts           sync JSON genérico (save/load, debounce, conflito)
    dataLogic.ts      lógica pura do envelope/conflito (testável)
    chatLogic.ts      lógica pura do chat: merge/paginação/não lidas
    theme.tsx         tema monospace branco/preto, sistema + manual
    types.ts          tipos da API
    components/
      StoicAccount.tsx    abas conta/amigos/perfil/feedback
      StoicFriends.tsx    amigos e pedidos
      StoicProfile.tsx    nome de exibição + foto
      StoicFeedback.tsx   caixinha de feedback
      StoicChat.tsx       chat entre amigos aceitos (lista + conversa)
      StoicButton.tsx / StoicTextField.tsx
```

O código foi extraído das telas que já existiam: `LoginPage`,
`FriendsPage`, `FeedbackPage`, `ProfilePage` e `Theme` do app STOIC
(`react-native/src`) e a tela Conta STOIC do HIDRATE.SE. O app STOIC já
consome o kit no tema e no arquivo de chave
(`react-native/src/typeScriptXML/Theme.tsx` e
`react-native/src/typeScript/KeyFile.ts` só re-exportam daqui); as
telas dele continuam locais por enquanto, porque têm o visual de tela
cheia com a marca STOIC.

## Mexer no kit

Edite em `packages/stoic-kit/src` no repo STOIC. Como a dependência é
um link para a pasta (`file:`), os apps enxergam a mudança na hora no
Metro; se mudar `package.json` do kit, rode `npm install` no app.
Valide com `npx tsc --noEmit` e `npx expo export --platform web` num
app que consome (HIDRATE.SE ou o app STOIC) — o kit não tem build
próprio, o TypeScript dele é compilado pelo app.

## Pendências

- **CI/deploy de app em outro repo**: o workflow de deploy roda
  `npm ci` só com o repo do app; com `file:../STOIC/...` ele não acha
  o kit (os repos são privados). O HIDRATE.SE resolve mantendo uma
  cópia do kit em `packages/stoic-kit` dentro do próprio repo
  (`file:./packages/stoic-kit`), sincronizada daqui com
  `npm run sync:stoic-kit` — a fonte da verdade continua sendo este
  pacote; depois de mexer aqui, rode o sync no app e commite a cópia.
  App novo em outro repo: mesma cópia, ou checkout do STOIC como
  vizinho no workflow (precisa de token), ou publicar o kit.
- Migrar as telas do app STOIC (login/amigos/perfil/feedback) para os
  componentes do kit, quando o visual de tela cheia for redesenhado.
- Admin do feedback continua só no app STOIC (não faz parte do kit).

## Janela STOIC (molde HIDRATE.SE)

`<StoicWindow visible onClose language onSyncNow description statusText />`
abre a janela de tela cheia com abas Conta / Amigos / Chat / Perfil /
Feedback, badge de nao lidas no Chat e descricao/status abaixo do
container. E o padrao nos aplicativos: entrada unica "STOIC" no menu,
nada de popup/cascata para a conta. `accountExtra` leva conteudo do
app para a aba Conta (ex.: backup manual).
