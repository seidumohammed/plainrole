/** Small made-up documents for the tests. */

/** A zip file with empty entries. Enough to look like a Word file. */
export function zip(...names: string[]): Buffer {
  const parts: Buffer[] = [];
  const list: Buffer[] = [];
  let at = 0;
  for (const name of names) {
    const text = Buffer.from(name);
    const entry = Buffer.alloc(30);
    entry.writeUInt32LE(0x04034b50, 0);
    entry.writeUInt16LE(text.length, 26);
    const row = Buffer.alloc(46);
    row.writeUInt32LE(0x02014b50, 0);
    row.writeUInt16LE(text.length, 28);
    row.writeUInt32LE(at, 42);
    parts.push(entry, text);
    list.push(row, text);
    at += 30 + text.length;
  }
  const rows = Buffer.concat(list);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(names.length, 8);
  end.writeUInt16LE(names.length, 10);
  end.writeUInt32LE(rows.length, 12);
  end.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, rows, end]);
}

export const word = zip("[Content_Types].xml", "word/document.xml");
export const pdf = Buffer.from("%PDF-1.7\nA made-up CV\n%%EOF");

/**
 * A PDF with the harmless text that every scanner treats as a virus. It is put
 * together here, so that a scanner does not remove this file.
 */
export const testVirus = Buffer.from(
  `%PDF-1.7\n${["EICAR", "STANDARD", "ANTIVIRUS", "TEST", "FILE"].join("-")}`,
);
