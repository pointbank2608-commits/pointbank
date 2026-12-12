from pathlib import Path
from urllib.request import urlopen,Request
from urllib.parse import quote
from concurrent.futures import ThreadPoolExecutor,as_completed
import json,re,html,time
from ipa_html import extract_ipa
root=Path(__file__).resolve().parents[3];b=root/'tmp/ttukttak-voca-20261212';p=b/'extra-pronunciations.json';data=json.loads(p.read_text(encoding='utf-8'))
def check(word):
 url='https://dictionary.cambridge.org/us/pronunciation/english/'+quote(word)
 try:
  time.sleep(.3)
  with urlopen(Request(url,headers={'User-Agent':'Mozilla/5.0'}),timeout=15) as r:s=r.read().decode()
  title=re.search(r'<title>(.*?)</title>',s,re.S)
  if not title or word.lower() not in html.unescape(title.group(1)).lower():return word,None
  us=s.find('data-pron-region="US"');m=extract_ipa(s[us:us+4000]) if us>=0 else None
  if not m:return word,None
  ipa=m
  return word,{'ipa':['/'+ipa.strip('/')+'/'],'source':url,'headword_checked':True,'parser':'balanced-v1'}
 except:return word,None
with ThreadPoolExecutor(max_workers=3) as pool:
 for f in as_completed([pool.submit(check,w) for w,d in data.items() if not d['ipa'] and w!='clich']):
  w,d=f.result()
  if d:data[w]=d;p.write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf-8')
print({'verified':sum(bool(d['ipa']) for d in data.values()),'remaining':[w for w,d in data.items() if not d['ipa']]})
