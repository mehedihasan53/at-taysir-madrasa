-- Run only in a disposable staging database. Deliberate temporary grants are rolled back.
begin;
do $$ declare h jsonb; begin
 h:=public.madrasa_release_health();
 if h->>'schema_version'<>'6.2' or not coalesce((h->>'private_tables')::boolean,false) or not coalesce((h->>'private_views')::boolean,false) or not coalesce((h->>'private_rpcs')::boolean,false) or not coalesce((h->>'ledger_protected')::boolean,false) or not coalesce((h->>'private_photos')::boolean,false) then raise exception 'Release security checks failed';end if;
 -- Never grant permissions in a production database. This transaction is for isolated testing only.
 execute 'grant select on public.finance_invoice_balances to anon';
 if (public.madrasa_release_health()->>'private_views')::boolean then raise exception 'Exposed view was not detected';end if;
 execute 'revoke select on public.finance_invoice_balances from anon';
 execute 'grant execute on function public.open_madrasa_session(text,text) to authenticated';
 if (public.madrasa_release_health()->>'private_rpcs')::boolean then raise exception 'Exposed RPC was not detected';end if;
 execute 'revoke execute on function public.open_madrasa_session(text,text) from authenticated';
 execute 'alter table public.auth_sessions disable row level security';
 if (public.madrasa_release_health()->>'private_tables')::boolean then raise exception 'Disabled RLS was not detected';end if;
 execute 'alter table public.auth_sessions enable row level security';
 raise notice 'Release security checks passed';
end $$;
rollback;
