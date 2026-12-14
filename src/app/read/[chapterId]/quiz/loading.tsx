export default function Loading() {
  return (
    <div className="safe-x pt-6" aria-busy="true" aria-label="Loading chapter">
      <div className="skeleton h-4 w-24 rounded" />
      <div className="skeleton mt-3 h-8 w-2/3 rounded-lg" />
      <div className="skeleton mt-2 h-4 w-1/2 rounded" />
      <div className="mt-8 flex flex-col gap-4">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="skeleton h-6 rounded" style={{ width: `${90 - (i % 3) * 15}%` }} />
        ))}
      </div>
    </div>
  );
}
