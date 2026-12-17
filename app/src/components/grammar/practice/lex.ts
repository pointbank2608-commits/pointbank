// Parallel columns belong to one lexical entry (base, -ing, third person,
// past, participle). Repeated references in a frame always use that same row.
const lists:Record<string,string>={
 vowel:'apple|egg|orange|umbrella|eraser|envelope|apron|onion|alarm clock|empty box',
 plural:'watches:watchs|boxes:boxs|buses:buss|dishes:dishs|babies:babys|cities:citys|potatoes:potatos|tomatoes:tomatos|leaves:leafs|brushes:brushs',
 odd:'children:childs|men:mans|women:womans|teeth:tooths|feet:foots|mice:mouses|geese:gooses|oxen:oxes|sheep:sheeps|women:womens',
 liquid:'water|juice|tea|milk|lemonade|soda|oil|ink',
 animal:'dog|cat|rabbit|hamster|goat|cow|horse|pig|sheep|duck|turtle|bear|panda|tiger|lion|giraffe|zebra|fox|wolf|monkey|camel|parrot|deer|mouse|squirrel|frog|bird|chicken|donkey|pony|kitten|puppy',
 city:'Seoul|London|Tokyo|Paris|Busan|New York|Sydney|Rome|Berlin|Daegu|Toronto|Singapore',
 ache:'headache|toothache|stomachache|sore throat|backache|sore knee|sore neck',
 ing:'running:runing|swimming:swiming|lying:lieing|sitting:siting|writing:writeing|dancing:danceing|skating:skateing|jogging:joging|making lunch:makeing lunch|riding a bike:rideing a bike|taking notes:takeing notes|clapping:claping|smiling:smileing',
 boy:'Jin|Tom|Leo|Ben|Sam|Paul',
 girl:'Lina|Mina|Hana|Amy|Jane|Kate',
 double:'walk|run|swim|ride|break|rest|nap|look',

 v:'draw portraits|write stories|read comics|make videos|bake cookies|design posters|play chess|ride a bike|grow flowers|take photos|sing folk songs|teach art|study French|paint landscapes|collect stamps|play the flute|practice yoga|build models|play badminton|repair bikes|cook dinner|wash dishes|read poetry|train dogs|edit films|solve puzzles|plant trees|play volleyball|record music|learn languages|keep a diary|fold paper cranes|perform magic tricks|speak Spanish|write poems|make dolls|do crossword puzzles|draw maps|make sandwiches|weave baskets',
 task:'hold this bag|pass me the salt|open the window|close the gate|lend me a pen|move this chair|turn on the light|carry this box|check my spelling|read this note|call the office|bring some water|find my keys|explain the rule|take our photo|feed the rabbit|water the plants|show me the way|print the list|fix my bike|repeat the question|save me a seat|read the sign|translate this line|charge my phone|draw a map|lock the door|turn down the music|put away the cups|clean the board|wash the fruit|hang up this coat|count the chairs|post this letter|carry the basket|check the address|fold the towels|pick up the pencils|answer the phone|pack my lunch',
 job:'check the time|finish the project|collect the tickets|fill out the form|bring a towel|wear a badge|pack a lunch|copy the address|check the list|read the notice|print the schedule|wear a uniform|bring a notebook|lock the door|sign the card|send the report|join the meeting|return the books|call the coach|wash your hands|label your bag|save your work|pay the fee|wear a hat|clean your desk|ask for help|follow the map|prepare a speech|count the boxes|reserve a seat',
 act:'buy a ticket|write the report|take a break|eat lunch|find the key|leave early|choose a seat|meet the team|send the letter|catch the bus|forget the address|lose the map|go home|break the glass|sing a song|see the sign|make a mistake|speak to the coach|swim in the lake|give a talk|wear a coat|win the race|draw a picture|drink the juice|bring the files|take the train|do the dishes|throw the ball|tell the truth|take the test|hide the gift|build a snowman|ride the bus|write a note|eat breakfast|begin the lesson|grow tomatoes|feed the fish|hear the news|make a plan',
 help:'carry your bag|open the door for you|show you the way|pack your books|read the menu to you|fix your bike|help with your homework|find your seat|take your photo|bring you some tea|wash your cup|clean your desk|water your flowers|charge your phone|check your answers|call a taxi for you|wrap your gift|translate the message for you|walk you home|hold your coat',
 use:'use this desk|borrow a pencil|sit here|open the window|take a photo|leave early|join the game|use the printer|try again|bring a friend|look inside|park here|keep this copy|write in pencil|sit by the door|go outside|use the elevator|eat here|take notes|read this book|bring a camera|move this table|turn on the fan|change seats|charge a phone|play music|try this on|wear a cap|draw here|use the computer|check messages|take a break|start early|ask a question|invite a friend|borrow this ruler',
 he:'Mina|Leo|my sister|the coach|our teacher|the new student|the captain|the singer|the artist|the dancer|our neighbor|the visitor|the librarian|the writer|the guide|the chef|the driver|my brother|your friend|the farmer|the photographer|the actor|the pianist|the child|the designer|my cousin|the musician|the doctor|the nurse|the manager|the principal|the student',
 name:'Mina|Jin|Julie|Leo|Jiwoo|Tom|Amy|Brian|Hana|Ben|Nora|Paul',
 we:'we|they|my friends|the twins|the students|the teachers|the players|the children|our neighbors|the girls|the boys|the guests|the visitors|the volunteers|the singers|the dancers|the artists|the campers',
 people:'students|teachers|dancers|artists|players|children|winners|visitors|guests|singers|runners|swimmers|actors|doctors|writers|volunteers|coaches|drivers|musicians|readers|members|campers|teenagers|adult learners|cooks|guides|friends|reporters|fans|workers|designers|parents',
 thing:'book|ruler|cup|toy|phone|hat|plate|bag|ball|ticket|pencil|key|coin|notebook|lamp|watch|brush|ring|box|scarf|sock|shoe|wallet|fork|spoon|bottle|towel|shirt|card|map|camera|mirror|gift|pen|stamp|poster|balloon|flower|picture|crayon',
 mass:'water|milk|rice|juice|sugar|salt|bread|flour|tea|coffee|soup|oil|paint|cheese|honey|butter|sand|yogurt|jam|lemonade',
 color:'red|green|blue|black|white|yellow|purple|pink|brown|gray',
 place:'station|library|cinema|theater|park|museum|sports center|market|mall|bakery|pool|zoo|beach|bridge|hotel|airport|stadium|cafe|hospital|school|post office|bank|restaurant|bus stop|town hall|bookstore|flower shop|lake|fountain|playground|garden|gym',
 room:'lab|classroom|kitchen|studio|hall|office|garage|library|shop|gym|lobby|museum|hotel|theater|cafe|tent',
 time:'at noon|at night|after lunch|before breakfast|after class|after school|at sunset|before dinner|in the morning|in the afternoon|at six|at seven|at eight|at nine|before school|after practice',
 freq:'every morning|on Fridays|every weekend|every day|twice a week|on Sundays|after school|before lunch|every summer|on Saturdays',
 day:'Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday',
 num:'two|three|four|five|six|seven|eight|nine|ten|twelve',
 date:'March|April|May|June|July|August|September|October|November|December|January|February',
 mood:'tired|sleepy|busy|nervous|excited|happy|worried|hungry|thirsty|sad|angry|quiet|cheerful|calm|lonely|bored|curious|upset|surprised|confused|scared|proud|shy|brave|patient|serious|friendly|kind|careful|honest|helpful|polite',
 state:'ready|busy|here|back|away|outside|inside|late|early|at home|at school|in class|on the bus|in the garden|at work|on time|in the library|upstairs|downstairs|in the kitchen|in the hall|in the office|nearby|in town|at the park|at the station|at the airport|in the gym|in the lab|at the door',
 short:'tall:taller:tallest|short:shorter:shortest|long:longer:longest|fast:faster:fastest|slow:slower:slowest|old:older:oldest|small:smaller:smallest|light:lighter:lightest|strong:stronger:strongest|high:higher:highest|new:newer:newest|cheap:cheaper:cheapest|dark:darker:darkest|bright:brighter:brightest|cold:colder:coldest|warm:warmer:warmest',
 spell:'big:bigger:biggest:biger:bigest|hot:hotter:hottest:hoter:hotest|thin:thinner:thinnest:thiner:thinest|fat:fatter:fattest:fater:fatest|wet:wetter:wettest:weter:wetest|sad:sadder:saddest:sader:sadest|easy:easier:easiest:easyer:easyest|happy:happier:happiest:happyer:happyest|heavy:heavier:heaviest:heavyer:heavyest|busy:busier:busiest:busyer:busyest|sunny:sunnier:sunniest:sunnyer:sunnyest|pretty:prettier:prettiest:prettyer:prettyest|large:larger:largest:largeer:largeest|nice:nicer:nicest:niceer:niceest|wide:wider:widest:wideer:wideest|safe:safer:safest:safeer:safeest',
 long:'expensive|colorful|beautiful|useful|popular|interesting|impressive|attractive|creative|original|unusual|practical|valuable|elegant|delicate|appealing|unusual|stylish|traditional|memorable|remarkable|important|decorative|powerful|complicated|detailed|striking|effective|exciting|surprising',
 work:'story|film|novel|song|picture|painting|play|poem|design|poster|drawing|photo|sculpture|video|portrait|comic|cartoon|book|show|performance',
 event:'show|game|match|concert|lesson|class|meeting|tour|play|race|contest|festival|rehearsal|party|workshop|practice session|trip|lecture|camp|test',
 food:'rice|toast|soup|salad|cake|tea|milk|lemonade|fruit|pasta|coffee|pizza|noodles|yogurt|bread|juice|sandwiches|apples|pears|grapes|bananas|cookies|berries|pancakes|carrots|potatoes|cherries|oranges|eggs|nuts',
 adj:'cold|windy|cloudy|rainy|foggy|sunny|hot|humid|warm|cool|chilly|dry|snowy|stormy|wet|freezing',
 weather:'the rain|the snow|the heat|the fog|the storm|the strong wind|the cold weather|the heavy rain|the traffic|the delay',
 cause:'it rained|it snowed|it was cold|the road was icy|the wind was strong|the bus was late|we were tired|it was dark|the weather was bad|we had little time',
 motion:'run|jump|swim|dance|sing|laugh|smile|wave|skate|ski|walk|clap|sit|sleep|cry|shout|yawn|stand|sneeze|cough',
 fix:'paint:painted|repair:repaired|wash:washed|clean:cleaned|move:moved|fix:fixed|check:checked|inspect:inspected|replace:replaced|photograph:photographed',
 object:'chair|desk|car|boat|bus|truck|bench|table|gate|fence|door|bike|sign|wall|ladder|cabinet|shelf|box|cart|piano',
 pair:'he:him:his:himself|she:her:her:herself|we:us:our:ourselves|they:them:their:themselves|I:me:my:myself',
 owner:'we:our:ours|they:their:theirs|I:my:mine|you:your:yours|she:her:hers',
 manner:'slow:slowly|quick:quickly|careful:carefully|quiet:quietly|polite:politely|loud:loudly|clear:clearly|gentle:gently|soft:softly|beautiful:beautifully',
 feeling:'exciting:excited|boring:bored|surprising:surprised|confusing:confused|amazing:amazed|disappointing:disappointed|moving:moved|inspiring:inspired|relaxing:relaxed|annoying:annoyed',
 easy:'easy|hard|fun|difficult|important|exciting|interesting|helpful|useful|rewarding|relaxing|good|necessary|possible|great|enjoyable',
 jobname:'teacher|doctor|nurse|writer|chef|cook|scientist|singer|dancer|pilot|designer|driver|painter|photographer|reporter|lawyer|farmer|baker|musician|poet|director|dentist|librarian|coach|guide|vet|firefighter|police officer|magician|swimmer',
}
const irregular:Record<string,string>={
 hang:'hung hung',draw:'drew drawn',write:'wrote written',read:'read read',make:'made made',ride:'rode ridden',grow:'grew grown',take:'took taken',sing:'sang sung',teach:'taught taught',keep:'kept kept',speak:'spoke spoken',do:'did done',weave:'wove woven',hold:'held held',lend:'lent lent',bring:'brought brought',find:'found found',show:'showed shown',feed:'fed fed',put:'put put',wear:'wore worn',pay:'paid paid',buy:'bought bought',eat:'ate eaten',leave:'left left',choose:'chose chosen',meet:'met met',send:'sent sent',catch:'caught caught',forget:'forgot forgotten',lose:'lost lost',go:'went gone',break:'broke broken',see:'saw seen',swim:'swam swum',give:'gave given',win:'won won',drink:'drank drunk',throw:'threw thrown',tell:'told told',hide:'hid hidden',build:'built built',begin:'began begun',hear:'heard heard',run:'ran run',sit:'sat sat',sleep:'slept slept',stand:'stood stood'
}
function inflect(phrase:string){
 const [v,...rest]=phrase.split(' ')
 const stem=v+(['run','swim','win','sit','clap','begin','forget','plan'].includes(v)?v.at(-1):'')
 const ing=(v.endsWith('e')&&!v.endsWith('ee')?v.slice(0,-1):stem)+'ing'
 const third=/[^aeiou]y$/.test(v)?v.slice(0,-1)+'ies':v+(/(s|x|sh|ch|o)$/.test(v)?'es':'s')
 const regular=/[^aeiou]y$/.test(v)?v.slice(0,-1)+'ied':stem+(v.endsWith('e')?'d':'ed')
 const [past,pp]=irregular[v]?.split(' ')??[regular,regular]
 return [v,ing,third,past,pp].map(w=>[w,...rest].join(' '))
}
const verbs=['v','task','act','help','use','job','motion']
export const lex:Record<string,string[][]> = Object.fromEntries(Object.entries(lists).map(([key,line])=>[key,[...new Set(line.split('|'))].map(s=>verbs.includes(key)?inflect(s):s.split(':'))]))
lex.thing=lex.thing.map(([s])=>[s,s==='scarf'?'scarves':s+(/(s|x|sh|ch)$/.test(s)?'es':'s')])

lex.numDate=Array.from({length:28},(_,i)=>[String(i+1)])
lex.measure=Array.from({length:32},(_,i)=>{
  const small=8+i%9, diff=2+i%7
  return ['색 끈은 '+(small+diff)+'cm, 내 끈은 '+small+'cm예요.',String(diff),String(small+diff)]
})
lex.day=lex.day.map(([n])=>[n,n+'s'])
lex.heObj=lex.he
lex.reg=lex.v.filter(([phrase])=>!irregular[phrase.split(' ')[0]])
lex.work=lex.work.map(([n])=>[n,n==='story'?'stories':n+'s'])
lex.jobname=lex.jobname.map(([n])=>[n,n==='coach'?'coaches':n+'s'])
lex.soup=lex.food.filter(([n])=>!n.endsWith('s'))
lex.shortTask=lex.task.filter(([s])=>!(/\b(me|my|our)\b/.test(s)))
