export type TrialGame = 'hoops' | 'race';

export function trialGame(value: unknown): TrialGame | undefined {
  return value === 'hoops' || value === 'race' ? value : undefined;
}

export function trialSignupLink(game?: TrialGame) {
  return '/login?from=landing-signup' + (game ? '&game=' + game : '');
}

export const trialCards = [['apple', '사과'], ['banana', '바나나'], ['cat', '고양이'], ['dog', '강아지']]
  .map(([word, meaning]) => ({ id: 'trial-' + word, word, meaning, imageUrl: '/word-bank-images/' + word + '.webp', category: null }));
