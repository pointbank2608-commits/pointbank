import type { Topic } from '../topics'

// 간접의문문과 화법
export const reportedSpeech: Record<string, Topic> = {
  Q01: {
    title: "의문사 간접의문문의 어순", art: "house", scene: "질문을 다른 질문 안에 담아요",
    chunks: [["Do you know","알고 있니"],["where","어디에"],["he lives?","그가 사는지"]], focus: 2, meaning: "그가 어디 사는지 아니?",
    why: "바깥의 Do you know가 이미 질문이에요. 안쪽은 where 다음에 주인공 he, 그다음 lives 순서예요.",
    example: "Tell me where she works.", translation: "그 아이가 어디에서 일하는지 알려 줘.", wrong: "Tell me where does she work.",
    prompt: "Do you know when ___?", answer: "it starts", distractor: "does it start",
  },
  Q02: {
    title: "예, 아니요로 답하는 간접의문문", art: "home", scene: "집에 있는지 아닌지",
    chunks: [["Do you know","알고 있나요"],["if","~인지 아닌지"],["she’s home?","그 아이가 집에 있다"]], focus: 1, meaning: "그 아이가 집에 있는지 알아요?",
    why: "Is she home?처럼 예나 아니요로 답하는 질문이에요. 안에 담을 때 if나 whether를 붙이고 she is 순서로 돌아와요.",
    example: "I wonder whether he can swim.", translation: "그가 수영할 줄 아는지 궁금해요.", wrong: "I wonder whether can he swim.",
    prompt: "Do you know if ___ ready?", answer: "she is", distractor: "is she",
  },
  Q03: {
    title: "평서문 전달과 대명사 바꾸기", art: "tired", scene: "진의 말을 대신 전해요",
    chunks: [["Jin said","진이 말했어요"],["that","~라고"],["he was tired.","그가 피곤했다"]], focus: 2, meaning: "진이 자기가 피곤하다고 했어요.",
    why: "진이 직접 말한 I는 진을 가리켜요. 다른 사람이 전할 때 진을 he로 부르고 당시 상태는 was로 전해요.",
    example: "Jin said he was cold.", translation: "진은 춥다고 말했어요.", wrong: "Jin said him was cold.",
    prompt: "민아의 말이에요. Mina said ___ was busy.", answer: "she", distractor: "her",
  },
  Q04: {
    title: "시제 일치와 시간 표현 바꾸기", art: "calendar", scene: "하루 뒤에 전하는 약속",
    chunks: [["She said","그 아이가 말했어요"],["she would come","오겠다고"],["the next day.","그다음 날"]], focus: 2, meaning: "그 아이가 다음 날 오겠다고 했어요.",
    why: "월요일에 말한 tomorrow는 화요일이에요. 금요일에 전하면 내일이 달라지니 the next day로 바꾸고 will은 would로 옮겨요.",
    example: "She said she would visit us.", translation: "그 아이가 우리를 방문하겠다고 했어요.", wrong: "She said she would visited us.",
    prompt: "월요일의 ‘내일’을 금요일에 옮겨요. He said he would call ___.", answer: "the next day", distractor: "the previous day",
  },
  Q05: {
    title: "여전히 유효한 사실의 시제", art: "earth", scene: "지구는 지금도 둥글어요",
    chunks: [["He said","그는 말했어요"],["that the earth","지구가"],["is round.","둥글다고"]], focus: 2, meaning: "그는 지구가 둥글다고 말했어요.",
    why: "말한 때는 과거지만 지금도 변하지 않는 사실이에요. 그래서 안쪽에 현재형 is를 그대로 쓸 수 있어요.",
    example: "She said that water freezes at zero degrees Celsius.", translation: "물은 섭씨 0도에 언다고 했어요.", wrong: "She said that water freeze at zero degrees Celsius.",
    prompt: "현재형으로 전해요. He said the earth ___ around the sun.", answer: "moves", distractor: "move",
  },
  Q06: {
    title: "질문 전달하기", art: "house", scene: "친구가 한 질문을 전해요",
    chunks: [["She asked","그 아이가 물었어요"],["where","어디에"],["I lived.","내가 사는지"]], focus: 2, meaning: "그 아이가 내게 어디 사는지 물었어요.",
    why: "친구가 Where do you live?라고 물은 상대가 나예요. 전할 때 you를 I로 바꾸고 where 뒤에 I lived를 놓아요.",
    example: "He asked what I needed.", translation: "그가 내게 뭐가 필요한지 물었어요.", wrong: "He asked what did I need.",
    prompt: "She asked where ___.", answer: "we were", distractor: "were we",
  },
  Q07: {
    title: "명령과 부탁 전달하기", art: "wait", scene: "어떤 부탁을 받았나요?",
    chunks: [["He asked","그가 부탁했어요"],["me","나에게"],["to wait.","기다려 달라고"]], focus: 2, meaning: "그가 나에게 기다려 달라고 했어요.",
    why: "Please wait의 행동을 전달해요. ask 뒤에 부탁을 들은 사람과 to를 붙인 행동을 차례로 놓아요. 지시라면 told를 써요.",
    example: "He told us to stop.", translation: "그가 우리에게 멈추라고 했어요.", wrong: "He told us stop.",
    prompt: "She asked him ___ down.", answer: "to sit", distractor: "sit",
  },
}
