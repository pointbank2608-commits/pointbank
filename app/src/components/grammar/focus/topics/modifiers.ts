import type { Topic } from '../topics'

// 전치사와 수식어
export const modifiers: Record<string, Topic> = {
  M01: {
    title: "공간 안과 표면 in, on", art: "box", scene: "상자 안에 있나요, 위에 있나요?",
    chunks: [["The keys","열쇠들은"],["are","있어요"],["in the box.","상자 안에"]], focus: 2, meaning: "열쇠가 상자 안에 있어요.",
    why: "상자 안쪽 공간이면 in, 뚜껑 표면에 닿아 있으면 on이에요. 같은 상자라도 위치가 달라요.",
    example: "It’s on the box.", translation: "상자 위에 있어요.", wrong: "It’s in the box.",
    prompt: "컵 안이에요. The water is ___ the cup.", answer: "in", distractor: "on",
  },
  M02: {
    title: "상대 위치 under, beside, behind", art: "cat", scene: "고양이의 숨은 자리",
    chunks: [["The cat","고양이는"],["is","있어요"],["under the chair.","의자 아래에"]], focus: 2, meaning: "고양이가 의자 밑에 있어요.",
    why: "의자를 기준으로 아래면 under, 옆이면 beside, 뒤쪽이면 behind를 써요.",
    example: "It’s behind the door.", translation: "문 뒤에 있어요.", wrong: "It’s beside the door.",
    prompt: "나무 옆이에요. He is ___ the tree.", answer: "beside", distractor: "under",
  },
  M03: {
    title: "지점과 공간 at, in", art: "gate", scene: "만날 지점을 정해요",
    chunks: [["Let’s meet","만나요"],["at the gate.","정문에서"]], focus: 1, meaning: "정문에서 만나자.",
    why: "지도 위 한 점처럼 만날 지점을 짚으면 at, 건물 안쪽이라는 공간을 강조하면 in을 써요.",
    example: "We’re in the room.", translation: "방 안에 있어요.", wrong: "We’re at the room.",
    prompt: "문 앞에서 만나요. Meet me ___ the gate.", answer: "at", distractor: "in",
  },
  M04: {
    title: "시간 전치사 at, on, in", art: "clock", scene: "요일과 시각을 함께 말해요",
    chunks: [["Meet me","나와 만나요"],["at six","여섯 시에"],["on Monday.","월요일에"]], focus: 1, meaning: "월요일 여섯 시에 만나자.",
    why: "시간표에 찍는 시각은 at, 달력의 하루는 on, 달이나 해처럼 긴 범위는 in을 써요.",
    example: "We met in July.", translation: "7월에 만났어요.", wrong: "We met on July.",
    prompt: "Class starts ___ nine on Friday.", answer: "at", distractor: "on",
  },
  M05: {
    title: "출발과 목적지 from, to", art: "school", scene: "출발지부터 도착지까지",
    chunks: [["We walked","우리는 걸었어요"],["from school","학교에서 출발해"],["to the park.","공원까지"]], focus: 2, meaning: "학교에서 공원까지 걸었어요.",
    why: "걷기 시작한 쪽은 from, 향하는 쪽은 to예요. 두 곳의 순서가 바뀌면 길도 반대가 돼요.",
    example: "I went to school.", translation: "학교에 갔어요.", wrong: "I went at school.",
    prompt: "집에서 출발해 역으로 가요. I walk ___ home to the station.", answer: "from", distractor: "to",
  },
  M06: {
    title: "명사 앞에 형용사 놓기", art: "bag", scene: "어떤 가방을 가졌나요?",
    chunks: [["I have","내게 있어요"],["a","하나의"],["red","빨간"],["bag.","가방이"]], focus: 2, meaning: "빨간 가방이 있어요.",
    why: "여럿 중 어느 가방인지 색으로 좁혀요. 특징을 나타내는 red가 이름 bag 앞에 와요.",
    example: "I saw a small dog.", translation: "작은 개를 봤어요.", wrong: "I saw a dog small.",
    prompt: "She has a ___.", answer: "blue bike", distractor: "bike blue",
  },
  M07: {
    title: "상태를 설명하는 형용사", art: "bag", scene: "가방이 무슨 색이죠?",
    chunks: [["The bag","가방은"],["is","~이에요"],["red.","빨간색"]], focus: 2, meaning: "가방이 빨개요.",
    why: "먼저 가방을 말한 뒤 상태를 알려 줄 때는 is 뒤에 색을 놓아요. 색만 말하므로 a가 필요 없어요.",
    example: "My shoes are white.", translation: "내 신발은 하얘요.", wrong: "My shoes are a white.",
    prompt: "The sky is ___.", answer: "blue", distractor: "a blue",
  },
  M08: {
    title: "방법을 설명하는 부사와 -ly", art: "sing", scene: "어떻게 노래하나요?",
    chunks: [["She sings","그 아이는 노래해요"],["quietly.","조용히"]], focus: 1, meaning: "그 아이는 조용히 노래해요.",
    why: "조용한 사람인지보다 노래하는 방식이 궁금해요. quiet에 ly를 붙이면 행동을 설명하는 부사가 돼요.",
    example: "He spoke softly.", translation: "그가 부드럽게 말했어요.", wrong: "He spoke softness.",
    prompt: "She danced ___.", answer: "gracefully", distractor: "graceful",
  },
  M09: {
    title: "빈도부사의 뜻과 위치", art: "walk", scene: "얼마나 자주 걷나요?",
    chunks: [["She is usually early.","그 아이는 대개 일찍 와요"],["She","그 아이는"],["often","자주"],["walks.","걸어요"]], focus: 2, meaning: "그 아이는 대개 일찍 오고 자주 걸어요.",
    why: "횟수를 알려 주는 말은 보통 is 뒤, walks처럼 행동을 나타내는 말 앞에 놓아요.",
    example: "She is usually busy.", translation: "그 아이는 보통 바빠요.", wrong: "She is usual busy.",
    prompt: "He ___ home.", answer: "often walks", distractor: "often walk",
  },
  M10: {
    title: "hard와 hardly 등 모양이 비슷한 부사", art: "work", scene: "열심히와 거의 안 하는 것",
    chunks: [["He works hard.","그는 열심히 일해요"],["He","그는"],["hardly","거의 안"],["rests.","쉬어요"]], focus: 2, meaning: "그는 열심히 일하고 거의 쉬지 않아요.",
    why: "hard는 그 자체로 ‘열심히’예요. ly를 붙인 hardly는 ‘거의 안’이라는 전혀 다른 뜻이에요.",
    example: "I study hard.", translation: "나는 열심히 공부해요.", wrong: "I study hardly.",
    prompt: "거의 잠을 못 자요. I ___ sleep.", answer: "hardly", distractor: "hard",
  },
}
