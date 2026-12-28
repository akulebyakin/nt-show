# CI и автомерж

Каждый PR в `main` проверяется и мержится сам, без ручного нажатия кнопки.

1. **pr-checks** (`.github/workflows/pr-checks.yml`), GitHub-hosted `ubuntu-latest` (репозиторий публичный, минуты бесплатны):
   - `secrets` — `scripts/ci/secret-scan.sh`: запрещённые файлы (`.env`, `*.pem`, `*.p12`, `*.p8`, `*.mobileprovision`, `credentials.json`, сервисные аккаунты Google, `.npmrc`, `.dev.vars` и т.п.) и gitleaks по коммитам PR;
   - `build` — `npm ci --ignore-scripts`, `npm audit --omit=dev --audit-level=critical`, `npm run build`;
   - `unit` — `npm run test:unit` (vitest);
   - `workflows` — actionlint;
   - `ci-ok` — сводная проверка, она одна обязательна в защите `main`.
2. **auto-merge** (`.github/workflows/auto-merge.yml`) включает GitHub auto-merge (squash) на каждый новый не-черновой PR в `main`. Как только `ci-ok` зелёная, GitHub мержит PR и удаляет ветку.
   - Придержать PR: метка `no auto-merge` или `blocked` до открытия, либо кнопка «Disable auto-merge».
   - PR, который меняет `.github/workflows/`, автоматически не мержится (токену workflow это запрещено): auto-merge включается вручную.
   - Auto-merge включается один раз, при открытии PR (или переводе из черновика). Если тогда что-то не дало его включить, перезапустите упавшую задачу `auto-merge` в Actions или нажмите «Enable auto-merge» в PR.

Настройки репозитория, на которых это держится: Allow auto-merge, Automatically delete head branches, защита `main` с обязательной проверкой `ci-ok` (без обязательного ревью).

Сборки для компьютеров (`desktop-builds.yml`): Mac (Apple Silicon), Windows и Linux. Версию для Mac workflow после сборки открывает и проходит по ней (`scripts/ci/check-app.js`: песня, редактор, шрифты). Запуск: вручную с тегом релиза (`preview` — тестовый выпуск) или push в `claude/**` с правкой этого файла. Тестовая версия для Mac из этого workflow подписана без сертификата Apple, поэтому при первом запуске её нужно разрешить в настройках macOS.

Релизная версия для Mac собирается на Mac с сертификатом Developer ID Application и проверяется у Apple (нотаризация), поэтому открывается без предупреждений. После `npm run build`: `npx electron-builder --config config/building/electron-builder.signed.yaml --mac --publish never`. Сертификат берётся из связки ключей или из `CSC_LINK` и `CSC_KEY_PASSWORD`; для нотаризации нужен ключ App Store Connect: `APPLE_API_KEY` (путь к `.p8`), `APPLE_API_KEY_ID`, `APPLE_API_ISSUER`. Без сертификата сборка останавливается с ошибкой. Ключи и пароли в репозиторий не кладём.

Приложение для iPhone и iPad (`mobile-ios.yml`) собирается и проверяется на симуляторе в каждом PR с правкой `mobile/`; отправка в TestFlight — вручную, см. `mobile/README.md`.

Проверка на секреты локально: `brew install gitleaks && scripts/ci/secret-scan.sh`. Ложное срабатывание добавляется в `.gitleaksignore` с причиной.

Обновление прямо в приложении (`src/electron/utils/updater.ts`) берёт файл из релиза с тегом `vX.Y.Z`: `NTShow-arm64.zip` на Mac, `NTShow-x64.exe` на Windows, `NTShow-amd64.deb` или `NTShow-x86_64.AppImage` на Linux. Имена файлов не менять и не забывать `.zip` для Mac: без файла для своей системы программа не предложит версию. Контрольную сумму считает сам GitHub, файлы `latest*.yml` не нужны. На Mac обновляется только версия, подписанная сертификатом Developer ID.

