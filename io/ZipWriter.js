/*
 * ZipWriter.js
 *
 * Minimal zip writer (stored entries, no compression) for the BCF files.
 *
 * @author Coloma+Armengol
 */

const CRC_TABLE = (() =>
{
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++)
  {
    let c = n;
    for (let k = 0; k < 8; k++)
    {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes)
{
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++)
  {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

class ZipWriter
{
  constructor()
  {
    this.entries = [];
    this.encoder = new TextEncoder();
  }

  /**
   * @param {string} path - path inside the zip ("folder/file.ext")
   * @param {string|Uint8Array} data
   */
  add(path, data)
  {
    const bytes = typeof data === "string" ? this.encoder.encode(data) : data;
    this.entries.push({ path, bytes, name : this.encoder.encode(path) });
  }

  /** @returns {Blob} the zip file */
  toBlob(mimeType = "application/zip")
  {
    const parts = [];
    const central = [];
    let offset = 0;

    const { time, date } = dosDateTime(new Date());

    for (let entry of this.entries)
    {
      const crc = crc32(entry.bytes);
      const size = entry.bytes.length;

      const local = new DataView(new ArrayBuffer(30));
      local.setUint32(0, 0x04034b50, true);
      local.setUint16(4, 20, true); // version needed
      local.setUint16(6, 0x0800, true); // utf-8 names
      local.setUint16(8, 0, true); // stored
      local.setUint16(10, time, true);
      local.setUint16(12, date, true);
      local.setUint32(14, crc, true);
      local.setUint32(18, size, true);
      local.setUint32(22, size, true);
      local.setUint16(26, entry.name.length, true);
      local.setUint16(28, 0, true);
      parts.push(local, entry.name, entry.bytes);

      const header = new DataView(new ArrayBuffer(46));
      header.setUint32(0, 0x02014b50, true);
      header.setUint16(4, 20, true); // version made by
      header.setUint16(6, 20, true); // version needed
      header.setUint16(8, 0x0800, true);
      header.setUint16(10, 0, true);
      header.setUint16(12, time, true);
      header.setUint16(14, date, true);
      header.setUint32(16, crc, true);
      header.setUint32(20, size, true);
      header.setUint32(24, size, true);
      header.setUint16(28, entry.name.length, true);
      header.setUint16(30, 0, true);
      header.setUint16(32, 0, true);
      header.setUint16(34, 0, true);
      header.setUint16(36, 0, true);
      header.setUint32(38, 0, true);
      header.setUint32(42, offset, true);
      central.push(header, entry.name);

      offset += 30 + entry.name.length + size;
    }

    const centralSize = central.reduce((sum, part) => sum + part.byteLength, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(4, 0, true);
    end.setUint16(6, 0, true);
    end.setUint16(8, this.entries.length, true);
    end.setUint16(10, this.entries.length, true);
    end.setUint32(12, centralSize, true);
    end.setUint32(16, offset, true);
    end.setUint16(20, 0, true);

    return new Blob([...parts, ...central, end], { type : mimeType });
  }
}

function dosDateTime(d)
{
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) |
    Math.floor(d.getSeconds() / 2);
  const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) |
    d.getDate();
  return { time, date };
}

export { ZipWriter };
