# Testing

The automated suite uses synthetic records and covers mapping aliases, normalization, leading-zero preservation, authentic XLSX parsing, invalid formulas, spreadsheet export escaping, TOTP, role permissions and the persisted import lifecycle. The Playwright checks cover the public homepage, filters and mobile layout, as well as administrative sign-in, template download, import validation, directory filtering and sign-out.

Run lint and type checks for each change. Build before running the browser suite. See [Implementation status](IMPLEMENTATION_STATUS.md) for verification and environment limitations.
