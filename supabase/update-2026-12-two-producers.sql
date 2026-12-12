-- SCENEDROME Hub · update: a project has two producers (Post producer and Creative producer) with the same rights.
-- The Post producer stays in projects.producer; the Creative producer is projects.data->>'cproducer'.
-- Rewrites the live definitions in place, and stops without changing anything if one of them no longer matches.
-- Run once; safe to run again.
do $$
declare r record; src text; def text;
begin
  for r in select * from (values
    ('produces',            'p.producer = auth.uid()::text',   'auth.uid()::text in (p.producer, p.data->>''cproducer'')'),
    ('edits_project',       'p.producer = auth.uid()::text',   'auth.uid()::text in (p.producer, p.data->>''cproducer'')'),
    ('media_mgr',           'p.producer = auth.uid()::text',   'auth.uid()::text in (p.producer, p.data->>''cproducer'')'),
    ('deal_sees',           'p.producer = u.uid',              'u.uid in (p.producer, p.data->>''cproducer'')'),
    ('hub_deal_ok',         'p.producer = u.uid',              'u.uid in (p.producer, p.data->>''cproducer'')'),
    ('hub_guard_project',   'coalesce(old.producer = me, false)', 'coalesce(me in (old.producer, old.data->>''cproducer''), false)'),
    ('hub_guard_project',   'array[''producer'',''roles''',    'array[''producer'',''cproducer'',''roles'''),
    ('hub_notify_templates','You''''re now the producer on',   'You''''re now the (post |creative )?producer on')
  ) as v(fn, old, new)
  loop
    select pg_get_functiondef(oid) into def from pg_proc where pronamespace = 'public'::regnamespace and proname = r.fn;
    if def is null then raise exception 'function % is missing', r.fn; end if;
    continue when position(r.new in def) > 0;
    src := replace(def, r.old, r.new);
    if src = def then raise exception '% changed since this update was written', r.fn; end if;
    execute src;
  end loop;
end $$;
