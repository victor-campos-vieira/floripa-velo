# Como Conectar Seu Garmin no Floripa Velo (Grátis em 5 Minutos)

O Floripa Velo usa o **Intervals.icu** (grátis, sincroniza automático com o Garmin Connect) + um **Cloudflare Worker** gratuito (ponte segura para seus dados, protegida por PIN).

---

## Passo 1 — Conectar seu Garmin ao Intervals.icu (2 min)
1. Acesse **[intervals.icu](https://intervals.icu)** e crie uma conta gratuita.
2. Vá em **Settings (Configurações) → Connections** → clique em **Connect** no **Garmin Connect** e autorize (baixa seus pedais automaticamente).
   - *Dica:* não precisa conectar o Strava lá — o Garmin direto libera todos os dados completos.
3. Ainda em **Settings**, role até **Developer Settings** e clique em **API Key → View/Generate**. Copie essa chave.

---

## Passo 2 — Subir o Cloudflare Worker Gratuito (2 min)
1. Acesse **[dash.cloudflare.com](https://dash.cloudflare.com)** (conta gratuita, não precisa de cartão).
2. No menu lateral: **Compute (Workers) → Workers & Pages → Create → Create Worker**.
3. Dê um nome (ex.: `floripa-velo-garmin`) e clique em **Deploy**.
4. Clique em **Edit code**, apague o código de exemplo, cole todo o conteúdo do arquivo `worker/index.js` deste projeto e clique em **Deploy**.
5. Volte na página do Worker → **Settings → Variables and Secrets → Add** e crie **2 segredos** (tipo *Secret*):
   - `INTERVALS_API_KEY` → cole a API Key copiada do Intervals.icu
   - `APP_PIN` → escolha um PIN pessoal (ex.: `4829`)
6. Copie a URL do seu Worker (ex.: `https://floripa-velo-garmin.SEU-USUARIO.workers.dev`).

---

## Passo 3 — Ligar no Floripa Velo (30 segundos)
1. Abra o **Floripa Velo** no iPhone.
2. Toque em **Ajustes** (canto superior direito).
3. Em **Conexão Garmin (Intervals.icu)**, cole a **URL do Worker** e o seu **PIN pessoal** e toque em **Testar e Sincronizar**.
4. Pronto! A aba **Pedais** acende automaticamente com seus pedais reais do Garmin, e as abas **Hoje** e **Semana** passam a se adaptar ao seu histórico.
