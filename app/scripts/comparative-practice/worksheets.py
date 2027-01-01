"""Rebuild the four printable sheets from the grammar reference. Run from app/ with ReportLab."""
import json
from pathlib import Path
import os
from reportlab.pdfbase import pdfmetrics as fonts
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.pagesizes import A4
from reportlab.lib.colors import HexColor

source = json.loads(Path('src/components/grammar/practice/irregular.json').read_text('utf8'))
out = Path('public/grammar-practice')
out.mkdir(parents=True, exist_ok=True)
for font, path in [('R', 'malgun'), ('B', 'malgunbd')]:
    fonts.registerFont(TTFont(font, os.environ.get('KOREAN_FONT_' + font, 'C:/Windows/Fonts/'+path+'.ttf')))
ink, teal, gray, pale, navy = '#133442','#006A5D','#506575','#EAF5F1','#173955'
W,H = A4

def box(x,y,w,h,color,r=6):
    c.setFillColor(HexColor(color))
    c.roundRect(x,H-y-h,w,h,r,fill=1,stroke=0)

def label(x,y,s,size=11,color=ink,bold=False,limit=509):
    face='B' if bold else 'R'
    size=min(size,limit*size/max(1,fonts.stringWidth(s,face,size)))
    assert x+fonts.stringWidth(s,face,size)<W-28 and size>=8, (s,size)
    c.setFont(face,size)
    c.setFillColor(HexColor(color))
    c.drawString(x,H-y,s)

def line(x,y,w):
    c.setStrokeColor(HexColor('#A0B7BC'))
    c.setLineWidth(.6)
    c.line(x,H-y,x+w,H-y)

def header(title,sub,page,count):
    label(40,44,'CLASSBANK    /    ENGLISH GRAMMAR     ·     '+('교사용 정답' if key else '학생용 워크시트'),10,teal,True)
    label(457,44,f'{page:02}    /    {count:02}',11,gray,True)
    label(40,84,title,22,navy,True)
    label(40,111,sub,10.5,gray)
    label(40,140,'반                          이름                                         날짜                          다시 볼 번호',10,gray)
    line(40,150,515)
    label(40,807,'클래스뱅크     /     '+('슬래시로 구분한 형태는 제시한 뜻에 맞게 인정해 주세요.' if key else '헷갈린 번호에 동그라미를 하고, 하루 뒤 정답을 가리고 다시 써 보세요.'),9,gray)
    label(503,807,str(page).zfill(2),10,teal,True)

def table(headers,widths,rows,start,dy):
    box(40,166,515,29,navy)
    for x,w,t in zip([40+sum(widths[:i]) for i in range(4)],widths,headers):
        label(x+9,185,t,10,'#FFFFFF',True,w-14)
    for i,row in enumerate(rows):
        y=195+i*dy
        if i%2==0: box(40,y,515,dy,'#F4F7F9',0)
        label(45,y+dy*.61,str(start+i),9,gray)
        for j,word in enumerate(row):
            x=40+sum(widths[:j])
            if j>1 and not key: line(x+8,y+dy*.73,widths[j]-18)
            else: label(x+(28 if j==0 else 9),y+dy*.61,word,11,teal if j>1 else ink,j!=1,widths[j]-(33 if j==0 else 16))

def exercise(y,i,s,a):
    label(46,y,str(i)+'.  '+s,11,ink,False,382)
    if key: label(435,y,a,10.5,teal,True,112)
    else: line(435,y+3,109)

def tip(y,notes):
    box(40,y,515,14+len(notes)*19,pale)
    for i,t in enumerate(notes): label(51,y+19+i*19,t,10,teal,True,493)

