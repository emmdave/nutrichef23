// Vendor screens without the bottom navigation: ingredient and product forms, build your own, hours, documents.
export default function Layout({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto flex w-full max-w-md flex-1 flex-col">{children}</div>;
}
