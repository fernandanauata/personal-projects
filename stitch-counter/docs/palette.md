# Palette token proposal

Approved with changes and applied December 12, 2026. The values live in `index.html`.

Base colors: Light coral E69B97, Tea rose EFC0BC, Lavender blush F6E5E7, Sage A0AB89, Reseda green 828C6A.

Each ratio is against the color in the "On" column. Body text needs 4.5. UI borders, focus rings and large text need 3. Page fills have no requirement of their own.

| Token (`--color-` prefix) | Role | On | Light | Ratio | Dark | Ratio |
| --- | --- | --- | --- | --- | --- | --- |
| `bg` | Page | none | F6E5E7 | none | 1F1A1A | none |
| `surface` | Cards, inputs, plain buttons, current group | `bg` | FFFFFF | none | 2A2323 | none |
| `surface-raised` | Project message, update bar | `bg` | EFC0BC | none | 3A2E2E | none |
| `text` | Body text | `bg` | 2B2626 | 12.27 | F6E5E7 | 14.15 |
| `text` | Body text | `surface` | 2B2626 | 14.92 | F6E5E7 | 12.68 |
| `text` | Body text | `surface-raised` | 2B2626 | 9.19 | F6E5E7 | 10.73 |
| `text-muted` | Secondary text | `bg` | 5C4F50 | 6.43 | CBB7B9 | 9.02 |
| `link` | Links | `bg` | 9A2B25 | 6.29 | E69B97 | 7.78 |
| `border` | Control and card borders | `bg` | 8A6E6E | 3.81 | 8F7A7B | 4.29 |
| `focus` | Focus ring, 3px outline with 2px offset | `bg` | 2B2626 | 12.27 | F6E5E7 | 14.15 |
| `focus` | Same | `surface` | 2B2626 | 14.92 | F6E5E7 | 12.68 |
| `focus` | Same | `surface-raised` | 2B2626 | 9.19 | F6E5E7 | 10.73 |
| `primary` | Add stitch, primary buttons, current screen | `bg` | E69B97 | 1.82 | E69B97 | 7.78 |
| `on-primary` | Text on those | `primary` | 2B2626 | 6.75 | 1F1A1A | 7.78 |
| `primary-pressed` | Add stitch while pressed | `on-primary` | D4817D | 5.14 | D9827E | 6.10 |
| `primary-border` | Primary button edge | `bg` | 9A2B25 | 6.29 | E69B97 | 7.78 |
| `current-border` | Current group, 2px | `bg` | 9A2B25 | 6.29 | E69B97 | 7.78 |
| `control-accent` | Native checkboxes | `bg` | 9A2B25 | 6.29 | E69B97 | 7.78 |
| `done-bg` | Done group fill | `bg` | A0AB89 | 1.99 | 3E4632 | 1.74 |
| `done-text` | Done group text and check mark | `done-bg` | 2B2626 | 6.17 | F6E5E7 | 8.12 |
| `done-border` | Done group solid edge | `bg` | 5B624A | 5.25 | 828C6A | 4.84 |
| `inactive-text` | Inactive label, no fill | `bg` | 6B5F60 | 5.04 | A39293 | 5.81 |
| `inactive-border` | Inactive dashed edge | `bg` | 8A6E6E | 3.81 | 8F7A7B | 4.29 |
| `error` | Error text, mark and left bar | `bg` | 8F0014 | 7.93 | FF5A5F | 5.63 |
| `error` | Same | `surface` | 8F0014 | 9.64 | FF5A5F | 5.05 |
| `success` | Success text, mark and left bar | `bg` | 5B624A | 5.25 | A0AB89 | 7.11 |
| `success` | Left bar on a success message | `surface-raised` | 5B624A | 3.93 | A0AB89 | 5.39 |

## Rules that do not rely on color

* Errors: a warning mark, the word or sentence naming the problem, and a left bar.
* Success: a check mark and a sentence, such as "Saved".
* Done group: check mark, filled, solid edge. Inactive group: no mark, no fill, dashed edge.
* Current screen and current group: heavier edge as well as color.

## Notes

* Only `text` goes on coral and sage fills. `text-muted` and rose text fail 4.5 there.
* `error` is for errors only, so it differs from `link`, `primary` and the accent. Errors do not sit on `surface-raised`.
* The focus ring uses the text color, so it differs from `current-border` and `primary-border` in both modes.
* Reseda is 2.92 on blush, so it is not used in light mode. Dark mode uses it for the done edge.
* FFFFFF and the dark neutrals are additions to the base palette.
* Done groups have no line through them, since it read as inactive.
* Token values live in one `:root` block and one `prefers-color-scheme: dark` block. The only other hex is in the `theme-color` tags and the manifest, which cannot read tokens.
* The `theme-color` tags follow `bg`. The manifest holds one value, F6E5E7. The app icons stay purple until redrawn.
