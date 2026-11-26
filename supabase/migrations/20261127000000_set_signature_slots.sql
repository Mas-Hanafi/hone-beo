-- Replaces a property's signature slots in one transaction, so the settings screen can reorder,
-- add and remove slots in a single save. Security invoker: the signature_slots RLS policies decide
-- (owner or property admin only), and the table's checks enforce Sales first and at most 6.
create function public.set_signature_slots(p_property uuid, p_slots jsonb)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  v_org uuid;
begin
  if not public.has_property_role(p_property, '{owner,property_admin}') then
    raise exception 'only an owner or property admin can change signature slots' using errcode = '42501';
  end if;
  if jsonb_typeof(p_slots) <> 'array' or jsonb_array_length(p_slots) not between 1 and 6 then
    raise exception 'between 1 and 6 signature slots are required' using errcode = '23514';
  end if;
  select organization_id into v_org from public.properties where id = p_property;
  delete from public.signature_slots where property_id = p_property;
  insert into public.signature_slots (organization_id, property_id, position, label, role, department_id)
  select v_org, p_property, s.ord::integer, trim(s.value ->> 'label'), (s.value ->> 'role')::public.member_role,
         nullif(s.value ->> 'department_id', '')::uuid
  from jsonb_array_elements(p_slots) with ordinality as s (value, ord);
end $$;

revoke execute on function public.set_signature_slots(uuid, jsonb) from public, anon;
