"""Assemble the Supabase baseline migration from database/ddl (the spine).
Re-run after DDL changes: python3 supabase/assemble-migration.py
Output: supabase/migrations/20261231200000_kata_baseline.sql
Order: extensions/schemas -> tables (config, content, tracking, user_data,
catalog, ai, staging) -> staging procedures -> views -> RLS policies ->
storage bucket. FK order errors surface on `supabase db reset`."""
import glob, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DDL = os.path.join(ROOT, 'database', 'ddl')
OUT = os.path.join(ROOT, 'supabase', 'migrations', '20261231200000_kata_baseline.sql')

parts = ["""-- Kata baseline schema — GENERATED from database/ddl (source of truth).
-- Regenerate: python3 supabase/assemble-migration.py
-- Durations are `interval` (DR-12 consolidation); app records keep
-- integer seconds and convert at the sync boundary.

create extension if not exists pgcrypto with schema extensions;
create extension if not exists "uuid-ossp" with schema extensions;
create extension if not exists vector with schema extensions;

create schema if not exists config;
create schema if not exists content;
create schema if not exists tracking;
create schema if not exists catalog;
create schema if not exists user_data;
create schema if not exists ai;
create schema if not exists staging;
"""]

import re

def table_sort(files):
    # (schema, table) -> file; deps from `references <name>` (unqualified
    # resolves in the file's own schema via its search_path).
    nodes = {}
    for f in files:
        text = open(f).read()
        schema = re.search(r'set search_path to ([\w, ]+)', text)
        own = schema.group(1).split(',')[0].strip() if schema else ''
        m = re.search(r'create table if not exists (?:(\w+)\.)?(\w+)', text)
        if not m:
            continue
        nodes[(m.group(1) or own, m.group(2))] = (f, text)
    deps = {}
    for key, (f, text) in nodes.items():
        ds = set()
        for ref in re.findall(r'references\s+(?:(\w+)\.)?(\w+)', text):
            dep = (ref[0] or key[0], ref[1])
            if dep != key and dep in nodes:
                ds.add(dep)
        deps[key] = ds
    order, done, remaining = [], set(), dict(deps)
    while remaining:
        ready = sorted(k for k, ds in remaining.items() if ds <= done)
        if not ready:
            raise SystemExit(f'FK cycle among: {sorted(remaining)}')
        for k in ready:
            order.append(nodes[k][0])
            done.add(k)
            del remaining[k]
    return order

schema_order = ['config', 'content', 'tracking', 'user_data', 'catalog', 'ai', 'staging']
count = 0
table_files = []
for schema in schema_order:
    table_files += sorted(glob.glob(os.path.join(DDL, 'table', schema, '*.ddl')))
for f in table_sort(table_files):
    rel = os.path.relpath(f, os.path.join(DDL, 'table'))
    parts.append(f"\n-- ===== table/{rel} =====\n")
    parts.append(open(f).read())
    count += 1
for f in sorted(glob.glob(os.path.join(DDL, 'procedure', '**', '*.ddl'), recursive=True)):
    parts.append(f"\n-- ===== procedure/{os.path.relpath(f, os.path.join(DDL, 'procedure'))} =====\n")
    parts.append(open(f).read())
    count += 1
for f in sorted(glob.glob(os.path.join(DDL, 'view', '**', '*.ddl'), recursive=True)):
    parts.append(f"\n-- ===== view/{os.path.relpath(f, os.path.join(DDL, 'view'))} =====\n")
    parts.append(open(f).read())
    count += 1
for schema in ['config', 'content', 'tracking', 'user_data']:
    for f in sorted(glob.glob(os.path.join(ROOT, 'database', 'policies', schema, '*.sql'))):
        parts.append(f"\n-- ===== policies/{schema}/{os.path.basename(f)} =====\n")
        parts.append(open(f).read())
        count += 1

parts.append("""
-- ===== storage: chibi/anim assets (pulled on first use, cached) =====
insert into storage.buckets (id, name, public)
values ('chibi-assets', 'chibi-assets', true)
on conflict (id) do nothing;

create policy "chibi-assets public read"
on storage.objects for select
to public
using (bucket_id = 'chibi-assets');
""")

os.makedirs(os.path.dirname(OUT), exist_ok=True)
open(OUT, 'w').write('\n'.join(parts))
print(f'wrote {OUT} from {count} DDL/policy files')
