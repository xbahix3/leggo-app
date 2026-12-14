export default function Loading() {
  return (
    <div className="safe-x pt-6" aria-busy="true" aria-label="Loading">
      <div className="skeleton h-8 w-40 rounded-lg" />
      <div className="mt-6 flex flex-col gap-2">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="skeleton h-24 rounded-2xl" />
        ))}
      </div>
    </div>
  );
}
