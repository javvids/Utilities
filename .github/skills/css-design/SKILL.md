---
name: css-design
description: Apply the Utilities app's CSS, form layout, and keyboard accessibility guidelines when creating or updating its interface.
---

# Utilities CSS design guidelines

Before implementation, discover applicable repository-local instructions, skills, agents and prompts under `.github/`; apply UI guidance that matches the task and existing project conventions.

- Reuse existing CSS variables and components; support light and dark themes.
- Give side-by-side fields equal-width labels and controls and consistent single-line control heights. Stack fields on narrow screens.
- Use semantic, labeled form controls in visual and DOM order. Preserve native Tab and Shift+Tab navigation and visible focus indicators; do not use positive `tabindex`.
- Keep keyboard focus within modal dialogs, focus an appropriate field on opening, and return focus to the opener on cancellation. Preserve focus when a control triggers a rerender.
- Make Save the default form submission action, place it before Cancel, and retain validation.
- Keep navigation paths and dialog headers visible while their content scrolls. Use an opaque theme-aware background.
- Give the dialog close button a visible theme-aware color and an accessible name.
- Check layout, focus, and contrast at narrow and wide viewport sizes and in both color schemes.
