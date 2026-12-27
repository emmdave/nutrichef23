-- Admin operations (task 13): Overview, Orders & dispatch, Verification.
--
-- private.admin_audit          one audit_log row for an admin action (actor and email filled in here).
-- admin_nav_counts             sidebar badges: orders needing attention, applications + renewals waiting.
-- admin_overview               Overview numbers for a period (any admin; aggregate numbers only).
-- admin_attention_orders       orders that need a person now (operations and support).
-- admin_assign_rider           operations. Gives a waiting delivery to a chosen online rider.
-- admin_cancel_order           operations. Cancels an order, puts stock back, marks a paid order for refund.
-- admin_resolve_problem        operations. Closes a rider's problem report.
-- admin_review_application     verification. Approve, reject or ask for changes. Approving grants the
--                              role, creates or re-verifies the listing, copies the application's documents
--                              into verification_documents as approved, creates payout_settings from the
--                              application's bank details and then removes those details from the
--                              application (reviewers never need them again).
-- admin_review_document        verification. Approve or reject a renewed document.
-- admin_document_path          verification. Checks a reviewer may open a private document and logs the
--                              view; server code then makes a short-lived signed link for it.
--
-- Nobody reviews their own application or document, even a super admin. Health profiles, food scans,
-- meal plans, patient notes and chats stay out of every function here.
--
-- Audit action names: application.approved, application.rejected, application.changes_requested,
-- document.viewed, document.approved, document.rejected, order.cancelled, delivery.rider_assigned,
-- delivery.problem_resolved.

-- 1. Audit helper --------------------------------------------------------------------------------
create or replace function private.admin_audit(p_action text, p_target_type text, p_target_id text, p_details jsonb default '{}'::jsonb)
returns void language sql volatile security definer set search_path = '' as $$
  insert into public.audit_log (actor_id, actor_email, action, target_type, target_id, details)
  values ((select auth.uid()), (select email from auth.users where id = (select auth.uid())),
          p_action, p_target_type, p_target_id, coalesce(p_details, '{}'::jsonb));
$$;
revoke execute on function private.admin_audit(text, text, text, jsonb) from public, anon, authenticated;

-- 2. Columns the admin screens need ---------------------------------------------------------------
alter table public.orders
  add column cancelled_at timestamptz,
  add column cancelled_by uuid references public.profiles (id) on delete set null,
  add column cancel_reason text check (cancel_reason is null or char_length(cancel_reason) <= 200);

alter table public.delivery_problems
  add column resolved_by uuid references public.profiles (id) on delete set null;

-- Applications waiting for a reviewer, oldest first.
create index role_applications_queue_idx on public.role_applications (submitted_at)
  where status in ('submitted', 'under_review', 'professional_verification_pending', 'health_verification_pending');
create index orders_created_idx on public.orders (created_at desc);

-- 3. Needs attention ---------------------------------------------------------------------------------
-- no_rider     still finding a rider after the alert (offers or 15 minutes)
-- kitchen_late the kitchen hasn't answered within chef_response_mins
-- rider_problem a rider reported a problem that nobody has closed
create or replace function public.admin_attention_orders(p_limit int default 50)
returns table (order_id uuid, order_number text, issue text, since timestamptz, kitchen text, problem_id uuid, detail text)
language plpgsql stable security definer set search_path = '' as $$
declare
  c public.dispatch_config;
