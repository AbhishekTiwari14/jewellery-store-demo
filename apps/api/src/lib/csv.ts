export function parseCsv(input: string): readonly Readonly<{ line: number; values: readonly string[] }>[] {
  const rows: Array<{ line: number; values: string[] }> = []; let values: string[] = []; let value = ""; let quoted = false; let line = 1; let rowLine = 1;
  for (let index = 0; index < input.length; index += 1) {
    const character = input[index] as string;
    if (quoted) { if (character === '"' && input[index + 1] === '"') { value += '"'; index += 1; } else if (character === '"') quoted = false; else { value += character; if (character === "\n") line += 1; } continue; }
    if (character === '"') { quoted = true; continue; }
    if (character === ",") { values.push(value); value = ""; continue; }
    if (character === "\n") { values.push(value.endsWith("\r") ? value.slice(0, -1) : value); rows.push({ line: rowLine, values }); values = []; value = ""; line += 1; rowLine = line; continue; }
    value += character;
  }
  if (quoted) throw new Error(`CSV row ${rowLine} has an unterminated quoted field.`);
  if (value.length > 0 || values.length > 0) { values.push(value.endsWith("\r") ? value.slice(0, -1) : value); rows.push({ line: rowLine, values }); }
  return rows.filter((row) => row.values.some((entry) => entry.trim() !== ""));
}
export function csvCell(value: string | number | boolean): string { const text = String(value); return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text; }
