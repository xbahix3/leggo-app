export default function Loading() {
  return (
    <div className="safe-x pt-6" aria-busy="true" aria-label="Loading book">
      <div className="skeleton h-5 w-20" />
      <div className="skeleton mt-3 h-9 w-56" />
      <div className="skeleton mt-4 h-36" />
      <div className="skeleton mt-6 h-16" />
      <div className="skeleton mt-2 h-16" />
      <div className="skeleton mt-2 h-16" />
    </div>
  );
}
