export const types = ['개념 이해','형태 연습','문장 완성','문장 배열','오류 고치기','직접 영작','문법 비교','시험 대비']
export const levels = ['기초','기본','실전','심화']
const bank = []
function add(level, title, stem, mode, answer, why, extra={}) {
  const id=bank.length+1
  bank.push({id, type:types[Math.floor((id-1)/5)],level:levels[level-1],title,stem,mode,answer,why,...extra})
}
// 각 보기와 그 보기를 고른 이유에 대한 피드백을 함께 둔다.
function pick(level,title,stem,why,entries,art) {
  const choices=entries.map(([text])=>text)
  add(level,title,stem,'pick',entries.find(e=>e.length===1)[0],why,{choices,notes:entries.map(e=>e[1]||''),art})
}
const word=(l,t,s,a,w)=>add(l,t,s,'word',a,w)
const sort=(l,t,s,parts,w)=>add(l,t,s,'order',parts.join(' '),w,{parts})
const write=(l,t,s,a,w)=>add(l,t,s,'write',a,w)

pick(1,'누가 더 클까요?','그림을 보고 키를 바르게 비교한 문장을 골라 보세요.',
'기린은 5m, 코끼리는 3m예요. taller는 ‘키가 더 큰’, than은 ‘~보다’예요. 더 큰 기린을 먼저 말하고, than 뒤에 비교할 코끼리를 놓아요.',[
 ['The giraffe is taller than the elephant.'],
 ['The elephant is taller than the giraffe.','이렇게 말하면 코끼리가 더 크다는 뜻이에요. 5m인 동물이 누구인지 다시 보세요.'],
 ['They are the same height.','the same height는 ‘키가 같다’예요. 5m와 3m는 서로 달라요.']
],'animals')
pick(1,'누구의 키가 더 작을까요?','Jiwoo is shorter than Minseo.', 'shorter는 키를 말할 때 ‘더 작은’이에요. 지우는 150cm로 민서보다 10cm 작아요.',[
 ['민서','민서는 than 뒤에 있어요. 민서를 기준으로 누가 더 작은지 말하고 있어요.'],['지우'],['두 사람의 키가 같아요.','키가 같으면 the same height라고 해요. shorter는 차이가 있다는 뜻이에요.']
],'height')
pick(1,'어느 연필이 더 긴가요?','The red pencil is longer than the blue pencil.', 'long은 ‘길다’예요. -er을 붙인 longer는 ‘더 길다’예요. 15cm가 10cm보다 길어요.',[
 ['파란 연필','파란 연필은 10cm예요. 긴 쪽을 먼저 말했어요.'],['둘 다 길이가 같아요.','눈금으로 보면 5cm 차이가 있어요.'],['빨간 연필']
],'length')
pick(2,'같은 뜻을 찾아보세요.','The blue bag is heavier than the yellow bag.', 'heavier는 ‘더 무거운’이에요. 파란 가방이 4kg, 노란 가방이 2kg이면 반대로 노란 가방이 더 가벼워요.',[
 ['파란 가방이 더 가볍다.','lighter가 ‘더 가벼운’이에요. heavier와 반대예요.'],['노란 가방이 더 가볍다.'],['노란 가방이 더 무겁다.','더 무거운 쪽은 문장 앞의 파란 가방이에요.']
],'weight')
pick(2,'누가 먼저 도착했을까요?','Yuna arrived earlier than Leo.','early는 ‘일찍’, earlier는 ‘더 일찍’이에요. arrived earlier는 ‘더 일찍 도착했다’예요.',[
 ['유나'],['레오','Leo는 비교의 기준이에요. 그보다 먼저 온 사람을 찾아보세요.'],['동시에 도착했다.','동시라면 at the same time이라고 말해요.']
])

word(1,'‘더 빠른’을 써 보세요.','fast → ____','faster','fast 뒤에 er을 붙여요. fast는 빠른 상태, faster는 다른 것보다 더 빠른 상태예요.')
word(1,'‘더 좋은’을 써 보세요.','nice → ____','nicer','nice 끝에 이미 e가 있어요. r만 더하면 nicer가 돼요. niceer처럼 e를 또 쓰지 않아요.')
word(2,'‘더 큰’을 써 보세요.','big → ____','bigger','big은 짧은 모음 소리 i 뒤에 자음 g 하나로 끝나요. g를 하나 더 쓰고 er을 붙여요. big → bigg → bigger예요.')
word(2,'‘더 행복한’을 써 보세요.','happy → ____','happier','happy는 자음 p 뒤에 y가 있어요. y를 i로 바꾸고 er을 붙여요. happi + er = happier예요.')
word(3,'‘더 유용한’을 써 보세요.','useful → ____','more useful','useful은 보통 앞에 more를 놓아 비교해요. 두 단어를 띄어 쓰세요. 끝에 er은 붙이지 않아요.')

