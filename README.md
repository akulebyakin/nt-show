<h1 align="center">NT Show</h1>

<p align="center">
  Программа для показа текстов песен, Писания, видео и трансляций в церкви.<br>
  Тёмный интерфейс в духе профессиональных систем, собственное облако и работа с нескольких устройств одновременно.
</p>

<p align="center">
  <a href="LICENSE"><img alt="License" src="https://img.shields.io/badge/license-GPL--3.0-blue.svg?style=for-the-badge" /></a>
  &nbsp;
  <img alt="Platform" src="https://img.shields.io/badge/platform-macOS-lightgrey.svg?style=for-the-badge" />
</p>

<p align="center">
  <a href="https://github.com/akulebyakin/nt-show/releases/latest"><b>Скачать для Mac (Apple Silicon)</b></a>
  &nbsp;·&nbsp;
  <a href="https://ntshow.app">ntshow.app</a>
</p>

<p align="center">
  <img src="docs/screenshots/main.jpg" alt="Главный экран NT Show: плейлист служения, слайды песни с цветными группами, эфир и медиа" width="100%" />
</p>

> ⚠️ Проект в активной разработке: это первая тестовая версия.

## Что это

NT Show — форк [FreeShow](https://github.com/ChurchApps/FreeShow) со своими целями:

- **Интерфейс как у профессиональных программ.** Тёмная тема, библиотека и плейлист служения слева, сетка слайдов с цветными группами в центре, эфир и кнопки очистки справа, медиа-корзина снизу.
- **NT Cloud на Cloudflare R2.** Правка презентации на одном устройстве за доли секунды появляется на компьютере, который ведёт служение. Пользователей сколько угодно.
- **Видео и трансляции.** Видео в эфире, несколько выходов (проектор, монитор сцены, NDI), RTMP-стрим и запись.
- **macOS в первую очередь**, затем приложения для iOS и Android (пульт и правка).

## Скриншоты

Главный экран (вверху): библиотека и плейлист служения слева, слайды песни с цветными группами в центре, эфир и кнопки очистки справа, медиа снизу.

**Редактор.** Слайд крупно, текст песни целиком (вставьте текст, слайды разобьются сами) и аранжировка, которую можно собрать перетаскиванием.

![Редактор](docs/screenshots/editor.jpg)

<table>
  <tr>
    <td width="50%"><b>Экраны и трансляция.</b> Что сейчас в эфире, все выходы и запись.<br><br><img src="docs/screenshots/screens.jpg" alt="Экраны и трансляция" /></td>
    <td width="50%"><b>NT Cloud.</b> Песни, плейлисты и медиа одинаковые на всех компьютерах церкви, папки Google Drive.<br><br><img src="docs/screenshots/cloud.jpg" alt="NT Cloud" /></td>
  </tr>
</table>

## План

Подробный план, что уже есть в коде и как будет сделано: [docs/PLAN.md](docs/PLAN.md).

## Запуск из исходников (macOS)

1. Установите [Node.js](https://nodejs.org/) 22.12 или новее.
2. Установите Xcode Command Line Tools: `xcode-select --install`.
3. Установите [Python 3.12](https://www.python.org/downloads/) и пакет `setuptools`: `pip3 install setuptools`.
4. Склонируйте репозиторий и выполните:

```bash
npm install
npm start
```

Сборка DMG для Mac: `npm run release:local` (результат в папке `dist`).

<details>
<summary>Windows и Linux</summary>

- Windows: установите [Visual Studio](https://visualstudio.microsoft.com/downloads/) с «Desktop development with C++» и Windows 10 SDK.
- Debian/Ubuntu: `sudo apt-get install build-essential pkg-config libfontconfig1-dev libudev-dev libusb-1.0-0-dev`.

Дальше те же `npm install` и `npm start`. Подробные инструкции, процесс работы и Claude Code: [Windows](docs/WINDOWS.md), [Linux](docs/LINUX.md).
</details>

## Ошибки и предложения

Пишите в [Issues](https://github.com/akulebyakin/nt-show/issues) этого репозитория.

## Лицензия и благодарности

NT Show основан на [FreeShow](https://github.com/ChurchApps/FreeShow) от ChurchApps и распространяется по той же лицензии [GPL-3.0](LICENSE). Спасибо авторам FreeShow за отличную основу.
