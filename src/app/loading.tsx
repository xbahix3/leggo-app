export default function Loading() {
  return (
    <div className="safe-x pt-6" aria-busy="true" aria-label="Loading">
      <div className="skeleton h-9 w-40" />
      <div className="skeleton mt-2 h-4 w-64" />
      <div className="mt-5 grid grid-cols-3 gap-2">
        <div className="skeleton h-20" />
        <div className="skeleton h-20" />
        <div className="skeleton h-20" />
      </div>
      <div className="skeleton mt-6 h-20" />
      <div className="skeleton mt-6 h-28" />
      <div className="skeleton mt-3 h-28" />
    </div>
  );
}