pick(1,'빈칸에 알맞은 말을 골라 보세요.','지금 내 키는 155cm, 언니는 165cm예요.\nMy sister is ____ than me.','나보다 키가 더 크니까 tall에 er을 붙여요. than me는 ‘나보다’예요.',[
 ['tall','tall은 ‘키가 크다’예요. 지금은 두 사람의 차이까지 말하고 싶어요.'],['taller'],['tallest','tallest는 여럿 중에서 ‘가장 큰’이라는 뜻이에요. 지금은 나와 언니만 비교해요.'],['more tall','tall은 보통 뒤에 er을 붙여요. more를 앞에 놓지 않아요.']
])
pick(1,'‘~보다’에 맞는 말을 골라 보세요.','버스가 자전거보다 더 빨라요.\nThe bus is faster ____ the bike.','비교할 때 than 바로 뒤에 기준을 넣어요. than the bike는 ‘그 자전거보다’예요.',[
 ['then','then은 ‘그때’나 ‘그다음’이에요. 여기서는 순서를 말하지 않아요.'],['as','as fast as는 ‘~만큼 빠른’이에요. faster와는 짝이 달라요.'],['than']
])
pick(2,'날씨에 맞는 말을 골라 보세요.','어제는 21°C, 오늘은 30°C예요.\nToday is ____ than yesterday.','오늘 기온이 더 높아요. hot은 t를 한 번 더 쓰고 er을 붙여 hotter가 돼요.',[
 ['hotter'],['hoter','hot은 짧은 모음 소리 뒤에 t 하나로 끝나서 t를 하나 더 써요.'],['colder','colder는 더 춥다는 뜻이에요. 기온이 올랐어요.']
])
pick(3,'가격표를 보고 골라 보세요.','모자는 8천 원, 가방은 2만 원이에요.\nThe bag is ____ than the hat.','가방이 더 비싸요. expensive 앞에 more를 쓰면 ‘더 비싼’이 돼요.',[
 ['cheaper','cheaper는 더 싸다는 말이에요. 가방 가격을 다시 보세요.'],['most expensive','most expensive는 가장 비싸다는 뜻이에요. 두 가격의 차이를 말해 보세요.'],['expensiver','expensive에는 보통 er을 붙이지 않아요. 앞에 한 단어를 놓아요.'],['more expensive']
])
pick(3,'어느 쪽 노선이 더 나을까요?','새 노선이 예전 노선보다 나아요.\nThe new route is ____ than the old one.','good은 특별하게 모양이 바뀌어요. 좋은 것은 good, 더 좋은 것은 better, 가장 좋은 것은 best예요.',[
 ['gooder','good은 er을 붙이지 않고 단어 모양이 통째로 바뀌어요.'],['better'],['more better','better 안에 이미 ‘더’가 있어요.'],['best','best는 ‘가장 좋은’이에요. 여기서는 than 뒤의 노선과 비교해요.']
])

sort(1,'조각을 눌러 문장을 완성하세요.','이 줄은 저 줄보다 더 길어요.',['This rope','is','longer','than','that one.'],'어떤 줄인지 먼저 말해요. is longer는 ‘더 길어’, than that one은 ‘저것보다’예요.')
sort(1,'민호의 나이를 비교해 보세요.','민호는 나보다 나이가 많아요.',['Minho','is','older','than me.'],'나이를 나타낼 때 older는 ‘나이가 더 많은’이에요. 마지막에 누구보다 나이가 많은지 붙여요.')
sort(2,'사진 두 장을 비교해 보세요.','이 사진은 저 사진보다 더 밝아요.',['This photo','is','brighter','than','that one.'],'This photo로 시작하고 is brighter로 특징을 말해요. than 뒤의 that one은 저 사진을 뜻해요.')
sort(3,'질문을 만들어 보세요.','이 길이 저 길보다 더 안전한가요?',['Is','this road','safer','than','that one?'],'물어볼 때는 Is를 앞으로 보내요. safe는 e로 끝나서 r만 더해요.')
sort(4,'달리기 기록을 비교해 보세요.','지금 나는 작년의 나보다 더 빨리 달려요.',['I run','faster','than','I did','last year.'],'I run faster가 지금 이야기예요. than 뒤의 I did는 과거의 I ran을 대신해요. last year를 끝에 붙여요.')

