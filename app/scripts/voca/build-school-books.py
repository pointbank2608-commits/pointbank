from pathlib import Path
from zipfile import ZipFile
from xml.etree import ElementTree as E
import json,re,collections,os
ROOT=Path(__file__).resolve().parents[3];INPUT_ROOT=Path(os.environ.get('VOCA_SOURCE_ROOT',str(ROOT)));B=INPUT_ROOT/'tmp/ttukttak-voca-20261212'
read=lambda p:json.loads(p.read_text(encoding='utf-8-sig'))
bank=read(B/'production-bank.json')['rows'];book=read(ROOT/'app/public/voca/ttukttak-v1.json')
norm=lambda s:re.sub('[^a-z0-9]','',s.lower())
aliases={'advertize':'advertise','catalogue':'catalog','defence':'defense','disk':'disc','especial':'especially','technic':'technique','towards':'toward','aggress':'aggressive','artifice':'artificial','avail':'available','datum':'data','destine':'destination','destruct':'destruction','analyse':'analyze','err':'error','evitable':'inevitable','illude':'illusion','opportune':'opportunity','opt':'option','negate':'negative','oversea':'overseas','fibre':'fiber','flavour':'flavor','harbour':'harbor','enquire':'inquire','posit':'position','sculpt':'sculpture','sophisticate':'sophisticated','suffice':'sufficient','transact':'transaction','rumour':'rumor','upwards':'upward','utilise':'utilize','environ':'environment'}
index={}
aliases['doughnut']='donut'
for r in sorted(bank,key=lambda r:(r['sense_number'],not bool(r['image_url']),r['sort_order'])):index.setdefault(norm(r['word']),r)
with ZipFile(B/'middle-curriculum.docx') as z:
 t=E.fromstring(z.read('word/document.xml'));ns={'w':'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}
 paragraphs=[''.join(x.text or '' for x in p.findall('.//w:t',ns)).strip() for p in t.findall('.//w:p',ns)]
lists={1:[],2:[],0:[]};missing=[]
for line in paragraphs:
 if not re.match(r'^(?:[a-z][a-z/-]*|I)(?:\*|\s|$)',line):continue
 head=line.split('(')[0].strip();grade=2 if '**' in head else 1 if '*' in head else 0
 variants=[v.strip().replace('*','') for v in head.split('/')]
 keys=list(dict.fromkeys([*variants,*[aliases.get(v,v) for v in variants]]))
 entry=next((index[norm(w)] for w in keys if norm(w) in index),None)
 record={'headword':head.replace('*',''),'variants':variants,'id':entry['id'] if entry else None,'word':entry['word'] if entry else variants[0]}
 lists[grade].append(record)
 if not entry:missing.append({'grade':grade,**record})
assert [len(lists[g]) for g in [1,2,0]]==[800,1200,1000]
output={'source':{'title':'2022 개정 영어과 교육과정 기본 어휘','url':'https://www.epik.go.kr/web/epik/epk/resources/848','checked':'2026-12-12','note':'초등 권장 800개, 중학교·고교 공통과목 권장 1200개, 그 외 과목 권장 1000개. 출현 빈도 순위가 아닌 교육과정 단어군 목록입니다.'},'elementary':lists[1],'middle':lists[2],'high':lists[0]}
(B/'school-membership-draft.json').write_text(json.dumps(output,ensure_ascii=False,indent=2),encoding='utf-8')
(B/'school-membership-missing.json').write_text(json.dumps(missing,ensure_ascii=False,indent=2),encoding='utf-8')
assert not missing,missing
ids={k:[r['id'] for r in output[k]] for k in ['elementary','middle','high']};ids['ttukttak']=[r['id'] for r in book['items']]
assert all(len(v)==len(set(v)) for v in ids.values())
module="// Official 2022 word families; checked against EPIK on 2026-12-12.\nexport const SCHOOL_WORD_BOOK_IDS: Record<'elementary'|'middle'|'high'|'ttukttak',readonly string[]> = "+json.dumps(ids,ensure_ascii=False,separators=(',',':'))+';\n'
(ROOT/'app/src/data/schoolWordBookIds.ts').write_text(module,encoding='utf-8')
print({'dictionary_rows':len(bank),'counts':{str(k):len(v) for k,v in lists.items()},'missing':missing})
