# Paperdesk 圖示

使用內建 imagegen 工具生成：深藍底、米白書頁與金色書籤。僅將原圖縮放輸出不同尺寸，不改變內容。

- 原圖：`frontend/assets/paperdesk-icon-v1.png`
- 瀏覽器分頁：`paperdesk-icon-v1-32.png`、`paperdesk-icon-v1-64.png`
- Apple touch icon：`paperdesk-icon-v1-180.png`

上述圖檔均位於 `frontend/assets/`，由 `frontend/index.html` 的 icon links 引用。

## 生成提示

```text
Use case: logo-brand. Create one polished final favicon/app icon for Paperdesk, an academic PDF reading and research notes web app. Square canvas, one centered dark slate navy rounded square tile (#24455f) with a bold ivory open-book/paper-pages symbol and a small muted warm gold bookmark accent. The symbol must read clearly at 16x16 and 32x32: strong large flat filled geometry, very few internal lines, balanced optical centering, generous but not excessive padding, refined quiet academic desktop aesthetic. Flat vector-like finish, no gradients, no texture, no 3D, no drop shadow, no text, no letters, no tiny details, no mockup, no contact sheet, no extra objects. Tile fills almost all of canvas; only outside the rounded corners is actually transparent. This is a new standalone image; user screenshot only indicated the browser favicon location and is not an image to edit.
```