word(1,'잘못 쓴 낱말 하나를 바르게 써 보세요.','A whale is biger than a dolphin.','bigger','biger에서 g 하나가 빠졌어요. big은 g를 하나 더 쓴 다음 er을 붙여요. 고래가 돌고래보다 더 커요.')
word(2,'잘못 쓴 낱말 하나를 바르게 써 보세요.','This test is easyer than the last one.','easier','easy에서 자음 s 뒤의 y를 i로 바꿔요. 이번 시험이 지난 시험보다 더 쉬워요.')
word(3,'겹쳐 쓴 표현을 한 단어로 고치세요.','The train is more faster than the bus.','faster','faster에 이미 ‘더’라는 뜻이 있어요. more를 빼면 돼요. 기차가 버스보다 더 빨라요.')
word(3,'틀린 낱말을 두 단어로 고쳐 보세요.','This chair is comfortabler than that one.','more comfortable','편안하다는 comfortable이에요. 앞에 more를 따로 놓아요. 이 의자가 저 의자보다 더 편안해요.')
word(4,'비교급을 강조하려면 어떻게 고칠까요?','‘훨씬 더 추운’이 되도록 very를 m으로 시작하는 한 단어로 고치세요.\nIt is very colder today than it was yesterday.','much','very cold는 ‘매우 추운’이에요. ‘훨씬 더 추운’처럼 차이를 강조할 때는 much colder라고 해요.')

write(2,'영어로 한 문장을 만들어 보세요.','내 자전거는 네 자전거보다 더 새것이야.','My bike is newer than yours.','어떤 물건이 더 새것인가요? My bike를 먼저 써요. newer는 ‘더 새로운’이에요. yours 대신 your bike도 괜찮아요.')
write(2,'두 동물의 움직임을 비교해 보세요.','토끼는 거북이보다 더 빨리 달려요.','A rabbit runs faster than a turtle.','무엇이 먼저 나오나요? 토끼가 먼저예요. 달리는 행동은 runs, 더 빨리는 faster, 거북이보다는 than a turtle이에요.')
write(3,'두 영화에 대한 생각을 영어로 말해 보세요.','나는 두 번째 영화가 첫 번째 영화보다 더 재미있다고 생각해요.','I think the second movie is more interesting than the first one.','I think 뒤에 내 생각을 붙여요. interesting 앞에 more를 두고 than 뒤에 첫 영화를 넣었는지 확인하세요.')
write(4,'숫자를 보고 차이까지 한 문장에 담아 보세요.','파란 리본은 50cm, 초록 리본은 35cm예요. 파란 리본이 얼마나 더 긴지 영어로 쓰세요.','The blue ribbon is 15 cm longer than the green ribbon.','50에서 35를 빼면 15예요. longer 앞에 15 cm를 쓰면 얼마나 더 긴지 알려 줄 수 있어요.')
write(4,'지난 경험과 지금을 비교해 보세요.','나는 작년보다 지금 영어를 더 잘해요. 영어 실력이 나아졌다는 뜻을 한 문장으로 써 보세요.','I speak English better now than I did last year.','better는 여기서 ‘더 잘’이에요. My English is better now than it was last year.처럼 영어 실력을 주어로 써도 돼요.')

pick(2,'‘더’와 ‘가장’을 구분해 보세요.','세 명 중 다나의 키가 가장 커요.\nDana is the ____ of the three.','of the three는 ‘세 사람 중에서’예요. 그중 1등을 말하므로 the tallest예요.',[
 ['taller','taller는 다른 사람보다 더 크다는 말이에요. 세 명 중 1등이라는 뜻을 찾아보세요.'],['tall','tall은 키가 크다는 특징만 말해요.'],['tallest']
])
pick(3,'두 상자의 무게는 각각 6kg이에요.','The white box is ____ the black box.','as heavy as는 ‘~만큼 무거운’이에요. 양쪽 무게가 같아서 heavy를 그대로 써요.',[
 ['as heavy as'],['heavier than','흰 상자가 더 무거우려면 6kg보다 무거워야 해요.'],['as heavier as','as와 as 사이에는 비교급 대신 기본 모양 heavy가 와요.']
])
pick(3,'공연 시간이 줄었어요. 어떻게 말할까요?','작년 공연은 90분, 올해 공연은 70분이었어요.\nThis year’s show was ____ last year’s.','shorter는 길이나 시간이 더 짧다는 뜻이에요. 70분은 90분보다 20분 짧아요.',[
 ['as long as','두 공연의 시간이 같을 때 써요.'],['shorter than'],['longer than','이 표현은 올해 공연이 더 길었다는 뜻이에요.']
])
pick(4,'‘덜’과 ‘더’를 구분해 보세요.','나는 축구보다 야구에 관심이 더 적어요.\nI am ____ baseball than in soccer.','less interested in은 ‘~에 관심이 더 적은’이에요. less는 more와 반대 방향으로 차이를 나타내요.',[
 ['more interested in','야구에 더 관심이 많다는 뜻이 돼요.'],['as interested in','관심이 같다면 뒤에 than이 아니라 as가 필요해요.'],['less interested in']
])
pick(4,'같은 뜻으로 바꾼 문장을 고르세요.','No other student in my class runs faster than Jina.','다른 학생 누구도 지나보다 빠르지 않아요. 지나는 반에서 가장 빠른 기록을 갖고 있어요. 같은 기록인 친구가 있을 수도 있어요.',[
 ['Jina runs more slowly than everyone else in my class.','지나가 모두보다 느리다는 반대 뜻이에요.'],['Jina runs at least as fast as every other student in my class.'],['Every student in my class runs at the same speed.','지나보다 빠른 친구가 없다는 말만으로 모두 같은 속도라고 할 수 없어요.']
])

