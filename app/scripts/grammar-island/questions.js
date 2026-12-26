// Preview only. Index 0 is the start square.
const subjects=['비교급','can · 능력','should · 조언']
const names=['fox','rabbit','treasure','rocket','elephant','giraffe','car','banana','turtle','cheetah','whale','apple','pizza','ice cream','plane','trophy']
const comparisons=[
[4,1,'big','bigger','코끼리가 토끼보다 커요.'],
[9,8,'fast','faster','치타가 거북이보다 빨라요.'],
[11,4,'light','lighter','사과가 코끼리보다 가벼워요.'],
[5,0,'tall','taller','기린이 여우보다 키가 커요.'],
[1,10,'small','smaller','토끼가 고래보다 작아요.'],
[13,12,'sweet','sweeter','아이스크림이 피자보다 달아요.'],
[8,1,'slow','slower','거북이가 토끼보다 느려요.'],
[14,6,'fast','faster','비행기가 자동차보다 빨라요.'],
[10,4,'heavy','heavier','대왕고래가 코끼리보다 무거워요.'],
[7,11,'long','longer','이 바나나가 이 사과보다 길어요.'],
[6,7,'expensive','more expensive','자동차가 바나나보다 비싸요.'],
[0,5,'short','shorter','여우가 기린보다 키가 작아요.'],
[8,6,'small','smaller','거북이가 자동차보다 작아요.'],
[13,7,'cold','colder','아이스크림이 바나나보다 차가워요.'],
[12,13,'good','better','내 생각에는 피자가 아이스크림보다 더 좋아요.'],
[9,1,'dangerous','more dangerous','치타가 토끼보다 더 위험해요.'],
[14,10,'fast','faster','비행기가 고래보다 빨라요.']]
const ability=[
[4,'lift','코끼리를 들어 올릴 수 있나요?','lift an elephant'],
[9,'run','치타처럼 빨리 달릴 수 있나요?','run as fast as a cheetah'],
[11,'peel','사과 껍질을 깎을 수 있나요?','peel an apple'],
[5,'draw','기린을 그릴 수 있나요?','draw a giraffe'],
[1,'jump','토끼처럼 뛸 수 있나요?','jump like a rabbit'],
[13,'make','아이스크림을 만들 수 있나요?','make ice cream'],
[8,'swim','수영할 수 있나요?','swim'],
[14,'fly','비행기를 조종할 수 있나요?','fly a plane'],
[10,'dive','물속으로 잠수할 수 있나요?','dive'],
[7,'spell','banana의 철자를 말할 수 있나요?','spell banana'],
[6,'drive','자동차를 운전할 수 있나요?','drive a car'],
[0,'sing','영어로 노래할 수 있나요?','sing in English'],
[8,'ride','자전거를 탈 수 있나요?','ride a bike'],
[11,'cut','사과를 두 조각으로 자를 수 있나요?','cut an apple in half'],
[12,'make','피자를 만들 수 있나요?','make a pizza'],
[9,'climb','나무에 오를 수 있나요?','climb a tree'],
[14,'make','종이비행기를 만들 수 있나요?','make a paper plane']]
const advice=[
[4,'heavy','My bag is too heavy.','가방이 너무 무거워.','carry fewer books'],
[9,'late','I am late every morning.','아침마다 늦어.','get up earlier'],
[11,'hungry','I am hungry.','배가 고파.','eat an apple'],
[5,'see','I can’t see the board.','칠판이 안 보여.','sit in the front row'],
[1,'lost','I lost my rabbit.','토끼를 잃어버렸어.','ask an adult for help'],
[13,'sweets','I eat too many sweets.','단것을 너무 많이 먹어.','eat less candy'],
[8,'swim','I can’t swim yet.','아직 수영을 못해.','take swimming lessons'],
[14,'trip','I have a flight tomorrow.','내일 비행기를 타.','pack your bag tonight'],
[10,'plastic','I want to keep the ocean clean.','바다를 깨끗하게 지키고 싶어.','use less plastic'],
[7,'breakfast','I often skip breakfast.','아침을 자주 걸러.','eat a banana in the morning'],
[6,'road','I want to cross the street.','길을 건너고 싶어.','look both ways'],
[0,'test','I have a test tomorrow.','내일 시험이 있어.','review your notes'],
[8,'tired','I feel tired.','피곤해.','get some rest'],
[13,'hot','It’s very hot today.','오늘 너무 더워.','drink some water'],
[12,'share','My friend forgot his lunch.','친구가 도시락을 놓고 왔어.','share your lunch'],
[9,'run','I want to run faster.','더 빨리 달리고 싶어.','practice every day'],
[14,'English','I want to speak English well.','영어를 잘하고 싶어.','speak English every day']]
function question(topic,i){
 if(topic===0){
  const [a,b,label,form,prompt]=comparisons[i-1]
  const left=a===10?'blue whale':names[a]
  const subject= i===15?'I think pizza':a===13?'Ice cream':i===10?'This banana':a===10?'A blue whale':(a===4||a===11?'An ':'A ')+left
  const obj=b===13||b===12?names[b]:i===10?'this apple':(b===4?'an ':'a ')+names[b]
  return {label,prompt,art:[a,b],words:[left,names[b]],task:'주어진 단어를 비교급으로 바꿔 한 문장으로 말해 보세요.',hints:['먼저 '+left+'부터 말하고, than 뒤에 '+names[b]+'을 넣어요.',label+' → '+form,subject+' is '+form+' than _____.'],answer:subject+' is '+form+' than '+obj+'.',note:label==='good'?'good은 better로 바뀌어요. gooder라고 쓰지 않아요.':label==='big'?'big은 g를 한 번 더 쓰고 -er를 붙여요.':form.startsWith('more ')?label+' 앞에 more를 써요. 뒤에 -er를 붙이지 않아요.':label.endsWith('y')?'끝 글자 y를 i로 바꾸고 -er를 붙여요.':'비교급 뒤에 than을 쓰고 비교 대상을 말해요.'}
 }
 if(topic===1){
  const [a,label,prompt,action]=ability[i-1]
  return {label,prompt,art:[a],words:[action],task:'할 수 있는지 can 또는 can’t로 한 문장을 말해 보세요.',hints:['할 수 있으면 can, 할 수 없으면 can’t','I + can 또는 can’t + 동사원형','I _____ '+action+'.'],answer:'I can '+action+'. / I can’t '+action+'.',note:'자기 능력에 맞는 쪽으로 대답하면 돼요.'}
 }
 const [a,label,line,prompt,action]=advice[i-1]
 return {label,prompt,art:[a],words:[line],task:'친구의 고민을 듣고 should로 조언해 보세요.',hints:['“너는 ~하는 게 좋겠어”로 시작해요.','You + should + 동사원형', 'You should '+action.split(' ')[0]+' _____.'],answer:'You should '+action+'.',note:'상황에 어울리는 다른 조언도 맞아요.'}
}
