// @ts-check
// База знаний NT Show на ntshow.app/help: Astro Starlight, полностью статическая, на русском.
// Сборка кладёт готовые файлы в website/public/help, их отдаёт тот же воркер, что и лендинг.
import starlight from "@astrojs/starlight";
import { defineConfig } from "astro/config";

/**
 * @param {string} label
 * @param {string[]} slugs
 */
const group = (label, slugs) => ({ label, items: slugs.map((slug) => ({ slug })) });

export default defineConfig({
  site: "https://ntshow.app",
  base: "/help",
  trailingSlash: "always",
  outDir: "../public/help",
  // Картинки всегда отдельными файлами, не data: URL.
  vite: { build: { assetsInlineLimit: 0 } },
  integrations: [
    starlight({
      title: "Помощь NT Show",
      description: "Короткие инструкции по NT Show: песни, плейлист служения, показ, экраны, пульт на телефоне и NT Cloud.",
      logo: { src: "./src/assets/logo-mark.svg", alt: "" },
      favicon: "/favicon.png",
      defaultLocale: "root",
      locales: { root: { label: "Русский", lang: "ru" } },
      social: [{ icon: "github", label: "GitHub", href: "https://github.com/akulebyakin/nt-show" }],
      editLink: { baseUrl: "https://github.com/akulebyakin/nt-show/edit/main/website/help/" },
      lastUpdated: true,
      customCss: ["@fontsource-variable/montserrat/wght.css", "./src/styles/theme.css"],
      sidebar: [
        group("Первые шаги", ["install", "main-screen"]),
        group("Служение", ["playlist", "live", "bible", "media"]),
        group("Песни", ["songs", "editor", "pro-files"]),
        group("Экраны", ["outputs", "stream", "stage", "remote"]),
        group("NT Cloud", ["cloud", "google-drive", "ai"]),
      ],
    }),
  ],
});
