# Build Android no GitHub Actions (manual)

Build de release do Cash Commit sem gastar a cota de builds do EAS: o GitHub
Actions roda `eas build --local` num runner Ubuntu e entrega o arquivo
como artifact. **So roda quando voce disparar** — nao ha trigger em push.
Pensado para o update semanal, quando voce escolher.

## Como disparar

1. Abra o repositorio no GitHub -> aba **Actions**.
2. Na lista da esquerda, clique em **Build Android (CashCommit)**.
3. Botao **Run workflow** -> escolha o formato:
   - `app-bundle` (.aab) para enviar a Play Store;
   - `apk` para instalar direto no aparelho e testar.
4. `version_code` pode ficar vazio: ele sobe sozinho a cada run.
5. **Run workflow** de novo para confirmar. Leva alguns minutos.

## Como baixar

Quando o run ficar verde, abra o run na aba Actions e baixe o artifact
`CashCommit-android-vc<N>` no fim da pagina. Dentro vem o `.aab` ou `.apk`
assinado. Artifact fica guardado por 30 dias.

## Assinatura

A keystore e nova, gerada para este build (app ainda nao estava na Play Store), guardada como secrets do repositorio:
`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`,
`ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`. Nunca commitar
`credentials.json` nem a keystore (ja estao no .gitignore). Os perfis
`production-actions` e `production-actions-apk` no `eas.json` usam
`credentialsSource: local` so para esse build.
