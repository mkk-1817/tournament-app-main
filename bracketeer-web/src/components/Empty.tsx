export function Empty({
  title,
  hint,
  action,
}: {
  title: string;
  hint: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="card flex flex-col items-start gap-3 border-dashed p-8">
      <h3 className="text-lg font-bold">{title}</h3>
      <p className="max-w-prose text-sm text-muted">{hint}</p>
      {action}
    </div>
  );
}
