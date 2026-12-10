import Excel from "exceljs";
import { parseString } from "fast-csv";

export const MAX_FILE_BYTES = 8 * 1024 * 1024;
export const MAX_ROWS = 10000;
const MAX_COLUMNS = 100;
const MAX_VALUE_SIZE = 2000;
export type SourceCell = { text: string; unusable?: string };
export type SourceRow = { number: number; values: SourceCell[] };
export type SourceSheet = { name: string; header: number; headers: string[]; rows: SourceRow[] };
const empty = (): SourceCell => ({ text: "" });

export class ImportError extends Error {}

function safeText(text: string): SourceCell {
  if (text.length > MAX_VALUE_SIZE) return { text: "", unusable: "Value is longer than 2,000 characters." };
  if (text.includes("\0")) return { text: "", unusable: "Value contains an unsupported control character." };
  return { text: text.trim() };
}

function readCell(cell: Excel.Cell): SourceCell {
  if (cell.type === Excel.ValueType.Formula) return { text: "", unusable: "Replace the formula with a plain value." };
  if (cell.type === Excel.ValueType.Error) return { text: "", unusable: "Replace the Excel error with a plain value." };
  if (typeof cell.value === "number") {
    if (Number.isInteger(cell.value) && Math.abs(cell.value) >= 1e15) {
      return { text: "", unusable: "Excel may have rounded this number. Restore it from the source and format it as text." };
    }
    if (/^0{2,}$/.test(cell.numFmt ?? "") && Number.isSafeInteger(cell.value) && cell.value >= 0)
      return safeText(String(cell.value).padStart(cell.numFmt.length, "0"));
  }
  return safeText(cell.text);
}

