-- Task 15b: Monnify. Payments themselves are confirmed by the existing confirm_order_payment,
-- confirm_appointment_payment and complete_withdrawal (service role). This adds one thing: a way
-- for the payment webhook to flag money that arrived but couldn't be applied (an order that was
-- cancelled or sold out before the payment landed, a consultation slot taken meanwhile, a payout
-- reversed by the bank after it was marked paid). Each is written to the audit log once and the
-- operations team is told, so someone refunds or follows up by hand.

create or replace function public.report_payment_problem(
  p_kind text, p_target_id uuid, p_reference text, p_reason text, p_amount numeric default null)
returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_ref text := left(btrim(coalesce(p_reference, '')), 120);
  v_reason text := left(coalesce(nullif(btrim(p_reason), ''), 'unknown'), 200);
  v_label text;
  v_link text;
begin
  if p_kind not in ('order', 'appointment', 'withdrawal') or v_ref = '' then raise exception 'bad_problem'; end if;
  -- Monnify repeats webhooks, and the return page can report the same payment: once is enough.
  if exists (select 1 from public.audit_log
              where action = 'payment.problem' and details ->> 'reference' = v_ref and details ->> 'reason' = v_reason) then
    return false;
  end if;

  perform private.write_audit('payment.problem', p_kind, p_target_id::text,
    jsonb_strip_nulls(jsonb_build_object('reference', v_ref, 'amount', p_amount, 'reason', v_reason)));

  if p_kind = 'order' then
    select 'Order ' || order_number into v_label from public.orders where id = p_target_id;
    v_link := '/admin/orders?order=' || p_target_id::text;
  elsif p_kind = 'appointment' then
    select 'Consultation ' || booking_reference into v_label from public.appointments where id = p_target_id;
    v_link := '/admin/audit-log';
  else
    select 'Withdrawal ' || coalesce(reference, '') into v_label from public.withdrawals where id = p_target_id;
    v_link := '/admin/payouts?tab=paid';
  end if;

  perform private.notify_operations(
    'Payment needs a refund or check',
    coalesce(v_label, 'A payment') || ': Monnify ' || v_ref
      || case when p_amount is not null then ', ₦' || to_char(p_amount, 'FM999,999,990.00') else '' end
      || '. ' || case v_reason
        when 'order_not_pending' then 'The order was no longer waiting for payment.'
        when 'appointment_not_pending' then 'The booking was no longer waiting for payment.'
        when 'out_of_stock' then 'Something sold out before the payment arrived.'
        when 'slot_taken' then 'Someone else booked the time before the payment arrived.'
        when 'amount_mismatch' then 'The amount paid didn''t match.'
        when 'reversed_after_paid' then 'The bank reversed a payout we had marked paid.'
        when 'old_attempt_paid' then 'An earlier payout attempt went through; check for a double payment.'
        else v_reason end,
    v_link);
  return true;
end;
$$;
revoke execute on function public.report_payment_problem(text, uuid, text, text, numeric) from public, anon, authenticated;
grant execute on function public.report_payment_problem(text, uuid, text, text, numeric) to service_role;
