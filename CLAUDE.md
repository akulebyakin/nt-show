# NT Show — правила для Claude Code

NT Show — форк [FreeShow](https://github.com/ChurchApps/FreeShow) 1.6.9 (GPL-3.0, упоминание FreeShow сохраняем):
программа для показа текстов песен и медиа на служении. Electron + Svelte + TypeScript.
Основная платформа — macOS на Apple Silicon; Windows поддерживаем, Intel-Mac не собираем.

## Структура

- `src/electron` — main-процесс Electron; `src/frontend` — интерфейс (Svelte); `src/server` — сетевые пульты; `src/types` — общие типы.
- `cloud/` — NT Cloud (Cloudflare Worker + Durable Object + D1 + R2), см. `cloud/README.md`.
- `mobile/` — приложение для iPhone/Android (Capacitor), см. `mobile/README.md`.
- `website/` — сайт ntshow.app и база знаний.
- `docs/PLAN.md` — план, `docs/CI.md` — CI и автомерж, `docs/WINDOWS.md` и `docs/LINUX.md` — разработка на Windows и Linux.
- Версия NT Show — `src/frontend/values/ntShow.ts` (в `package.json` остаётся версия FreeShow).

## Команды

- `npm start` — запуск для разработки; `npm run build` — полная сборка (то же проверяет CI).
- `npm run test:unit` — vitest (конфиг `config/testing/vitest.config.ts`). 2–3 падающих теста (zip/ffmpeg) и ~200 ошибок svelte-check были ещё в FreeShow: новых не добавляем.
- `npm run format:prettier` — Prettier: 4 пробела, без `;`, двойные кавычки, `printWidth` 500.
- Импорт/экспорт ProPresenter: `node scripts/propresenter/check.js <папка> --out <папка>` после `npm run build:electron:dev`.

## Процесс

- В `main` не пушить. Каждая задача — ветка и Pull Request в `main`. PR мержится сам, когда зелёная проверка `ci-ok`; черновик (Draft) или метка `no auto-merge` его придерживают.
- Перед пушем: `npm run build` и `scripts/ci/secret-scan.sh`. Никаких секретов в репозитории (`.env`, ключи, токены, `*.pem`, `*.p12`).
- **Всё, что видно снаружи, — по-английски**: `CHANGELOG.md`, описания релизов на GitHub, заголовки и описания PR, комментарии в PR и сообщения коммитов. Пишем коротко и понятно не-программисту. Тексты интерфейса переводятся через `public/lang` (русский и английский).
- Изменение, заметное пользователю, — строка в `CHANGELOG.md` (раздел следующей версии); этот текст идёт в релиз.
- Правки в `.github/workflows/` автоматически не мержатся: так и пишем в PR.

## Релизы

- Описание релиза собираем из раздела версии в `CHANGELOG.md`, по-английски.
- По возможности добавляем в описание релиза (и в PR с заметным изменением) картинки или GIF: как выглядит новое или изменённое поведение. Снимки — в тёмной теме, на демо-данных, без личных данных. Файлы кладём в `docs/releases/<версия>/` и вставляем в описание ссылкой на `raw.githubusercontent.com`; GIF — короткие (до ~10 секунд и ~5 МБ), картинки — JPG/PNG разумного размера.

## Правила кода

- Интерфейс следует тёмной теме NT Dark: фон `#141517`/`#1a1c1f`/`#232529`, акцент `#69a3f1`, эфир `#ff453a`. Цвета берём из переменных в `public/global.css`, не пишем новые HEX: синий только для включённого и выбранного, красный только для того, что на экране, белый текст на `--accent-fill`, цвета групп через `getCalmColor`. Слово «ProPresenter» в интерфейсе не используем (кроме импорта/экспорта файлов).
- ProPresenter и NT Show должны быть взаимозаменяемы: импорт И экспорт `.pro`/`.proPlaylist`, проверка на реальных файлах.
- Код должен работать и на macOS, и на Windows: пути через `path.join`, без жёстких `/Users/...` или `C:\...`, учитывать регистр имён файлов.
- Меньше правок в коде FreeShow — проще брать исправления из апстрима. Новое по возможности в отдельных файлах.
