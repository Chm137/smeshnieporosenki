# Шрифты (self-hosted)

Подключены через [`fonts.css`](fonts.css) → `<link>` в [`../index.html`](../index.html)
перед основными стилями. Self-hosted, чтобы не зависеть от Google Fonts CDN
(нестабилен из РФ). Файлы скачаны с Google Fonts, сабсеты **cyrillic + latin**.

## Состав

| Семейство | Роль | Начертания |
| --- | --- | --- |
| **Playfair Display** (serif) | заголовки, «МЫ ЖЕНИМСЯ», цифры | 400 / 700 / 900 |
| **Caveat** (script) | акценты, выноски, текст приглашения | 400 / 700 |
| **Manrope** (sans) | календарь, таймер, форма, UI | 400 / 500 / 600 / 700 |

Файлы: `<семейство>-<вес>-<сабсет>.woff2` (напр. `playfair-900-cyrillic.woff2`).
Все `@font-face` с `font-display: swap` и `unicode-range` (грузится только нужный сабсет).

## Как заменить шрифт

1. Скачать с Google Fonts CSS-эндпоинт с нужными весами и `subset=cyrillic,latin`.
2. Скачать `.woff2` из него, положить сюда.
3. Поправить блоки в `fonts.css` и `--font-*` в [`../css/styles.css`](../css/styles.css) (секция 2).

## Лицензии

Playfair Display, Caveat, Manrope — все под **SIL Open Font License (OFL)**,
self-hosting разрешён свободно.
