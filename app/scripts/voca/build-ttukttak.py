"""Build a sense-aware, attributed collection without changing dictionary entries."""
from pathlib import Path
import json,re,hashlib,collections,unicodedata,os
ROOT=Path(__file__).resolve().parents[3]
INPUT_ROOT=Path(os.environ.get('VOCA_SOURCE_ROOT',str(ROOT)))
B=INPUT_ROOT/'tmp/ttukttak-voca-20261212'
OUT=ROOT/'app/public/voca'
SOURCE=INPUT_ROOT/'outputs/01a1e35d-dfcc-7cd1-aca0-ffeec67fe23e/hackers-green-vocabulary-20261212/클래스뱅크-초록보카-전체단어장.json'
read=lambda p:json.loads(p.read_text(encoding='utf-8-sig'))
book=read(SOURCE); bank=read(INPUT_ROOT/'tmp/hackers-index-review-20261212/production-current.json')['rows']
byid={r['id']:r for r in bank};norm=lambda s:re.sub(r'[^a-z0-9]','',s.lower())
synsets={};index={};exceptions={}
for ext,pos in [('noun','n'),('verb','v'),('adj','a'),('adv','r')]:
    for line in (B/('data.'+ext)).read_text(encoding='utf-8').splitlines():
        if not line or not line[0].isdigit():continue
        left,gloss=line.split('|',1);t=left.split();count=int(t[3],16)
        words=[re.sub(r'\([a-z]+\)$','',t[4+2*i]).replace('_',' ') for i in range(count)]
        at=4+2*count;ptrs=[]
        for i in range(int(t[at])):
            p=t[at+1+4*i:at+5+4*i]
            if p[0]=='!':ptrs.append((p[1]+('a' if p[2]=='s' else p[2]),int(p[3][:2],16),int(p[3][2:],16)))
        synsets[t[0]+pos]={'pos':pos,'words':words,'gloss':gloss.strip(),'antonyms':ptrs}
    for line in (B/('index.'+ext)).read_text(encoding='utf-8').splitlines():
        if line.startswith(' ') or not line:continue
        t=line.split();at=4+int(t[3])+2
        index[(t[0],pos)]=[offset+pos for offset in t[at:]]
    p=B/(ext+'.exc')
    if p.exists():
        for line in p.read_text().splitlines():
            t=line.split();exceptions[(t[0],pos)]=t[1:]
ipa=dict(line.split('\t',1) for line in (B/'en_US.txt').read_text(encoding='utf-8').splitlines() if '\t' in line)
extra=read(B/'extra-pronunciations.json') if (B/'extra-pronunciations.json').exists() else {}
for w,p in extra.items():
    if p.get('headword_checked') and p['ipa']:ipa[w]=', '.join(p['ipa'])
POS={'명사':'n','동사':'v','형용사':'a','부사':'r'}
def lexical(word,pos):
    key=unicodedata.normalize('NFKD',word).encode('ascii','ignore').decode().lower().replace(' ','_');found=[]
    for p in pos:
        keys=list(dict.fromkeys([key,key.replace('-','_'),*exceptions.get((key,p),[])]))
        for k in keys:
            for sid in index.get((k,p),[]):
                s=synsets[sid];target=next((i+1 for i,w in enumerate(s['words']) if norm(w)==norm(k)),None)
                ants=[]
                for dest,source_i,target_i in s['antonyms']:
                    if source_i not in [0,target] or dest not in synsets:continue
                    ws=synsets[dest]['words'];ants.extend(ws if target_i==0 else ws[target_i-1:target_i])
                found.append({'id':sid,'pos':p,'definition':s['gloss'].split('; "')[0],
                    'synonyms':[w for w in s['words'] if norm(w)!=norm(k)],'antonyms':list(dict.fromkeys(ants))})
    unique={s['id']:s for s in found}
    return list(unique.values())
items=[]
authored={}
for line in (ROOT/'app/scripts/voca/phrase-relations.tsv').read_text(encoding='utf-8').splitlines():
    no,syn,ant=line.split('|');authored[int(no)]=(syn.split(';') if syn else [],ant.split(';') if ant else [])
