-- Fixes from the Supabase security advisor after the first deploy.

-- Pin search_path like the other helpers.
alter function public.can_access_property(uuid) set search_path = '';
alter function public.can_edit_beo(uuid) set search_path = '';
alter function public.can_see_commercial(uuid) set search_path = '';

-- Left as reported, on purpose:
--   beo_number_counters has RLS on and no policy: only issue_beo (security definer) touches it.
--   has_org_role / has_property_role / in_departments are security definer and executable by
--   authenticated: RLS policies call them as the signed-in user, and they only answer about that user.
--   create_organization, issue_beo, revise_beo, approve_beo, acknowledge_beo are the app's RPC
--   surface; each checks auth.uid() and property access itself.
