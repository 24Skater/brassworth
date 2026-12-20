# Accessibility statement

Brassworth aims to meet **WCAG 2.2 level AA**. It has not been formally audited, and we
do not claim conformance.

## What is in place

- A **skip link** to the main content (`src/components/common/SkipLink.tsx`).
- **Keyboard shortcuts**: Ctrl+K / ⌘K or `/` opens search and commands, `?` lists the
  shortcuts. They are single keys only outside text fields and dialogs, and every
  command is also reachable with a mouse or touch through the Search button
  (`src/components/CommandPalette.tsx`).
- **`prefers-reduced-motion`** is respected in the stylesheet (`src/App.css`).
- Live-region and alert roles are used for status and error messages in places.
- `@axe-core/react` is a development dependency, so axe reports issues in the browser
  console during development.

## What is not verified

- There is no automated accessibility test in the test suite, and no regular manual
  screen-reader pass. Keyboard operation, form labelling and colour contrast are
  design intentions, not audited facts.
- Photo-heavy screens depend on the alt text and names users enter themselves.

## Known gaps

This list is incomplete by nature. Please report what you find.

## Report a problem

Open an issue at <https://github.com/24Skater/brassworth/issues> and say what you were
trying to do and which assistive technology or browser you used. For a security issue
use [SECURITY.md](../SECURITY.md) instead.
