-- Riders create their own status row but cannot set which delivery they are on.
revoke insert on public.rider_status from authenticated;
grant insert (availability, vehicle_type, lat, lng, location_updated_at) on public.rider_status to authenticated;