for r in book['items']:
    word=r['word'];word_ascii=unicodedata.normalize('NFKD',word).encode('ascii','ignore').decode().lower();pos=[v for k,v in POS.items() if k in r['partOfSpeech']]
    senses=lexical(word,pos or (list(POS.values()) if r['partOfSpeech'] in ['표현','숙어'] else []))
    if r['source_no'] in authored:
        syn,ant=authored[r['source_no']]
        senses.insert(0,{'id':'classbank-'+str(r['source_no']),'pos':r['partOfSpeech'],'definition':r['meaning'],
            'synonyms':[w for w in syn if norm(w)!=norm(word)],'antonyms':ant,'source':'classbank'})
    # Every sense keeps its own gloss and POS; never flatten polysemous relations.
    pronunciations=[{'text':word,'ipa':ipa[word_ascii]}] if word_ascii in ipa else []
    if not pronunciations:
        tokens=re.findall(r"[A-Za-z]+(?:'[A-Za-z]+)?",word_ascii)
        pronunciations=[{'text':w,'ipa':ipa.get(w)} for w in tokens]
    original=byid.get(r['id'],{});level=original.get('level') if original.get('origin')=='moe' else None
    band='foundation' if level and level<=4 else 'middle' if level==5 else 'high' if level==6 else 'extension'
    items.append({'no':r['source_no'],'id':r['id'],'word':word,'meaning':r['meaning'],'pos':r['partOfSpeech'],
        'example':r['example'],'imageUrl':r['image_url'],'band':band,
        'pronunciations':pronunciations,'pronunciationKind':'entry' if word_ascii in ipa else 'components',
        'senses':senses,'lexicalStatus':'available' if senses else 'not_in_source',
        'pronunciationStatus':'available' if pronunciations and all(p['ipa'] for p in pronunciations) else 'partial'})
assert len(items)==4110 and len({r['no'] for r in items})==4110
assert all(r[k] for r in items for k in ['id','word','meaning','pos','example'])
payload={'id':'ttukttak-voca','title':'뚝딱 보카','version':'2026-12-12-v1','items':items,
    'sources':[{'name':'Classbank','url':'/voca','use':'한국어 대표 뜻·예문과 표현별 가까운 말·문맥상 반대 표현'},
        {'name':'Princeton WordNet 3.0','url':'https://wordnet.princeton.edu/','use':'뜻별 영어 풀이·유의어·직접 반의어'},
        {'name':'IPA Dictionary / CMUdict','url':'https://github.com/open-dict-data/ipa-dict','use':'미국식 발음 기호'},
        {'name':'Cambridge Dictionary','url':'https://dictionary.cambridge.org/','use':'미수록 표제어의 미국식 발음 기호 대조'}],
    'notes':['한국어 대표 뜻·자체 예문과 영어 사전의 모든 뜻이 일치하는 것은 아닙니다. 유의어·반의어는 각각의 영어 풀이와 품사를 함께 확인하세요.',
        '교육과정 구분은 기존 사전에서 교육부 어휘로 확인된 항목에만 적용했습니다. 확장 어휘는 학년별 필수·빈출 순위가 아닙니다.',
        '구·표현은 낱말별 발음 기호를 표시하며 문장 전체 강세·연음의 전사로 해석하지 않습니다. 음성은 기기 합성 음성입니다.']}
OUT.mkdir(exist_ok=True,parents=True)
data=json.dumps(payload,ensure_ascii=False,separators=(',',':'));(OUT/'ttukttak-v1.json').write_text(data,encoding='utf-8')
license_text=[re.sub(r'^\s+\d+\s?','',line).rstrip() for line in (B/'data.noun').read_text().splitlines()[:29]]
(OUT/'LICENSES.txt').write_text('Princeton WordNet 3.0\n'+ '\n'.join(license_text)+'\n\nIPA Dictionary\n'+(B/'ipa-LICENSE').read_text()+'\nCMUdict\n'+(B/'cmu-LICENSE').read_text(),encoding='utf-8')
audit={'count':len(items),'bands':dict(collections.Counter(r['band'] for r in items)),
    'lexical_available':sum(bool(r['senses']) for r in items),'ipa_complete':sum(r['pronunciationStatus']=='available' for r in items),
    'direct_antonym_entries':sum(any(s['antonyms'] for s in r['senses']) for r in items),'sha256':hashlib.sha256(data.encode()).hexdigest()}
(B/'content-audit.json').write_text(json.dumps(audit,indent=2),encoding='utf-8');print(audit)
