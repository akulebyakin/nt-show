# CI и автомерж

Каждый PR в `main` проверяется и мержится сам, без ручного нажатия кнопки.

1. **pr-checks** (`.github/workflows/pr-checks.yml`), GitHub-hosted `ubuntu-latest` (репозиторий публичный, минуты бесплатны):
   - `secrets` — `scripts/ci/secret-scan.sh`: запрещённые файлы (`.env`, `*.pem`, `*.p12`, `*.p8`, `*.mobileprovision`, `credentials.json`, сервисные аккаунты Google, `.npmrc`, `.dev.vars` и т.п.) и gitleaks по коммитам PR;
   - `build` — `npm ci --ignore-scripts`, `npm audit --omit=dev --audit-level=critical`, `npm run build`;
   - `workflows` — actionlint;
   - `ci-ok` — сводная проверка, она одна обязательна в защите `main`.
2. **auto-merge** (`.github/workflows/auto-merge.yml`) включает GitHub auto-merge (squash) на каждый новый не-черновой PR в `main`. Как только `ci-ok` зелёная, GitHub мержит PR и удаляет ветку.
   - Придержать PR: метка `no auto-merge` или `blocked` до открытия, либо кнопка «Disable auto-merge».
   - PR, который меняет `.github/workflows/`, автоматически не мержится (токену workflow это запрещено): auto-merge включается вручную.
   - Auto-merge включается один раз, при открытии PR (или переводе из черновика). Если тогда что-то не дало его включить, перезапустите упавшую задачу `auto-merge` в Actions или нажмите «Enable auto-merge» в PR.

Настройки репозитория, на которых это держится: Allow auto-merge, Automatically delete head branches, защита `main` с обязательной проверкой `ci-ok` (без обязательного ревью).

Тестов в CI нет. Сборку под Mac проверяем локально перед пушем (`npm run build`, затем при необходимости `npm run pack`).

Проверка на секреты локально: `brew install gitleaks && scripts/ci/secret-scan.sh`. Ложное срабатывание добавляется в `.gitleaksignore` с причиной.

Релиз (`release.yml`) запускается только вручную из вкладки Actions.
