from pathlib import Path
from urllib.request import urlopen,Request
from urllib.parse import quote
from concurrent.futures import ThreadPoolExecutor,as_completed
import json,re,html,unicodedata,time
from ipa_html import extract_ipa
root=Path(__file__).resolve().parents[3];b=root/'tmp/ttukttak-voca-20261212'
book=json.loads((root/'app/public/voca/ttukttak-v1.json').read_text(encoding='utf-8'))
missing=sorted({p['text'] for r in book['items'] for p in r['pronunciations'] if not p['ipa']})
path=b/'extra-pronunciations.json';existing=json.loads(path.read_text(encoding='utf-8')) if path.exists() else {}
def check(word):
 if word in existing and existing[word].get('parser')=='balanced-v1':return word,existing[word]
 url='https://dictionary.cambridge.org/dictionary/english/'+quote(word)
 try:
  time.sleep(.3)
  with urlopen(Request(url,headers={'User-Agent':'Mozilla/5.0'}),timeout=18) as r:body=r.read().decode('utf-8')
  headings=list(re.finditer(r'<span class="(?:hw dhw|headword[^"\n]*)"[^>]*>(.*?)</span>',body,re.S))
  candidates=[]
  for i,m in enumerate(headings):
   name=html.unescape(re.sub('<[^>]+>','',m.group(1))).strip()
   if name.lower()!=word.lower():continue
   end=headings[i+1].start() if i+1<len(headings) else m.end()+12000
   section=body[m.end():end];us=section.find('us dpron-i')
   if us<0:continue
   ipa=extract_ipa(section[us:us+3500])
   if ipa:
    text=ipa
    candidates.append('/'+text.strip('/')+'/')
  return word,{'ipa':list(dict.fromkeys(candidates)),'source':url,'headword_checked':bool(candidates),'parser':'balanced-v1'}
 except Exception as e:return word,{'ipa':[],'source':url,'error':type(e).__name__}
with ThreadPoolExecutor(max_workers=4) as pool:
 for future in as_completed([pool.submit(check,w) for w in missing]):
  word,result=future.result();existing[word]=result
  path.write_text(json.dumps(existing,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps({'requested':len(missing),'verified':sum(bool(x['ipa']) for x in existing.values()),'unavailable':[w for w,x in existing.items() if not x['ipa']]},ensure_ascii=False))
