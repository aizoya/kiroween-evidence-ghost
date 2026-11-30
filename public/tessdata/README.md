# OCR language data

`eng`, `ukr` and `spa` models for tesseract.js, served by this app so OCR works with no network.

| File here | Made from | Raw size | Raw SHA-256 |
|---|---|---|---|
| `eng.traineddata.gz` | `eng.traineddata` | 4,113,088 bytes | `7d4322bd2a7749724879683fc3912cb542f19906c83bcc1a52132556427170b2` |
| `ukr.traineddata.gz` | `ukr.traineddata` | 3,825,102 bytes | `d59e53e2bded32f4445f124b4b00240fcac7e8044c003ab822ccb94f0b3db59b` |
| `spa.traineddata.gz` | `spa.traineddata` | 2,294,433 bytes | `6f2e04d02774a18f01bed44b1111f2cd7f3ba7ac9dc4373cd3f898a40ea6b464` |

- **Source:** https://github.com/tesseract-ocr/tessdata_fast (`raw/main/<lang>.traineddata`, fetched on 2026-11-29).
- **Licence:** Apache License 2.0, as stated by that repository. The licence text is in `../tesseract/LICENSE-tesseract.js-core.txt`.
- **Which models:** `tessdata_fast` are the small, fast LSTM models. They are less accurate than `tessdata_best`, especially on poor photos and on Ukrainian.
- **How made:** `scripts/fetch-ocr-assets.sh` downloads the raw files, checks their exact size and SHA-256 against the values above, then compresses them with `gzip -9 -n`. tesseract.js reads `.traineddata.gz` by default.
- **Used by:** `src/ocr/paths.ts` (`langPath`), with `cacheMethod: 'none'`.

To refresh, change the pinned hashes in the script on purpose, after reviewing the new files.