verbs=source['verbs']
assert len(set(v[0] for v in verbs))==len(verbs)==216
assert len(source['cmp'])==20
for key in [False, True]:
    suffix='-key' if key else ''
    for kind in ['cmp','verbs']:
        c=Canvas(str(out/(kind+suffix+'.pdf')),pagesize=A4,invariant=1)
        c.setTitle(('불규칙 비교급과 최상급' if kind=='cmp' else '불규칙 동사 180') + (' 정답' if key else ' 워크시트'))
        notes=source['notes'][kind]
        if kind=='cmp':
            for n in range(2):
                rows=source['cmp'][n*10:n*10+10]
                header(['비교급과 최상급   /   불규칙 변화','비교급과 최상급   /   뜻과 쓰임 구별'][n],
                       ['같은 말도 뜻을 확인하세요. 더 ~한 말과 가장 ~한 말을 차례대로 써 보세요.','거리와 가족 표현, 규칙 변화도 섞여 있어요. 가족은 e로 시작하는 형태를 써 보세요.'][n],n+1,2)
                table(['      원급','뜻과 상황','비교급','최상급'],[99,124,142,150],[r[:4] for r in rows],n*10+1,32)
                label(40,544,'상황에 맞게 빈칸을 채워 보세요.',13,navy,True)
                questions=[
                    [('오늘은 더 잘 불러요. I sing ____ than before.', 'better'),
                     ('가장 나쁜 결과예요. This is the ____ result of all.', 'worst'),
                     ('설탕이 더 적어요. This tea has ____ sugar than that one.', 'less'),
                     ('실제로 더 멀리 갔어요. We went ____ than Sam.', 'farther/further'),
                     ('의자가 가장 많아요. This room has the ____ chairs.', 'most')],
                    [('새것보다 더 오래됐어요. This bag is ____ than the new one.', 'older'),
                     ('far를 바꿔 추가 정보를 물어요. Can I get ____ information?', 'further'),
                     ('few를 바꿔 실수가 더 적다고 말해요. I made ____ mistakes than last time.', 'fewer'),
                     ('가장 가까운 역이에요. This is the ____ station.', 'nearest'),
                     ('최신 소식이에요. This is the ____ news.', 'latest')]]
                for i,(s,a) in enumerate(questions[n]): exercise(576+i*30,i+1,s,a)
                tip(719,(notes[:3] if not n else notes[3:]) if key else
                    ['빈칸에 쓴 말에 밑줄을 긋고, 수를 세는지 양을 재는지 말해 보세요.' if not n else
                     '가족을 소개하는 말과 두 사람의 나이를 비교하는 말을 각각 소리 내어 읽어 보세요.'])
                c.showPage()
        else:
            for n in range(len(verbs)//12):
                rows=verbs[n*12:(n+1)*12]
                header('불규칙 동사   /   '+('확장 ' if n>=15 else '')+str(n+1)+'회','뜻을 읽고 과거형과 과거분사를 써 보세요. 두 가지가 가능하면 하나만 써도 돼요.',n+1,len(verbs)//12)
                table(['      동사원형','뜻','과거형','과거분사'],[132,117,131,135],rows,n*12+1,30)
                label(40,587,'문장에서 골라 쓰기    /    괄호 안 동사를 바꿔 보세요.',13,navy,True)
                # Each page stands alone. Both contextual items use this page's words.
                tasks=[
                    ('Yesterday I ____ a pie. (cut)','I have ____ my keys here. (put)'),
                    ('We ____ home last night. (come)','The dog has ____ away. (run)'),
                    ('I ____ the bus yesterday. (catch)','We have ____ a tent. (build)'),
                    ('She ____ the spoon on the table yesterday. (lay)','I have ____ the key. (find)'),
                    ('We ____ at school yesterday. (meet)','I have ____ the letter. (send)'),
                    ('She ____ us math last year. (teach)','We have ____ the game. (win)'),
                    ('The wheel ____ fast yesterday. (spin)','A bee has ____ my hand. (sting)'),
                    ('I ____ my name yesterday. (spell)','I have ____ three songs. (learn)'),
                    ('I ____ yesterday morning. (oversleep)','They have ____ the bridge. (rebuild)'),
                    ('The race ____ yesterday. (begin)','I have ____ a map. (draw)'),
                    ('We ____ there last week. (go)','The lake has ____. (freeze)'),
                    ('I ____ on the sofa last night. (lie, 눕다)','The sun has already ____. (rise)'),
                    ('Last year I ____ a song. (write)','I have ____ a picture. (take)'),
                    ('My sweater ____ yesterday. (shrink)','I have ____ him for his twin. (mistake)'),
                    ('She ____ the test last week. (retake)','I have ____ the last page. (rewrite)'),
                    ('The tree ____ its leaves last fall. (shed)','I have ____ the beads on a cord. (string)'),
                    ('She ____ into the pool yesterday. (dive)','We have ____ the lawn. (mow)'),
                    ('I ____ the email yesterday. (resend)','She has ____ the note. (handwrite)')]
                for i,s in enumerate(tasks[n]):
                    base=s.split('(')[1].split(',')[0].rstrip(')')
                    entry=next(r for r in rows if r[0]==base)
                    exercise(619+i*33,i+1,s,entry[2+i])
                row=next(r for r in rows[4:] if all('('+r[0] not in s for s in tasks[n]))
                exercise(685,3,'위 표 '+str(n*12+rows.index(row)+1)+'번 동사를 have 뒤에 쓰면?  have ____',row[3])
                tip(721,['yesterday처럼 끝난 때는 과거형, have나 has로 완료를 말하면 과거분사를 찾아요.',['read의 과거와 과거분사는 원형과 철자가 같지만 레드로 읽어요.',
                       'come은 왔다면 came, 와 있다면 has come처럼 써요.',
                       'beat의 과거형은 beat이고 과거분사는 beaten이에요.',
                       notes[2],notes[5],'teach와 tell은 각각 taught와 told로 바뀌어요.',
                       'spin의 과거형은 spun, sting의 과거형은 stung이에요.',
                       'learn과 spell은 끝에 -t를 쓰거나 -ed를 붙일 수 있어요.',
                       'rebuild는 build처럼, retell은 tell처럼 바뀌어요.',
                       notes[3],'fell은 fall의 과거형, flown은 fly의 과거분사예요.',
                       notes[2],'wear는 wore, worn으로 바뀌고 tear는 tore, torn으로 바뀌어요.',
                       'mistake는 take처럼 과거형과 과거분사가 달라요.',
                       'redo는 do, rewrite는 write의 변화를 따라가요.',
                       'shed는 세 칸이 같고 string은 뒤의 두 칸이 같아요.',
                       'dive의 과거형은 dived와 dove를 모두 써요. 과거분사는 dived예요.',
                       'misread의 read도 과거와 과거분사일 때 레드로 읽어요.'][n] if key else '완성한 문장을 읽고 과거형을 쓴 곳과 과거분사를 쓴 곳에 서로 다른 표시를 해 보세요.'])
                c.showPage()
        c.save()
