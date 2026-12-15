import "server-only";

/**
 * Sending an approved withdrawal to the partner's bank. Monnify transfers are added at launch
 * (task 15b): this then calls Monnify's single-transfer API with the withdrawal's reference, and
 * Monnify's transfer webhook settles it with public.complete_withdrawal(id, reference, ok, reason,
 * false) using the service-role client. Until then an approved withdrawal stays "Sending" in the
 * Paid tab and no money moves. Test earnings are never withdrawable, so there is no test transfer.
 */
export type TransferStart = { sent: true } | { sent: false; reason: string };

export async function startTransfer(withdrawalId: string): Promise<TransferStart> {
  void withdrawalId;
  return { sent: false, reason: "Bank transfers go out once Monnify is connected. It's approved and waiting in Paid." };
}
