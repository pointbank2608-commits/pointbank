import type { Topic } from '../topics'

// 품사 기초
export const wordClasses: Record<string, Topic> = {
  S01: {
    title: "명사, 사람이나 사물, 개념의 이름", art: "music", scene: "손에 잡히지 않아도 이름이에요",
    chunks: [["Music","음악이"],["helps","도와줘요"],["me.","나를"]], focus: 0, meaning: "음악이 나에게 도움이 돼요.",
    why: "사람과 물건뿐 아니라 음악이나 사랑처럼 보이지 않는 것에도 이름이 있어요. 이런 이름을 명사라고 해요.",
    example: "Happiness matters.", translation: "행복이 중요해요.", wrong: "Happily matters.",
    prompt: "친절이라는 이름이에요. ___ matters.", answer: "Kindness", distractor: "Kindly",
  },
  S02: {
    title: "대명사, 이름을 대신하는 말", art: "girl", scene: "민아 이름을 두 번 쓰지 않아요",
    chunks: [["Mina is here.","민아가 왔어요"],["She","그 아이는"],["is early.","일찍 왔어요"]], focus: 1, meaning: "민아가 왔어요. 일찍 왔네요.",
    why: "두 번째 문장도 민아 이야기예요. 이름을 대신하는 말이 대명사예요. 주인공 자리라 she를 써요.",
    example: "Jin is here. He is smiling.", translation: "진이 왔어요. 웃고 있어요.", wrong: "Jin is here. Him is smiling.",
    prompt: "My friends are here. ___ are waiting.", answer: "They", distractor: "Them",
  },
  S03: {
    title: "동사, 행동이나 상태", art: "bird", scene: "움직이지 않아도 동사가 있어요",
    chunks: [["Birds fly.","새는 날아요"],["Birds","새는"],["are","~인 상태예요"],["small.","작은"]], focus: 2, meaning: "새는 날아요. 새는 작아요.",
    why: "fly는 하는 일, are는 상태를 연결하는 말이에요. 둘 다 동사라서 두 번째 문장에서도 are를 빼면 안 돼요.",
    example: "The cat is quiet.", translation: "고양이가 조용해요.", wrong: "The cat it quiet.",
    prompt: "The birds ___ away.", answer: "fly", distractor: "flight",
  },
  S04: {
    title: "형용사, 명사의 특징", art: "bag", scene: "어떤 가방이 필요한가요?",
    chunks: [["I need","필요해요"],["a","하나의"],["light","가벼운"],["bag.","가방이"]], focus: 2, meaning: "가벼운 가방이 필요해요.",
    why: "bag의 특징을 알려 주는 light가 형용사예요. 색깔이나 크기처럼 어떤 물건인지 골라낼 수 있게 해요.",
    example: "She has a beautiful voice.", translation: "그 아이는 목소리가 아름다워요.", wrong: "She has a beautifully voice.",
    prompt: "I need a ___ room.", answer: "quiet", distractor: "quietly",
  },
  S05: {
    title: "부사, 동작이나 정도 꾸미기", art: "run", scene: "얼마나 빠른가요?",
    chunks: [["She runs","그 아이가 달려요"],["very","아주"],["fast.","빠르게"]], focus: 1, meaning: "그 아이는 아주 빨리 달려요.",
    why: "fast는 달리는 방식을, very는 얼마나 빠른지를 덧붙여요. 이처럼 동작이나 정도를 꾸미는 말이 부사예요.",
    example: "He answered politely.", translation: "그는 공손하게 답했어요.", wrong: "He answered politeness.",
    prompt: "She smiled ___.", answer: "warmly", distractor: "warmth",
  },
  S06: {
    title: "전치사, 명사와 다른 말의 관계", art: "desk", scene: "가방과 책상의 관계",
    chunks: [["The bag is","가방이 있어요"],["under","~아래에"],["the desk.","책상"]], focus: 1, meaning: "가방이 책상 아래에 있어요.",
    why: "책상 이름만 말하면 위치를 알 수 없어요. under처럼 이름 앞에서 다른 대상과의 관계를 보여 주는 말이 전치사예요.",
    example: "It is on the chair.", translation: "의자 위에 있어요.", wrong: "It is on the the chair.",
    prompt: "상자 안이에요. It’s ___ the box.", answer: "in", distractor: "beside",
  },
  S07: {
    title: "접속사, 낱말이나 문장 연결", art: "home", scene: "두 사람을 한 문장으로",
    chunks: [["Jin","진"],["and","그리고"],["I","나"],["stayed home.","집에 있었어요"]], focus: 1, meaning: "진과 나는 집에 있었어요.",
    why: "and가 같은 자리에 오는 두 사람을 묶어요. 이런 연결어를 접속사라고 해요. 행동이나 문장도 이을 수 있어요.",
    example: "Mia and I are here.", translation: "미아와 내가 왔어요.", wrong: "Mia and me are here.",
    prompt: "Tom and Jin ___ friends.", answer: "are", distractor: "is",
  },
  S08: {
    title: "감탄사, 느낌을 나타내는 말", art: "wow", scene: "감탄이 먼저 튀어나와요",
    chunks: [["Wow!","와"],["That’s amazing!","정말 굉장하다"]], focus: 0, meaning: "와, 정말 굉장해!",
    why: "놀라서 먼저 나온 Wow는 혼자서도 느낌을 전해요. 이런 말이 감탄사예요. 빼도 뒤 문장은 완전해요.",
    example: "Hooray! We won!", translation: "만세! 우리가 이겼어!", wrong: "Because! We won!",
    prompt: "실수했어요. ___! I dropped it.", answer: "Oops", distractor: "And",
  },
  S09: {
    title: "같은 단어의 다른 품사", art: "light", scene: "똑같은 light를 두 번 읽어요",
    chunks: [["Turn on the light.","불을 켜요"],["This box is","이 상자는"],["light.","가벼워요"]], focus: 2, meaning: "불을 켜요. 이 상자는 가벼워요.",
    why: "첫 light는 켜는 대상의 이름이라 명사예요. 두 번째는 상자의 무게를 설명하는 형용사예요. 자리와 뜻을 함께 봐요.",
    example: "The light is bright.", translation: "불빛이 밝아요.", wrong: "The lightly is bright.",
    prompt: "무게를 설명해요. My bag is ___.", answer: "light", distractor: "lightly",
  },
}