begin
  if not private.is_admin('operations', 'support') then return; end if;
  select * into c from public.dispatch_config;
  return query
  select * from (
    select dr.order_id, dr.order_number, 'no_rider'::text, dr.created_at, dr.provider_name, null::uuid,
           (dr.offers_sent || ' offers sent')::text
      from public.delivery_requests dr
     where dr.status = 'finding_rider'
       and (dr.no_rider_notified_at is not null or dr.offers_sent >= coalesce(c.alert_after_offers, 4)
            or dr.created_at < now() - interval '15 minutes')
    union all
    select o.id, o.order_number, 'kitchen_late', coalesce(o.kitchen_notified_at, o.updated_at), o.provider_name, null, null
      from public.orders o
     where o.status in ('paid', 'awaiting_chef')
       and coalesce(o.kitchen_notified_at, o.updated_at) < now() - make_interval(mins => coalesce(c.chef_response_mins, 5))
    union all
    select p.order_id, o.order_number, 'rider_problem', p.created_at, o.provider_name, p.id,
           replace(initcap(replace(p.kind, '_', ' ')), 'Cant', 'Can''t') || case when p.handed_back then ' (handed back)' else '' end
      from public.delivery_problems p join public.orders o on o.id = p.order_id
     where p.resolved_at is null
  ) x
  order by 4
  limit greatest(1, least(coalesce(p_limit, 50), 200));
end;
$$;
revoke execute on function public.admin_attention_orders(int) from public, anon;
grant execute on function public.admin_attention_orders(int) to authenticated;

-- Statuses a reviewer acts on.
create or replace function private.reviewable_application(p_status public.application_status)
returns boolean language sql immutable set search_path = '' as $$
  select p_status in ('submitted', 'under_review', 'professional_verification_pending', 'health_verification_pending');
$$;

-- 4. Sidebar badges -----------------------------------------------------------------------------------
create or replace function public.admin_nav_counts()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_orders int;
  v_verification int;
begin
  if private.is_admin('operations', 'support') then
    select count(distinct order_id) into v_orders from public.admin_attention_orders(200);
  end if;
  if private.is_admin('verification') then
    select (select count(*) from public.role_applications where private.reviewable_application(status) and user_id <> (select auth.uid()))
         + (select count(*) from public.verification_documents where status = 'submitted' and user_id <> (select auth.uid()))
      into v_verification;
  end if;
  return jsonb_build_object('orders', coalesce(v_orders, 0), 'verification', coalesce(v_verification, 0));
end;
$$;
revoke execute on function public.admin_nav_counts() from public, anon;
grant execute on function public.admin_nav_counts() to authenticated;

-- 5. Overview -----------------------------------------------------------------------------------------
-- Aggregate numbers only, so every admin sub-role may see them. Test orders are counted apart and
-- never added to sales.
create or replace function public.admin_overview(p_from timestamptz, p_to timestamptz)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v jsonb;
begin
  if not private.is_admin('operations', 'verification', 'finance', 'support') then raise exception 'not_allowed'; end if;
  if p_from is null or p_to is null or p_to <= p_from or p_to - p_from > interval '93 days' then raise exception 'bad_period'; end if;
  select jsonb_build_object(
    'orders', (select count(*) from public.orders where created_at >= p_from and created_at < p_to
                 and status <> 'pending_payment' and not is_test),
    'test_orders', (select count(*) from public.orders where created_at >= p_from and created_at < p_to
                 and status <> 'pending_payment' and is_test),
    'gross_sales', (select coalesce(sum(total), 0) from public.orders where created_at >= p_from and created_at < p_to
                 and payment_status = 'paid' and not is_test),
    'active_kitchens', (select count(*) from public.chef_profiles where is_online and verification_status = 'verified')
                     + (select count(*) from public.vendor_profiles where is_online and verification_status = 'verified'),
    'riders_online', (select count(*) from public.rider_status rs
                       where rs.availability in ('available', 'busy') and rs.last_seen_at > now() - interval '2 minutes'),
    'queue', (select coalesce(jsonb_object_agg(role, n), '{}'::jsonb) from (
                select role::text, count(*) n from public.role_applications
                 where private.reviewable_application(status) group by role) q),
    'renewals', (select count(*) from public.verification_documents where status = 'submitted'),
    'oldest_application', (select min(submitted_at) from public.role_applications where private.reviewable_application(status)),
    -- Approved documents running out in the next 14 days with no newer copy sent.
    'expiring_documents', (select count(*) from public.verification_documents d
                            where d.status = 'approved' and d.expires_at between current_date and current_date + 14
                              and not exists (select 1 from public.verification_documents n
                                               where n.user_id = d.user_id and n.role = d.role and n.kind = d.kind
                                                 and n.created_at > d.created_at and n.status in ('submitted', 'approved'))),
    'payouts_waiting', (select count(*) from public.withdrawals where status::text in ('requested', 'on_hold')),
    'payouts_waiting_total', (select coalesce(sum(amount), 0) from public.withdrawals where status::text in ('requested', 'on_hold'))
  ) into v;
  return v;
