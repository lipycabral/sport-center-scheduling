export function Toast({ kind, children }: { kind: "error" | "success"; children: React.ReactNode }) {
  return (
    <div data-toast={kind} role={kind === "error" ? "alert" : "status"} className={`toast-inline toast-${kind}`}>
      {children}
    </div>
  );
}