function checkedZip(data: Buffer) {
  if (data.length < 22 || data.readUInt32LE(0) !== 0x04034b50) throw new ImportError("Upload an ordinary .xlsx workbook.");
  let end = data.length - 22;
  const minimum = Math.max(0, end - 65535);
  while (end > minimum && (data.readUInt32LE(end) !== 0x06054b50 || end + 22 + data.readUInt16LE(end + 20) !== data.length)) end--;
  if (data.readUInt32LE(end) !== 0x06054b50) throw new ImportError("The Excel workbook archive is damaged.");
  const count = data.readUInt16LE(end + 10);
  const start = data.readUInt32LE(end + 16);
  const size = data.readUInt32LE(end + 12);
  if (count > 1500 || start + size !== end || data.readUInt16LE(end + 4) || data.readUInt16LE(end + 6))
    throw new ImportError("The workbook archive is too complex.");
  let offset = start;
  let expanded = 0;
  for (let index = 0; index < count; index++) {
    if (offset + 46 > end || data.readUInt32LE(offset) !== 0x02014b50) throw new ImportError("The workbook archive is damaged.");
    const flags = data.readUInt16LE(offset + 8);
    const method = data.readUInt16LE(offset + 10);
    const nameLength = data.readUInt16LE(offset + 28);
    const name = data.subarray(offset + 46, offset + 46 + nameLength).toString("utf8").toLowerCase();
    expanded += data.readUInt32LE(offset + 24);
    offset += 46 + nameLength + data.readUInt16LE(offset + 30) + data.readUInt16LE(offset + 32);
    if (flags & 1 || (method !== 0 && method !== 8) || /vba|^xl\/(embeddings|externallinks)\//.test(name))
      throw new ImportError("Use a workbook without encryption, macros, external links or embedded objects.");
    if (offset > end || expanded > 40 * 1024 * 1024) throw new ImportError("The expanded workbook exceeds 40 MB.");
  }
  if (offset !== end) throw new ImportError("The workbook archive is damaged.");
}

function rowsToSheet(name: string, rows: SourceRow[]): SourceSheet | null {
  if (!rows.length) return null;
  const firstRows = rows.slice(0, 12);
  const header = firstRows.find((row) => row.values.filter((value) => value.text).length > 1) ?? rows[0];
  const data = rows.filter((row) => row.number > header.number);
  const width = Math.max(header.values.length, ...data.map((row) => row.values.length));
  return { name, header: header.number, headers: Array.from({ length: width }, (_, index) => header.values[index]?.text.slice(0, 120) || `Column ${index + 1}`), rows: data };
}

async function csvRows(data: Buffer) {
  const text = new TextDecoder("utf-8", { fatal: true }).decode(data);
  return new Promise<SourceRow[]>((resolve, reject) => {
    const rows: SourceRow[] = [];
    let number = 0;
    const stream = parseString(text, { ignoreEmpty: false });
    stream.on("error", reject);
    stream.on("data", (record: string[]) => {
      number++;
      if (record.length > MAX_COLUMNS || rows.length > MAX_ROWS) {
        stream.destroy(new ImportError("The file exceeds 10,000 records or 100 columns."));
        return;
      }
      const values = record.map(safeText);
      if (values.some((value) => value.text || value.unusable)) rows.push({ number, values });
    });
    stream.on("end", () => resolve(rows));
  });
}

export async function readWorkbook(file: File): Promise<SourceSheet[]> {
  if (!file.size || file.size > MAX_FILE_BYTES) throw new ImportError("Upload a file between 1 byte and 8 MB.");
  const data = Buffer.from(await file.arrayBuffer());
  const find = (file.name.split(".").pop() ?? "").toLowerCase();
  try {
    const sheets: SourceSheet[] = [];
    if (find === "csv") {
      const sheet = rowsToSheet("CSV", await csvRows(data));
      if (sheet) sheets.push(sheet);
    } else if (find === "xlsx") {
      checkedZip(data);
      const workbook = new Excel.Workbook();
      await workbook.xlsx.load(Uint8Array.from(data).buffer);
      if (workbook.worksheets.length > 20) throw new ImportError("Keep the workbook to 20 sheets or fewer.");
      let total = 0;
      for (const ws of workbook.worksheets) {
        if (ws.state !== "visible") continue;
        const rows: SourceRow[] = [];
        ws.eachRow((row, number) => {
          if (row.cellCount > MAX_COLUMNS || ++total > MAX_ROWS + 20) throw new ImportError("The file exceeds 10,000 records or 100 columns.");
          const values = Array.from({ length: row.cellCount }, (_, i) => row.getCell(i + 1).value == null ? empty() : readCell(row.getCell(i + 1)));
          if (values.some((value) => value.text || value.unusable)) rows.push({ number, values });
        });
        const sheet = rowsToSheet(ws.name, rows);
        if (sheet) sheets.push(sheet);
      }
    } else throw new ImportError("Choose an .xlsx or UTF-8 .csv file.");
    if (!sheets.some((sheet) => sheet.rows.length)) throw new ImportError("No records were found below the header.");
    if (sheets.reduce((total, sheet) => total + sheet.rows.length, 0) > MAX_ROWS) throw new ImportError("This pilot accepts up to 10,000 records per file.");
    return sheets.filter((sheet) => sheet.rows.length);
  } catch (error) {
    if (error instanceof ImportError) throw error;
    throw new ImportError("This file could not be read. Re-save it as an ordinary .xlsx workbook or UTF-8 CSV.");
  }
}

export async function workbookTemplate(headers: readonly string[]) {
  const book = new Excel.Workbook();
  book.creator = "Medfolio";
  const sheet = book.addWorksheet("Doctors", { views: [{ state: "frozen", ySplit: 1 }] });
  sheet.columns = headers.map((header) => ({ header, width: Math.max(19, header.length + 5), style: { numFmt: "@" } }));
  sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  sheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF146657" } };
  return Uint8Array.from(Buffer.from(await book.xlsx.writeBuffer()));
}

export function csvRow(values: unknown[]) {
  return values.map((value) => {
    let text = String(value ?? "");
    if (/^[\s\uFEFF\u200B]*[=+\-@]|^[\t\r\n]/u.test(text)) text = "'" + text;
    return '"' + text.replaceAll('"', '""') + '"';
  }).join(",");
}
