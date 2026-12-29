# papertrail

All four PNGs have transparent backgrounds. Use the PNGs to preserve the approved letterforms and embossed paper texture.

| Layout | File | Size in pixels |
| --- | --- | --- |
| Icon | papertrail-icon.png | 944 × 944 |
| Wordmark | papertrail-wordmark.png | 1456 × 328 |
| Stacked | papertrail-stacked.png | 1456 × 1312 |
| Horizontal | papertrail-horizontal.png | 2016 × 584 |

## Primary palette

| Colour | Hex | Role |
| --- | --- | --- |
| Deep petrol | `#004943` | Wordmark and front sheet |
| Soft mint | `#91E5B5` | Rear sheet and final checkpoint |
| Warm ivory | `#FFF8EE` | Route and first two checkpoints |

The embossed artwork includes highlights and shadows around these base colours. Use a light surface for contrast.

## Live text

The approved wordmark was generated as artwork. Figtree ExtraBold is a close editable approximation. The PNGs retain the original lettering.

Keep the included Latin WOFF2 font alongside papertrail.css and load the stylesheet. Use lowercase Figtree at weight 800, normal kerning, 0.025em tracking and line height 1. The suggested 32px navbar size can scale with the layout.

```html
<link rel="stylesheet" href="papertrail.css">
<span class="papertrail-wordmark">papertrail</span>
```

The included Figtree font is distributed under the SIL Open Font License in OFL.txt.
