# Tracker TMS Ativador

Aplicativo Android independente responsável por validar o link de ativação e preparar a instalação do Tracker.

## Fluxo

1. O motorista abre o link recebido da transportadora.
2. O Android abre este aplicativo.
3. O app envia o código de uso único para `POST /api/tracker/activation/consume`.
4. Recebe um handoff temporário.
5. Consulta `POST /api/tracker/release`.
6. Baixa o APK do Tracker a partir da URL liberada pelo backend.
7. Abre o instalador nativo do Android.
8. Depois da instalação, abre o Tracker com o handoff temporário.

O APK do Tracker não fica embutido neste projeto. Ele é liberado pelo servidor somente depois da validação do link.

## Distribuição

- Em aparelhos comuns, o Android poderá solicitar confirmação para instalar o segundo APK.
- Em aparelhos gerenciados por MDM/Android Enterprise, a instalação poderá ser silenciosa.
- A URL de release deve ser HTTPS e, em produção, preferencialmente uma URL assinada com expiração curta.

## Configuração

Altere `extra.apiBaseUrl` em `app.json` ou use `EXPO_PUBLIC_API_URL`.

```bash
npm install
npx expo start
```

APK de teste:

```bash
eas build --platform android --profile preview
```

Antes de publicar, troque o domínio de `ativar.seu-dominio.com`, configure o Android App Links e assine o APK com a chave de produção.
