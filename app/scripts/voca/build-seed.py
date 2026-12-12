from pathlib import Path
import json,hashlib,os
root=Path(__file__).resolve().parents[3];source_root=Path(os.environ.get('VOCA_SOURCE_ROOT',str(root)));b=source_root/'tmp/ttukttak-voca-20261212'
book=json.loads((root/'app/public/voca/ttukttak-v1.json').read_text(encoding='utf-8'))
q=lambda s:"'"+s.replace("'","''")+"'"
body=['BEGIN;',"INSERT INTO public.voca_books(id,title,version) VALUES('ttukttak-voca','뚝딱 보카',"+q(book['version'])+") ON CONFLICT(id) DO UPDATE SET title=excluded.title,version=excluded.version;",'CREATE TEMP TABLE _voca_expected(book text,version text,no int,card jsonb) ON COMMIT DROP;']
for start in range(0,len(book['items']),300):
 rows=book['items'][start:start+300]
 body.append('INSERT INTO _voca_expected(book,version,no,card) VALUES\n'+',\n'.join("('ttukttak-voca',"+q(book['version'])+','+str(r['no'])+','+q(json.dumps(r,ensure_ascii=False,separators=(',',':')))+"::jsonb)" for r in rows)+';')
body.append("DO $guard$ BEGIN IF EXISTS(SELECT 1 FROM _voca_expected x JOIN public.voca_entries e USING(book,version,no) WHERE x.card IS DISTINCT FROM e.card) THEN RAISE EXCEPTION 'Immutable collection version differs'; END IF; END $guard$;")
body.append('INSERT INTO public.voca_entries SELECT * FROM _voca_expected ON CONFLICT(book,version,no) DO NOTHING;')
manifest=json.loads((source_root/'outputs/01a1e35d-dfcc-7cd1-aca0-ffeec67fe23e/hackers-green-vocabulary-20261212/registration-manifest.json').read_text(encoding='utf-8'))
ids=','.join(q(r['id']) for r in manifest['rows'])
body.append("LOCK TABLE public.word_bank IN SHARE ROW EXCLUSIVE MODE;\nDO $rename$ BEGIN IF (SELECT count(*) FROM public.word_bank WHERE id IN ("+ids+") AND origin='classbank' AND subcategory IN ('초록 보카 색인','뚝딱 보카'))<>2503 THEN RAISE EXCEPTION 'Unexpected dictionary entries for book rename'; END IF; END $rename$;\nUPDATE public.word_bank SET subcategory='뚝딱 보카' WHERE id IN ("+ids+") AND origin='classbank' AND subcategory='초록 보카 색인';")
body.append("DO $check$ BEGIN IF (SELECT count(*) FROM public.voca_entries WHERE book='ttukttak-voca' AND version="+q(book['version'])+")<>4110 THEN RAISE EXCEPTION 'Wrong collection size'; END IF; END $check$;\nCOMMIT;")
(b/'143-ttukttak-seed.sql').write_text('\n'.join(body),encoding='utf-8')
parts=b/'seed-parts';parts.mkdir(exist_ok=True)
init="INSERT INTO public.voca_books(id,title,version) VALUES('ttukttak-voca','뚝딱 보카','pending:"+book['version']+"') ON CONFLICT(id) DO NOTHING;"
chunks=[x for x in body if x.startswith('INSERT INTO _voca_expected')]
guard=next(x for x in body if x.startswith('DO $guard$'))
insert=next(x for x in body if x.startswith('INSERT INTO public.voca_entries SELECT'))
for i,chunk in enumerate(chunks,1):
 (parts/f'{i:02}-entries.sql').write_text('\n'.join(['BEGIN;',init,body[2],chunk,guard,insert,'COMMIT;']),encoding='utf-8')
final=['BEGIN;',body[-1].replace('COMMIT;',''),body[-2],"UPDATE public.voca_books SET title='뚝딱 보카',version="+q(book['version'])+" WHERE id='ttukttak-voca';", "NOTIFY pgrst, 'reload schema';",'COMMIT;']
(parts/f'{len(chunks)+1:02}-activate.sql').write_text('\n'.join(final),encoding='utf-8')
assert max(p.stat().st_size for p in parts.glob('*.sql'))<700000
print({'entries':len(book['items']),'sql_bytes':(b/'143-ttukttak-seed.sql').stat().st_size})