end;
$$;
revoke execute on function public.admin_overview(timestamptz, timestamptz) from public, anon;
grant execute on function public.admin_overview(timestamptz, timestamptz) to authenticated;

-- 6. Dispatch actions ------------------------------------------------------------------------------
-- Errors: not_allowed, delivery_missing, delivery_not_waiting, rider_unavailable, order_missing,
-- order_closed, reason_needed, problem_missing.

create or replace function public.admin_assign_rider(p_request_id uuid, p_rider_id uuid)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare
  c public.dispatch_config;
  r public.delivery_requests;
  o public.orders;
  rs public.rider_status;
  p public.profiles;
begin
  if not private.is_admin('operations') then raise exception 'not_allowed'; end if;
  select * into c from public.dispatch_config;
  select * into r from public.delivery_requests where id = p_request_id for update;
  if not found then raise exception 'delivery_missing'; end if;
  if r.assigned_rider_id = p_rider_id then return r.status::text; end if;
  if r.status <> 'finding_rider' then raise exception 'delivery_not_waiting'; end if;
  select * into o from public.orders where id = r.order_id for update;
  if o.status in ('cancelled', 'refunded', 'delivered', 'disputed') then raise exception 'order_closed'; end if;

  select * into rs from public.rider_status where user_id = p_rider_id for update;
  select * into p from public.profiles where id = p_rider_id;
  if rs.user_id is null or p.id is null or p.deleted_at is not null
     or not exists (select 1 from public.user_roles where user_id = p_rider_id and role = 'rider')
     or rs.availability <> 'available' or rs.active_delivery_id is not null
     or coalesce(rs.last_seen_at, '-infinity') < now() - interval '5 minutes'
     or p_rider_id in (r.provider_user_id, r.customer_id) then
    raise exception 'rider_unavailable';
  end if;

  -- An offer waiting for this rider elsewhere goes back to the queue without counting against it.
  update public.delivery_requests
     set offered_rider_id = null, offer_expires_at = null, offered_at = null
   where offered_rider_id = p_rider_id and status = 'finding_rider' and id <> r.id;

  update public.delivery_requests
     set status = 'rider_assigned',
         assigned_rider_id = p_rider_id,
         assigned_rider_name = coalesce(nullif(btrim(p.full_name), ''), 'Your rider'),
         rider_phone = p.phone,
         rider_vehicle = rs.vehicle_type,
         rider_lat = rs.lat, rider_lng = rs.lng, rider_location_at = rs.location_updated_at,
         rider_fee = coalesce(r.rider_fee, private.rider_fee(coalesce(r.delivery_fee, c.delivery_base_fee))),
         accepted_at = now(),
         offered_rider_id = null, offer_expires_at = null, offered_at = null
   where id = r.id;
  update public.orders
     set rider_id = p_rider_id,
         rider_name = coalesce(nullif(btrim(p.full_name), ''), 'Your rider'),
         status = case when status in ('ready_for_pickup', 'accepted', 'preparing') then 'rider_assigned'::public.order_status else status end
   where id = o.id;
  update public.rider_status set availability = 'busy', active_delivery_id = r.id where user_id = p_rider_id;

  insert into public.notifications (user_id, type, title, body, link) values
    (p_rider_id, 'order', 'New trip: ' || o.order_number,
     'NutriChef operations gave you this delivery. Pick up from ' || coalesce(o.provider_name, 'the kitchen') || '.',
     '/rider/trip/' || r.id),
    (o.customer_id, 'order', 'A rider is on the way to the kitchen',
     coalesce(nullif(split_part(btrim(p.full_name), ' ', 1), ''), 'Your rider') || ' is picking up order ' || o.order_number || '.',
     '/orders/' || o.id),
    (o.provider_user_id, 'order', 'Rider coming for ' || o.order_number,
     coalesce(nullif(btrim(p.full_name), ''), 'A rider') || ' is on the way to pick it up.',
     case when o.vendor_type = 'chef' then '/chef/orders?tab=ready' else '/vendor/orders' end);

  perform private.admin_audit('delivery.rider_assigned', 'delivery_request', r.id::text,
    jsonb_build_object('order_number', o.order_number, 'rider_id', p_rider_id, 'rider_name', p.full_name,
                       'offers_sent', r.offers_sent));
  return 'rider_assigned';
