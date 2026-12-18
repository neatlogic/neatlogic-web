// 只读快照最多包含 50 行。按序追加完整行，预算以最终 UTF-8 JSON 计。
export function readonlyPage(page, meta, tables) {
  const snapshot = {
    type: 'page', name: page.name, title: meta.title || page.title, interactionMode: 'readonly',
    viewMode: meta.viewMode, description: meta.description, capturedAt: new Date().toISOString(), tables: []
  };
  const size = () => new TextEncoder().encode(JSON.stringify(snapshot)).length;
  const unavailable = status => ({type: 'page', interactionMode: 'readonly', status, tables: []});
  if (meta.status) return unavailable(meta.status);
  if (!tables.length) return unavailable('unavailable');
  const selected = tables.some(table => table.selectedCount);
  let remaining = 50;
  for (const table of tables) {
    if (selected && !table.selectedCount) continue;
    const {rows, ...info} = table;
    const copy = {...info, rows: [], includedCount: 0};
    snapshot.tables.push(copy);
    if (size() > 32768) return unavailable('oversize');
    for (const row of rows) {
      if (!remaining) break;
      copy.rows.push(row);
      copy.includedCount++;
      if (size() > 32768) {
        copy.rows.pop();
        copy.includedCount--;
        remaining = 0;
        break;
      }
      remaining--;
    }
    copy.truncated = table.truncated || copy.includedCount !== rows.length;
    const kept = new Set(copy.rows.map(row => row.rowNumber));
    for (const row of copy.rows) {
      if (!kept.has(row.parentRowNumber)) delete row.parentRowNumber;
    }
    if (size() > 32768) return unavailable('oversize');
  }
  if (!snapshot.tables.some(table => table.includedCount)) {
    if (tables.some(table => table.includedCount)) return unavailable('oversize');
    if (selected) return unavailable('staleSelection');
    if (tables.some(table => table.loadedCount)) return unavailable('unavailable');
  }
  return snapshot;
}
