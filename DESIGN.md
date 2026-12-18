# Keepfile

## Spacing & layout

- **Preserve Keepfile’s visual identity when extending the UI.**
  Use the stacked K, split banner and chart, single toolbar, and compact mobile rows as reference points. Look to [Rex](https://www.superlogical.com/rex) for new surfaces and controls.
  These details keep the catalog recognizable across screens.

- **Use the shared [`.pill` styles](src/styles/pills.css) for pill controls.**
  Keep the icon and label as direct children. The CSS uses `lh`, `cap`, `pi`, and logical margins to center icons in the rounded ends and give text enough space beside the curve.
  This keeps spacing balanced as type size and icon placement change. [Browser tests](scripts/browser.ts) check both insets.

## Interaction

- **Build interactive controls with UI SDK web components.**
  Import each component from its `@ui-sdk/web` entry. Use the native elements its parts require, such as the button inside `ui-select-trigger`. See [Picker.astro](src/components/Picker.astro).
  This keeps appearance, keyboard behavior, and agent access consistent across the catalog.
