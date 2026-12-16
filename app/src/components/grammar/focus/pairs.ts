// Keep the situation constant where possible. Change only what the speaker wants to say.
type Contrast = [string,string,string,string]
const reading:Contrast[]=[
  ['무엇이 재미있나요?', '*To read books* is fun.', '책을 읽는 것은 재미있어요.', '재미있는 일이 뭔지 묻자 “책을 읽는 것”이 답이에요. 이 덩어리가 문장 맨 앞에서 주어가 돼요.'],
  ['무엇을 하고 싶나요?', 'I want *to read books*.', '나는 책을 읽고 싶어요.', 'want는 원한다는 말이에요. 원하는 행동을 뒤에 넣으면 그 말이 목적어가 돼요.'],
  ['목표의 내용은 무엇인가요?', 'My goal is *to read books*.', '내 목표는 책을 읽는 거예요.', '내 목표와 책 읽기가 같은 내용이에요. is 뒤에서 주어가 무엇인지 풀어 주는 말이 보어예요.']
]
export const contrasts:Record<string,Contrast[]>={
 AV5:[
   ["빨간 표부터","The red ticket is *more expensive than* the blue one.","빨간 표가 파란 표보다 더 비싸요.","먼저 말한 빨간 표의 가격이 더 높아요."],
   ["파란 표부터","The blue ticket is *less expensive than* the red one.","파란 표가 빨간 표보다 덜 비싸요.","같은 가격표를 보고도 먼저 말한 표가 바뀌니 비교 방향이 바뀌어요."],
 ],
 AV6:[
   ["둘만 견줘요.","The short workout is *less tiring* than the long one.","짧은 운동이 긴 운동보다 덜 힘들어요.","둘 중 덜 피곤한 쪽을 말해요. 나머지 한 가지와는 아직 비교하지 않았어요."],
   ["세 운동을 모두 살펴봐요.","The ten-minute workout is *the least tiring* of the three.","10분 운동이 세 가지 중 가장 덜 힘들어요.","셋 중 힘든 정도가 가장 낮은 하나를 골라요."],
 ],
 AV7:[
   ["컵의 수가 같아요.","I drank *as many cups of milk as* you did.","내가 마신 우유 잔 수는 너와 같아.","컵이 두 개씩이어도 컵 크기는 다를 수 있어요. cups를 세니 many예요."],
   ["우유의 양이 같아요.","I drank *as much milk as* you did.","너와 나는 같은 양의 우유를 마셨어.","큰 컵과 작은 컵을 써도 마신 양이 같을 수 있어요. milk를 재니 much예요."],
 ],
 BV11:[
   ["지금 할 줄 알아요.","I *can swim* now.","나는 이제 수영할 줄 알아요.","지금 갖춘 능력은 can으로 간단히 말해요."],
   ["어릴 때도 할 줄 알았어요.","I *could swim* at six.","나는 여섯 살 때 수영할 줄 알았어요.","at six가 나이예요. 그때 이미 가진 능력을 돌아봐요."],
   ["배우는 중이라 앞으로 가능해져요.","I *will be able to swim* soon.","나는 곧 수영할 수 있게 될 거예요.","새로 생길 능력을 말해요. will 뒤에는 can을 또 붙이지 않아요."],
 ],
 BV12:[
   ["친구에게 권해요.","You *should leave* now.","지금 출발하는 게 좋겠어.","지금이 적당하다고 생각해 권해요."],
   ["바람직한 일을 말해요.","You *ought to leave* now.","지금 출발하는 게 좋겠어.","should와 비슷한 조언이에요. ought 다음에는 to를 써요."],
   ["막차가 곧 떠나요.","You *had better leave* now.","지금 출발하는 게 좋겠어.","안 그러면 곤란해질 수 있다는 경고가 묻어나요."],
 ],
 BV13:[
   ["상대에게 부탁해요.","*Would you* open the window?","창문을 열어 주시겠어요?","열 사람은 상대방인 you예요."],
   ["내가 나서요.","*Would you like me to* open the window?","제가 창문을 열어 드릴까요?","상대가 원하는지 물어보지만 문을 열 사람은 me예요."],
 ],
 BV14:[
   ["그곳이 내 집이었어요.","I *used to live* near the sea.","나는 예전에 바닷가에 살았어요.","예전의 상태를 나타내요. 보통은 지금 거기 살지 않는다는 뜻도 담겨요."],
   ["매일 아침 한 일이에요.","Back then, I *would walk* on the beach every morning.","그때 나는 아침마다 해변을 걷곤 했어요.","반복한 행동에는 used to도 쓸 수 있어요. would만으로 과거의 지속적인 거주 상태를 나타내기는 어려워요."],
 ],
 BV15:[
   ["이번에는 걷고 싶어요.","I *would rather walk than* run.","지금은 뛰느니 걷고 싶어요.","rather 뒤와 than 뒤에 동사 기본형을 나란히 놓았어요."],
   ["평소 취향을 말해요.","I *prefer walking to* running.","나는 뛰는 것보다 걷는 게 좋아요.","두 활동을 -ing로 나란히 놓아요. 여기서 to는 비교 기준을 이어요."],
 ],
 CV7:[
   ["일 자체가 쉬워요.","*It is easy* to read this book.","이 책을 읽는 건 쉬워요.","무엇이 쉬운지 맨 앞의 it이 대신 서고 뒤에서 to read this book이 밝혀요."],
   ["내가 쉽다고 느껴요.","I *find it easy* to read this book.","나는 이 책을 읽기가 쉬워요.","이미 문장의 주인공은 I예요. find 뒤의 it이 쉽다고 느끼는 일을 미리 받아요."],
 ],
 CV8:[
   ["해야 할 행동","It is important *to arrive early*.","일찍 도착하는 게 중요해요.","누구라고 정하지 않고 ‘일찍 도착하는 것’을 to와 동사로 표현했어요."],
   ["이미 일어난 사실","It is surprising *that Jin arrived early*.","진이 일찍 도착했다는 게 놀라워요.","도착한 사람과 과거 행동을 함께 말하려면 that 뒤에 주어와 동사를 넣어요."],
 ],
 EV5:[
   ["상대에게 향해요.","They took pictures of *each other*.","두 사람은 서로 사진을 찍어 줬어요.","지우는 민서를 찍고 민서는 지우를 찍었어요."],
   ["자기에게 향해요.","They took pictures of *themselves*.","두 사람은 자기들 사진을 찍었어요.","사진을 찍은 사람들이 사진에도 나와요. 함께 셀카를 찍은 경우도 돼요."],
 ],
 GV6:[
   ["처음 물어봐요.","Do you drink milk? *Yes, I do.*","우유 마셔? 응, 마셔.","마시는 게 사실이니 긍정으로 대답해요."],
   ["안 마시는 줄 알았어요.","Don’t you drink milk? *Yes, I do.*","우유 안 마셔? 마시는데.","질문에 not이 있어도 나는 마셔요. 내가 말하려는 사실로 대답해요."],
 ],
 GV7:[
   ["차가 뜨거운지 확인해요.","Is the tea hot? *Yes, it is.*","차가 뜨거워요? 네, 뜨거워요.","뜨거운지 아닌지 확인하는 질문에는 Yes나 No로 답해요."],
   ["두 잔 중 하나를 골라요.","Would you like tea or milk? *Milk, please.*","차와 우유 중 뭐 드실래요? 우유 주세요.","선택을 요청한 상황에서는 어떤 음료인지 알려 줘요."],
 ],
 GV8:[
   ["같이 하자!","*Let’s watch* a movie.","같이 영화 보자.","Let’s 뒤에 바로 행동을 말해요."],
   ["이 활동은 어때?","*How about watching* a movie?","영화 보는 건 어때?","about 다음에는 보는 활동을 watching으로 넣어요."],
   ["우리 이렇게 해 볼까?","*Why don’t we watch* a movie?","우리 영화 한 편 볼까?","we를 포함해 친구와 내가 같이 할 일을 제안해요."],
 ],
 IV6:[
   ["지금은 돌아와 있어요.","Minseo *has been to* the library twice today.","민서는 오늘 도서관에 두 번 다녀왔어요.","다녀온 횟수에 초점을 두어요. 가서 돌아온 방문을 세요."],
   ["찾아온 친구가 민서를 불러요.","Minseo *has gone to* the library.","민서는 도서관에 가고 없어요.","도서관으로 떠났고 아직 돌아오지 않았다는 말이에요. 가는 중일 수도 있어요."],
 ],
 IV7:[
   ["이미 끝냈어요.","I’ve *already* finished.","나는 이미 끝냈어.","지금 끝난 상태예요. 예상보다 빠르게 끝냈다는 뜻일 수도 있어요."],
   ["아직 못 끝냈어요.","I haven’t finished *yet*.","나는 아직 못 끝냈어.","부정문 끝에서 지금까지 끝내지 못했다고 말해요."],
   ["아직도 하는 중이에요.","I’m *still* working on it.","나는 아직도 하는 중이야.","하던 일이 계속 이어져요. still은 보통 am 뒤에 와요."],
 ],
 JV5:[
   ["시킨 코치부터","The coach *made us run*.","코치가 우리를 뛰게 했어요.","made 뒤에 사람 us와 기본형 run이 와요."],
   ["뛴 우리부터","We *were made to run* by the coach.","우리는 코치가 시켜서 뛰었어요.","us가 주어 we로 바뀌어요. 수동태에서는 run 앞에 to가 생겨요."],
 ],
 JV6:[
   ["본 사람부터","We *saw Jin open* the door.","우리는 진이 문을 여는 걸 봤어요.","본 동작 전체라서 Jin 뒤에 기본형 open을 썼어요."],
   ["목격된 사람부터","Jin *was seen to open* the door.","진이 문을 여는 모습이 목격됐어요.","기본형으로 표현했던 행동이 수동태에서는 to open이 돼요."],
 ],
 KV6:[
   ["원하는 행동을 말해요.","I *want to eat* noodles.","나는 국수가 먹고 싶어요.","원하는 행동은 want 뒤에 to와 동사 기본형을 붙여요."],
   ["지금 당기는 걸 말해요.","I *feel like eating* noodles.","나는 지금 국수가 당겨요.","feel like 뒤에 행동을 말할 때는 eating으로 써요. 둘 다 같은 상황에서 가능해요."],
 ],
 MV4:[
   ["기한 안에 한 번","Please arrive *by five*.","5시까지 도착하세요.","5시는 도착해도 되는 마지막 시각이에요. 5시 정각은 괜찮지만 5시 1분은 늦어요."],
   ["그때까지 계속","Please wait *until five*.","5시까지 기다리세요.","지금은 4시예요. 4시 반에 기다림을 끝내면 너무 일러요. 기다리는 일을 5시까지 이어 가요."],
 ],
 MV5:[
   ["전등을 꺼요.","Turn *it* off.","그걸 꺼 주세요.","turn off는 두 말을 나눌 수 있어요. 짧은 대명사 it을 쓸 때는 가운데에 넣어요."],
   ["강아지를 돌봐요.","Look after *it*.","그 강아지를 돌봐 주세요.","look after는 두 말을 떼어 놓지 않아요. it은 after까지 말한 뒤에 놓아요."],
 ],
 MV6:[
   ["음료라고 정했어요.","I want *a warm drink*.","따뜻한 음료를 원해요.","drink라는 보통 명사 앞에 warm을 넣어요."],
   ["무엇인지 열어 둬요.","I want *something warm*.","따뜻한 무언가를 원해요.","something으로 대상을 먼저 가리키고 뒤에 특징 warm을 말해요."],
 ],
 MV7:[
   ["반가운 소식으로 봐요.","*Fortunately,* the class ended early.","다행히 수업이 일찍 끝났어요.","일찍 끝난 것이 좋다고 여겨요. 그 이유까지는 알 수 없어요."],
   ["아쉽다고 봐요.","*Unfortunately,* the class ended early.","아쉽게도 수업이 일찍 끝났어요.","수업 종료 시점은 같아요. 달라진 건 첫 단어에 담긴 평가예요."],
 ],
 NV7:[
   ["아직 버스 안이에요.","I’ll call *before* I arrive.","도착하기 전에 전화할게요.","전화가 먼저예요."],
   ["먼저 도착해요.","I’ll call *after* I arrive.","도착한 뒤에 전화할게요.","도착이 먼저예요. 얼마나 있다가 전화할지는 몰라요."],
   ["도착하면 바로!","I’ll call *as soon as* I arrive.","도착하자마자 전화할게요.","도착과 전화 사이에 긴 간격이 없어요."],
 ],
 NV8:[
   ["앞 문장과 방향을 바꿔요.","It was hard. *However,* I tried.","어려웠어요. 하지만 시도했어요.","문장을 끝내고 다음 문장을 반대 흐름으로 이어요."],
   ["어려운 정도는 상관없어요.","*However hard* it is, I’ll try.","아무리 어려워도 시도할 거예요.","however 뒤에 hard가 바로 와요. 얼마나 어렵든 결심은 같아요."],
 ],
 NV9:[
   ["예상과 달라요.","It was cold. *However,* we went out.","추웠어요. 하지만 밖에 나갔어요.","추우면 실내에 있을 거라는 예상이 깨져요."],
   ["앞말의 결과예요.","It was cold. *Therefore,* we stayed inside.","추웠어요. 그래서 안에 있었어요.","실내에 있었던 이유를 앞 문장이 알려 줘요."],
   ["한 가지를 보태요.","It was cold. *Moreover,* it was windy.","추웠어요. 게다가 바람도 불었어요.","춥다는 말에 날씨가 궂은 이유를 하나 더 보태요."],
 ],
 PV6:[
   ["비가 오면 그때","Open your umbrella *if* it rains.","비가 오면 우산을 펴세요.","비가 실제로 오면 그때 우산을 펴요."],
   ["아직 맑아도 미리","Take an umbrella *in case* it rains.","비가 올지 모르니 우산을 가져가세요.","혹시 모를 비에 대비해 나갈 때 미리 챙겨요."],
 ],
 PV7:[
   ["지금의 도움을 가정해요.","*If it were not for* you, I would be lost.","네가 없다면 나는 길을 잃을 거야.","지금 있는 너의 도움을 없는 것으로 상상했어요."],
   ["같은 뜻을 짧게","*Without* you, I would be lost.","네가 없다면 나는 길을 잃을 거야.","Without 뒤에는 명사나 대명사를 넣어요. 결과는 그대로예요."],
   ["지나간 일을 돌아봐요.","*But for* you, I would have been lost.","네가 없었더라면 나는 길을 잃었을 거야.","과거라는 단서는 would have been이에요. But for 자체가 과거를 정하지 않아요."],
 ],
 RV4:[
   ["핵심을 먼저 말해요.","It is *a break* that I need.","내가 필요한 건 바로 휴식이에요.","It is 다음, that 앞에 힘줄 말을 넣어요."],
   ["핵심을 마지막에 말해요.","What I need is *a break*.","내게 필요한 것은 휴식이에요.","what I need로 궁금하게 만들고 is 뒤에서 답을 밝혀요."],
 ],
 BV1:[
   ["신발도 있고 목소리도 들려요.","Jin *must be* home.","진이 집에 있는 게 틀림없어.","증거를 보고 그렇다고 강하게 믿어요."],
   ["진이 지금 내 옆에서 수영해요.","Jin *can’t be* home.","진이 집에 있을 리 없어.","지금 보는 사실과 맞지 않아요."],
 ],
 CV4:[
   ["일의 난이도","It is easy *for you* to help.","네가 도와주는 건 쉬워.","쉽다는 말은 돕는 일의 난이도예요. 누가 돕는지는 for 뒤에 놓아요."],
   ["사람의 성품","It is kind *of you* to help.","도와주다니 넌 친절하구나.","친절하다는 말로 도와준 사람을 칭찬하니 of를 써요."],
 ],
 CV5:[
   ["무거워서 못 들어요.","It’s *too heavy to* lift.","너무 무거워서 들 수 없어요.","한계를 넘어 불가능해요."],
   ["가벼워서 들 수 있어요.","It’s *light enough to* lift.","들 수 있을 만큼 가벼워요.","필요한 기준을 충족해요. enough는 light 뒤예요."],
   ["실제로 못 들었어요.","It was *so heavy that* I couldn’t lift it.","너무 무거워서 못 들었어요.","that 뒤에서 누가 어떤 결과를 겪었는지 문장으로 말해요."],
 ],
 DV1:[
   ["처음 꺼낸 이야기","I found *an egg*.","달걀 하나를 찾았어요.","어떤 달걀인지 아직 몰라요. egg는 모음 소리로 시작해서 an이에요. 자음 소리로 시작하는 둥지는 a nest예요."],
   ["방금 찾은 달걀","*The egg* was warm.","그 달걀은 따뜻했어요.","이제 둘 다 어느 달걀인지 짚을 수 있어요."],
 ],
 DV2:[
   ["답은 세 병이에요.","*How many bottles* do we need?","몇 병 필요해요?","하나씩 세는 단위 bottles가 있어요."],
   ["답은 2리터예요.","*How much water* do we need?","물이 얼마나 필요해요?","물 자체의 양을 물어요."],
   ["답은 2천 원이에요.","*How much is* this water?","이 물은 얼마예요?","물 한 병에 얼마를 내는지 물어요."],
 ],
 DV3:[
   ["낱개로 세는 사과","We have *a few* apples.","사과가 몇 개는 있어요.","a를 빼면 few apples라서 거의 없다는 쪽에 초점이 가요."],
   ["양으로 재는 주스","We have *a little* juice.","주스가 조금은 있어요.","a를 빼면 little juice라서 마실 양이 거의 없다는 느낌이에요."],
 ],
 EV1:[
   ["가방 이름까지 말해요.","This is *my* bag.","이건 내 가방이에요.","my 뒤에 무엇이 내 것인지 놓아요."],
   ["가방을 이미 가리켰어요.","This bag is *mine*.","이 가방은 내 거예요.","mine 하나가 my bag 자리를 대신해요."],
 ],
 EV2:[
   ["민아가 진을 봐요.","Mina saw *him*.","민아가 그를 봤어요.","보는 사람과 보이는 사람이 달라요."],
   ["진이 거울을 봐요.","Jin saw *himself*.","진은 자기 모습을 봤어요.","본 사람도 보인 사람도 진이에요."],
 ],
 EV3:[
   ["둘 중 남은 하나","One is red. *The other* is blue.","하나는 빨갛고 나머지 하나는 파래요.","두 개 중 하나가 남아 정해져 있어요."],
   ["여러 개 중 하나 더","May I have *another* one?","하나 더 받아도 돼요?","어느 것이든 추가로 하나만 원해요."],
   ["다른 여러 개","Some are red. *Others* are blue.","몇 개는 빨갛고 다른 몇 개는 파래요.","나머지 전부를 뜻할 때는 the others예요."],
 ],
 EV4:[
   ["같은 펜과 새 펜","I lost *it* and bought a new one.","그걸 잃어버려 새 펜을 샀어요.","it은 쓰던 그 펜이고 one은 같은 종류의 다른 펜이에요."],
   ["가격끼리 비교해요.","Its price is higher than *that* of my old pen.","그 가격이 내 옛 펜의 가격보다 비싸요.","that이 펜이 아니라 앞의 price를 대신해요."],
 ],
 FV1:[
   ["지금 배가 고픈 상태","*Are you* hungry?","배고파요?","You are의 are를 앞으로 보내요."],
   ["평소 좋아하는 음식","*Do you* like rice?","밥을 좋아해요?","행동이나 마음을 묻고 주어가 you라 Do예요."],
   ["진이 좋아하는 음식","*Does Jin* like rice?","진은 밥을 좋아해요?","한 사람 Jin이라 Does를 쓰고 like는 기본 모양이에요."],
 ],
 FV2:[
   ["눈앞의 친구에게","*Do you* play tennis?","테니스 치니?","상대에게 직접 물을 때는 Do you예요."],
   ["다른 친구의 취미","*Does Mina* play tennis?","민아는 테니스 치니?","민아 한 명에 맞춰 Does를 쓰니 plays로 바꾸지 않아요."],
 ],
 FV3:[
   ["교실 안을 둘러봐요.","*There is* a piano in our room.","우리 교실에 피아노가 있어요.","그 공간에 무엇이 있는지 소개해요."],
   ["피아노 주인을 말해요.","We *have* a piano.","우리는 피아노가 있어요.","가진 사람을 먼저 말해요."],
 ],
 FV4:[
   ["원하는 물건","I *want* a bike.","자전거를 갖고 싶어요.","원하는 물건 이름을 바로 놓아요."],
   ["원하는 행동","I *want to ride* a bike.","자전거를 타고 싶어요.","하고 싶은 행동 ride 앞에 to가 필요해요."],
 ],
 FV5:[
   ["창밖 날씨","*It* is raining.","비가 와요.","가리키는 물건 없이 날씨 문장을 시작해요."],
   ["방금 꺼낸 우산","Here’s my umbrella. Take *it*.","여기 내 우산이 있어요. 그걸 가져가요.","it 대신 my umbrella를 넣을 수 있어요."],
   ["긴 내용을 뒤로 보내요.","*It* is hard to walk in the rain.","빗속을 걷기는 어려워요.","어려운 일은 to walk in the rain이에요."],
 ],
 GV1:[
   ["일주일에 두 번","*How often* do you run?","얼마나 자주 달려요?","반복하는 횟수를 물어요."],
   ["매번 30분","*How long* do you run?","얼마 동안 달려요?","시작부터 끝까지 걸린 시간을 물어요."],
   ["매번 3킬로미터","*How far* do you run?","얼마나 멀리 달려요?","달린 거리를 물어요."],
 ],
 GV2:[
   ["빠른 자동차에 주목","*What a fast car*!","정말 빠른 차구나!","car가 남아 있어 What 뒤에 a와 형용사와 명사가 와요."],
   ["빠른 정도에 주목","*How fast* the car is!","차가 정말 빠르구나!","How 뒤에 감탄하는 특징을 바로 놓아요."],
 ],
 GV3:[
   ["듣는 사람에게 지시","*Move* the box.","상자를 옮겨.","할 행동으로 바로 시작해요."],
   ["친구에게 부탁","*Can you move* the box?","상자 좀 옮겨 줄래?","친구의 도움을 기대해요."],
   ["나도 함께해요.","*Let’s move* the box.","상자를 같이 옮기자.","말하는 나도 상자를 들어요."],
 ],
 GV4:[
   ["답을 자유롭게 말해요.","*What* color do you like?","무슨 색을 좋아해요?","정해진 보기 없이 물어요."],
   ["두 색 중에서 골라요.","*Which* color do you like, red or blue?","빨강과 파랑 중 어느 색을 좋아해요?","말한 범위에서 선택을 부탁해요."],
 ],
 GV5:[
   ["네가 전화를 받았어요.","*Who called* you?","누가 너에게 전화했니?","전화한 사람이 비어 있어 Who가 주어예요. called가 바로 이어져요."],
   ["네가 전화를 걸었어요.","*Who did you call*?","너는 누구에게 전화했니?","주어는 you이고 궁금한 사람은 전화를 받은 쪽이에요. did가 과거 표시를 가져가요."],
 ],
 HV1:[
   ["어제 있던 장소","*Was Jin* at home?","진은 집에 있었니?","Jin was에서 was만 앞으로 옮겨요."],
   ["어제 한 행동","*Did Jin* stay home?","진은 집에 머물렀니?","stayed 대신 Did와 stay로 나눠요."],
 ],
 HV2:[
   ["긍정","She *went* home.","그 아이는 집에 갔어요.","go 자체를 과거형 went로 바꿨어요."],
   ["질문","*Did* she go home?","그 아이는 집에 갔나요?","과거 표시를 앞에서 했으니 go를 써요."],
   ["부정","She *didn’t* go home.","그 아이는 집에 가지 않았어요.","didn’t가 과거와 부정을 모두 담아요."],
 ],
 HV3:[
   ["내 예상","I think it *will rain*.","비가 올 것 같아.","내 생각을 바탕으로 내다봐요."],
   ["지금 정했어요.","I’ll *get* an umbrella.","내가 우산을 가져올게.","비 소식을 듣고 방금 하기로 한 일이에요."],
   ["어제 계획했어요.","I’m *going to buy* an umbrella.","우산을 살 예정이야.","이미 정한 계획을 전해요."],
   ["먹구름이 보여요.","It’s *going to rain*.","비가 오겠어.","지금 눈에 보이는 근거가 있어요."],
 ],
 HV4:[
   ["예전에 걸어 다녔어요.","I *used to walk* to school.","예전에는 걸어서 등교했어요.","예전 습관을 말해요. 뒤에 walk가 와요."],
   ["걸어서 다니기 편해요.","I *am used to walking* to school.","걸어서 등교하는 데 익숙해요.","지금 익숙한 상태라서 am이 있고 뒤에는 walking이 와요."],
 ],
 IV1:[
   ["아침마다 반복해요.","I *read* every morning.","매일 아침 읽어요.","말하는 지금 책이 없어도 습관은 현재형이에요."],
   ["바로 지금 하는 중이에요.","I *am reading* now.","지금 읽고 있어요.","지금 펼친 행동을 보여 줘요."],
   ["지금 아는 상태예요.","I *know* the ending.","결말을 알아요.","know는 보통 동작처럼 진행형으로 바꾸지 않아요."],
 ],
 IV2:[
   ["다녀온 날짜가 끝났어요.","I *went* there last year.","작년에 거기에 갔어요.","last year가 끝난 시점을 찍어 줘요."],
   ["현재까지의 경험","I *have been* there twice.","거기 두 번 가 봤어요.","지금까지 몇 번인지 세요."],
   ["현재 남아 있는 결과","I *have lost* my ticket.","표를 잃어버렸어요.","지금도 표가 없어 들어갈 수 없어요."],
 ],
 IV3:[
   ["전화가 올 때 요리 중","I *was cooking* when you called.","네가 전화했을 때 요리하고 있었어.","전화벨이 울리는 순간에도 요리를 하고 있었어요."],
   ["전화가 올 때 요리 끝","I *had finished cooking* when you called.","네가 전화했을 때 이미 요리를 끝냈어.","요리가 먼저 끝나고 그다음 전화가 왔어요."],
 ],
 IV4:[
   ["완성한 개수","I *have written* three pages.","세 쪽을 썼어요.","지금까지 끝낸 양을 세요."],
   ["활동을 이어 온 시간","I *have been writing* for an hour.","한 시간째 쓰고 있어요.","몇 쪽인지보다 쓰는 활동이 이어졌다는 데 초점이 있어요."],
 ],
 IV5:[
   ["여섯 시에 하는 중","At six, I *will be cooking*.","여섯 시에는 요리하고 있을 거예요.","그 시각의 모습을 떠올려요."],
   ["여섯 시까지 끝남","By six, I *will have finished* cooking.","여섯 시까지는 요리를 끝냈을 거예요.","그때까지 이미 끝낸 결과를 내다봐요."],
 ],
 JV1:[
   ["진이 곧 대표예요.","Jin *became a leader*.","진이 대표가 됐어요.","대표가 진을 설명해요. 주어와 보어가 같은 사람이에요."],
   ["진이 대표를 뽑아요.","Jin *chose a leader*.","진이 대표를 뽑았어요.","대표는 뽑는 행동의 대상이라 목적어예요."],
 ],
 JV2:[
   ["내가 받은 물건","She made *me a cake*.","그 아이가 내게 케이크를 만들어 줬어요.","나와 케이크는 서로 달라요. 받는 사람과 물건이에요."],
   ["나에게 생긴 변화","She made *me happy*.","그 아이가 나를 행복하게 했어요.","행복한 상태가 된 사람은 나예요."],
 ],
 JV3:[
   ["처음부터 끝까지 봤어요.","I saw him *cross* the road.","그가 길을 건너는 걸 봤어요.","출발부터 도착까지 한 사건을 통째로 말해요."],
   ["창밖을 잠깐 봤어요.","I saw him *crossing* the road.","그가 길을 건너고 있는 모습을 봤어요.","보던 순간의 동작을 보여 줘요. 다 건넜는지는 알 수 없어요."],
 ],
 JV4:[
   ["수리하는 사람","I had *Jin fix* my bike.","진에게 자전거를 고치게 했어요.","진이 직접 고치므로 fix를 써요."],
   ["수리받는 물건","I had *my bike fixed*.","자전거를 수리받았어요.","자전거가 고쳐지므로 fixed를 써요."],
 ],
 KV1:[
   ["그리는 게 즐거워요.","I enjoy *drawing*.","그림 그리기를 즐겨요.","enjoy가 받는 행동은 ing 모양이에요."],
   ["무엇을 할지 정했어요.","I decided *to draw*.","그림을 그리기로 했어요.","decide가 받는 행동은 to와 동사원형이에요."],
 ],
 KV2:[
   ["책을 덮었어요.","I stopped *reading*.","읽는 걸 멈췄어요.","그만둔 행동이 읽기예요."],
   ["걷다가 책을 폈어요.","I stopped *to read*.","읽으려고 멈췄어요.","걷는 걸 멈춘 목적이 읽기예요. 이제 읽기 시작해요."],
 ],
 KV3:[
   ["활동 이름","*Swimming* is fun.","수영은 재밌어요.","무엇이 재미있는지 답하는 주어예요."],
   ["진행 중인 행동","Jin is *swimming* now.","진은 지금 수영 중이에요.","is와 함께 지금 하는 행동을 보여 줘요."],
   ["사람 설명","The boy *swimming* there is Jin.","저기서 수영하는 소년은 진이에요.","어느 소년인지 알려 줘요."],
 ],
 KV4:[
   ["소녀가 직접 그려요.","Look at the girl *drawing* a cat.","고양이를 그리는 소녀를 봐요.","꾸며 주는 대상이 행동을 직접 해요."],
   ["고양이는 그림 속 대상이에요.","Look at the cat *drawn* by the girl.","그 소녀가 그린 고양이를 봐요.","고양이는 그려지는 쪽이므로 draw의 과거분사예요."],
 ],
 KV5:[
   ["기분을 만든 영화","The movie was *exciting*.","영화가 신났어요.","영화가 관객을 신나게 했어요."],
   ["기분을 느낀 사람","I was *excited*.","나는 신이 났어요.","그 영화를 보고 내가 느낀 감정을 말해요."],
 ],
 LV1:[
   ["누가 그렸을까요?","*Students* painted the wall.","학생들이 벽을 칠했어요.","행동한 학생부터 말해요."],
   ["벽이 어떻게 됐나요?","*The wall was painted*.","벽에 페인트칠이 됐어요.","칠해진 벽부터 소개해요."],
   ["누가 했는지도 추가해요.","The wall was painted *by students*.","학생들이 벽을 칠했어요.","벽부터 말하되 행동한 사람을 by 뒤에 붙여요."],
 ],
 LV2:[
   ["공사 중이라 통행 금지","The bridge *is being repaired*.","다리를 수리하고 있어요.","지금 작업을 하는 중이에요. being이 보여요."],
   ["작업을 마친 뒤 개통","The bridge *has been repaired*.","다리를 다 고쳤어요.","지금까지 완료한 결과를 말해요. has been이 보여요."],
 ],
 MV1:[
   ["만날 지점","Meet me *at* the library.","도서관에서 만나요.","만날 지점을 찍어요. 건물 내부를 강조하면 in the library예요."],
   ["이동하는 방향","Walk *to* the library.","도서관까지 걸어가세요.","도서관이 도착할 곳이에요."],
 ],
 MV2:[
   ["사람의 성격","She is *quiet*.","그 아이는 조용해요.","주인공의 특징을 설명해요."],
   ["말하는 방식","She speaks *quietly*.","그 아이는 조용히 말해요.","말하는 행동을 꾸며요."],
   ["소리에서 느낀 상태","Her voice sounds *soft*.","그 아이 목소리가 부드럽게 들려요.","목소리의 상태를 설명해서 형용사예요."],
 ],
 MV3:[
   ["빈도를 더하기 전","We *are* ready. We walk.","준비됐어요. 걸어요.","are와 walk의 자리를 먼저 살펴보세요."],
   ["be동사 뒤","We are *usually* ready.","우린 보통 준비돼 있어요.","상태를 잇는 are 다음에 넣어요."],
   ["일반동사 앞","We *usually* walk.","우린 보통 걸어요.","행동을 나타내는 walk 앞에 넣어요."],
 ],
 NV1:[
   ["이유가 뒤에 와요.","We stayed home *because* it rained.","비가 와서 집에 있었어요.","왜 집에 있었나요? 비가 왔기 때문이에요."],
   ["결과가 뒤에 와요.","It rained, *so* we stayed home.","비가 왔어요. 그래서 집에 있었어요.","비가 와서 어떻게 했나요? 집에 있었어요."],
 ],
 NV2:[
   ["누가 무엇을 했나요?","We stayed home *because it rained*.","비가 와서 집에 있었어요.","it과 동사 rained가 있는 문장이에요."],
   ["이유를 이름으로 말해요.","We stayed home *because of the rain*.","비 때문에 집에 있었어요.","the rain이라는 명사가 와서 of가 필요해요."],
 ],
 NV3:[
   ["비가 왔다는 문장","*Although it rained*, we played.","비가 왔지만 놀았어요.","뒤에 주어 it과 동사 rained가 있어요."],
   ["비라는 이름","*Despite the rain*, we played.","비에도 불구하고 놀았어요.","뒤에 명사 the rain을 붙여요. despite of로 쓰지 않아요."],
 ],
 NV4:[
   ["전하려던 목적","I spoke slowly *so that* Jin could follow.","진이 알아들을 수 있게 천천히 말했어요.","말하기 전에 품고 있던 목표예요."],
   ["실제로 생긴 결과","I spoke *so slowly that* Jin fell asleep.","너무 천천히 말해서 진이 잠들었어요.","so와 that 사이에 정도를 나타내는 slowly가 들어갔어요."],
 ],
 NV5:[
   ["답을 알아요.","I know *that* he is home.","그가 집에 있는 걸 알아요.","집에 있다는 내용을 전달해요."],
   ["답을 몰라요.","I wonder *whether* he is home.","그가 집에 있는지 궁금해요.","있을 수도 없을 수도 있어요."],
 ],
 NV6:[
   ["이유와 문장","We waited *because it rained*.","비가 와서 기다렸어요.","it rained는 문장이에요."],
   ["이유와 명사","We waited *because of the rain*.","비 때문에 기다렸어요.","the rain은 이름이에요."],
   ["예상 밖의 일과 문장","We ran *although it rained*.","비가 왔지만 뛰었어요.","although 뒤에 주어와 동사가 와요."],
   ["예상 밖의 일과 명사","We ran *despite the rain*.","비에도 불구하고 뛰었어요.","despite 뒤에는 명사가 와요."],
   ["시간과 명사","We ran *during the storm*.","폭풍이 몰아치는 동안 뛰었어요.","문장을 쓰려면 while the wind was blowing처럼 바꿔요."],
 ],
 OV1:[
   ["친구가 전화를 걸었어요.","The boy *who called me* smiled.","내게 전화한 소년이 웃었어요.","전화한 주인공은 소년이에요. who가 있어야 해요."],
   ["전화기가 울렸어요.","The phone *that rang* is mine.","울린 전화기는 내 거예요.","울린 것은 전화기예요. that이 주어예요."],
   ["내가 전화를 걸었어요.","The boy *that I called* smiled.","내가 전화한 소년이 웃었어요.","행동한 주어 I가 따로 있어요. that은 전화를 받은 대상이에요."],
   ["목적격 생략","The boy *I called* smiled.","내가 전화한 소년이 웃었어요.","전화를 받은 사람을 가리키는 that은 생략할 수 있어요."],
 ],
 OV2:[
   ["앞에 물건 이름이 없어요.","This is *what* I need.","이게 내가 필요한 거예요.","what에 이미 ‘것’이 포함돼요."],
   ["앞에 이름이 있어요.","This is the thing *that* I need.","이게 내가 필요한 거예요.","이미 the thing이 있어 뒤에서는 that으로 연결해요."],
 ],
 OV3:[
   ["공원에서 만났어요.","This is the park *where* we met.","여기가 우리가 만난 공원이에요.","우리가 만났다는 말에 장소를 붙여요."],
   ["공원을 방문했어요.","This is the park *which* we visited.","여기가 우리가 방문한 공원이에요.","무엇을 방문했는지에 대한 답이 공원이에요."],
   ["같은 장소를 길게 말해요.","This is the park *in which* we met.","여기가 우리가 만난 공원이에요.","in the park를 앞으로 이은 in which는 여기서 where와 같은 역할이에요."],
 ],
 OV4:[
   ["어떤 소식인지 골라요.","The news *that I heard* was good.","내가 들은 소식은 좋았어요.","무엇을 들었는지 비어 있어요. 그 대상이 news예요."],
   ["소식의 내용을 말해요.","The news *that we won* was good.","우리가 이겼다는 건 좋은 소식이었어요.","we won 자체로 완전해요. 소식의 내용이 우리가 이겼다는 거예요."],
 ],
 OV5:[
   ["여럿 중 골라요.","The girl *who won* is here.","이긴 여자아이가 왔어요.","어느 아이인지 알려 주려면 이겼다는 정보가 필요해요."],
   ["이미 아는 아이예요.","Mina, *who won*, is here.","민아가 왔는데 민아가 우승했어요.","민아가 누구인지 알아요. 쉼표 사이의 정보는 덧붙인 말이에요."],
 ],
 PV1:[
   ["비가 와야 계획이 바뀌어요.","*If it rains*, I’ll stay home.","비가 오면 집에 있을게요.","집에 있을 조건이에요. 미래여도 조건 안은 현재형이에요."],
   ["비가 올지 알고 싶어요.","I wonder *if it will rain*.","비가 올지 궁금해요.","궁금한 내용이 날씨예요. 내일 일을 묻는 이 자리에는 will을 쓸 수 있어요."],
 ],
 PV2:[
   ["오늘 시간이 생길 수도 있어요.","If I *have* time, I’ll go.","시간이 있으면 갈게요.","실제로 가능성을 열어 둬요."],
   ["지금 시간이 없어요.","If I *had* time, I would go.","시간이 있다면 갈 텐데.","지금과 다른 상황을 상상해서 had를 써요."],
 ],
 PV3:[
   ["결과도 어제예요.","If I had slept well, I *would have played* better yesterday.","잘 잤더라면 어제 더 잘했을 텐데.","지나간 경기까지 바꿔 상상해요."],
   ["결과는 지금이에요.","If I had slept well, I *would feel* better now.","잘 잤더라면 지금 기분이 더 좋을 텐데.","잠은 지난 일이지만 몸 상태는 지금이에요."],
 ],
 PV4:[
   ["지금 시간이 없어요.","I wish I *had* more time.","시간이 더 있으면 좋겠어요.","현재에 대한 바람이라 had를 써요."],
   ["어제 쉬지 못했어요.","I wish I *had rested* yesterday.","어제 쉬었더라면 좋았을 텐데.","후회하는 일이 과거라 had 뒤에 과거분사가 와요."],
 ],
 PV5:[
   ["허용되는 조건","Stay *as long as* you are quiet.","조용히만 하면 머물러도 돼요.","어떤 규칙을 지켜야 하는지 알려 줘요."],
   ["시간의 길이","Stay *as long as* you like.","원하는 만큼 오래 머물러요.","얼마 동안 있어도 되는지 알려 줘요."],
 ],
 QV1:[
   ["친구에게 바로 물어요.","Where *does he live*?","그는 어디 살아요?","직접 묻는 질문이라 does가 앞에 와요."],
   ["아는지 물어봐요.","Do you know where *he lives*?","그가 어디 사는지 알아요?","안쪽의 does가 사라지고 lives에 s가 돌아가요."],
 ],
 QV2:[
   ["진이 월요일에 한 말","Jin said, “*I will* call tomorrow.”","진이 “내일 전화할게.”라고 했어요.","진이 자신을 I라고 부르고 화요일을 내일이라고 말했어요."],
   ["금요일에 내가 전하는 말","Jin said *he would* call the next day.","진이 그다음 날 전화하겠다고 했어요.","말한 사람은 진이라 he, 월요일의 다음 날이라 the next day예요."],
 ],
 RV1:[
   ["10명 중 8명이 왔어요.","*Not all* students came.","전부 온 건 아니에요.","이 문장만으로는 온 사람 수를 알 수 없어요. 전원 출석은 아니에요."],
   ["10명 중 0명이 왔어요.","*No* students came.","한 명도 안 왔어요.","온 사람이 하나도 없다는 뜻이에요."],
 ],
 RV2:[
   ["찾은 사람을 강조","It was *Jin* that found the key.","열쇠를 찾은 사람은 바로 진이에요.","강조 틀을 벗기면 Jin found the key가 돼요."],
   ["긴 주인공을 뒤로 보냄","It was hard *to find the key*.","열쇠를 찾기는 어려웠어요.","무엇이 어려웠나요? 뒤의 to find the key가 진짜 주어예요."],
 ],
 RV3:[
   ["사람에게 다른 이름 붙이기","Jin, *our leader*, smiled.","우리 대표인 진이 웃었어요.","Jin과 our leader가 같은 사람이에요."],
   ["소식을 문장으로 풀이","The news *that we won* spread.","우리가 이겼다는 소식이 퍼졌어요.","소식의 내용을 문장으로 펼친 거예요."],
 ],
 SV1:[
   ["단어의 종류","*Music* means a lot to me.","음악은 내게 소중해요.","music은 이름을 붙인 말이라 명사예요."],
   ["문장의 주인공","*Music* helps me.","음악이 나를 도와줘요.","무엇이 돕나요? music이 주어예요."],
   ["행동의 대상","I love *music*.","음악을 사랑해요.","무엇을 좋아하나요? 같은 명사가 목적어로 쓰였어요."],
 ],
 SV2:[
   ["한 번의 산책","Let’s take *a walk*.","산책하자.","a 뒤의 walk는 한 번의 활동을 세는 이름이에요."],
   ["걷는 행동","I *walk* to school.","나는 걸어서 등교해요.","주어 I 뒤에서 내가 하는 일을 알려 주는 동사예요."],
   ["같은 철자, 다른 역할","I *walk* after dinner. It’s a short walk.","저녁 먹고 걸어요. 짧은 산책이에요.","첫 walk는 동작, 둘째는 short가 꾸미는 이름이에요."],
 ],
 CS1:reading,CV1:reading,
 AV1:[
 ['지우와 민서는 둘 다 150cm예요.','Jiwoo is *as tall as* Minseo.','지우는 민서만큼 키가 커요.','키가 같을 때는 as 두 개 사이에 tall을 넣어요.'],
 ['수아는 160cm, 지우는 150cm예요.','Sua is *taller than* Jiwoo.','수아는 지우보다 키가 커요.','둘의 차이를 말할 때 than 뒤에 비교 대상을 놓아요.'],
 ['세 사람 중 수아가 1등이에요.','Sua is *the tallest* of the three.','셋 중 수아가 가장 커요.','세 사람 가운데 최고인 한 사람을 고를 때 the tallest를 써요.']],
 AV2:[['두 건물의 높이를 비교해요.','This building is *taller* than that one.','이 건물이 저 건물보다 높아요.','tall은 한 음절이라 보통 뒤에 er을 붙여요.'],['두 건물의 가격을 비교해요.','This building is *more expensive* than that one.','이 건물이 저 건물보다 비싸요.','expensive는 세 음절이라 앞에 more를 놓아요.']],
 AV3:[['어제와 오늘만 비교해요.','Today is *better* than yesterday.','오늘은 어제보다 나아요.','good은 두 대상을 비교할 때 better가 돼요.'],['올해의 모든 날 중 오늘이 최고예요.','Today is *the best* day of the year.','오늘은 올해 최고의 날이에요.','여럿 중 으뜸을 고르면 good은 best가 돼요.']],
 AV4:[['이 펜이 100원 더 비싸요.','This pen is *more expensive*.','이 펜이 더 비싸요.','more가 비교를 만들어요. 차이가 얼마나 큰지는 말하지 않았어요.'],['이 펜은 가격이 열 배예요.','This pen is *much more expensive*.','이 펜이 훨씬 더 비싸요.','비교하는 말 more expensive 앞에 much를 더하면 차이가 크다는 뜻이에요.']],
 BV2:[
 ['수영장에 다니는 습관이 궁금해요.','*Do you* swim every week?','매주 수영하니?','수영할 줄 알아도 평소에 안 가면 No, I don’t.라고 해요.'],
 ['혼자 수영할 실력이 궁금해요.','*Can you* swim?','수영할 줄 아니?','매주 가지 않아도 할 줄 알면 Yes, I can.이라고 해요.'],
 ['지금 수건이 필요해요.','*Can you* pass me a towel?','수건 좀 건네줄래?','친구가 수건을 건네주기를 바라요. 지금 원하는 반응이 행동이에요.']],
 BV3:[['처음 반을 정하는 수영 코치가 물어요.','*Can you* swim?','수영할 줄 아니?','실력을 알려 주면 돼요. 당장 수영해 달라는 뜻은 아니에요.'],['짐을 든 친구가 문 앞에서 말해요.','*Can you* open the door?','문 좀 열어 줄래?','문이 열리기를 바라고 있어요. 실제로 열어 주면 부탁이 이루어져요.']],
 BV4:[['내가 문고리를 잡고 선생님께 물어요.','Can *I* open the door?','제가 문을 열어도 될까요?','문을 여는 사람은 나예요. 선생님의 허락을 기다려요.'],['내 두 손에 짐이 있어 친구에게 말해요.','Can *you* open the door?','문 좀 열어 줄래?','상대방에게 문을 열어 달라고 부탁해요.']],
 BV5:[['친구의 책을 빌려서 내가 읽고 싶어요.','*Can I* borrow your book?','네 책을 빌려도 될까?','내가 하고 싶은 일을 해도 괜찮은지 물어요.'],['친구의 짐이 많아 대신 들어 주려 해요.','*Can I* carry your books?','책을 들어 줄까?','내가 할 행동으로 친구를 돕고 싶어요. 도움이 필요한지 물어요.']],
 BV6:[['친구에게 빈자리를 물어요.','*Can I* sit here?','여기 앉아도 돼?','일상에서 편하게 허락을 구해요.'],['공식 행사에서 안내자에게 물어요.','*May I* sit here?','여기 앉아도 될까요?','허락을 구하는 뜻은 같아요. May I가 더 격식 있게 들려요.']],
 BV7:[['시험 중 계산기 사용은 금지예요.','You *must not* use a calculator.','계산기를 쓰면 안 돼요.','사용하면 규칙에 어긋나요.'],['계산기는 선택 사항이에요.','You *don’t have to* use a calculator.','계산기를 쓰지 않아도 돼요.','꼭 쓸 필요가 없다는 말이에요. 쓰고 싶으면 써도 돼요.']],
 BV8:[['학교 규칙에 정해져 있어요.','You *have to* wear a hat.','모자를 써야 해.','규칙이라 선택할 수 없어요.'],['햇볕이 강해서 친구가 권해요.','You *should* wear a hat.','모자를 쓰는 게 좋겠어.','친구가 더 나은 방법을 알려 줘요. 최종 결정은 내가 해요.']],
 BV9:[['이 지역의 여름 날씨를 소개해요.','It *can* rain here in summer.','이곳은 여름에 비가 올 수 있어요.','여름에 종종 생기는 일이에요.'],['오늘 오후의 날씨를 짐작해요.','It *may* rain this afternoon.','오늘 오후에 비가 올지도 몰라요.','이번에 일어날지 아직 모르는 일이에요.']],
 BV10:[['그가 벌써 소식을 알아요. 유나가 전화했나 봐요.','Yuna *must have called* him.','유나가 전화한 게 분명해요.','지금 아는 사실로 과거의 일을 추측해요.'],['그는 소식을 못 들었어요. 유나가 깜빡했어요.','Yuna *should have called* him.','유나가 전화했어야 했어요.','전화하지 않은 게 아쉬워요.']],
 CV2:[['어떤 책이 필요할까요?','I need a book *to read*.','읽을 책이 필요해요.','바로 앞의 book을 꾸며요.'],['왜 왔을까요?','I came *to read* a book.','책을 읽으러 왔어요.','온 목적을 덧붙여요.']],
 CV3:[['하고 싶은 행동이에요.','I want *to study*.','공부하고 싶어요.','동사원형 study 앞의 to예요.'],['가려는 장소예요.','I walk *to school*.','걸어서 학교에 가요.','to 다음에 장소 이름이 있어요. 방향을 나타내는 전치사예요.'],['기대하는 일이에요.','I look forward *to meeting* you.','만날 날을 기대해요.','look forward to에서 to는 전치사예요. 행동을 붙일 땐 meeting처럼 써요.']],
 CV6:[['내가 도서관에 가서 내가 공부해요.','I went there *to study*.','나는 공부하러 거기에 갔어요.','누가 공부할지 다시 말하지 않아도 주인공이 나예요.'],['내가 옮기고 친구가 앉아요.','I moved *so that she could sit down*.','그 아이가 앉을 수 있게 자리를 옮겼어요.','so that 뒤에 앉을 사람 she를 직접 적을 수 있어요.']]
}
