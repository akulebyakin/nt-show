# Разработка NT Show на Linux

Короткая инструкция для Ubuntu/Debian (x64). На других дистрибутивах те же шаги, другие имена пакетов.

## 1. Что установить (один раз)

```bash
sudo apt-get install git build-essential pkg-config python3 python3-setuptools \
    libfontconfig1-dev libudev-dev libusb-1.0-0-dev
```

Node.js 22.12 или новее (из пакетов Ubuntu обычно старый). Проще всего через [nvm](https://github.com/nvm-sh/nvm):

```bash
nvm install 22 && nvm use 22
```

Редактор: VS Code с расширениями Svelte и Prettier (настройки уже лежат в `.vscode/`).

## 2. Клонировать и запустить

```bash
git clone https://github.com/akulebyakin/nt-show.git
cd nt-show
npm install
npm start
```

`npm start` поднимает Vite и открывает окно Electron с горячей перезагрузкой интерфейса.

Если `npm install` падает на сборке нативных модулей, приложение всё равно запускается без них
(не будет NDI, Blackmagic и звука opus):

```bash
npm ci --ignore-scripts
node node_modules/electron/install.js
npm start
```

Если Electron не стартует с ошибкой про `chrome-sandbox`, запустите один раз:
`sudo chown root node_modules/electron/dist/chrome-sandbox && sudo chmod 4755 node_modules/electron/dist/chrome-sandbox`.

## 3. Полезные команды

| Что | Команда |
| --- | --- |
| Полная сборка (её же запускает CI) | `npm run build` |
| Юнит-тесты | `npm run test:unit` |
| Форматирование | `npm run format:prettier` |
| Проверка на секреты перед пушем | `scripts/ci/secret-scan.sh` (нужен [gitleaks](https://github.com/gitleaks/gitleaks)) |
| Пакеты AppImage/deb/rpm (`dist/`) | `npm run build`, затем `npx electron-builder --config config/building/electron-builder.local.yaml --linux --publish never` |

Где что лежит: `src/electron` (main-процесс), `src/frontend` (интерфейс на Svelte), `src/server` (пульты по сети),
`cloud/` (NT Cloud на Cloudflare, свой `README.md`), `mobile/` (приложение для телефона), `website/` (сайт ntshow.app).

## 4. Как мы работаем

- В `main` напрямую не пушим. Каждая задача: отдельная ветка → Pull Request в `main`.
- На каждый PR CI проверяет секреты и сборку (`ci-ok`), и если всё зелёное, PR **мержится сам** (подробно в [CI.md](CI.md)).
  Чтобы придержать PR, создайте его как черновик (Draft) или поставьте метку `no auto-merge`.
- Перед пушем: `npm run build` и `scripts/ci/secret-scan.sh`.
- Никогда не коммитьте `.env`, ключи, токены, `*.pem`/`*.p12`: CI отклонит такой PR.
- Изменение, заметное пользователю, записываем коротко по-английски в `CHANGELOG.md` (в раздел следующей версии).
- Заголовки и описания PR, комментарии в PR и сообщения коммитов пишем по-английски, коротко: что изменилось и зачем.
  Если изменение видно пользователю, приложите к PR картинку или GIF.
- Пользователи NT Show работают на macOS (Apple Silicon), и Linux-сборку мы не выпускаем. Если правка касается путей,
  шрифтов, горячих клавиш или окон, проверьте, что она не ломает Mac: пути через `path.join`, имена файлов с учётом регистра
  (на Mac регистр в именах по умолчанию не различается, на Linux различается).

## 5. Claude Code

Claude Code — это ассистент в терминале, который читает код, правит файлы, запускает команды и делает PR.
Нужна подписка Claude Pro/Max/Team.

**Установка:**

```bash
curl -fsSL https://claude.ai/install.sh | bash
```

Откройте новый терминал и проверьте `claude --version`. Есть также расширение для VS Code («Claude Code»).

**Работа:**

```bash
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