pick(3,'어법상 바른 문장을 고르세요.','두 학교의 도서관 크기를 비교하려고 해요.','large는 e로 끝나므로 r만 붙여요. 비교하는 상대 앞에는 than을 써요.',[
 ['Our library is large than theirs.','large 뒤에 r이 필요해요.'],['Our library is more larger than theirs.','more와 larger에 ‘더’가 겹쳐요.'],['Our library is larger then theirs.','then은 시간이나 순서에 쓰는 말이에요.'],['Our library is larger than theirs.']
])
pick(4,'빈칸 두 곳에 들어갈 말을 순서대로 고르세요.','오늘의 공기는 어제보다 훨씬 더 나빠요.\nThe air today is ____ ____ than it was yesterday.','bad의 비교급은 worse예요. much를 앞에 붙이면 차이가 아주 크다는 뜻이에요.',[
 ['much / worse'],['very / worse','very는 기본형 bad를 강조할 수 있지만 비교급 worse 앞에 바로 쓰지 않아요.'],['much / worst','worst는 가장 나쁘다는 뜻이에요.'],['more / worse','worse에 이미 비교의 뜻이 있어요. 차이가 크다고 할 때는 much를 써요.']
])
pick(4,'대화의 마지막 말로 가장 알맞은 것은?','A  How was the new puzzle?\nB  I solved the old one in ten minutes. This one took an hour, and I needed help.\nA  So for you, the new one was ____ the old one.','새 퍼즐은 한 시간이나 걸렸고 도움도 받았어요. 더 어렵다는 more difficult 뒤에 비교 기준을 잇는 than이 필요해요.',[
 ['easier than','10분 만에 혼자 푼 것은 예전 퍼즐이에요.'],['as difficult as','시간과 도움이 더 필요했다는 차이에 주목하세요.'],['more difficult than'],['more difficult as','more difficult 뒤에는 비교 기준을 than으로 연결해요.']
])
pick(4,'비교 대상이 서로 맞는 문장을 고르세요.','서울의 인구가 우리 마을의 인구보다 많다는 뜻이에요. population은 ‘인구’예요.', '서울의 인구와 우리 마을의 인구를 비교해요. that은 앞에서 나온 the population을 대신하고 of my town이 어느 곳의 인구인지 알려 줘요.',[
 ['The population of Seoul is larger than my town.','인구와 마을 자체를 비교했어요. 양쪽에 인구라는 뜻이 필요해요.'],['The population of Seoul is larger than that of my town.'],['The population of Seoul is larger than those of my town.','population 하나를 대신해요. those는 여러 개를 가리켜요.']
])
pick(4,'두 변화가 함께 일어나는 문장을 완성하세요.','연습을 더 많이 할수록 실력이 더 좋아져요.\nThe ____ you practice, the ____ you get.','the + 비교급을 두 번 쓰면 ‘~할수록 더 …하다’예요. more는 연습량이 늘고, better는 실력이 좋아진다는 뜻이에요.',[
 ['most / best','most와 best는 각각 가장 많고 가장 좋다는 말이에요. 두 변화를 비교하려면 비교급이 필요해요.'],['more / good','good은 두 번째 변화의 방향을 보여주지 못해요.'],['much / better','연습량이 늘어나는 첫 부분에도 ‘더’라는 뜻이 필요해요.'],['more / better']
])
export {bank}
export const recommended=[1,8,11,16,26]
