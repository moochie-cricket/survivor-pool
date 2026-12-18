export default function CastawaysLoading() {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <div className="h-6 w-32 rounded bg-slate-200" />
          <div className="h-4 w-52 rounded bg-slate-200" />
        </div>
        <div className="h-6 w-24 rounded-full bg-slate-200" />
      </div>
      <div className="flex gap-2">
        <div className="h-9 w-20 rounded-full bg-slate-200" />
        <div className="h-9 w-24 rounded-full bg-slate-200" />
        <div className="h-9 w-28 rounded-full bg-slate-200" />
      </div>
      <div className="grid grid-cols-1 gap-2.5 min-[440px]:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div
            key={idx}
            className="h-[76px] rounded-xl border border-slate-200 bg-white p-3"
          />
        ))}
      </div>
    </div>
  );
}