Релиз (`release.yml`) запускается только вручную из вкладки Actions.

## Claude в PR (`claude-review.yml`, `claude-fix.yml`)

Обе задачи работают на серверах GitHub (`ubuntu-latest`), не на чьём-то компьютере.

- **Ревью** (`claude-review`): Claude читает PR всех, кроме владельца репозитория, и пишет замечания к строкам кода. Проверка красная, только если найдена серьёзная ошибка. Код Claude здесь не меняет.
- **Починка** (`claude-fix`): когда `pr-checks` у PR упал, Claude по журналу находит причину и пушит исправление в ту же ветку. Это для PR всех разработчиков, владельца тоже. Одна попытка на каждый push человека; после push самого Claude задача не запускается. Если auto-merge включён и проверки стали зелёными, PR с исправлением мержится сам.
- Черновики, PR из форков и PR ботов пропускаются. Проверки `mobile-android` и `mobile-ios` Claude не чинит.
- Менять проверки (`.github/`, `scripts/ci/`, `.gitleaksignore`) Claude запрещено.

Настройка (один раз, владелец репозитория):

1. Приложение [Claude GitHub App](https://github.com/apps/claude) установлено на репозиторий.
2. В терминале: `claude setup-token`. Команда даёт токен подписки Claude.
3. GitHub → Settings → Secrets and variables → Actions → New repository secret: имя `CLAUDE_CODE_OAUTH_TOKEN`, значение — токен из шага 2. Без секрета обе задачи ничего не делают.
4. По желанию: Settings → Branches → правило `main` → обязательные проверки → добавить `claude-review`. Без этого PR мержится сразу после `ci-ok`, часто раньше, чем готово ревью. С этим PR ждёт ревью и не мержится, пока серьёзная ошибка не исправлена. PR владельца это не задерживает.

Безопасность: репозиторий публичный, но PR из форка не получает ни секрет, ни токен с правом записи. Код из PR рядом с токенами запускает только `claude-fix` и только для веток этого репозитория, то есть для тех, у кого уже есть право записи.

## Выкладка NT Cloud (`cloud-deploy.yml`)

Облако (`cloud/`) выкладывается на Cloudflare из GitHub, поэтому любой разработчик с доступом к репозиторию может его обновить, без доступа к аккаунту Cloudflare и без `wrangler login`.

- **Само**: после мержа в `main` PR, который меняет `cloud/` или `src/frontend/utils/ntCloud/ops.ts`.
- **Вручную**: Actions → `cloud-deploy` → Run workflow. Откат: запустить на старом коммите (выбрать ветку или тег) или сделать revert-PR.
- Шаги: типы и сквозные тесты (как в PR) → миграции D1 (`wrangler d1 migrations apply --remote`) → `wrangler deploy` → проверка, что https://cloud.ntshow.app отвечает. Секреты Worker (`ADMIN_SECRET`, `TELEGRAM_*`) и домен не меняются.
- Миграции D1 выполняются до выкладки кода, поэтому новая миграция должна быть совместима со старым кодом (добавлять таблицы и столбцы, а не удалять).

Настройка (один раз, владелец аккаунта Cloudflare):

1. Cloudflare → My Profile → API Tokens → Create Token → шаблон **Edit Cloudflare Workers**, плюс право **Account → D1 → Edit**. Account Resources: только аккаунт NT Show.
2. GitHub → Settings → Environments → New environment `nt-cloud` → Environment secrets:
   - `CLOUDFLARE_API_TOKEN` — токен из шага 1;
   - `CLOUDFLARE_ACCOUNT_ID` — ID аккаунта (Cloudflare → Workers & Pages, справа «Account ID»).
3. По желанию, там же: **Required reviewers** (выкладка ждёт «Approve» от выбранных людей) и **Deployment branches → Selected branches: `main`** (чтобы выкладывать можно было только из `main`).

Разработчику нужен только доступ на запись в репозиторий (Settings → Collaborators). PR из форков сами не мержатся и не выкладываются.
