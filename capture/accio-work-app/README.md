# Accio Work app capture (reference for the clone)

Source: Firecrawl scrapes of `https://www.accio-ai.com/work/app` and four sub-routes,
delivered as `869f43b1-….zip` (JSON renders) and `f672b50b-….zip` (markdown renders).
Both archives are kept verbatim under `raw/`; the extracted files live in
`01a2c057-e601-70b8-8d1e-ed4c5c174005/`.

| File | Route | Captured state |
| --- | --- | --- |
| `www.accio-ai.com_work_app.*` | `/work/app` | Public shell: sidebar (新任务 / 专家 / 插件 …), agent switcher strip, composer, plugin category rail, “Accio Sourcing Expert” tool cards, login modal |
| `www.accio-ai.com_work_app_agents.*` | `/work/app/agents` | Login-gated — only shell + login modal |
| `www.accio-ai.com_work_app_plugins.*` | `/work/app/plugins` | Login-gated — only shell + login modal |
| `www.accio-ai.com_work_app_design.*` | `/work/app/design` | Login-gated — only shell + login modal |
| `www.accio-ai.com_work_app_channels.*` | `/work/app/channels` | Login-gated — only shell + login modal |

Each JSON file carries `markdown`, `html` (~186 KB for the main route), `links`,
`images`, `branding`, `json`, `summary` and a signed `screenshot` URL (expires; not archived).

Fidelity note: only the main route renders app content without a session; the four
sub-routes redirect to the phone / email / WeChat login modal, so their captured bodies
contain the login gate rather than the workspace. Anything behind the session has to be
captured with an authenticated session.
