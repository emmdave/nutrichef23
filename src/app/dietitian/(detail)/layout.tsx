// Dietitian screens without the bottom navigation: a patient's chat, meal plans, availability, documents.
export default function Layout({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto flex w-full max-w-md flex-1 flex-col">{children}</div>;
}
