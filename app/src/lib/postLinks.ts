export const channelPaths = {instagram:'ig', youtube:'yt', tiktok:'tt'} as const;
export type SocialChannel = keyof typeof channelPaths;
export const roleplayTargets = {
  '/games/icecream':'아이스크림 가게', '/games/doctor':'병원', '/games/airport':'공항',
  '/games/restaurant':'레스토랑', '/games/shopping':'장보기',
} as const;
export type DemoTarget = 'home'|'wheel'|'matchup'|'quiz'|keyof typeof roleplayTargets;
export type PostLink = {post_key:string; title:string; demo:DemoTarget};
export type PostStats = PostLink & {channel:SocialChannel; listed:boolean; visitors:number; profile_visitors:number; players:number; signups:number; games:number};

export function postPath(channel:SocialChannel,key?:string) {
  return '/go/'+channelPaths[channel]+(key?'/'+encodeURIComponent(key):'');
}
export function publicPostUrl(channel:SocialChannel,key?:string) {
  return 'https://classddak.com'+postPath(channel,key);
}