end;
$$;
revoke execute on function public.admin_assign_rider(uuid, uuid) from public, anon;
grant execute on function public.admin_assign_rider(uuid, uuid) to authenticated;

create or replace function public.admin_cancel_order(p_order_id uuid, p_reason text)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare
  o public.orders;
  r public.delivery_requests;
  v_reason text := nullif(btrim(regexp_replace(left(p_reason, 200), '[[:cntrl:]]', ' ', 'g')), '');
  v_refund boolean;
begin
  if not private.is_admin('operations') then raise exception 'not_allowed'; end if;
  if v_reason is null or char_length(v_reason) < 3 then raise exception 'reason_needed'; end if;
  select * into o from public.orders where id = p_order_id for update;
  if not found then raise exception 'order_missing'; end if;
  if o.status = 'cancelled' then return 'cancelled'; end if;
  if o.status not in ('paid', 'awaiting_chef', 'accepted', 'preparing', 'ready_for_pickup', 'rider_assigned', 'picked_up', 'arriving') then
    raise exception 'order_closed';
  end if;
  v_refund := o.payment_status = 'paid';

  update public.orders
     set status = 'cancelled', cancelled_at = now(), cancelled_by = (select auth.uid()), cancel_reason = v_reason,
         refund_status = case when v_refund then 'pending'::public.refund_status else refund_status end
   where id = o.id;

  -- Nothing was cooked yet: put the stock back, once.
  if o.status in ('paid', 'awaiting_chef') then
    update public.menu_items m set stock_quantity = m.stock_quantity + i.quantity
      from public.order_items i
     where i.order_id = o.id and i.menu_item_id = m.id and m.stock_quantity is not null;
    update public.vendor_ingredients g set stock = least(100000, g.stock + u.amount)
      from public.order_ingredient_use u
     where u.order_id = o.id and u.ingredient_id = g.id;
    delete from public.order_ingredient_use where order_id = o.id;
  end if;

  -- The delivery stops; the free_rider trigger frees an assigned rider.
  select * into r from public.delivery_requests where order_id = o.id for update;
  if found and r.status not in ('delivered', 'cancelled') then
    update public.delivery_requests
       set status = 'cancelled', offered_rider_id = null, offer_expires_at = null, offered_at = null
     where id = r.id;
  end if;

  insert into public.notifications (user_id, type, title, body, link) values
    (o.customer_id, 'order', 'Order ' || o.order_number || ' was cancelled',
     'NutriChef support cancelled this order: ' || v_reason || '. '
       || case when v_refund then 'Your refund is on its way.'
               when o.is_test then 'Test order: no payment was taken.'
               else 'You have not been charged.' end,
     '/orders/' || o.id),
    (o.provider_user_id, 'order', 'Order ' || o.order_number || ' was cancelled',
     'NutriChef operations cancelled it: ' || v_reason || '.',
     case when o.vendor_type = 'chef' then '/chef/orders' else '/vendor/orders' end);
  if r.assigned_rider_id is not null and r.status in ('rider_assigned', 'picked_up', 'on_the_way') then
    insert into public.notifications (user_id, type, title, body, link) values
      (r.assigned_rider_id, 'order', 'Trip cancelled: ' || o.order_number,
       'NutriChef operations cancelled this order. Operations will tell you what to do with the food if you have it.', '/rider');
  end if;

  perform private.admin_audit('order.cancelled', 'order', o.id::text,
    jsonb_build_object('order_number', o.order_number, 'reason', v_reason, 'previous_status', o.status,
                       'refund_pending', v_refund, 'total', o.total, 'is_test', o.is_test));
  return 'cancelled';
