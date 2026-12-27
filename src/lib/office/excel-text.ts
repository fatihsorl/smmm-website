/** Excel dosyasındaki yazılar. Yalnızca mükellefin numarasını ve dönemi bulmak içindir, hücre düzeni korunmaz. */
export async function excelText(file: File) {
  const buffer = await file.arrayBuffer();
  const head = new Uint8Array(buffer, 0, Math.min(2, buffer.byteLength));
  if (head[0] === 0x50 && head[1] === 0x4b) {
    const { default: ExcelJS } = await import("exceljs");
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(buffer);
    const cells: string[] = [];
    book.eachSheet((sheet) => sheet.eachRow((row) => row.eachCell((cell) => { cells.push(cell.text); })));
    return cells.join("\n");
  }
  return oldExcelText(buffer);
}

/** Eski .xls ikili dosyasında yazılar düz (tek bayt) ya da UTF-16 olarak durur; okunabilen parçalar toplanır. */
export function oldExcelText(buffer: ArrayBuffer) {
  const wide = new TextDecoder("utf-16le");
  return [new TextDecoder("latin1").decode(buffer), wide.decode(buffer), wide.decode(buffer.slice(1))]
    .flatMap((text) => text.match(/[\x20-\x7e\u00a0-\u024f]{4,}/g) ?? []).join("\n");
}
