# Excel import guide

Download the provided workbook in **Import doctors**. Existing spreadsheets can use their own column names. The first row with more than one populated cell within the first 12 nonempty rows is treated as the header. A one-column worksheet uses its first nonempty row. If a title row looks like a header, place the real headings first before uploading.

Accepted files are ordinary XLSX and UTF-8 CSV. Limits are 8 MB upload size, 40 MB expanded XLSX archive, 20 worksheets, 100 columns and 10,000 records per file. Visible worksheets with data are selectable. Import one sheet per batch. The XLSX template uses text formatting to preserve registration leading zeros. Store registration numbers, long identifiers and phone numbers as text in Excel.

Doctor name is mandatory. The flow recognizes common headings, normalizes India mobile numbers and catalog aliases, and reports row-level validation issues. A warning for an unrecognized qualification, specialization or district retains the source text. It will not appear under a normalized master-data filter until the value is mapped and the applicable record updated. Source formulas and Excel error cells must be replaced with values. Unrecognized consent becomes unknown.

An exact normalized council and registration match is skipped. A shared email or mobile number, or a name combined with professional or location fields, requires review. Keep separate explicitly to create an independent record. Use the doctor detail page to edit professional details when appropriate. Records are unclaimed and private after import.

A completed batch can be rolled back. Rollback removes only unchanged, unclaimed, unverified doctors created by that batch. Later edits are preserved. Cancelling stops the remaining queue once the current chunk commits. Rows already saved remain in the directory until rolled back. The issue report includes row number, source value, validation message and status. Open it only in an authorized environment.