end;
$$;
revoke execute on function public.admin_cancel_order(uuid, text) from public, anon;
grant execute on function public.admin_cancel_order(uuid, text) to authenticated;

create or replace function public.admin_resolve_problem(p_problem_id uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  p public.delivery_problems;
begin
  if not private.is_admin('operations') then raise exception 'not_allowed'; end if;
  select * into p from public.delivery_problems where id = p_problem_id for update;
  if not found then raise exception 'problem_missing'; end if;
  if p.resolved_at is not null then return; end if;
  update public.delivery_problems set resolved_at = now(), resolved_by = (select auth.uid()) where id = p.id;
  perform private.admin_audit('delivery.problem_resolved', 'delivery_problem', p.id::text,
    jsonb_build_object('order_id', p.order_id, 'kind', p.kind));
end;
$$;
revoke execute on function public.admin_resolve_problem(uuid) from public, anon;
grant execute on function public.admin_resolve_problem(uuid) to authenticated;

-- 7. Verification -------------------------------------------------------------------------------------
-- The reviewer's checklist for each role. Every item must be ticked to approve. The app shows the
-- same keys with their wording (src/lib/admin/verification.ts).
create or replace function private.review_checklist(p_role public.app_role)
returns text[] language sql immutable set search_path = '' as $$
  select case p_role
    when 'chef' then array['id_matches', 'certificate_valid', 'kitchen_safe']
    when 'fruit_and_blend' then array['id_matches', 'certificate_valid', 'prep_area_safe']
    when 'rider' then array['id_matches', 'vehicle_matches', 'licence_checked']
    when 'dietitian' then array['id_matches', 'licence_valid', 'qualification_valid']
    else array[]::text[] end;
$$;

-- Errors: not_allowed, application_missing, cannot_review_own_application, not_reviewable,
-- bad_decision, note_needed, checklist_incomplete, document_missing, cannot_review_own_document.

create or replace function public.admin_review_application(
  p_application_id uuid, p_decision text, p_note text default null, p_checked text[] default '{}')
returns text language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  a public.role_applications;
  v_note text := nullif(btrim(regexp_replace(left(p_note, 500), '[[:cntrl:]]', ' ', 'g')), '');
  v_details jsonb;
  v_payout jsonb;
  v_area text;
  v_status public.application_status;
  v_title text;
  v_body text;
  v_link text;
  v_licence date;
  v_dietitian uuid;
  v_doc jsonb;
begin
  if not private.is_admin('verification') then raise exception 'not_allowed'; end if;
  select * into a from public.role_applications where id = p_application_id for update;
  if not found then raise exception 'application_missing'; end if;
  if a.user_id = v_uid then raise exception 'cannot_review_own_application'; end if;
  if p_decision not in ('approve', 'reject', 'request_changes') then raise exception 'bad_decision'; end if;
  if not private.reviewable_application(a.status) then
    -- A repeated tap.
    if (p_decision = 'approve' and a.status in ('approved', 'activated'))
       or (p_decision = 'reject' and a.status = 'rejected')
       or (p_decision = 'request_changes' and a.status = 'more_information_required') then
      return a.status::text;
    end if;
    raise exception 'not_reviewable';
  end if;
  if p_decision in ('reject', 'request_changes') and v_note is null then raise exception 'note_needed'; end if;
  if p_decision = 'approve' and not (private.review_checklist(a.role) <@ coalesce(p_checked, '{}')) then
    raise exception 'checklist_incomplete';
  end if;

  -- Only known checklist keys are kept.
  p_checked := array(select distinct k from unnest(coalesce(p_checked, '{}')) k where k = any (private.review_checklist(a.role)));
  v_details := case when jsonb_typeof(a.details) = 'object' then a.details else '{}'::jsonb end;
  v_area := nullif(btrim(split_part(coalesce(v_details ->> 'operating_location', a.operating_location, ''), ',', 1)), '');

  if p_decision = 'approve' then
    v_status := 'approved';
    insert into public.user_roles (user_id, role, granted_by) values (a.user_id, a.role, v_uid)
      on conflict (user_id, role) do nothing;

    if a.role = 'chef' then
      insert into public.chef_profiles (user_id, full_name, kitchen_name, bio, cuisine, city, service_areas,
          years_experience, verification_status)
      values (a.user_id, a.full_name, nullif(left(v_details ->> 'kitchen_name', 60), ''), nullif(left(v_details ->> 'about', 400), ''),
          nullif(left(v_details ->> 'cuisines', 120), ''), 'Lagos', case when v_area is null then '{}' else array[v_area] end,
          case when (v_details ->> 'years_experience') ~ '^[0-9]{1,2}$' then (v_details ->> 'years_experience')::int end, 'verified')
      on conflict (user_id) do update set verification_status = 'verified';
    elsif a.role = 'fruit_and_blend' then
      insert into public.vendor_profiles (user_id, business_name, owner_name, phone, email, city, description,
          business_types, verification_status)
      values (a.user_id, coalesce(nullif(left(v_details ->> 'shop_name', 60), ''), a.full_name), a.full_name, a.phone, a.email,
          'Lagos', nullif(left(v_details ->> 'about', 400), ''),
          case when nullif(v_details ->> 'products', '') is null then '{}'
               else (select coalesce(array_agg(btrim(x)), '{}') from unnest(string_to_array(left(v_details ->> 'products', 120), ',')) x where btrim(x) <> '') end,
          'verified')
      on conflict (user_id) do update set verification_status = 'verified';
    elsif a.role = 'dietitian' then
      select nullif(d ->> 'expires_at', '')::date into v_licence
        from jsonb_array_elements(case when jsonb_typeof(a.documents) = 'array' then a.documents else '[]'::jsonb end) d
       where d ->> 'kind' = 'practising_licence' and (d ->> 'expires_at') ~ '^\d{4}-\d{2}-\d{2}$'
       order by d ->> 'expires_at' desc limit 1;
      insert into public.dietitian_profiles (user_id, full_name, experience_years, specializations, city, service_areas,
          verification_status, licence_expiry)
      values (a.user_id, a.full_name,
          case when (v_details ->> 'years_experience') ~ '^[0-9]{1,2}$' then (v_details ->> 'years_experience')::int end,
          case when nullif(v_details ->> 'specialisations', '') is null then '{}'
               else (select coalesce(array_agg(btrim(x)), '{}') from unnest(string_to_array(left(v_details ->> 'specialisations', 160), ',')) x where btrim(x) <> '') end,
          'Lagos', case when v_area is null then '{}' else array[v_area] end, 'verified', v_licence)
      on conflict (user_id) do update set verification_status = 'verified',
          licence_expiry = coalesce(excluded.licence_expiry, public.dietitian_profiles.licence_expiry)
      returning id into v_dietitian;
      insert into public.dietitian_credentials (dietitian_profile_id, licence_number, licensing_authority, licence_expiry, licence_document_path)
      values (v_dietitian, nullif(left(v_details ->> 'licence_number', 40), ''), nullif(left(v_details ->> 'licensing_authority', 80), ''), v_licence,
          (select d ->> 'path' from jsonb_array_elements(case when jsonb_typeof(a.documents) = 'array' then a.documents else '[]'::jsonb end) d
            where d ->> 'kind' = 'practising_licence' limit 1))
      on conflict (dietitian_profile_id) do update set licence_number = excluded.licence_number,
          licensing_authority = excluded.licensing_authority, licence_expiry = excluded.licence_expiry,
          licence_document_path = excluded.licence_document_path;
    end if;
    -- Riders: rider_status is created on first use with the vehicle from this application.

    -- The checked documents become the approved record the partner renews later.
    for v_doc in select * from jsonb_array_elements(case when jsonb_typeof(a.documents) = 'array' then a.documents else '[]'::jsonb end) loop
      if (v_doc ->> 'kind') ~ '^[a-z_]{2,40}$'
         and (v_doc ->> 'path') ~ ('^' || a.user_id::text || '/applications/' || a.id::text || '/[a-z_]+-[a-z0-9]{8,40}\.(jpg|jpeg|png|webp|pdf)$') then
        insert into public.verification_documents (user_id, role, kind, label, path, file_name, status, expires_at, reviewed_by, reviewed_at)
        select a.user_id, a.role, v_doc ->> 'kind', left(coalesce(nullif(v_doc ->> 'label', ''), v_doc ->> 'kind'), 80), v_doc ->> 'path',
               nullif(left(v_doc ->> 'name', 80), ''), 'approved',
               case when (v_doc ->> 'expires_at') ~ '^\d{4}-\d{2}-\d{2}$' then (v_doc ->> 'expires_at')::date end, v_uid, now()
         where not exists (select 1 from public.verification_documents x where x.user_id = a.user_id and x.path = v_doc ->> 'path');
      end if;
    end loop;

    -- Where to pay them. An existing payout account (approved for another role earlier) is kept.
    v_payout := v_details -> 'payout';
    if jsonb_typeof(v_payout) = 'object' and (v_payout ->> 'account_number') ~ '^\d{10}$' then
      insert into public.payout_settings (user_id, bank_name, account_number, account_name)
      values (a.user_id, nullif(left(v_payout ->> 'bank_name', 60), ''), v_payout ->> 'account_number', nullif(left(v_payout ->> 'account_name', 80), ''))
      on conflict (user_id) do nothing;
    end if;
    v_details := v_details - 'payout';

    v_title := 'You''re approved';
    v_body := case a.role
      when 'chef' then 'Your kitchen is approved. Add your menu, then switch on "Open for orders".'
      when 'fruit_and_blend' then 'Your shop is approved. Add your products and stock, then open for orders.'
      when 'rider' then 'You''re approved to ride. Go online in the rider app to get delivery offers.'
      else 'Your licence is verified. Set your hours and fee, then open your calendar.' end;
    v_link := case a.role when 'chef' then '/chef' when 'fruit_and_blend' then '/vendor' when 'rider' then '/rider' else '/dietitian' end;
  elsif p_decision = 'reject' then
    v_status := 'rejected';
    v_title := 'Your application wasn''t approved';
    v_body := v_note;
    v_link := '/apply/' || case a.role when 'fruit_and_blend' then 'fruit-and-blend' else a.role::text end || '/sent';
  else
    v_status := 'more_information_required';
    v_title := 'We need a little more for your application';
    v_body := v_note;
    v_link := '/apply/' || case a.role when 'fruit_and_blend' then 'fruit-and-blend' else a.role::text end;
  end if;

  update public.role_applications
     set status = v_status,
         review_note = v_note,
         details = v_details,
         history = (case when jsonb_typeof(history) = 'array' then history else '[]'::jsonb end) || jsonb_build_array(jsonb_build_object(
           'at', now(), 'by', v_uid, 'decision', p_decision, 'note', v_note, 'checked', to_jsonb(coalesce(p_checked, '{}'))))
   where id = a.id;

  insert into public.notifications (user_id, type, title, body, link) values (a.user_id, 'verification', v_title, v_body, v_link);

  perform private.admin_audit(
    case p_decision when 'approve' then 'application.approved' when 'reject' then 'application.rejected' else 'application.changes_requested' end,
    'role_application', a.id::text,
    jsonb_build_object('reference', a.reference, 'role', a.role, 'applicant', a.full_name, 'note', v_note,
                       'checked', to_jsonb(coalesce(p_checked, '{}'))));
  return v_status::text;
end;
$$;
revoke execute on function public.admin_review_application(uuid, text, text, text[]) from public, anon;
grant execute on function public.admin_review_application(uuid, text, text, text[]) to authenticated;

create or replace function public.admin_review_document(p_document_id uuid, p_approve boolean, p_note text default null)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare
  d public.verification_documents;
  v_note text := nullif(btrim(regexp_replace(left(p_note, 500), '[[:cntrl:]]', ' ', 'g')), '');
  v_status text := case when p_approve then 'approved' else 'rejected' end;
begin
  if not private.is_admin('verification') then raise exception 'not_allowed'; end if;
  select * into d from public.verification_documents where id = p_document_id for update;
  if not found then raise exception 'document_missing'; end if;
  if d.user_id = (select auth.uid()) then raise exception 'cannot_review_own_document'; end if;
  if d.status = v_status then return v_status; end if;
  if d.status <> 'submitted' then raise exception 'not_reviewable'; end if;
  if not p_approve and v_note is null then raise exception 'note_needed'; end if;
  -- The guard_document_review trigger stamps reviewed_by / reviewed_at.
  update public.verification_documents set status = v_status, review_note = v_note where id = d.id;
  -- A renewed dietitian licence moves the listing's licence date.
  if p_approve and d.role = 'dietitian' and d.kind = 'practising_licence' and d.expires_at is not null then
    update public.dietitian_profiles set licence_expiry = d.expires_at where user_id = d.user_id;
    update public.dietitian_credentials c set licence_expiry = d.expires_at, licence_document_path = d.path
      from public.dietitian_profiles p where p.id = c.dietitian_profile_id and p.user_id = d.user_id;
  end if;
  insert into public.notifications (user_id, type, title, body, link) values
    (d.user_id, 'verification',
     case when p_approve then d.label || ' approved' else d.label || ' wasn''t accepted' end,
     case when p_approve then 'Thanks for keeping your documents up to date.' else v_note end,
     case d.role when 'chef' then '/chef/account/documents' when 'fruit_and_blend' then '/vendor/account/documents'
                 when 'dietitian' then '/dietitian/account/documents' else '/rider' end);
  perform private.admin_audit(case when p_approve then 'document.approved' else 'document.rejected' end,
    'verification_document', d.id::text, jsonb_build_object('kind', d.kind, 'role', d.role, 'owner_id', d.user_id, 'note', v_note));
  return v_status;
end;
$$;
revoke execute on function public.admin_review_document(uuid, boolean, text) from public, anon;
grant execute on function public.admin_review_document(uuid, boolean, text) to authenticated;

-- Give either an application id and one of its document paths, or a verification_documents id.
-- Returns the storage path (private-documents bucket) after logging the view.
create or replace function public.admin_document_path(p_application_id uuid default null, p_path text default null, p_document_id uuid default null)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare
  a public.role_applications;
  d public.verification_documents;
  v_path text;
  v_owner uuid;
begin
  if not private.is_admin('verification') then raise exception 'not_allowed'; end if;
  if p_document_id is not null then
    select * into d from public.verification_documents where id = p_document_id;
    if not found then raise exception 'document_missing'; end if;
    v_path := d.path; v_owner := d.user_id;
  else
    select * into a from public.role_applications where id = p_application_id;
    if not found then raise exception 'document_missing'; end if;
    if not exists (select 1 from jsonb_array_elements(case when jsonb_typeof(a.documents) = 'array' then a.documents else '[]'::jsonb end) x
                    where x ->> 'path' = p_path) then
      raise exception 'document_missing';
    end if;
    v_path := p_path; v_owner := a.user_id;
  end if;
  if v_owner = (select auth.uid()) then raise exception 'cannot_review_own_document'; end if;
  perform private.admin_audit('document.viewed',
    case when p_document_id is not null then 'verification_document' else 'role_application' end,
    coalesce(p_document_id, p_application_id)::text, jsonb_build_object('path', v_path, 'owner_id', v_owner));
  return v_path;
end;
$$;
revoke execute on function public.admin_document_path(uuid, text, uuid) from public, anon;
grant execute on function public.admin_document_path(uuid, text, uuid) to authenticated;
