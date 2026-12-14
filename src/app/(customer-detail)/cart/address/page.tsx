import { RoleScreen } from "@/components/auth/role-screen";
import { AddressPicker } from "@/components/customer/address-picker";
import { TopBar } from "@/components/ui/top-bar";
import { checkAccess } from "@/lib/auth/session";
import { listAddresses } from "@/lib/checkout/server";

// Choose or add the delivery address used at checkout.
export default function AddressPage() {
  return (
    <RoleScreen role="customer">
      <Addresses />
    </RoleScreen>
  );
}

async function Addresses() {
  const access = await checkAccess("customer");
  if (!access.ok) return null;
  const addresses = await listAddresses(access.session.userId);
  return (
    <main className="flex flex-1 flex-col pb-10">
      <TopBar title="Delivery address" backHref="/cart" backLabel="Back to checkout" />
      <AddressPicker addresses={addresses} defaultName={access.session.fullName ?? ""} />
    </main>
  );
}
