// Customer screens without the bottom navigation: storefronts and the cart (canvas: "Chef storefront").
export default function Layout({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto flex w-full max-w-md flex-1 flex-col">{children}</div>;
}
