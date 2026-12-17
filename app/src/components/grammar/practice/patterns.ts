// Each pair is [intended form / specific error]. Text before ~ is visible evidence.
export const patterns = `A01 둘을 견줄 때는 비교급 뒤에 than으로 상대를 이어요.|The $color $thing is [longer/long] than mine.|My $thing is [lighter/light] than the $color one.|$he is taller [than/then] $name.
A02 짧은 모음 뒤 끝 자음, 자음 뒤 y, 끝 e를 확인해요.|$spell → 더 [ $spell1/$spell3 ]|$spell → 비교급 [ $spell1/$spell2 ]|$spell → 비교할 때 철자가 맞는 쪽 [$spell1/more $spell1]
A03 긴 형용사 앞에 more를 쓰고 비교 상대는 than으로 이어요.|This $work is [more/most] $long than mine.|Her $work is more $long [than/then] his.|두 작품 중 이쪽이 더 그래요.~Of the two $work1, this one is [more/less] $long.
A04 더 좋으면 better, 더 나쁘면 worse예요. 수나 양이 늘면 more, 양이 줄면 less예요.|더 좋은 쪽이에요.~This $work is [better/best] than the last one.|더 나쁜 쪽이에요.~The new $work is [worse/worst] than the old one.|I need a [better/gooder] $thing than this.|개수가 더 많아요.~$he has [more/most] $thing1 than I do.|양이 더 적어요.~$he used [less/least] $mass than I did.
A05 비교급을 강조할 때 much, even, far, still을 써요.|The $color $thing is [much/very] heavier than mine.|This $work is [even/more] more $long than hers.|Their $work looks [far/very] better than ours.
A06 두 수의 차이를 비교급 앞에 놓아요.|$measure~The $color string is [$measure1/$measure2] cm longer than mine.|$measure~My string is [$measure1/$measure2] cm shorter than the $color string.
A07 셋 이상 중 1등은 the와 최상급으로 말해요.|Of all the $thing1 here, this is the [lightest/lighter].|$name is the [tallest/taller] among all the $people at the $place.|This is the [oldest/older] $thing in the whole museum.
A08 가장 높은 정도는 -est 계열이에요. 끝 철자의 변화도 확인해요.|$spell → 가장 [$spell2/$spell4]|$spell → 최상급 [$spell2/$spell1]|$spell → 최상급을 한 단어로 [$spell2/most $spell2]
A09 긴 형용사의 가장 높은 정도는 the most로 나타내요.|This is the [most/more] $long $work of all.|Of all our $work1, hers is the [most/much] $long.|I chose the [most/more] $long $work in the whole collection.
A10 최고는 best, 최악은 worst예요. 가장 많으면 most, 양이 가장 적으면 least예요.|최고였어요.~That was the [best/better] $event of my life.|최악이었어요.~It was the [worst/worse] $work of all.|This is the [best/most best] $thing I have ever seen.|가장 많이 모았어요.~Of all the students, $name collected the [most/more] $thing1.|양이 가장 적어요.~Of the three, $he used the [least/less] $mass.
A11 여럿 중 하나라서 one of 뒤에 복수 명사를 써요.|This is one of the oldest [$thing1/$thing] in $city.|$name is one of the best [$jobname1/$jobname] in town.|One of the largest [$thing1/$thing] at the $place is missing.
A12 as와 as 사이에는 기본 모양을 넣어요.|The $color $thing is as [heavy/heavier] as mine.|$name is as [tall/taller] as $he.|My $work is as [$long/more $long] as yours.
A13 같은 정도에 못 미친다고 할 때 not as 뒤에 원급을 써요.|My $thing is not as [new/newer] as yours.|The old $work isn't as $long [as/than] the new one.|그만큼 크지는 않아요.~The $color $thing is [not as/just as] big as mine.
A14 함께 변할 때는 두 비교급 앞에 각각 the를 붙여요.|The more I $v, [the/than] better I get at it.|[The/As] harder we try to $v, the more we learn.|The more you $v, the [easier/easy] it gets.
A15 한 무리에서 최고인 하나를 다른 모든 대상과 비교해요.|하나만 가장 오래됐어요.~This $thing is older than any [other/another] $thing here.|혼자 1등이에요.~[No/Every] other $jobname here is as fast as $name.
A16 점점 더 변할 때 비교급을 and로 연결해요.|The $thing is getting lighter [and/than] lighter.|This $work is becoming more [and/than] more $long.|$name is getting [better and better/good and better] at $v1.
A17 배수 뒤에는 as와 원급, as를 이어요.|The $color $thing is twice as [heavy/heavier] as mine.|My $thing costs three times [as/than] much as yours.|This $place is twice as large [as/than] that one.
A18 둘 중 덜한 정도는 less로 말해요.|이쪽이 덜 그래요.~This $work is [less/more] $long than yours.|My $work is less $long [than/as] his.|덜하다는 뜻이에요.~The new $work is [less/least] $long than the original.
A19 셋 이상에서 가장 낮은 정도는 the least예요.|가장 덜 그래요.~Of all the entries, this $work is the [least/most] $long.|I picked the [least/less] expensive $thing of the five.|This was the [least/less] $long $work of all.
A20 prefer 뒤에는 더 좋아하는 것부터 쓰고 to로 연결해요.|I prefer $food [to/than] $food_.|$he prefers $v1 [to/than] watching TV.|Do you prefer $food [to/then] $food_?
A21 낱개 수가 같을 때 as many와 복수 명사를 써요.|I have as [many/much] $thing1 as you do.|We bought as many [$thing1/$thing] as they did.|There are as [many/much] $people here as there.
A22 양이 같을 때 as much 뒤에 셀 수 없는 명사를 써요.|We used as [much/many] $mass as they did.|I need as much $mass [as/than] you do.|They bought as [much/many] $mass as $name did.
B01 can은 할 줄 안다는 뜻이고 can't는 할 줄 모른다는 뜻이에요.|혼자 할 줄 알아요.~I [can/can't] $v on my own.|아직 못 해요.~$he [can't/can] $v yet.|실력을 말해요.~$he can [$v/$v2] very well.
B02 상대의 실력을 물을 때 Can you 뒤에 동사원형을 이어요.|실력을 확인하는 면접이에요.~[Can/Are] you $v without help?|할 줄 아는지 물어요.~Can you [$v/$v1] on your own?|상대의 실력이 궁금해요.~Can [you/I] $v well?
B03 부탁을 받는 사람이 you이고 그 뒤에는 동사원형이 와요.|상대에게 해 달라고 부탁해요.~Can [you/I] $task, please?|친구에게 지금 부탁해요.~Can you please [$task/$task1]?|상대가 도와주길 바라요.~[Can/Did] you $shortTask for me right now?
B04 내가 해도 되는지 물을 때 Can I 뒤에 동사원형을 써요.|내가 해도 되는지 물어요.~Can [I/you] $use?|내가 허락을 구해요.~Can I [$use/to $use], please?|내가 해도 될지 물어요.~[Can/Am] I $use today?
B05 상대에게 허락할 때 You can 뒤에 동사원형을 써요.|허락하는 대답이에요.~Yes, you [can/can't] $use.|허락해 줘요.~You can [$use/$use1] now.|친구에게 해도 된다고 해요.~Sure, [you/I] can $use today.
B06 내 도움을 제안할 때 행동할 사람은 I예요.|내가 돕겠다고 제안해요.~Can [I/you] $help?|상대를 도울까요?~Can I [$help/to $help]?|내가 해 줄지 물어요.~[Can/Am] I $help now?
B07 가끔 일어날 수 있는 일은 can 뒤에 동사원형을 써요.|It can [get/gets] very $adj here in March.|The $place can [be/is] crowded on Saturdays.|Even $people can [make/makes] mistakes.
B08 금지하는 말은 can't 다음에 동사원형을 써요.|규칙상 금지예요.~You [can't/can] $use on $day.|금지 안내예요.~Visitors can't [$use/to $use] today.|여기서는 허용하지 않아요.~Sorry, you [can't/can] $use.
B09 격식을 갖춰 내 허락을 구할 때 May I 뒤에 원형을 써요.|제가 해도 될까요?~May [I/you] $use, please?|정중하게 허락을 구해요.~May I [$use/$use1]?|내가 해도 될지 물어요.~[May/Do] I $use now, please?
B10 may로 허락할 때 상대를 먼저 쓰고 동사원형을 이어요.|해도 된다고 허락해요.~You [may/may not] $use today.|허락하는 말이에요.~You may [$use/to $use] now.|상대에게 허락해요.~Yes, [you/I] may $use.
B11 확실하지 않은 가능성은 may 뒤에 동사원형을 붙여요.|$he may [be/is] $state now.|It may [get/gets] $adj tonight.|$he may [$act/$act2] tomorrow.
B12 반드시 해야 할 때 must와 동사원형을 써요.|필수 규칙이에요.~You [must/must not] $job.|의무를 말해요.~You must [$job/to $job] first.|반드시 해야 해요.~You [must/don't have to] $job today.
B13 have to는 주어에 따라 has to로 바뀌어요.|$he [has/have] to $task.|$we [have/has] to $task today.|Do you [have/has] to $job?
B14 must not은 하면 안 된다는 금지예요.|절대 금지예요.~You [must not/must] $use.|해서는 안 돼요.~You [mustn't/don't have to] $use today.|금지하는 문장이에요.~You must not [$use/to $use] now.
B15 안 해도 되는 일은 don't have to로 나타내요.|하지 않아도 돼요.~You [don't have to/mustn't] $job.|선택 사항이에요.~$he doesn't [have/has] to $task.|필수는 아니에요.~$we [don't/doesn't] have to $task today.
B16 should는 권하는 말이에요. 행동은 원형으로 써요.|해 보는 게 좋겠다고 권해요.~You [should/shouldn't] $job.|친구에게 권해요.~You should [$job/to $job] first.|조언을 구해요.~Should I [$shortTask/$shortTask1]?
B17 지금 사실일 리가 없을 때 can't를 써요.|그곳에 있을 리 없어요.~$he [can't/must] be at the $place.|그런 상태일 리 없어요.~$he [can't/must] be $mood.|그 사람 물건일 리 없어요.~That [can't/must] be $name's $thing.
B18 앞으로의 예측은 will 다음에 동사원형을 써요.|I think $he will [$act/$act2] tomorrow.|It will [be/is] $adj on $day.|I think $he [will/was] be $state soon.
B19 방금 결정한 행동은 I'll 뒤에 원형을 붙여 말해요.|지금 하기로 했어요.~OK, I'll [$shortTask/$shortTask3].|지금 결정했어요.~All right, I [will/am] $shortTask now.|방금 마음을 정했어요.~Then I [will/did] $shortTask right now.
B20 상대에게 부탁할 때 Will you 다음에 원형을 써요.|상대에게 부탁해요.~Will [you/I] $task, please?|부탁을 건네요.~Will you please [$task/to $task]?
B21 예전의 능력은 could 뒤에 동사원형을 써요.|When I was ten, I could [$v/$v3].|어렸을 때 가능했어요.~$he [could/can] $v at the age of nine.|By age twelve, I could [$v/$v1] well.
B22 Could you로 정중하게 부탁할 때 행동은 원형으로 써요.|부탁해요.~Could you [$task/to $task], please?|상대에게 부탁해요.~Could [you/I] please $task?
B23 과거에 틀림없이 했다고 짐작할 때 must have와 과거분사를 써요.|한 게 분명해요.~$he [must/can't] have $act4.|틀림없이 그랬어요.~$he must have [$act4/$act] yesterday.
B24 했을지도 모른다는 말은 may have와 과거분사예요.|과거에 그랬을지도 몰라요.~$he may [have/has] $act4.|확신 없이 추측해요.~$he may have [$act4/$act] yesterday.
B25 안 했던 일을 후회하면 should have와 과거분사를 써요.|안 해서 후회해요.~I [should/shouldn't] have $act4.|했어야 했어요.~We should have [$act4/$act] yesterday.
B26 부탁에 응하면 Sure, 거절하면 Sorry와 할 수 없다는 말을 함께 써요.|부탁을 받아들여요.~Can you $task? — [Sure, I can./Sorry, I can't.]|거절해야 해요.~Can you please $task? — [Sorry, I can't./Of course!]
B27 조동사 바로 뒤에는 동사원형이 와요.|$he can [$v/$v2].|$he will [$task/$task1] tomorrow.|You should [$job/to $job].
B28 과거에 그랬을 리 없다는 말은 can't have와 과거분사예요.|했을 리가 없어요.~$he [can't/must] have $act4 yesterday.|과거 일을 강하게 부정해요.~$he can't have [$act4/$act].
B29 했던 일을 후회하면 shouldn't have 뒤에 과거분사를 써요.|이미 해서 후회해요.~I [shouldn't/should] have $act4 yesterday.|하지 말았어야 해요.~We shouldn't have [$act4/$act].
B30 과거에 해야 했던 일은 had to 뒤에 동사원형을 써요.|Yesterday I [had/have] to $shortTask.|Last $day, $he had [to $task/$task1].
B31 미래를 부정하려면 won't 뒤에 동사원형을 써요.|내일 하지 않을 거예요.~$he [won't/will] $task tomorrow.|미래의 부정이에요.~$we won't [$v/to $v] next year.
B32 약속할 때 I'll 뒤에는 원형을 이어요.|약속하는 말이에요.~I promise I'll [$shortTask/$shortTask1].|앞으로 꼭 하겠다고 약속해요.~I [will/won't] $shortTask, I promise.
B33 틀림없다고 판단하면 must be를 써요.|틀림없이 그런 상태예요.~$he [must/can't] be $mood.|분명 그곳에 있을 거예요.~$he must [be/is] at the $place.
B34 확신하지 못하는 가능성은 might 뒤에 동사원형을 써요.|$he might [$act/$act2] later.|It might [be/is] $adj next $day.|$name might [be/being] $state by now.
B35 과거의 불확실한 가능성은 might have와 과거분사예요.|$he might have [$act4/$act] last $day.|그랬을지도 몰라요.~$he might [have/has] $act4 already.
B36 be able 뒤에는 to와 동사원형을 써요.|$he will be able [to $v/$v1] soon.|$we [are/is] able to $v now.|I was able [to $shortTask/$shortTask3] yesterday.
B37 had better 뒤에는 to 없이 원형을 써요.|경고가 섞인 충고예요.~You had better [$job/to $job].|늦기 전에 하라고 해요.~You [had/have] better $job now.
B38 ought 뒤에는 to와 동사원형이 와요.|You ought [to $job/$job].|$he ought to [$task/$task2] soon.
B39 would rather 뒤에는 원형을 써요. 두 번째 선택 앞에는 than이 와요.|I would rather [$v/to $v] than watch TV.|$he would rather $v [than/to] stay in bed.
B40 정중하게 상대의 행동을 부탁할 때 Would you와 원형을 써요.|상대에게 부탁해요.~Would [you/I] $task, please?|정중한 부탁이에요.~Would you please [$task/$task1]?
B41 과거에 반복했던 행동은 would와 원형으로 나타낼 수 있어요.|As a child, I would [$v/$v3] on Sundays.|Back then, $he would often [$v/to $v].
B42 내가 해 줄지 제안할 때 me 뒤에는 to와 동사원형이 와요.|내가 돕겠다고 제안해요.~Would you like [me/I] to $help?|내가 도움을 제안해요.~$name, would you like me [to $help/$help1] before the $event?
C01 to로 시작한 행동 전체가 주어라 단수로 받아요.|To $v [is/are] $easy.|[To/For] $v takes patience.
C02 원하거나 결정한 행동은 to와 동사원형으로 이어요.|$he decided [to $v/$v1].|I want [to $v/$v1] next year.
C03 is 뒤에서 목표의 내용을 to와 동사원형으로 풀어요.|My goal is [to $v/to $v1].|$name's dream is [to become/becomes] a $jobname.
C04 앞 명사의 쓰임을 뒤에서 to와 동사원형으로 설명해요.|보여 줄 물건이에요.~I need a $thing [to show/to showing] the class.|읽을거리를 찾아요.~$he needs something [to read/to reads] at the $place.
C05 앞 명사를 뒤의 전치사에 연결해요. 같은 대상을 또 쓰지 않아요.|함께 할 사람이에요.~I need someone to $v [with/with them].|활동할 방이에요.~We found a room to $v [in/in it].
C06 행동의 목적은 to와 동사원형으로 말해요.|하려고 모였어요.~We met [to $v/to $v1].|목적을 말해요.~$he went outside [to $shortTask/for $shortTask].
C07 감정이 생긴 이유를 to 뒤에 이어요.|I am glad [to see/to saw] $he.|$he was happy [to $v/to $v3] with us.
C08 판단한 근거는 to에 행동의 기본형을 붙여요.|그렇게 하다니 친절해요.~It was kind of $he [to $task/to $task3].|배운 활동은 $v예요.~You must be talented [to $v/to $v2] so well.
C09 나중에 일어난 결과를 to 뒤에 써요.|자라서 그 직업을 갖게 됐어요.~$name grew up [to be/to was] a $jobname.|가 보니 문이 닫혀 있었어요.~We got to the $place only [to find/to found] it closed.
C10 It을 먼저 두고 실제 내용을 to로 이어요.|[It/They] is $easy to $v.|Is [it/its] $easy to $v?
C11 행동하는 사람은 for 뒤에 목적격으로 넣어요.|It is $easy for [us/we] to $v.|It's hard [for/of] $he to $v.
C12 친절함처럼 사람의 성품을 평가할 때 of를 써요.|It was kind [of/at] you to $task.|It was thoughtful of [him/he] to $task.
C13 먼저 일어난 일은 to have와 과거분사로 말해요.|$he seems [to have/to has] $act4 already.|$name appears to have [$act4/$act] yesterday.
C14 너무 어려서 못 하는 일은 too 뒤에 특징을 놓고 to로 이어요.|너무 어려서 못 해요.~$he is [too/very] young to $v.|너무 바빠서 못 해요.~I'm too busy [to $task/for $task].
C15 충분한 정도를 나타내는 enough는 형용사 뒤에 놓아요.|$he is [old enough/enough old] to $v.|We are ready enough [to $task/to $task1].
C16 의문사 뒤에 to와 동사원형을 붙여요.|방법을 몰라요.~I don't know [how/whose] to $v.|$he showed me how [to $task/$task3].
C17 want, hope, decide, plan 뒤의 행동은 to와 원형으로 써요.|$he {hopes;wants;plans;decides} [to $v/to $v1].|We {hope;plan;want;decided} [to $shortTask/$shortTask2].
C18 would like 뒤의 행동은 to와 원형으로 이어요.|$he would like [to $v/$v2].|Would you like [to $v/to $v3] with $he?
C19 to가 이끄는 행동을 부정하려면 not to로 시작해요.|하지 않기로 했어요.~We decided [not to/to] $v.|하지 말아 달라고 했어요.~I asked $heObj [not to/not] $shortTask.
C20 앞의 대상이 뒤 동작의 목적어이므로 it을 반복하지 않아요.|This $thing is easy to [carry/carry it].|The $place is hard to [find/find it].
C21 It 뒤에 평가를 말하고 that으로 문장을 이어요.|It is clear [that/to] $he is $state.|[It/Its] is true that $we $v.
D01 하나를 말할 때 첫소리가 모음이면 an, 자음이면 a예요.|I found [a/an] $thing.|$he needs [an/a] $vowel.|$name has [an/a] orange $thing.
D02 둘 이상이면 명사를 복수로 써요.|At the $place, I counted $num [$thing1/$thing].|We need $num [$plural/$plural1].
D03 불규칙 복수는 단어 모양도 바뀌어요.|There are $num [$odd/$odd1] in the picture.|$he drew $num [$odd/$odd1].
D04 셀 수 있는 낱개와 양을 구별해요.|I need [some/a few] $mass.|We counted [several/much] $thing1.
D05 단위를 여러 개 말할 때 단위에 복수 표시를 해요.|$he bought $num [bottles/bottle] of $liquid.|I need $num [bags/bag] of $thing1.
D06 있는 양은 some, 부정문에서 하나도 없음은 any로 표현해요.|조금 있어요.~There is [some/any] $mass left.|하나도 없어요.~We don't have [any/many] $mass at all.|몇 개 있어요.~$he has [some/much] $thing1.
D07 앞에서 소개한 바로 그것은 the로 가리켜요.|같은 물건이에요.~I found a $thing. [The/An] $thing was $color.|앞의 그 가게예요.~We passed a $color shop. [The/An] shop sold $thing1.
D08 종류 전체를 말하는 복수 명사나 물질 이름 앞에는 관사가 필요 없어요.|기본형은 $thing, 종류 전체를 말해요.~[$thing1/A $thing1] come in different sizes.|물질 자체를 말해요.~$he learned about [$mass/a few $mass] in class.
D09 개수에는 many, 양에는 much를 써요.|We don't have [many/much] $thing1.|How [much/many] $mass is left?
D10 a few는 몇 개는 있음, few는 거의 없음이에요.|거의 없어요.~We have [few/a few] $thing1 left.|몇 개는 있어요.~I still have [a few/few] $thing1.
D11 a little은 조금 있음, little은 거의 없음이에요.|거의 없어요.~There's [little/a little] $mass left.|조금은 있어요.~We still have [a little/little] $mass.|거의 없었어요.~$he had [little/a little] $mass.
D12 How many 뒤에는 복수 명사를 써요.|How [many/much] $thing1 did you buy?|How many [$thing1/$thing] do we need?
D13 양을 물을 때는 How much를 써요.|양을 물어요.~How [much/many] $mass did you use?|How much $mass [is/are] there?|How [much/many] $mass do we need?
D14 가격을 물을 때 How much 뒤 동사는 물건 수에 맞춰요.|가격을 물어요.~How much [is/are] this $thing?|How much [do/does] these $thing1 cost?
E01 가까운 하나는 this, 먼 하나는 that이에요.|내 손 안에 있어요.~[This/That] is my $thing.|멀리 있는 걸 가리켜요.~[That/This] is $name's $thing over there.
E02 가까운 여럿은 these, 먼 여럿은 those예요.|바로 여기 있어요.~[These/Those] are my $thing1 right here.|저 멀리 있어요.~[Those/These] $thing1 over there are $color.
E03 하나를 가리키는 대답에는 it을 써요.|What's this? — [It's/They're] a $thing.|What is that? — [It/They] is a $color $thing.
E04 행동하는 사람은 주격을 써요.|[$pair/$pair1] arrived at the $place.|[They/Them] can $v.
E05 명사 앞에는 누구 것인지 알려 주는 소유격을 써요.|I like [$pair2/$pair] $thing.|Is this [$owner1/$owner2] $thing?
E06 동작을 받거나 전치사 뒤에 오는 사람은 목적격이에요.|We met [$pair1/$pair] at the $place.|$he sent [us/we] a $thing.
E07 물건 이름 없이 소유를 나타낼 때 소유대명사를 써요.|This $thing is [$owner2/$owner1].|Are those $thing1 [$owner2/$owner1]?
E08 한 사람 이름 뒤에 's를 붙여 주인을 표시해요.|이름의 주인이 가진 물건이에요.~This is [$name's/$name] $thing.|I found [$name's/$name] $color $thing.
E09 주인을 묻는 Whose와 Who is를 줄인 Who's를 구분해요.|[Whose/Who's] $thing is this?|[Whose/Who] $thing1 are those?
E10 앞의 사람과 대상이 같으면 재귀대명사를 써요.|자기 자신을 그렸어요.~$pair drew [$pair3/$pair1] at the $place.|자기 자신을 봤어요.~$pair saw [$pair3/$pair] in the mirror at the $place.
E11 by와 재귀대명사는 혼자 힘으로 했다는 뜻이에요.|$pair went to the $place by [$pair3/$pair].|I can $v by [myself/itself].
E12 둘 중 남은 하나는 the other예요.|I have two $thing1. One is red. [The other/Others] is black.|We saw two $thing1. One was new and [the other/the others] was old.
E13 하나 더는 another와 단수 명사로 말해요.|하나 더 주세요.~May I have [another/others] $thing?|$he needs another [$thing/$thing1].
E14 남은 여럿 전부는 the others, 막연한 다른 여럿은 others예요.|남은 것은 전부 파란색이에요.~Some $thing1 are red. [The others/Another] are blue.|다른 몇몇이에요.~Some $people stayed and [others/another] left.
E15 앞의 물건 자체는 it, 같은 종류의 다른 하나는 one이에요.|다른 새것을 사요.~I lost my $thing. I'll buy a new [one/it].|바로 그 물건을 돌려줬어요.~I borrowed a $thing and returned [it/one] today.
E16 앞 명사의 반복을 피할 때 단수는 that, 복수는 those예요.|The price of my $thing is higher than [that/those] of yours.|The colors of my $thing are like [those/that] of yours.
E17 everyone이나 someone으로 시작하면 단수 동사를 써요.|Everyone at the $place [is/are] $mood.|Someone [has/have] my $thing.
E18 여럿이 서로에게 한 일은 each other로 나타내요.|서로 도왔어요.~The $people helped [each other/themselves].|서로에게 보냈어요.~We sent [each other/ourselves] $thing1.
E19 앞의 복수 명사를 대신할 때 ones를 써요.|I like these $thing1, especially the two $color [ones/one].|Which $thing1? — The $num small [ones/one].
F01 평소 행동은 Do you 뒤에 동사원형을 붙여 물어요.|습관을 물어요.~[Do/Are] you $v $freq?|Do you [$v/$v2] after class?
F02 I 뒤에는 am이 와요.|I [am/is] $mood today.|I [am/are] a $jobname.
F03 한 사람이나 한 물건에는 is를 써요.|$he [is/are] $mood.|My $thing [is/am] $color.
F04 you와 여럿을 나타내는 말 뒤에는 are를 써요.|$we [are/is] $state.|You [are/am] very $mood.
F05 be동사 뒤에 not을 붙여 부정해요.|$he [is not/not is] $state.|$we [are not/not are] $mood today.
F06 be동사를 맨 앞으로 옮겨 묻고 대답에도 사용해요.|[Is/Does] $he $state?|Are you $mood? — Yes, I [am/do].
F07 좋아하는 대상은 like 뒤에 나와요.|좋아해요.~I [like/am like] $food.|$he [likes/like] $food.
F08 가진 것을 말할 때 한 사람은 has, we나 I에는 have를 써요.|$he [has/have] a $thing.|$we [have/has] $num $thing1.
F09 물건을 원하면 want 뒤에 물건을 바로 놓아요.|I want [a/to a] $thing.|$he [wants/want] some $food.
F10 좋아하는지 물을 때 Do you like를 쓰고 do로 답해요.|선호를 물어요.~[Do/Are] you like $food?|Do you like $v1? — Yes, I [do/am].
F11 don't나 doesn't 뒤에는 동사원형을 써요.|$he doesn't [$v/$v2].|$we [don't/doesn't] like $food.
F12 주어가 한 사람이고 현재의 습관이면 동사에 단수 표시를 해요.|$he [$v2/$v] $freq.|$he [likes/like] $food.
F13 Does가 이미 단수 표시를 하므로 행동은 원형이에요.|Does $he [$v/$v2]?|[Does/Do] $he like $food?
F14 있는 것이 하나면 There is, 여럿이면 There are예요.|There [is/are] a $thing here.|There [are/is] $num $thing1 on the desk.
F15 질문은 be동사부터, 부정은 그 뒤에 not을 써요.|[Are/Is] there any $thing1 here?|There [isn't/aren't] a $thing in the room.
F16 날씨의 주어 자리에는 it을 놓아요.|날씨예요.~[It/They] is $adj today.|날씨를 물어요.~Is [it/there] $adj in $date?
F17 날짜와 시각을 말할 때 it을 주어로 써요.|날짜예요.~[It/They] is $date $numDate today.|시각을 말해요.~[It's/They're] $num o'clock in the morning.
F18 거리를 말할 때 it을 주어로 써요.|[It/They] is $num miles to the $place.|How far [is it/are it] from here to the $place?
F19 보편적인 사실은 현재형으로 표현해요.|일반적인 사실이에요.~A $animal [needs/need] water.|언제나 성립하는 사실이에요.~A $animal [is/are] a living thing.
F20 반복하는 일은 현재형으로 말해요.|$we [$v/$v1] $freq.|$he [$v2/$v1] $freq.
F21 과거에 있던 것이 하나면 was, 여럿이면 were예요.|There [was/were] a $thing here yesterday.|There [were/was] $num $thing1 here last week.
G01 물건이나 행동의 내용을 물을 때 What을 써요.|[What/When] did $he buy? — A $thing.|[What/Where] do you do $freq? — I $v.
G02 사람을 묻는 첫말은 Who예요.|[Who/Where] bought the $thing? — $name did.|[Who/When] is at the $place? — My $jobname.
G03 장소를 물을 때는 Where를 써요.|[Where/Who] is $he? — At the $place.|[Where/When] did you find the $thing? — In the $room.
G04 시점을 묻는 말은 When이에요.|[When/Where] does the $event start? — At $num.|[When/Who] did they arrive at the $place? — On $day.
G05 이유를 물으면 Why에 Because로 답해요.|[Why/Where] did you stay home on $day? — Because $cause.|[Why/Who] did you buy a $thing? — Because I needed one.
G06 교통수단이나 방법은 How로 물어요.|[How/When] did you get to the $place? — By bus.|[How/Where] do you get to the $place? — On foot.
G07 정해진 범위에서 하나를 고를 때 Which를 써요.|[Which/When] $thing do you want, the blue one or the red one?|[Which/Where] do you prefer, $food or $food_?
G08 횟수가 답이면 How often으로 물어요.|How [often/far] do you $v? — Twice a week.|[How often/How long] does $he visit the $place? — Once a month.
G09 걸린 시간과 길이는 How long으로 물어요.|How [long/often] did you $motion? — For $num minutes.|[How long/How many] did you stay at the $place? — For an hour.
G10 두 곳 사이의 거리는 How far예요.|How [far/often] is the $place from here? — $num miles.|[How far/How many] is it to the $place? — About $num km.
G11 시각은 What time으로 묻고 시 정각에는 o'clock을 써요.|What [time/color] is the $event? — At $num o'clock.|What time [is it/it is] in $city? — It's $num.
G12 요일은 What day로 물어요.|What [day/size] is the $event? — $day.|What day [is/are] your $event? — $day.
G13 달과 날짜는 date로 물어요.|What's the [date/color] today? — $date $numDate.|What is the [date/price] of the $event? — $date $numDate.
G14 안부를 묻는 How 뒤의 be동사를 사람에 맞춰요.|How [is/are] $he today? — Fine, thanks.|How are you feeling? — I [am/is] a bit $mood.
G15 한 곳의 통증은 a 또는 an과 함께 말할 수 있어요.|What's wrong with $girl? — She [has/have] a $ache.|몸이 아파요.~$he [has/is] a $ache today.
G16 목적지까지 가는 길은 get to로 물어요.|How can I get [to/at] the $place?|[How/Who] do I get to the $place? — Go straight.
G17 방향을 말할 때 Turn 뒤에 left나 right를 써요.|왼쪽으로 가세요.~Turn [left/right] at the $place.|오른쪽으로 가세요.~Turn [right/left] just past the $place.
G18 지시할 때는 주어 없이 동사원형으로 시작해요.|지시문이에요.~$name, [$task/$task2] before the $event, please.|Please [$job/$job1] before the $event.
G19 하지 말라는 지시는 Don't와 원형이에요.|Don't [$use/$use2] during the $event.|금지 지시예요.~[Don't/Doesn't] $task yet.
G20 같이 하자는 Let's 뒤에는 동사원형이 와요.|Let's [$v/to $v] $time.|함께 하자고 제안해요.~[Let's/We're] $shortTask now.
G21 명사 덩어리를 강조하는 감탄문은 What으로 시작해요.|[What/How] a beautiful $thing!|[What/How] an amazing $work this is!
G22 형용사나 부사를 강조하는 감탄문은 How로 시작해요.|[How/What] $long this $work is!|[How/What] $manner1 $he speaks!
G23 확인 질문은 앞과 긍정·부정을 반대로 맞춰요.|동의를 기대하는 보통 확인 질문이에요.~You like $food, [don't/doesn't] you?|We can $v, [can't/doesn't] we?
G24 장래희망을 말할 때 want to be 뒤에 직업을 붙여요.|I want to [be/am] a $jobname.|Does $name want [to be/being] a $jobname?
G25 처음은 First, 끝은 Finally로 알려요.|첫 순서예요.~[First/Finally], $task.|마지막 순서예요.~[Finally/First], $job.
G26 특징을 나타내는 형용사를 명사 앞에 놓아요.|The toy $animal has [$color eyes/eyes $color].|$he has [long hair/hair long].
G27 부정 질문에도 실제로 하면 Yes, 안 하면 No예요.|정말 좋아해요.~Don't you like $food? — [Yes, I do./No, I don't.]|전혀 안 해요.~Don't you $v? — [No, I don't./Yes, I do.]
G28 둘 중 하나를 고를 때 or로 연결해요.|하나만 골라요.~Would you prefer $food [or/so] $food_?|둘 중 하나를 골라요.~Do you want the red $thing [or/because] the blue one?
G29 How about 뒤에 행동은 -ing로 써요.|How about [$v1/$v] with $he?|How about [$shortTask1/to $shortTask] before the $event?
G30 Why don't we 다음에는 원형을 이어요.|Why don't we [$v/$v1] today?|Why [don't/doesn't] we $shortTask?
G31 Let's 제안 뒤에는 shall we로 확인해요.|Let's $v, [shall we/do they]?|Let's $shortTask first, [shall we/are you]?
H01 과거 be동사는 한 사람이면 was, 여럿이면 were예요.|$he [was/were] $state yesterday.|$we [were/was] $mood last night.
H02 과거의 상태를 물을 때 was나 were를 앞으로 옮겨요.|[Was/Did] $he $state yesterday?|$we [were not/not were] $mood last night.
H03 규칙동사는 과거에 -ed를 붙이고 끝 철자를 확인해요.|Yesterday $he [$reg3/$reg].|Last $day, $we [$reg3/$reg2].
H04 불규칙동사는 어제 한 일을 말할 때 각 동사의 과거형을 써요.|Yesterday $he [$act3/$act].|Last $day, $we [$act3/$act2].
H05 Did가 과거를 나타내므로 뒤의 동사는 원형이에요.|Did $he [$act/$act3] yesterday?|Did you [$v/$v2] last year?
H06 didn't 뒤에 과거 표시를 다시 붙이지 않아요.|$he didn't [$act/$act3] yesterday.|We didn't [$v/$v1] last month.
H07 예전에 하곤 한 행동은 used to 뒤에 원형을 써요.|I used to [$v/$v1] as a child.|과거 습관이에요.~$he [used/use] to $v every week.
H08 계획은 be going to와 원형으로 말해요.|정해 둔 계획이에요.~$he [is/are] going to $task.|I'm going [to $v/to $v1] next year.
H09 눈앞의 징후로 예측할 때 be going to 뒤에 원형을 써요.|곧 떨어지겠어요.~Look! That $thing is going to [fall/fell].|쓰러지려 해요.~Watch out! The $object [is/are] going to tip over.
H10 일정표에서 단수인 행사에는 현재 동사에 -s를 써요.|예정표예요.~The $event [starts/start] at $num tomorrow.|시간표예요.~The $event [ends/end] on $day.
H11 확정한 일정은 be와 -ing로 말할 수 있어요.|약속이 잡혔어요.~I'm [meeting/meet] $he on $day.|예약했어요.~$we [are/is] visiting the $place tomorrow.
I01 지금 진행 중이면 be와 -ing를 써요.|$he is [$v1/$v] now.|$we [are/is] $shortTask1 right now.
I02 과거 어느 순간 진행 중이면 was나 were에 -ing를 이어요.|$he was [$v1/$v] when I called.|$we [were/was] $shortTask1 at that moment.
I03 미래의 특정 순간에 하는 중이면 will be와 -ing예요.|진행 중일 거예요.~This time tomorrow, I'll be [$v1/$v].|$we will [be/are] $shortTask1 at noon.
I04 완료형은 have나 has 뒤에 과거분사를 써요.|[Has/Have] $he $act4 yet?|$we have [$act4/$act] already.
I05 경험을 물을 때 Have you ever와 과거분사를 이어요.|Have you ever [$act4/$act]?|[Has/Have] $he ever been to $city?
I06 시작 시점은 since, 이어진 기간은 for예요.|I've known $name [since/for] last $date.|$we have lived here [for/since] $num years.
I07 just나 already와 함께 쓰는 현재완료도 과거분사가 필요해요.|$he has just [$act4/$act].|$we [have/has] already $act4.
I08 과거 일이 지금에 영향을 줄 때 have나 has와 과거분사를 써요.|I have [lost/lose] my $thing. I can't find it.|$he [has/have] broken the $object. We need to fix it.
I09 과거 기준보다 앞서 끝난 일은 had와 과거분사로 나타내요.|$he had [$act4/$act] before I arrived.|먼저 끝난 일에 과거완료를 써요.~By then, $we [had/have] already $act4.
I10 미래 기한까지 끝날 일은 will have와 과거분사로 써요.|By tomorrow, $he will [have/has] $shortTask4.|By next $day, we will have [$reg4/$reg].
I11 지금까지 계속 중이면 have나 has 뒤에 been과 -ing를 붙여요.|$he has [been/be] $v1 for an hour.|$we have been [$v1/$v] since noon.
I12 과거 기준까지 계속 중이던 일은 had been과 -ing예요.|I had [been/being] $v1 for an hour when she arrived.|$he had been [$v1/$v] since noon when I called.
I13 미래 기준까지 이어질 활동은 will have been과 -ing예요.|By June, I'll have [been/be] $v1 for years.|By noon, $he will have been [$v1/$v] for two hours.
I14 소유나 지식의 상태는 보통 단순현재로 써요.|소유하고 있어요.~$he [owns/is owning] a $thing.|답을 알아요.~$he [knows/is knowing] the answer.
I15 -ing를 붙일 때 끝 e나 자음의 변화를 확인해요.|$he is [$ing/$ing1] now.|$we were [$ing/$ing1] at noon.
I16 아직 하지 않은 일은 완료 부정문 끝에 yet을 붙여요.|아직 안 했어요.~I haven't $act4 [yet/ever since].|[Has/Have] $he $shortTask4 yet?
I17 가서 지금 여기 없으면 has gone to를 써요.|아직 안 돌아왔어요.~$he has [gone/been] to the $place.|그곳에 가서 자리를 비웠어요.~$name has [gone/went] to $city.
J01 누가 하는지 먼저 찾고 그 뒤 행동을 나타내는 말을 찾아요.|주어를 찾아요.~$he can $v. → [$he/$v]|동사를 찾아요.~$he $motion3. → [$motion3/$he]
J02 뒤에 대상 없이 동작만으로 끝나는 문장이에요.|$he [$motion3/$motion1] yesterday.|$we [$motion/$motion1] together $freq.
J03 be와 become 다음에 주어가 누구인지 설명하는 말이 와요.|$he [is/are] a $jobname.|$he became [a/an] $jobname.
J04 주어의 상태를 설명할 때 look과 taste 뒤에 형용사를 써요.|표정에서 드러난 기분이에요.~$he looks [$feeling1/$feeling1ly].|맛 자체를 말해요.~The $soup tastes [wonderful/wonderfully] $time.
J05 무엇을 샀는지 나타내는 말이 목적어예요.|산 물건을 찾아요.~$he bought a $thing. → [a $thing/$he]|찾은 물건을 골라요.~$he found my $thing. → [my $thing/$he]
J06 give 뒤에 받는 사람을 먼저 쓰고 물건을 이어요.|$he gave [me/I] a $thing.|I sent [him/he] a $color $thing.
J07 물건 뒤에 give는 to, buy는 for로 받는 사람을 이어요.|직접 건네받은 사람을 표시해요.~$he gave a $thing [to/at] me.|대신 사 준 거예요.~$he bought a $thing [for/by] us.
J08 목적어가 어떤 상태가 되는지 형용사로 설명해요.|The $event made $he [happy/happily].|We painted the $object [red/redly] at the $place.
J09 ask나 tell 뒤에는 사람 다음에 to와 동사원형이 와요.|$he asked me [to $v/$v].|I told $he [to $shortTask/$shortTask1].
J10 시킨다는 뜻의 make 뒤에는 사람 다음에 동사원형을 써요.|$he made me [$v/to $v].|They made $he [$shortTask/$shortTask3].
J11 허락한다는 let 뒤에서 행동은 원형으로 써요.|$he let me [$use/to $use].|Please let $he [$v/$v2].
J12 have로 일을 맡기면 사람 뒤에 동사원형을 써요.|I had $he [$fix/to $fix] the $object.|$he had us [$shortTask/to $shortTask].
J13 한 동작을 처음부터 끝까지 본 경우 사람 뒤에 동사원형을 써요.|동작 전체를 봤어요.~I saw $he [$motion/to $motion] three times.|I watched $he [$fix/$fix1] the $object from start to finish.
J14 하던 중인 장면을 나타낼 때 사람 뒤에 -ing를 써요.|하고 있는 중간 장면이에요.~I saw $he [$v1/to $v].|마침 하던 중이에요.~I noticed $he [$motion1/$motion3] outside.
J15 get으로 사람에게 시킬 때 to가 필요해요.|I got $he [to $shortTask/$shortTask].|We got $he [to $fix/$fix] the $object.
J16 물건이 서비스를 받으니 물건 뒤에 과거분사를 써요.|I had the $object [$fix1/$fix] yesterday.|$he got the $object [$fix1/to $fix] yesterday.
J17 help 뒤에는 원형도, to와 원형도 가능해요.|$he helped me [$v/$v3].|I helped $he [to $shortTask/to $shortTask1].
J18 긴 행동을 뒤로 보낼 때 find 뒤에 it으로 자리를 채워요.|I find [it/its] $easy to $v.|$he found [it/its] difficult to $v.
J19 put 뒤에 놓는 물건과 놓을 위치가 필요해요.|위에 놓아요.~Put the $thing [on/at] the table.|안에 넣어요.~$he put the $thing [inside/during] the box.
K01 활동을 이름처럼 쓸 때 -ing를 붙여요. 한 활동은 단수예요.|[$v1/$v2] is $easy.|$he enjoys a new hobby. The hobby is [$v1/$v2].
K02 enjoy, finish, avoid 바로 다음에 오는 행동은 -ing로 써요.|$he enjoys [$v1/to $v].|I finished [$v1/to $v].|We avoid [$v1/to $v] in public.
K03 하던 일을 그만두면 -ing, 다른 일을 하려고 멈추면 to예요.|하던 활동 자체를 그만뒀어요.~$he stopped [$v1/to $v].|걷다가 이 일을 하려고 멈췄어요.~I stopped [to $v/$v1].
K04 앞으로 할 일을 기억하면 to, 이미 한 일을 떠올리면 -ing예요.|이미 한 일을 기억해요.~$he remembers [$act1/to $act] yesterday.|앞으로 할 일을 잊지 마세요.~$name, remember [to $job/$job1] tomorrow.
K05 look forward to의 to는 전치사라 뒤에 동명사를 써요.|I look forward to [$v1/$v].|$he is looking forward to [$v1/$v3].
K06 be used to는 익숙하다는 뜻이라 행동은 -ing로 써요.|$he is used to [$v1/$v].|We are used to [$v1/$v2] $time.
K07 How about과 What about 뒤에 행동을 제안할 때 -ing를 써요.|How about [$v1/$v] after the $event?|What about [$v1/to $v] on $day with $name?
K08 직접 행동 중인 사람을 꾸미면 -ing예요.|The student [$v1/$v2] is $name.|Look at the person [$motion1/$motion3] by the $place.
K09 물건이 행동을 받으면 과거분사로 꾸며요.|The $object [$fix1/$fix] by $he looks new.|I saw the $object [$fix1/$fix] by $name.
K10 감정을 일으키는 행사나 작품은 -ing로 설명해요.|감정을 일으켜요.~The $event was [$feeling/$feeling1].|It was a very [$feeling/$feeling1] $work.
K11 주어가 같고 동작이 겹치면 -ing로 이어요.|While [$v1/$v3], $he listened to music.|[$motion1/$motion2] alone, $he thought of home.
K12 같은 주어가 한 행동을 부정할 때 분사 앞에 not을 써요.|길을 몰랐어요.~[Not knowing/Not knew] the way to the $place, $he called me.|[Feeling/Felt] $mood, $he went home.
K13 먼저 일어난 일을 나타낼 때 having 뒤에 과거분사를 써요.|Having [$act4/$act1], $he took a rest.|Having [$fix1/$fix] the $object, I went home.
K14 with 뒤의 사람이 직접 동작 중이면 -ing예요.|With $he [$v1/$v2] nearby, I took a photo.|With $he [$motion1/$motion3] outside, we waited.
K15 with 뒤의 물건이 행동을 받으면 과거분사예요.|With the $object freshly [$fix1/$fix], $he took a photo.|With the $object [$fix1/$fix] by $name, we could leave.
K16 like와 love 뒤에는 -ing 또는 to와 원형을 써요.|$he likes [$v1/$v2].|I love [to $v/to $v1].
K17 주어가 행동을 받는 분사구문은 과거분사로 시작해요.|[$fix1/$fix] by $he, the $object looks new.|[$fix1/$fix] last week, the $object is ready.
K18 감정을 느끼는 사람의 기분을 -ed로 말해요.|본 사람이 느낀 감정이에요.~$he felt [$feeling1/$feeling] after the $event.|내가 느낀 기분이에요.~I was very [$feeling1/$feeling] by the $work.
K19 spend 뒤에서 시간을 들여 한 행동은 -ing예요.|$he spent an hour [$v1/to $v].|I spend $num minutes [$v1/$v] every day.
K20 지금 하고 싶은 행동은 feel like 다음에 -ing로 나타내요.|I feel like [$v1/to $v].|Does $he feel like [$v1/$v] today?
K21 object to의 to는 전치사예요. 뒤에 -ing를 써요.|$he objects to [$v1/$v] here.|We object to [$v1/$v] on $day.
K22 be busy 뒤에 바쁘게 하는 일을 -ing로 이어요.|$he is busy [$v1/to $v].|We're busy [$v1/$v] today.
K23 행동하는 사람을 소유격으로 -ing 앞에 표시해요.|내가 하는 일이에요.~Would you mind [my/I] $v1 here?|우리의 행동이에요.~$he objected to [our/we] $v1 here.
K24 분사구문의 주어가 다르면 그 주어를 분사 앞에 남겨요.|The $event [being/is] over, $he went home.|The weather [being/was] $adj, $he changed plans.
L01 행동을 받는 물건에는 be 뒤에 과거분사를 써요.|The $object was [$fix1/$fix] yesterday.|This $object is [$fix1/$fix] by $he.
L02 수동태에서 일한 사람 앞에 by를 붙여요.|실제로 작업한 사람이에요.~The $object was $fix1 [by/during] $he.|작업자를 밝혀요.~It was $fix1 [by/until] $he on $day.
L03 조동사 뒤의 수동태는 be와 과거분사예요.|The $object must [be/being] $fix1.|The $object can be [$fix1/$fix] today.
L04 관심 대상 앞에는 in, 덮고 있는 물질 앞에는 with를 써요.|$he is interested [in/for] $v1.|The $color $object was covered [with/at] dust.
L05 지금 작업을 받는 중이면 is being 뒤에 과거분사가 와요.|The $object is [being/been] $fix1 right now.|The $object was being [$fix1/$fix] at noon.
L06 이미 작업이 끝난 수동태는 has been 뒤에 과거분사가 와요.|The $object has already [been/being] $fix1.|The $object has been [$fix1/$fix] twice.
L07 받은 사람을 주어로 하면 was given 뒤에 물건이 남아요.|선물을 받았어요.~$he was [given/gave] a $thing.|물건을 받았어요.~I was [sent/send] a $color $thing.
L08 사람들이 그렇게 불렀다면 was called 뒤에 이름이 남아요.|그렇게 불렸어요.~$he was [called/call] a genius at the $event.|그런 평가를 받았어요.~The $work was [considered/consider] $long.
L09 It is said 뒤엔 that절, 사람을 앞세우면 is said to를 써요.|공통된 평판이에요.~$he is said [to/that] be a $jobname.|It is said [that/to] $he can $v.
L10 수동태를 부정할 때는 be 다음에 not을 놓아요.|The $object [was not/did not] $fix1 yesterday.|The $object wasn't [$fix1/$fix] by $he.
L11 수동태 질문은 be를 앞으로 보내고 과거분사를 남겨요.|[Was/Did] the $object $fix1 yesterday?|When was the $object [$fix1/$fix] by $he?
L12 make를 수동태로 바꾸면 행동 앞에 to가 돌아와요.|$he was made [to $v/$v].|We were made [to $shortTask/$shortTask] by $he.
L13 봤다는 말을 수동태로 바꾸면 원형 앞에 to가 필요해요.|$he was seen [to $motion/$motion] twice.|I was seen [to $v/$v] on $day.
M01 표면 위는 on, 내부는 in이에요.|상자 안에 있어요.~The $thing is [in/on] the drawer.|책상 표면 위에 있어요.~My $thing is [on/in] the desk.
M02 아래는 under, 옆은 beside, 뒤는 behind예요.|의자 아래예요.~The $thing is [under/beside] the chair.|문 뒤예요.~The $thing is [behind/beside] the door.|내 바로 옆이에요.~$he sat [beside/behind] me.
M03 문 앞 같은 지점은 at, 공간 안쪽은 in이에요.|입구에서 만나요.~Meet $he [at/during] the entrance to the $place.|공간 안에 있어요.~My $thing is [in/at] this box.
M04 시각은 at, 요일은 on, 달은 in으로 표시해요.|The $event starts [at/in] $num o'clock.|The $event is [on/in] $day.|The $event ends [in/at] $date.
M05 출발지는 from 뒤에, 목적지는 to 뒤에 와요.|출발한 곳을 말해요.~We traveled [from/to] $city to $city_.|도착한 곳을 말해요.~$he went from the $place [to/from] the $place_.
M06 색깔처럼 물건의 특징을 나타내는 말은 명사 앞에 놓아요.|I found the [$color $thing/$thing $color] you lost.|$he bought a [new $thing/$thing new].
M07 be 뒤에 사람의 상태를 말할 때 형용사를 써요.|$he is [careful/carefully] with the $thing.|$he was [quiet/quietly] during the $event.
M08 어떻게 말했는지를 꾸미는 부사를 써요.|말하는 방식을 골라요.~$he spoke [clearly/clarity] at the $event.|$he answered [politely/politeness] $time.
M09 빈도는 일반동사 앞, be 뒤에 두는 기본 어순으로 써요.|늘 그래요.~$he is [always/never] $mood on $day.|한 번도 하지 않아요.~$we [never/always] $v here.
M10 hard는 열심히, hardly는 거의 안 한다는 뜻이에요.|열심히 해요.~$he works [hard/hardly] at the $place.|거의 보이지 않아요.~I can [hardly/hard] see the $thing.
M11 something처럼 뭉뚱그린 말은 뒤에서 꾸며요.|I saw [something $long/$long something] at the $place.|We need [someone $mood/$mood someone] for the $event.
M12 짧은 대명사 it은 동사와 부사 사이에 끼워요.|The $thing is on the floor. Please [pick it up/pick up it].|Here's the $thing. Please [put it away/put away it].
M13 돌보다라는 뜻의 look after는 붙여 쓰고 그 뒤에 대상을 둬요.|$he looks [after me/me after] $freq.|돌봐 주세요.~Please look [after the $animal/the $animal after] on $day.
M14 늦어도 그때까지 끝내는 마감은 by예요.|늦어도 그날까지 한 번 제출해요.~Please submit the $work [by/until] $day.|완료 기한이에요.~Finish the $work [by/until] $num o'clock.
M15 그때까지 줄곧 이어지는 행동은 until로 이어요.|그 시각까지 계속 기다려요.~Wait at the $place [until/by] $num o'clock.|그날까지 계속 닫혀 있어요.~The $place will stay closed [until/by] $day.
M16 이전부터 여전히 이어지고 있으면 still이에요.|지금도 여전해요.~$he is [still/no longer] $mood.|아직 계속하고 있어요.~$we are [still/no longer] $v1.
M17 내 개인적인 견해임을 나타내는 말은 Personally예요.|개인적인 생각이에요.~[Personally/Personal], I think $v1 is $easy.|내 생각을 밝혀요.~[Personally/Person], I like this $color $thing.
M18 다행인 일은 fortunately, 안타까운 일은 unfortunately예요.|안타까운 일이에요.~[Unfortunately/Fortunately], $he missed the $event.|다행스러운 일이에요.~[Fortunately/Unfortunately], $he found the lost $thing.
N01 둘을 모두 더할 때 and로 이어요.|두 물건 모두 샀어요.~$he bought a $thing [and/or] a $thing_.|둘 다 좋아해요.~I like $v1 [and/or] $v_1.
N02 앞말과 반대되는 내용을 but으로 이어요.|예상과 반대예요.~$he was tired, [but/so] kept $v1.|비싸지만 샀어요.~The $thing was expensive, [but/so] I bought it anyway.
N03 둘 중 하나를 고르면 or예요.|둘 중 하나만 골라요.~Choose a $thing [or/and] a $thing_.|둘 중 하나만 물어요.~Would you like $food [or/and] $food_?
N04 원인 뒤에 결과를 붙일 때 so를 써요.|앞의 일 때문에 바로 돌아갔어요.~$cause, [so/because] $he went home.|비가 와서 취소했어요.~It rained on $day, [so/because] we canceled the $event.
N05 이유를 온전한 문장으로 이을 땐 because예요.|$he went home [because/because of] $cause.|We delayed the $event [because/despite] $cause.
N06 이유가 명사 덩어리면 because of를 써요.|$he stayed inside [because of/because] $weather.|The $event was canceled [because of/although] $weather.
N07 예상과 다른 일이 이어지며 뒤에 주어와 동사가 오면 although예요.|[Although/Despite] $cause, $he went out anyway.|We held the $event anyway [although/in spite of] $cause.
N08 명사 앞에서 ‘~에도 불구하고’는 despite나 in spite of예요.|[Despite/Although] $weather, $he went out.|The $event went ahead [in spite of/in spite] $weather.
N09 두 일이 만나는 때를 문장으로 이으면 when이에요.|$he waved [when/during] I reached the $place.|[When/During] the $event ended, $he left.
N10 정도와 그 결과는 so와 형용사, that절 순서예요.|$he was [so/such] tired that the $event felt endless.|The $work was [so/such] $long that everyone noticed it.
N11 뒤에 목적을 담은 문장을 이을 때 so that을 써요.|목적이에요.~$he spoke slowly [so that/so as to] we could understand at the $event.|목적이에요.~I saved money [so that/in order to] I could buy a $thing.
N12 생각의 내용이 완전한 문장이면 that으로 이어요.|I think [that/what] $he is $mood.|We know [that/what] $he can $v.
N13 그런지 아닌지가 불확실하면 whether나 if로 시작해요.|I wonder [whether/that] $he can $v.|I don't know [if/that] $he is $mood or not.
N14 명사의 내용을 완전한 문장으로 풀어 줄 때 that을 써요.|We heard the news [that/what] $he missed the $event.|The fact [that/what] $he can $v surprised us.
N15 둘 다라면 both와 and를 짝지어요.|Both $name [and/or] $name_ like $v1.|Both the $thing and the $thing_ [are/is] missing.
N16 either는 or, neither는 nor와 짝지어요.|하나만 골라요.~Either $name [or/nor] $name_ will $task.|둘 다 하지 않아요.~Neither $name [nor/and] $name_ can $v.
N17 not only A but also B에서는 동사를 가까운 B에 맞춰요.|Not only $name but also the $people [are/is] $mood.|Not only the $people but also $name [is/are] $mood.
N18 while 뒤에는 문장, during 뒤에는 기간을 나타내는 말이 와요.|$he called me [during/while] the $event.|$he called me [while/during] I was $v1.
N19 as well as 앞의 중심 주어에 동사를 맞춰요.|$name, as well as the $people, [is/are] $mood.|The $people, as well as $name, [are/is] $mood.
N20 먼저 한 일 뒤에 before를 쓰면 그 다음 일이 와요.|전화가 먼저예요.~$he called me [before/after] the $event started.|포장이 먼저예요.~I wrapped the $thing [before/after] $he arrived.
N21 나중에 한 일 뒤에 after를 쓰면 먼저 한 일이 와요.|행사가 끝난 뒤에 전화했어요.~$he called me [after/before] the $event ended.|도착한 뒤에 샀어요.~I bought a $thing [after/before] $he arrived.
N22 미래에 바로 이어질 일도 as soon as 뒤에는 현재형을 써요.|I'll call $he as soon as the $event [ends/will end].|As soon as $he [arrives/will arrive], we'll $v.
N23 반전되는 다음 문장 앞에는 However를 써요.|예상과 반대예요.~The $thing was expensive. [However/Therefore], $he bought it anyway.|반전이에요.~$he felt tired. [However/Therefore], the $event went well.
N24 앞의 이유에서 나온 결론은 Therefore로 이어요.|그래서 취소했어요.~$cause. [Therefore/However], $he canceled the trip.|결과를 이어요.~The $place was closed. [Therefore/However], $he couldn't go in.
N25 게다가라는 뜻으로 같은 방향의 근거를 더하면 Moreover예요.|장점을 더해요.~The $place is clean. [Moreover/However], it's close to $name's house.|장점을 더해요.~$he is kind. [Moreover/However], $he is a great $jobname.
N26 다른 측면을 대조할 때 on the other hand를 써요.|반대되는 단점이에요.~The $thing looks nice. [On the other hand/As a result], it costs too much for $name.|서로 대조해요.~$name likes the $place. [On the other hand/As a result], $name_ hates it.
O01 사람을 꾸미며 뒤 동작의 주인공이면 who예요.|The person [who/which] can $v is $name.|I met a $jobname [who/whose] lives in $city.
O02 사물을 꾸미며 뒤 동작의 주어 자리이면 which나 that이에요.|I found a $thing [which/who] belongs to $he.|The $thing [that/whose] fell was $color.
O03 꾸밈을 받는 말이 뒤 동작의 대상이면 그 대상을 다시 쓰지 않아요.|The $thing that $he [bought/bought it] is here.|The $jobname whom $name [met/met him] smiled.
O04 목적격을 생략한 자리에는 주어와 동사가 바로 나와요.|The $thing $he [lost/lost it] was $color.|The $work I [saw/saw it] with $he was great.
O05 뒤의 명사가 앞사람의 것이라면 whose예요.|I met a $jobname [whose/who] $thing was missing.|$name knows the girl [whose/whom] $thing is $color.
O06 앞에 따로 대상이 없고 ‘~한 것’이면 what이에요.|물건을 뜻해요.~This is [what/that] $he bought at the $place.|I found [what/that] $he lost on $day.
O07 뒤 문장에 ‘그곳에서’가 빠졌다면 where로 장소를 이어요.|This is the $place [where/which] $he works.|The $place [where/who] I met $he is nearby.
O08 뒤 문장에 ‘그때’가 빠졌다면 when으로 시간을 이어요.|I remember the day [when/which] $he moved to $city.|That was the year [when/who] $he learned to $v.
O09 이유를 말하는 reason 뒤에는 why가 어울려요.|That's the reason [why/who] $he missed the $event.|I know the reason [why/which] $he moved to $city.
O10 방법을 이을 때 the way와 how를 겹쳐 쓰지 않아요.|I like [how/the way how] $he tells stories at the $place.|Show $he [the way/the way how] you $v.
O11 쉼표 뒤에서 사람은 who, 사물은 which로 덧붙여요.|$name, [who/that] can $v, smiled.|My $thing, [which/that] was $color, disappeared.
O12 앞의 일 전체를 쉼표 뒤에서 받으면 which예요.|일어난 일 전체가 놀라웠어요.~$he won a $thing, [which/that] surprised us.|그 사실이 기뻤어요.~$he learned to $v, [which/what] pleased me.
O13 전치사 바로 뒤에서 사람은 whom, 사물은 which를 써요.|The $jobname to [whom/that] $name spoke nodded.|This is the $place in [which/that] I met $he.
O14 누구든 사람은 whoever, 무엇이든 물건은 whatever예요.|누구든지요.~[Whoever/Whatever] finds my $thing can keep it until $day.|물건이라면 무엇이든요.~Take [whatever/whoever] you need from the $color box at the $place.
O15 아무리 어떻더라도는 however 다음에 형용사를 이어요.|[However/Whatever] $mood $he feels, I'll listen.|[However/Whoever] $long the $work is, we must decide today.
P01 미래 조건을 말해도 if 뒤는 현재형으로 써요.|If $he [arrives/will arrive] early, we'll $v.|I'll wait if the $event [starts/will start] late on $day.
P02 ~하기만 하면은 as long as로 조건을 이어요.|허락의 조건이에요.~You can $use [as long as/even though] you promise to $job.|조건이에요.~I'll $help [as long as/although] you $job first.
P03 현재와 다른 상상은 if 뒤에 과거형, 결과에 would와 원형을 써요.|지금 없지만 있다면요.~If I [had/have] a $thing, I would give it to $he.|지금 가능하다면요.~If $he had time now, we would [$v/$v3].
P04 지난 일을 바꾸어 상상하면 had와 과거분사, 결과에는 would have와 과거분사가 필요해요.|어제와 다른 상상이에요.~If $he had [$act4/$act1], I would have smiled.|지난 일을 상상해요.~If I had known, I would have [$act4/$act1] with $he.
P05 과거 조건이 지금에 영향을 주면 결과는 would와 원형이에요.|지금의 결과예요.~If $he had taken lessons, $he would [be/have been] able to $v right now.|과거에 샀다면요.~If I [had bought/have bought] the $thing then, I'd have it now.
P06 지금 사실과 다른 소망은 wish 뒤에 과거형을 써요.|지금 없어서 아쉬워요.~I wish I [had/have] a $color $thing.|지금 못해서 아쉬워요.~$he wishes I [could/can] $v.
P07 과거 후회는 wish 뒤에 had와 과거분사를 써요.|어제 못 했어요.~I wish I [had/have] $act4 yesterday.|그때 못 해서 아쉬워요.~I wish $he had [$act4/$act1] then.
P08 마치 그런 것처럼 상상하면 as if 뒤에 과거형을 쓸 수 있어요.|실제로는 주인이 아니에요.~I act as if the $place in $city [belonged/belong] to me.|실제로는 그렇지 않아요.~$he speaks as if I [were/are] a $jobname.
P09 without 뒤에 없다면 하고 가정할 대상을 붙여요.|도움이 없다면요.~[Without/Despite] your help, $he couldn't $v.|그 물건이 없다면요.~[Without/With] this $thing, $he would have to borrow one.
P10 if를 빼면 had나 were가 주어 앞으로 가요.|과거의 가정이에요.~[Had/Did] $he known, we would have canceled the $event.|지금 가정해요.~[Were/Did] I a $jobname, I would live in $city.
P11 이제 할 때라고 재촉할 때 it's time 뒤 문장은 과거형을 써요.|It's time $he [left/leaving] for the $place.|It's time we [started/starting] $v1.
P12 요구나 제안의 내용에 동사원형을 쓸 수 있어요.|제안이에요. 원형으로 완성해요.~I suggest that $he [$fix/$fix1] the $object.|요구예요. 원형을 써요.~We demand that $he [be/is] at the $place.
P13 같은 기간 내내라면 as long as로 이어 말해요.|머무는 내내예요.~I stayed busy [as long as/as soon as] I lived in $city with $he.|계속 기다렸어요.~I waited [as long as/as soon as] I could for $he at the $place.
P14 ~하지 않는 한은 unless예요. 뒤에서 다시 부정하지 않아요.|취소되지 않으면 갈 거예요.~I'll go [unless/if] the $event is canceled on $day.|비가 안 오면 할 거예요.~$he will $v outside [unless/if] it rains.
P15 혹시 모를 일에 미리 대비하면 in case예요.|나중에 필요할까 봐 미리요.~I packed a $thing [in case/after] $he needed one later.|혹시 늦을까 봐 미리요.~I left early [in case/after] the $event started early on $day.
P16 현재의 도움이 없다면 If it were not for 뒤에 대상을 놓아요.|지금 도움이 없다면요.~If it were not [for/to] your help, $he couldn't $v.|현재의 도움이 없다면요.~If it [were/does] not for $he, I'd be lost in $city now.
P17 지난 일은 But for 뒤에 도움이 된 대상을 쓰고 결과에 have와 과거분사를 써요.|지난번 도움이 없었다면요.~But [for/of] $he, I'd have missed the $event.|지난번을 가정해요.~But for your help, $he would [have/has] missed the $event.
Q01 질문을 문장 안에 넣으면 의문사 뒤에 주어부터 써요.|Do you know where [$he is/is $he] $time?|Tell me why [$he likes/does $he like] $v1.
Q02 예 또는 아니요를 묻는 내용을 if나 whether 뒤에 평서문 순서로 넣어요.|I wonder if [$he can/can $he] $v.|Do you know whether [$he is/is $he] $mood?
Q03 말한 사람에 맞춰 I와 my를 바꿔요.|남자아이가 자기 물건이라고 했어요.~$boy said, “It's my $thing.” → He said it was [his/my] $thing.|여자아이가 자기 얘기를 했어요.~$girl said, “I can $v.” → She said [she/I] could $v.
Q04 다른 날에 과거 시점 기준으로 전하면 tomorrow는 the next day로 바뀌어요.|지난주에 내일이라고 했어요.~$he said, “I'll $v tomorrow.” → The plan was for [the next day/the day before].|어제라고 말한 날보다 하루 전이에요.~$he said, “I bought a $thing yesterday.” → The purchase was [the day before/the next day].
Q05 지금도 성립하는 사실은 현재형으로 전할 수 있어요.|지금도 맞는 사실을 현재형으로 써요.~$he said a week [has/have] seven days.|현재형으로 전해요.~$he explained that $num plus zero [equals/equaling] $num.
Q06 전달하는 질문은 의문사나 if 뒤에 주어부터 써요.|$he asked where [I had/had I] bought the $thing.|$he asked if [I could/could I] $v.
Q07 명령이나 부탁을 전하면 사람 뒤에 to, 금지라면 not to를 붙여요.|$he asked me [to $shortTask/$shortTask].|하지 말라고 했어요.~$he told me [not to/to] $v here.
R01 꾸미는 말 속 명사를 빼고 중심 명사의 수를 확인해요.|The $thing near the $people [is/are] mine.|The $people near the $place [are/is] here.
R02 한 행동이나 사실 전체가 주어이면 단수로 봐요.|$v1 with $he [is/are] fun.|That $he can $v [is/are] amazing.
R03 the number는 수 자체라 단수, a number는 여러 명이라 복수예요.|The number of $people at the $place [is/are] growing.|A number of $people [are/is] $v1.
R04 부정어를 맨 앞에 두면 조동사가 주어 앞으로 와요.|Never [have I/I have] seen $he this $mood.|Rarely [does $he/$he does] $v at night.
R05 장소 뒤에 동사를 먼저 놓아도 뒤의 주어에 수를 맞춰요.|Near the $place [stands/stand] a $color house.|By the $place [stand/stands] $num trees.
R06 긍정 동의는 So, 부정 동의는 Neither로 시작해요.|나도 그래요.~$he likes $v1. → [So/Neither] do I.|나도 못 해요.~$he can't $v. → [Neither/So] can I.
R07 강조할 부분을 It was와 that 사이에 두고 나머지를 이어요.|사람을 강조해요.~It was $he [that/what] found the $thing.|물건을 강조해요.~It was the $thing [that/who] $he found.
R08 do, does, did로 강조한 뒤에는 동사원형을 써요.|$he really does [$v/$v2] every week.|I did [$act/$act3] yesterday!
R09 나란히 열거하는 활동은 같은 모양으로 맞춰요.|I enjoy $v1 and [$v_1/$v_2].|$he can $v and [$v_/$v_2].
R10 while 뒤에서 같은 주어와 be를 빼면 진행 중인 -ing가 남아요.|While [$v1/$v2], $he smiled.|While [$motion1/$motion2], I saw $he.
R11 쉼표 사이에 끼어든 설명을 빼고 동사를 맞춰요.|$he, along with the $people, [is/are] $mood.|The $people, together with $name, [are/is] $mood.
R12 쉼표 안에서 한 사람을 다시 소개하므로 단수로 맞춰요.|$name, a local $jobname, [is/are] here.|My friend $name, a $jobname, [lives/live] in $city.
R13 일부만 그렇다면 not all, 항상 그런 건 아니라면 not always예요.|일부만 할 수 있어요.~[Not all/None of the] $people can $v.|가끔 달라요.~$he is [not always/never] $mood.
R14 하나도 없거나 한 번도 안 하면 no나 never예요.|할 수 있는 사람이 한 명도 없어요.~[No/Some] $people can $v.|한 번도 안 해요.~$he [never/sometimes] visits the $place.
R15 거의 안 하면 rarely나 seldom이에요.|좀처럼 안 해요.~$he [rarely/often] visits the $place.|거의 안 해요.~$we [seldom/usually] $v here.
R16 각각을 가리키는 each, every 다음은 단수예요.|Every $jobname [needs/need] a $thing.|Each $thing [has/have] a $color label.
R17 앞 행동을 대신하는 do도 주어와 시제에 맞춰요.|I like $v1 and $he [does/do] too.|$he $act3 yesterday and I [did/do] too.
R18 What으로 시작하는 덩어리가 강조할 내용 앞에 와요.|[What/That] I really want is a $color $thing.|[What/Which] $he needs most is a new $thing.
R19 do so가 앞에서 말한 행동을 대신해요.|$he promised to $v and [did so/did it so] yesterday.|They asked me to $shortTask, and I agreed to [do so/did so].
S01 사람이나 물건의 이름을 찾아요.|물건 이름을 골라요.~I found a $thing. → [$thing/found]|직업 이름을 골라요.~$name is a $jobname. → [$jobname/is]
S02 대상 이름을 대신할 때 수에 맞춰 대명사를 써요.|한 물건을 다시 가리켜요.~I found a $thing. [It/They] was $color.|여러 개를 가리켜요.~I have $num $thing1. [They/It] are $color.
S03 행동이나 상태를 나타내는 말을 찾아요.|행동을 찾아요.~$name $motion3 yesterday. → [$motion3/yesterday]|상태를 이어 주는 동사를 찾아요.~$name is $mood. → [is/$mood]
S04 명사를 꾸미거나 상태를 알려 주는 말이 형용사예요.|색깔을 나타내는 형용사를 찾아요.~I found the $color $thing. → [$color/$thing]|상태를 나타내는 형용사를 찾아요.~$name seems $mood. → [$mood/seems]
S05 어떻게 또는 어느 정도인지 꾸미는 말이 부사예요.|방식을 꾸미는 말을 찾아요.~$name spoke $manner1. → [$manner1/spoke]|정도를 꾸며요.~$he is very $mood. → [very/$mood]
S06 장소 관계를 나타내는 전치사를 찾아요.|장소 앞의 전치사를 골라요.~The $thing is near the $place. → [near/is]|위치를 나타내는 전치사예요.~$name is behind the $object. → [behind/$object]
S07 문장이나 낱말을 이어 주는 말이 접속사예요.|이어 주는 말을 찾아요.~I bought a $thing and a $thing_. → [and/bought]|이유를 이어요.~$he left because it was late. → [because/was]
S08 독립적으로 놀람이나 반응을 표현하는 말이 감탄사예요.|감탄사를 찾아요.~Wow, that's a huge $thing! → [Wow/huge]|감탄사를 찾아요.~Oops, I dropped the $thing! → [Oops/dropped]
S09 같은 철자라도 이름을 붙이면 명사, 행동을 나타내면 동사예요.|표시한 말의 품사예요.~$he can ‘$double’ here. → [동사/명사]|표시한 말의 품사예요.~$he took a short ‘$double’. → [명사/동사]`.split("\n")
