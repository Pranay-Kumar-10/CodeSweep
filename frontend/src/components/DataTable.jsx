export default function DataTable({ columns, rows, keyField, emptyState }) {
  if (!rows?.length) {
    return emptyState || null
  }

  return (
    <div className="overflow-hidden rounded-xl border border-stroke bg-surface shadow-panel">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] border-collapse text-left">
          <thead>
            <tr className="border-b border-stroke bg-surface-alt/60">
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={`whitespace-nowrap px-4 py-3 text-[11.5px] font-semibold uppercase tracking-wide text-faint ${col.className || ''}`}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr
                key={keyField ? row[keyField] : i}
                className="border-b border-stroke-soft last:border-0 hover:bg-surface-alt/40"
              >
                {columns.map((col) => (
                  <td key={col.key} className={`px-4 py-3 text-[13px] text-ink ${col.className || ''}`}>
                    {col.render ? col.render(row) : row[col.key]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
