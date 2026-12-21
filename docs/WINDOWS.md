# Разработка NT Show на Windows

Короткая инструкция для разработчика, который работает на Windows 10/11 (x64).

## 1. Что установить (один раз)

1. **Git for Windows**: https://git-scm.com/downloads/win. Он же даёт Git Bash, который нужен Claude Code.
2. **Node.js 22.12 или новее** (LTS): https://nodejs.org/
3. **Visual Studio Build Tools** с набором «Desktop development with C++» и Windows 10/11 SDK:
   https://visualstudio.microsoft.com/downloads/ (нужны для нативных модулей Electron).
4. **Python 3.12** (галочка «Add to PATH»): https://www.python.org/downloads/, затем `pip install setuptools`.
5. Редактор: VS Code с расширениями Svelte и Prettier (настройки уже лежат в `.vscode/`).

Перед клонированием включите LF-переносы строк, иначе Prettier и git покажут лишние изменения:

```powershell
git config --global core.autocrlf input
```

## 2. Клонировать и запустить

```powershell
git clone https://github.com/akulebyakin/nt-show.git
cd nt-show
npm install
npm start
```

`npm start` поднимает Vite и открывает окно Electron с горячей перезагрузкой интерфейса.

Если `npm install` падает на сборке нативных модулей (обычно не хватает Build Tools или Python), приложение
всё равно можно запустить без них, просто часть функций (NDI, Blackmagic, звук opus) будет недоступна:

```powershell
npm ci --ignore-scripts
node node_modules/electron/install.js
npm start
```

## 3. Полезные команды

| Что | Команда |
| --- | --- |
| Полная сборка (её же запускает CI) | `npm run build` |
| Юнит-тесты | `npm run test:unit` |
| Форматирование | `npm run format:prettier` |
| Установщик для Windows (`dist\*.exe`) | `npm run build`, затем `npx electron-builder --config config/building/electron-builder.local.yaml --win --publish never` |

Установщик не подписан: при первом запуске Windows SmartScreen покажет предупреждение, нажмите «Подробнее» → «Выполнить в любом случае».

Где что лежит: `src/electron` (main-процесс), `src/frontend` (интерфейс на Svelte), `src/server` (пульты по сети),
`cloud/` (NT Cloud на Cloudflare, свой `README.md`), `mobile/` (приложение для телефона), `website/` (сайт ntshow.app).

## 4. Как мы работаем

- В `main` напрямую не пушим. Каждая задача: отдельная ветка → Pull Request в `main`.
- На каждый PR CI проверяет секреты и сборку (`ci-ok`), и если всё зелёное, PR **мержится сам** (подробно в [CI.md](CI.md)).
  Чтобы придержать PR, создайте его как черновик (Draft) или поставьте метку `no auto-merge`.
- Перед пушем: `npm run build` (и `scripts/ci/secret-scan.sh` из Git Bash, если установлен gitleaks).
- Никогда не коммитьте `.env`, ключи, токены, `*.pem`/`*.p12`: CI отклонит такой PR.
- Изменение, заметное пользователю, записываем коротко по-английски в `CHANGELOG.md` (в раздел следующей версии).
- Заголовки и описания PR, комментарии в PR и сообщения коммитов пишем по-английски, коротко: что изменилось и зачем.
  Если изменение видно пользователю, приложите к PR картинку или GIF.
- Основная платформа сейчас macOS (Apple Silicon). Если правка касается путей, шрифтов, горячих клавиш или
  окон, проверьте, что она не ломает Mac: используйте `path.join`, а не склейку строк через `/` или `\`.

## 5. Claude Code

Claude Code — это ассистент в терминале, который читает код, правит файлы, запускает команды и делает PR.
Нужна подписка Claude Pro/Max/Team.

**Установка** (PowerShell, без прав администратора):

```powershell
irm https://claude.ai/install.ps1 | iex
```

Откройте новое окно терминала, проверьте `claude --version`. Если Claude не находит Git Bash, добавьте в
`%USERPROFILE%\.claude\settings.json`:

```json
{ "env": { "CLAUDE_CODE_GIT_BASH_PATH": "C:\\Program Files\\Git\\bin\\bash.exe" } }
```

Также есть расширение для VS Code («Claude Code») и приложение Claude Desktop: они используют те же настройки.

**Работа:**

```powershell
cd nt-show
claude
```

При первом запуске Claude попросит войти через браузер. Правила проекта для Claude лежат в [`CLAUDE.md`](../CLAUDE.md)
в корне репозитория: он читает их сам в каждой сессии, отдельно объяснять ничего не нужно.

Типичный цикл:

1. `git checkout main && git pull`
2. В Claude описать задачу словами: «Исправь …», «Добавь в редактор …». Для крупной задачи сначала попросить план
   (Shift+Tab переключает режим планирования).
3. Проверить результат в `npm start`.
4. Попросить: «Сделай ветку, закоммить и открой PR». Нужен вход в GitHub: `gh auth login`
   ([GitHub CLI](https://cli.github.com/)) или обычный `git push` с вашим токеном.
5. CI проверит и смержит PR сам.

Полезное: `/init` не нужен (CLAUDE.md уже есть), `/clear` — начать новую задачу с чистого контекста,
`Esc` — остановить Claude, `Esc Esc` — откатить последние правки. Если Claude ошибся в чём-то, что стоит помнить
всем, допишите правило в `CLAUDE.md` отдельным PR.

Документация: https://code.claude.com/docs/en/setup
