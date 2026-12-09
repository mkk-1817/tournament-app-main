import type { StandingRow } from "@/lib/types";

const FORM_COLOR: Record<string, string> = {
  W: "var(--live)",
  D: "var(--hold)",
  L: "var(--loss)",
  B: "var(--muted)",
};

function Rows({ rows, unit }: { rows: StandingRow[]; unit: string }) {
  return (
    <table className="w-full border-collapse text-sm">
      <thead>
        <tr className="board-head border-b border-line text-left">
          <th className="w-10 py-2 pl-4 font-normal">#</th>
          <th className="py-2 font-normal">Team</th>
          <th className="w-10 py-2 text-center font-normal">P</th>
          <th className="w-10 py-2 text-center font-normal">W</th>
          <th className="w-10 py-2 text-center font-normal">D</th>
          <th className="w-10 py-2 text-center font-normal">L</th>
          <th className="hidden w-16 py-2 text-center font-normal sm:table-cell" title={unit}>
            {unit.slice(0, 3)}
          </th>
          <th className="w-12 py-2 text-center font-normal">+/–</th>
          <th className="w-12 py-2 text-center font-normal">Pts</th>
          <th className="hidden w-24 py-2 pr-4 text-right font-normal md:table-cell">Form</th>
        </tr>
      </thead>
      <tbody className="font-mono tabular-nums">
        {rows.map((row) => (
          <tr key={row.participant_id} className="border-b border-line last:border-0">
            <td className="py-2 pl-4 text-muted">{row.rank}</td>
            <td className="py-2 font-body font-medium">{row.name}</td>
            <td className="py-2 text-center">{row.played}</td>
            <td className="py-2 text-center">{row.wins}</td>
            <td className="py-2 text-center">{row.draws}</td>
            <td className="py-2 text-center">{row.losses}</td>
            <td className="hidden py-2 text-center text-muted sm:table-cell">
              {row.scored}:{row.conceded}
            </td>
            <td className="py-2 text-center">{row.diff > 0 ? `+${row.diff}` : row.diff}</td>
            <td className="py-2 text-center font-bold">{row.points}</td>
            <td className="hidden py-2 pr-4 text-right md:table-cell">
              <span className="inline-flex gap-1">
                {row.form.map((result, index) => (
                  <span
                    key={index}
                    className="grid h-4 w-4 place-items-center rounded-sm text-[10px] font-bold text-white"
                    style={{ backgroundColor: FORM_COLOR[result] ?? "var(--muted)" }}
                    title={result}
                  >
                    {result}
                  </span>
                ))}
              </span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function StandingsTable({ rows, unit }: { rows: StandingRow[]; unit: string }) {
  const grouped = rows.some((row) => row.group);
  if (!grouped) {
    return (
      <div className="card overflow-hidden">
        <Rows rows={rows} unit={unit} />
      </div>
    );
  }

  const groups = Array.from(new Set(rows.map((row) => row.group ?? "—"))).sort();
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {groups.map((group) => (
        <div key={group} className="card overflow-hidden">
          <p className="eyebrow border-b border-line px-4 py-2">Group {group}</p>
          <Rows rows={rows.filter((row) => (row.group ?? "—") === group)} unit={unit} />
        </div>
      ))}
    </div>
  );
}
