-- Browsers register for Web Push with an address to post to and two keys to
-- encrypt with. Both come from the person's browser, so they are checked
-- before they are stored: the dispatcher will post to that address.

create or replace function public.register_push_token(
  p_platform text,
  p_token text,
  p_web_keys jsonb default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.assert_onboarded();
  if p_platform is null or p_platform not in ('android', 'ios', 'web') then
    raise exception 'Unknown kind of device.';
  end if;
  if coalesce(p_token, '') = '' or char_length(p_token) > 4096 then
    raise exception 'That device cannot receive notifications.';
  end if;

  if p_platform = 'web' then
    -- A push service address, and the browser's public key and secret in
    -- URL-safe base64. The dispatcher also checks which service it is.
    if p_token !~ '^https://[^/\s]+/\S*$'
      or jsonb_typeof(p_web_keys -> 'p256dh') is distinct from 'string'
      or jsonb_typeof(p_web_keys -> 'auth') is distinct from 'string'
      or (p_web_keys ->> 'p256dh') !~ '^[A-Za-z0-9_-]{80,100}=*$'
      or (p_web_keys ->> 'auth') !~ '^[A-Za-z0-9_-]{16,32}=*$'
    then
      raise exception 'That browser cannot receive notifications.';
    end if;
    p_web_keys := jsonb_build_object(
      'p256dh', p_web_keys ->> 'p256dh',
      'auth', p_web_keys ->> 'auth'
    );
  else
    p_web_keys := null;
  end if;

  insert into public.push_tokens (user_id, platform, token, web_keys)
  values ((select auth.uid()), p_platform, p_token, p_web_keys)
  on conflict (token) do update
  set
    user_id = excluded.user_id,
    platform = excluded.platform,
    web_keys = excluded.web_keys,
    last_seen_at = now();
end;
$$;

revoke execute on function public.register_push_token(text, text, jsonb) from public, anon;
grant execute on function public.register_push_token(text, text, jsonb) to authenticated;
