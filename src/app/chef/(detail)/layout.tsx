// Chef screens without the bottom navigation: add/edit dish, documents, opening hours.
export default function Layout({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto flex w-full max-w-md flex-1 flex-col">{children}</div>;
}
