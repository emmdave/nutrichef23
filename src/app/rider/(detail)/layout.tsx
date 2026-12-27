// Rider screens without the bottom navigation: the active trip and its problem report.
export default function Layout({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto flex min-h-dvh w-full max-w-md flex-1 flex-col">{children}</div>;
}
