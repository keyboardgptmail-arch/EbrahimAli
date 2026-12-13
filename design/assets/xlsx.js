/* Minimal, dependency-free XLSX writer (ZIP stored entries, inline strings).
   Used by the export buttons so the workbook can be produced fully offline. */
(function (global) {
  'use strict';

  var CRC_TABLE = (function () {
    var table = [];
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      table[n] = c >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    var c = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  function bytes(str) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(str);
    var out = [];
    for (var i = 0; i < str.length; i++) {
      var code = str.charCodeAt(i);
      if (code < 0x80) out.push(code);
      else if (code < 0x800) out.push(0xC0 | (code >> 6), 0x80 | (code & 63));
      else out.push(0xE0 | (code >> 12), 0x80 | ((code >> 6) & 63), 0x80 | (code & 63));
    }
    return Uint8Array.from(out);
  }

  function u16(value) { return [value & 0xFF, (value >>> 8) & 0xFF]; }
  function u32(value) { return [value & 0xFF, (value >>> 8) & 0xFF, (value >>> 16) & 0xFF, (value >>> 24) & 0xFF]; }

  function concat(parts) {
    var total = 0;
    for (var i = 0; i < parts.length; i++) total += parts[i].length;
    var out = new Uint8Array(total);
    var offset = 0;
    for (var j = 0; j < parts.length; j++) { out.set(parts[j], offset); offset += parts[j].length; }
    return out;
  }

  function escapeXml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function colName(index) {
    var name = '';
    var n = index + 1;
    while (n > 0) {
      var rem = (n - 1) % 26;
      name = String.fromCharCode(65 + rem) + name;
      n = Math.floor((n - 1) / 26);
    }
    return name;
  }

  function cellXml(ref, value) {
    if (typeof value === 'number' && isFinite(value)) {
      return '<c r="' + ref + '"><v>' + value + '</v></c>';
    }
    if (typeof value === 'boolean') {
      return '<c r="' + ref + '" t="b"><v>' + (value ? 1 : 0) + '</v></c>';
    }
    return '<c r="' + ref + '" t="inlineStr"><is><t xml:space="preserve">' + escapeXml(value) + '</t></is></c>';
  }

  function sheetXml(headers, rows) {
    var widths = [];
    var headerCells = '';
    for (var c = 0; c < headers.length; c++) {
      widths.push('<col min="' + (c + 1) + '" max="' + (c + 1) + '" width="' + Math.min(46, Math.max(9, String(headers[c]).length + 4)) + '" customWidth="1"/>');
      headerCells += cellXml(colName(c) + '1', headers[c]);
    }
    var body = '';
    for (var r = 0; r < rows.length; r++) {
      var rowCells = '';
      for (var k = 0; k < headers.length; k++) rowCells += cellXml(colName(k) + (r + 2), rows[r][k]);
      body += '<row r="' + (r + 2) + '">' + rowCells + '</row>';
    }
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
      + '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
      + '<cols>' + widths.join('') + '</cols>'
      + '<sheetData><row r="1">' + headerCells + '</row>' + body + '</sheetData>'
      + '</worksheet>';
  }

  function build(options) {
    var headers = options.headers || [];
    var rows = options.rows || [];
    var sheetName = (options.sheetName || 'بيان').slice(0, 31);
    var files = [
      ['[Content_Types].xml',
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
        + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
        + '<Default Extension="xml" ContentType="application/xml"/>'
        + '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
        + '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
        + '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
        + '</Types>'],
      ['_rels/.rels',
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
        + '</Relationships>'],
      ['xl/workbook.xml',
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
        + '<sheets><sheet name="' + escapeXml(sheetName) + '" sheetId="1" r:id="rId1"/></sheets>'
        + '<calcPr calcId="191029"/></workbook>'],
      ['xl/_rels/workbook.xml.rels',
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>'
        + '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'
        + '</Relationships>'],
      ['xl/styles.xml',
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
        + '<fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts>'
        + '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>'
        + '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
        + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
        + '<cellXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs>'
        + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" cellId="0"/></cellStyles></styleSheet>'],
      ['xl/worksheets/sheet1.xml', sheetXml(headers, rows)]
    ];

    var localParts = [];
    var centralParts = [];
    var offset = 0;
    for (var i = 0; i < files.length; i++) {
      var nameBytes = bytes(files[i][0]);
      var dataBytes = bytes(files[i][1]);
      var crc = crc32(dataBytes);
      var local = new Uint8Array(30 + nameBytes.length + dataBytes.length);
      var lv = local;
      lv.set(u32(0x04034B50), 0);
      lv.set(u16(20), 4);
      lv.set(u16(0), 6);
      lv.set(u16(0), 8);
      lv.set(u16(0x21), 10);
      lv.set(u16(0), 12);
      lv.set(u32(crc), 14);
      lv.set(u32(dataBytes.length), 18);
      lv.set(u32(dataBytes.length), 22);
      lv.set(u16(nameBytes.length), 26);
      lv.set(u16(0), 28);
      lv.set(nameBytes, 30);
      lv.set(dataBytes, 30 + nameBytes.length);
      localParts.push(lv);

      var central = new Uint8Array(46 + nameBytes.length);
      var cv = central;
      cv.set(u32(0x02014B50), 0);
      cv.set(u16(20), 4);
      cv.set(u16(20), 6);
      cv.set(u16(0), 8);
      cv.set(u16(0), 10);
      cv.set(u16(0x21), 12);
      cv.set(u16(0), 14);
      cv.set(u32(crc), 16);
      cv.set(u32(dataBytes.length), 20);
      cv.set(u32(dataBytes.length), 24);
      cv.set(u16(nameBytes.length), 28);
      cv.set(u16(0), 30);
      cv.set(u16(0), 32);
      cv.set(u16(0), 34);
      cv.set(u16(0), 36);
      cv.set(u32(0), 38);
      cv.set(u32(offset), 42);
      cv.set(nameBytes, 46);
      centralParts.push(cv);
      offset += local.length;
    }
    var centralSize = 0;
    for (var c = 0; c < centralParts.length; c++) centralSize += centralParts[c].length;
    var end = new Uint8Array(22);
    var ev = end;
    ev.set(u32(0x06054B50), 0);
    ev.set(u16(0), 4);
    ev.set(u16(0), 6);
    ev.set(u16(files.length), 8);
    ev.set(u16(files.length), 10);
    ev.set(u32(centralSize), 12);
    ev.set(u32(offset), 16);
    ev.set(u16(0), 20);
    return concat(localParts.concat([concat(centralParts), end]));
  }

  global.WMSXLSX = { build: build };
})(typeof window !== 'undefined' ? window : globalThis);
