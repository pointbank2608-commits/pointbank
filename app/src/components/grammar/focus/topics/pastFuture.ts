import type { Topic } from '../topics'

// 과거와 미래
export const pastFuture: Record<string, Topic> = {
  H01: {
    title: "was와 were로 과거 상태 말하기", art: "home", scene: "어제 어디에 있었나요?",
    chunks: [["We","우리는"],["were","있었어요"],["at home.","집에"]], focus: 1, meaning: "우리는 집에 있었어요.",
    why: "지난 상태라서 are가 were로 바뀌어요. I와 한 사람은 보통 was, we와 you는 were예요.",
    example: "She was here yesterday.", translation: "그 아이는 어제 여기 있었어요.", wrong: "She were here yesterday.",
    prompt: "They ___ tired last night.", answer: "were", distractor: "was",
  },
  H02: {
    title: "과거 be동사 부정과 의문", art: "school", scene: "어제 그 친구도 왔나요?",
    chunks: [["Was he","그 아이가 있었나요"],["there?","거기에"],["No, he wasn’t.","아니요, 없었어요"]], focus: 0, meaning: "그 아이도 거기 있었어? 아니.",
    why: "He was의 순서를 바꿔 묻고 없었다면 was 뒤에 not을 붙여요.",
    example: "Were you there? No, I wasn’t.", translation: "거기 있었어? 아니.", wrong: "Were you there? No, I didn’t.",
    prompt: "___ she at school yesterday?", answer: "Was", distractor: "Did",
  },
  H03: {
    title: "규칙 과거형 -ed와 철자 변화", art: "study", scene: "어제 방과 후 한 일",
    chunks: [["I","나는"],["studied","공부했어요"],["after school.","방과 후에"]], focus: 1, meaning: "방과 후에 공부했어요.",
    why: "규칙적으로 바뀌는 동사는 보통 ed를 붙여요. study는 자음 d 뒤의 y를 i로 바꾸고 ed를 붙여요.",
    example: "I played outside yesterday.", translation: "어제 밖에서 놀았어요.", wrong: "I playied outside yesterday.",
    prompt: "She ___ a bag yesterday.", answer: "carried", distractor: "carryed",
  },
  H04: {
    title: "불규칙 과거형", art: "park", scene: "어제 간 곳",
    chunks: [["We","우리는"],["went","갔어요"],["to the park.","공원에"]], focus: 1, meaning: "공원에 갔어요.",
    why: "go는 ed를 붙이지 않고 went로 바뀌어요. see도 과거에는 saw가 돼요.",
    example: "I saw a fox yesterday.", translation: "어제 여우를 봤어요.", wrong: "I sawed a fox yesterday.",
    prompt: "He ___ home yesterday.", answer: "went", distractor: "goed",
  },
  H05: {
    title: "Did로 과거 묻고 답하기", art: "phone", scene: "어제 전화했는지 물어요",
    chunks: [["Did she call?","그 아이가 전화했나요"],["Yes, she did.","네, 했어요"]], focus: 0, meaning: "그 아이가 전화했어? 응.",
    why: "Did가 이미 과거를 표시해요. 뒤에 called 대신 call을 써요. 대답도 did로 받아요.",
    example: "Did you go home?", translation: "집에 갔어?", wrong: "Did you went home?",
    prompt: "Did he ___ lunch?", answer: "eat", distractor: "ate",
  },
  H06: {
    title: "didn't로 과거 부정하기", art: "eye", scene: "어제 못 봤어요",
    chunks: [["I","나는"],["didn’t see","보지 못했어요"],["him.","그를"]], focus: 1, meaning: "나는 그를 못 봤어요.",
    why: "과거에 안 한 일은 did not으로 표시해요. did가 과거를 맡으니 saw도 see로 돌아와요.",
    example: "She didn’t call me.", translation: "그 아이는 내게 전화하지 않았어요.", wrong: "She didn’t called me.",
    prompt: "We didn’t ___ out.", answer: "go", distractor: "went",
  },
  H07: {
    title: "used to로 예전 습관과 상태 말하기", art: "glasses", scene: "지금은 안 쓰는 안경",
    chunks: [["I","나는"],["used to wear","예전에 쓰곤 했어요"],["glasses.","안경을"]], focus: 1, meaning: "전에는 안경을 썼어요.",
    why: "한 번 쓴 일이 아니라 과거의 습관이에요. 지금은 달라졌다는 느낌이 있어요. to 뒤엔 행동의 기본 모양을 써요.",
    example: "We used to live here.", translation: "우리는 전에 여기 살았어요.", wrong: "We used to lived here.",
    prompt: "I used to ___ tennis.", answer: "play", distractor: "playing",
  },
  H08: {
    title: "be going to로 미리 정한 계획 말하기", art: "visit", scene: "달력에 미리 적어 둔 계획",
    chunks: [["I’m going to","나는 ~할 예정이에요"],["visit","방문하다"],["my aunt.","이모를"]], focus: 1, meaning: "이모를 찾아뵐 예정이에요.",
    why: "이미 정해 둔 계획이라 am going to를 써요. to 다음에 할 일을 기본 모양으로 붙여요.",
    example: "We are going to travel.", translation: "우린 여행할 예정이에요.", wrong: "We is going to travel.",
    prompt: "She’s going to ___ dinner.", answer: "cook", distractor: "cooks",
  },
  H09: {
    title: "be going to로 눈앞의 근거에서 예측하기", art: "cloud", scene: "먹구름을 보고 예측해요",
    chunks: [["Look at the clouds.","구름을 봐요"],["It’s going to rain.","비가 오겠어요"]], focus: 1, meaning: "구름 좀 봐. 비가 오겠어.",
    why: "앞에 보이는 먹구름이 단서예요. 지금 본 것을 근거로 곧 일어날 일을 be going to로 말해요.",
    example: "It’s going to snow soon.", translation: "곧 눈이 오겠어요.", wrong: "It’s going to snows soon.",
    prompt: "Look! The glass is going to ___.", answer: "fall", distractor: "fell",
  },
  H10: {
    title: "현재형으로 정해진 운행 일정 말하기", art: "train", scene: "내일 기차 시간표",
    chunks: [["The train","기차는"],["leaves","떠나요"],["at six tomorrow.","내일 여섯 시에"]], focus: 1, meaning: "기차는 내일 여섯 시에 떠나요.",
    why: "시간표로 정해진 일은 미래라도 현재형을 쓸 수 있어요. 기차 한 대라 leave에 s가 붙어요.",
    example: "The bus arrives at nine tomorrow.", translation: "버스는 내일 아홉 시에 도착해요.", wrong: "The bus arrive at nine tomorrow.",
    prompt: "시간표예요. The plane ___ at noon tomorrow.", answer: "lands", distractor: "land",
  },
  H11: {
    title: "현재진행으로 예약한 일정 말하기", art: "calendar", scene: "내일 약속을 잡아 뒀어요",
    chunks: [["I’m meeting","나는 만나기로 했어요"],["Jin","진을"],["at six tomorrow.","내일 여섯 시에"]], focus: 0, meaning: "내일 여섯 시에 진을 만나요.",
    why: "지금 만나는 중이라면 tomorrow가 어울리지 않겠죠. 상대와 정해 둔 미래 약속도 현재진행형으로 말해요.",
    example: "We are leaving tomorrow.", translation: "우리는 내일 떠나요.", wrong: "We is leaving tomorrow.",
    prompt: "I am ___ Mia this Friday.", answer: "seeing", distractor: "see",
  },
}
