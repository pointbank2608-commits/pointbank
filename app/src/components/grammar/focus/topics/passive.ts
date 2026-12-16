import type { Topic } from '../topics'

// 수동태
export const passive: Record<string, Topic> = {
  L01: {
    title: "be + 과거분사로 수동태 만들기", art: "window", scene: "깨진 창문이 주인공",
    chunks: [["The window","창문은"],["was broken.","깨졌어요"]], focus: 1, meaning: "창문이 깨졌어요.",
    why: "창문은 행동을 받은 쪽이에요. 과거 한 개라 was, 깨졌다는 뜻은 break의 과거분사 broken으로 나타내요.",
    example: "The bike was stolen.", translation: "자전거가 도난당했어요.", wrong: "The bike was stole.",
    prompt: "The letters were ___ yesterday.", answer: "sent", distractor: "send",
  },
  L02: {
    title: "by로 행동한 사람 밝히기", art: "paint", scene: "벽화를 그린 사람",
    chunks: [["The mural","벽화는"],["was painted","그려졌어요"],["by students.","학생들에 의해"]], focus: 2, meaning: "학생들이 그 벽화를 그렸어요.",
    why: "벽화부터 말하고 나서 누가 그렸는지 덧붙여요. 행동한 사람 앞에 by를 써요.",
    example: "This song was written by him.", translation: "그가 이 노래를 썼어요.", wrong: "This song was written by he.",
    prompt: "행동한 사람을 밝혀요. It was made ___ Jin.", answer: "by", distractor: "at",
  },
  L03: {
    title: "조동사 수동태", art: "bike", scene: "고칠 수 있는 자전거",
    chunks: [["This bike","이 자전거는"],["can be repaired.","수리될 수 있어요"]], focus: 1, meaning: "이 자전거는 고칠 수 있어요.",
    why: "자전거는 수리를 받으니까 be repaired예요. can 뒤의 be는 다른 모양으로 바꾸지 않아요.",
    example: "It must be finished today.", translation: "오늘 꼭 끝내야 해요.", wrong: "It must is finished today.",
    prompt: "The door should be ___.", answer: "locked", distractor: "lock",
  },
  L04: {
    title: "상태를 나타내는 분사와 전치사", art: "art", scene: "관심 있는 분야",
    chunks: [["I’m","나는"],["interested in","관심이 있어요"],["art.","미술에"]], focus: 1, meaning: "나는 미술에 관심이 있어요.",
    why: "관심을 느끼는 상태를 interested로 말하고 무엇에 관심이 있는지는 in 뒤에 밝혀요. 전치사까지 한 묶음으로 읽어요.",
    example: "She is interested in music.", translation: "그 아이는 음악에 관심이 있어요.", wrong: "She is interested at music.",
    prompt: "We are interested ___ science.", answer: "in", distractor: "to",
  },
  L05: {
    title: "진행 수동태", art: "bridge", scene: "지금도 수리 중이에요",
    chunks: [["The bridge","다리는"],["is being repaired.","수리되고 있어요"]], focus: 1, meaning: "다리를 수리하는 중이에요.",
    why: "진행 중이라는 is being과 수리받는다는 repaired를 겹쳐요. 아직 공사가 끝나지 않았어요.",
    example: "The road is being fixed.", translation: "도로를 고치는 중이에요.", wrong: "The road is being fix.",
    prompt: "지금 작업 중이에요. The walls are ___ painted.", answer: "being", distractor: "been",
  },
  L06: {
    title: "완료 수동태", art: "bridge", scene: "수리가 끝나 통행할 수 있어요",
    chunks: [["The bridge","다리는"],["has been repaired.","수리가 끝났어요"]], focus: 1, meaning: "다리 수리가 완료됐어요.",
    why: "완료를 나타내는 has 뒤에서 be는 been이 돼요. 다리가 수리를 받은 쪽이니 repaired로 끝나요.",
    example: "The doors have been fixed.", translation: "문 수리가 끝났어요.", wrong: "The doors have being fixed.",
    prompt: "The bike has been ___.", answer: "repaired", distractor: "repair",
  },
  L07: {
    title: "4형식 수동태", art: "prize", scene: "상을 받은 내가 주인공",
    chunks: [["I","나는"],["was given","받았어요"],["a prize.","상을"]], focus: 1, meaning: "상을 받았어요.",
    why: "They gave me a prize에서 받는 사람 me를 앞으로 옮겨 I로 바꿔요. 무엇을 받았는지 a prize는 뒤에 남아요.",
    example: "She was sent a letter.", translation: "그 아이에게 편지가 왔어요.", wrong: "She was send a letter.",
    prompt: "He was ___ a ticket.", answer: "given", distractor: "gave",
  },
  L08: {
    title: "5형식 수동태", art: "wait", scene: "기다려 달라는 부탁을 받았어요",
    chunks: [["We","우리는"],["were asked","부탁받았어요"],["to wait.","기다려 달라고"]], focus: 1, meaning: "우리는 기다려 달라는 부탁을 받았어요.",
    why: "They asked us to wait에서 us가 주어 We가 돼요. 부탁받은 행동 to wait는 그대로 남아요.",
    example: "I was told to sit down.", translation: "앉으라는 말을 들었어요.", wrong: "I was told sit down.",
    prompt: "They were asked ___.", answer: "to leave", distractor: "leave",
  },
  L09: {
    title: "It is said that과 주어 + be said to", art: "actor", scene: "사람들이 전하는 소문",
    chunks: [["The actor","그 배우는"],["is said","~라고 해요"],["to be rich.","부자라고"]], focus: 1, meaning: "그 배우는 부자라고 해요.",
    why: "It is said that the actor is rich에서 배우를 맨 앞으로 꺼내요. 뒤에 is said to be로 내용을 이어요.",
    example: "It is said that he is kind.", translation: "그는 친절하다고 해요.", wrong: "It is say that he is kind.",
    prompt: "She is said ___ smart.", answer: "to be", distractor: "is",
  },
}
