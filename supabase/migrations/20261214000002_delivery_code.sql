-- Delivery code: the rider enters the customer's 4-digit code to complete a delivery.
--
-- verify_delivery_code   the order's assigned rider (authenticated). Checks the code and, if it
--                        matches, marks the order and its delivery request delivered. Wrong codes
--                        are counted; after 5 wrong tries the code locks until support issues a
--                        new one. The rider never learns the code: they only hear right or wrong.
-- reissue_delivery_code  operations/support admins, or server code (service_role). Makes a new
--                        code for a locked or leaked one, resets the count and tells the customer.
--
-- The code itself stays readable only by the order's customer ("delivery_codes: customer reads").

create or replace function private.new_delivery_code()
returns char(4) language sql volatile set search_path = '' as $$
  select lpad(((('x' || encode(extensions.gen_random_bytes(2), 'hex'))::bit(16)::int) % 10000)::text, 4, '0')::char(4);
$$;
revoke execute on function private.new_delivery_code() from public, anon, authenticated;

-- verify_delivery_code -----------------------------------------------------------
-- Returns one of:
--   delivered          right code; the order is now delivered
--   already_delivered  the order was already delivered (a retried tap); nothing changes
--   wrong_code         wrong code; attempts_left says how many tries remain
--   locked             too many wrong codes; support must issue a new code
-- Errors (raised): not_signed_in, order_missing (also for orders that aren't the caller's),
-- not_picked_up (the rider hasn't collected the food yet), bad_code (not 4 digits), no_code.
create or replace function public.verify_delivery_code(p_order_id uuid, p_code text)
returns table (result text, attempts_left int)
language plpgsql volatile security definer set search_path = '' as $$
declare
  c_max_attempts constant int := 5;
  v_uid uuid := (select auth.uid());
  o public.orders;
  dc public.order_delivery_codes;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  if p_code is null or p_code !~ '^[0-9]{4}$' then raise exception 'bad_code'; end if;

  select * into o from public.orders where id = p_order_id for update;
  -- Someone who isn't this order's rider learns nothing about it, not even that it exists.
  if not found or o.rider_id is distinct from v_uid or not private.has_role('rider') then
    raise exception 'order_missing';
  end if;
  if o.status = 'delivered' then return query select 'already_delivered'::text, null::int; return; end if;
  if o.status not in ('picked_up', 'arriving') then raise exception 'not_picked_up'; end if;

  select * into dc from public.order_delivery_codes where order_id = o.id for update;
  if not found then raise exception 'no_code'; end if;
  if dc.attempts >= c_max_attempts then return query select 'locked'::text, 0; return; end if;

  if dc.code <> p_code then
    update public.order_delivery_codes set attempts = attempts + 1 where order_id = o.id;
    if dc.attempts + 1 >= c_max_attempts then
      insert into public.notifications (user_id, type, title, body, link) values
        (o.customer_id, 'order', 'Delivery code locked for ' || o.order_number,
         'Your rider entered the wrong code too many times. Contact support to get a new code.',
         '/orders/' || o.id);
      return query select 'locked'::text, 0;
    else
      return query select 'wrong_code'::text, c_max_attempts - dc.attempts - 1;
    end if;
    return;
  end if;

  update public.orders set status = 'delivered' where id = o.id;
  update public.delivery_requests
     set status = 'delivered', delivered_at = now()
   where order_id = o.id;
  update public.rider_status
     set active_delivery_id = null
   where user_id = v_uid
     and active_delivery_id in (select id from public.delivery_requests where order_id = o.id);

  insert into public.notifications (user_id, type, title, body, link) values
    (o.customer_id, 'order', 'Order ' || o.order_number || ' delivered', 'Enjoy your meal.', '/orders/' || o.id),
    (o.provider_user_id, 'order', 'Order ' || o.order_number || ' delivered', 'The customer has received it.',
     case when o.vendor_type = 'chef' then '/chef/orders' else '/vendor/orders' end);

  return query select 'delivered'::text, null::int;
end;
$$;
revoke execute on function public.verify_delivery_code(uuid, text) from public, anon;
grant execute on function public.verify_delivery_code(uuid, text) to authenticated;

-- reissue_delivery_code ------------------------------------------------------------
-- Errors: not_allowed, order_missing, order_closed (delivered, cancelled or refunded).
create or replace function public.reissue_delivery_code(p_order_id uuid)
returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  o public.orders;
begin
  -- auth.uid() is null for server code using the service-role key.
  if (select auth.uid()) is not null and not private.is_admin('operations', 'support') then
    raise exception 'not_allowed';
  end if;
  select * into o from public.orders where id = p_order_id for update;
  if not found then raise exception 'order_missing'; end if;
  if o.status in ('delivered', 'cancelled', 'refunded') then raise exception 'order_closed'; end if;

  insert into public.order_delivery_codes (order_id, code)
  values (o.id, private.new_delivery_code())
  on conflict (order_id) do update set code = excluded.code, attempts = 0, issued_at = now();

  insert into public.notifications (user_id, type, title, body, link) values
    (o.customer_id, 'order', 'New delivery code for ' || o.order_number,
     'Your old code no longer works. Open the order to see the new one.', '/orders/' || o.id);
end;
$$;
revoke execute on function public.reissue_delivery_code(uuid) from public, anon;
grant execute on function public.reissue_delivery_code(uuid) to authenticated, service_role;
