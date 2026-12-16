# Zeno AI

**Smart Study Companion & Online Safety Shield for Teens**

Zeno AI helps students understand lessons, practice for exams, check suspicious messages, and make illustrations for school projects. The workspace opens in English, supports Uzbek and Russian through Settings, and includes Day and Night themes.

![Zeno AI workspace in Night theme](docs/screenshots/workspace-dark.png)

| Study & Exam Coach | Scam & Link Guard |
| --- | --- |
| ![A short lesson and three quiz questions](docs/screenshots/study-coach.png) | ![A scam assessment with a risk score and next steps](docs/screenshots/scam-guard.png) |

[View the mobile workspace in Day theme](docs/screenshots/workspace-light-mobile.png).

## Modes

| Mode | What it does | Default |
| --- | --- | --- |
| General Chat | Answers everyday questions and helps plan study sessions | Zeno Flash |
| Study & Exam Coach | Explains a topic with examples and ends with three multiple-choice questions | Zeno Flash |
| Scam & Link Guard | Shows a 0–100% risk estimate, visible red flags, and a recommended next step | Zeno Nano |
| Visual Study Aid | Creates learning diagrams and illustrations | Zeno Visual |

Select Zeno Flash or Zeno Nano manually, or use **Compare Zeno models** for side-by-side responses. Scam & Link Guard examines pasted text and URLs without visiting links. To upload a file or export a Word, PowerPoint, or Excel document, open the **+** menu in the composer.

## Run locally

Requires Node.js 22.12 or newer and Python 3.11 or newer.

```sh
npm ci
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
npm start
```

Open [http://localhost:3000](http://localhost:3000) and choose **Try Demo Mode (1-Click Guest Login)**. For a quick walkthrough, use the four example prompts on the home screen. When credentials for a selected service are unavailable, a guest can see a labeled sample response. The visual demo displays a water-cycle diagram without charging image credits. Live model comparisons require both text credentials.

The Express application serves the workspace, handles sessions, and stores history in SQLite. A private Python service handles AI requests. `npm start` starts both processes. Set `PYTHON_EXECUTABLE` in `.env` if your virtual environment is outside your shell’s path.

### Environment variables

| Variable | Configuration |
| --- | --- |
| `GEMINI_API_KEY` | Enables Zeno Flash |
| `OPENAI_API_KEY` | Enables Zeno Nano |
| `HF_TOKEN` | Enables Zeno Visual with an Inference Providers token |
| `HF_PROVIDER` / `HF_MODEL` | Optional illustration provider and model override. The defaults are in `.env.example` |
| `APP_BASE_URL` | Public origin such as `https://your-domain.example` |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Google OAuth application |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | GitHub OAuth application |
| `ADMIN_EMAIL` | Verified email address authorized for the Admin Panel |
| `TELEGRAM_BOT_TOKEN` / `TELEGRAM_BOT_USERNAME` | Telegram bot credential and navbar link |
| `BOT_API_SECRET` | Shared secret between the web service and Telegram bot |
| `TELEGRAM_ADMIN_HANDLE` | Optional Telegram username for manual plan activation |
| `DATA_DIR` | Persistent location for the SQLite database and generated files |
| `DEMO_SAMPLE_RESPONSES` | Defaults to `true`. Set to `false` to disable sample replies |

Use `.env` locally and environment variables on the host. If you are upgrading from the supplied archive, rotate the previous AI credentials and OAuth secrets before reusing the app. Keep the SQLite database, its journal files, and generated user files out of Git.

### Existing data and admin panel

Before upgrading an existing install, stop writes and take a SQLite backup. Place the backup as `database.db` under `DATA_DIR` and copy any existing generated files into `DATA_DIR/generated/`. The startup migration preserves the existing accounts, chats, and messages and imports historical request counts. Sign in with a verified OAuth account matching `ADMIN_EMAIL` to open the Admin Panel.

The dashboard counts completed requests from the web app and Telegram, shows activity by mode, and reports how often each live model responded. A successful comparison can contribute two model responses to the model share. Sample replies are tracked in the demo total.

### Telegram

1. Create or open your bot through BotFather. Add its token and username to the host environment.
2. Set a long random `BOT_API_SECRET` on the bot worker and on the web service. Point `ZENO_API_URL` on the worker to the deployed web origin.
3. Start one worker with `python -m ai_backend.bot` from the repo root. Run `/start` to see **Study Helper**, **Scam Checker**, and **Ask AI**.

## Deploy

### Railway

1. Push the source to your repository and connect or redeploy the existing Railway service. Railway builds using the included `Dockerfile` and `railway.toml`.
2. Mount a persistent volume at `/app/data` and keep the web service at one replica for SQLite.
3. Configure the environment variables and set `APP_BASE_URL` to the Railway or custom domain. Deploy and check `/healthz`.
4. For Telegram, create a separate worker with the same Dockerfile and override its start command to `python -m ai_backend.bot`.

### Render

Import `render.yaml` or choose a Docker web service and use the included Dockerfile. Keep the app on one instance and mount a persistent disk at `/app/data`. Configure the same environment variables. The blueprint selects the Starter plan to support a persistent disk.

### OAuth callbacks after a domain change

| OAuth console | Redirect URL |
| --- | --- |
| Google Cloud Console → OAuth client | `https://your-domain.example/api/auth/google/callback` |
| GitHub → Developer settings → OAuth Apps | `https://your-domain.example/api/auth/github/callback` |

Update `APP_BASE_URL` when the domain changes. After deployment, open the public URL in a signed-out browser, try guest login, and verify both OAuth flows before replacing the project URL on Devpost.
